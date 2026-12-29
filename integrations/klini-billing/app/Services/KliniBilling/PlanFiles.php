<?php

declare(strict_types=1);

namespace App\Services\KliniBilling;

use App\Models\User;
use Illuminate\Filesystem\LocalFilesystemAdapter;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

final class PlanFiles
{
    private const LIMIT = 5_000_000_000;
    private const MAX_FILE = 10_000_000;
    private const BLOCK = 262_144;
    private const CIPHER = 'aes-256-gcm';
    private const NONCE = 12;
    private const TAG = 16;
    private const HEADER = self::NONCE + self::TAG;

    public function ready(): bool
    {
        try {
            $root = $this->disk()->path('');
            return PHP_INT_SIZE >= 8 && is_dir($root) && is_writable($root)
                && in_array(self::CIPHER, openssl_get_cipher_methods(), true);
        } catch (RuntimeException) {
            return false;
        }
    }

    public function hasFiles(User $user): bool
    {
        return DB::table('klini_plan_files')->where('user_id', $user->getKey())->exists();
    }

    public function summary(User $user): array
    {
        $files = [];
        $used = 0;
        $rows = DB::table('klini_plan_files')->where('user_id', $user->getKey())
            ->orderByDesc('created_at')->orderBy('id')->select('id', 'encrypted_name', 'size')->cursor();
        foreach ($rows as $row) {
            $files[] = ['id' => $row->id, 'name' => Crypt::decryptString($row->encrypted_name), 'size' => (int) $row->size];
            $used += (int) $row->size;
        }

        return ['used' => $used, 'limit' => self::LIMIT, 'files' => $files];
    }

    public function store(User $user, UploadedFile $file): void
    {
        [$name, $size] = $this->validate($file);
        $disk = $this->disk();
        $id = (string) Str::uuid();
        $path = $this->path($id);
        $owner = $user->getKey();
        $key = random_bytes(32);
        $encrypted = tmpfile();
        if (! $encrypted) {
            throw new RuntimeException('No se pudo preparar el archivo.');
        }

        $writing = false;
        try {
            // Only ciphertext is staged. Authenticate the owner, size and position of every block.
            $source = $file->openFile('rb');
            for ($offset = 0; $offset < $size; $offset += self::BLOCK) {
                $length = min(self::BLOCK, $size - $offset);
                $plain = $source->fread($length);
                if ($plain === false || strlen($plain) !== $length) {
                    throw new RuntimeException('La carga está incompleta.');
                }
                $nonce = random_bytes(self::NONCE);
                $aad = "klini-v1:$owner:$id:$size:$offset";
                $ciphertext = openssl_encrypt($plain, self::CIPHER, $key, OPENSSL_RAW_DATA, $nonce, $tag, $aad, self::TAG);
                if ($ciphertext === false || fwrite($encrypted, $nonce.$tag.$ciphertext) !== self::HEADER + $length) {
                    throw new RuntimeException('No se pudo proteger el archivo.');
                }
            }
            rewind($encrypted);

            DB::transaction(function () use ($owner, $size, $disk, $path, $encrypted, $id, $name, $key, &$writing) {
                // Serialize all changes per owner, even when their file list is empty.
                User::whereKey($owner)->lockForUpdate()->firstOrFail();
                $used = (int) DB::table('klini_plan_files')->where('user_id', $owner)->sum('size');
                if ($size > self::LIMIT - $used) {
                    throw ValidationException::withMessages(['file' => 'El archivo supera el espacio disponible de tus 5 GB.']);
                }
                $writing = true;
                $expected = $size + (int) ceil($size / self::BLOCK) * self::HEADER;
                if (! $disk->writeStream($path, $encrypted, ['visibility' => 'private']) || $disk->size($path) !== $expected) {
                    throw new RuntimeException('No se pudo guardar el archivo.');
                }
                DB::table('klini_plan_files')->insert([
                    'id' => $id, 'user_id' => $owner, 'size' => $size, 'created_at' => now(),
                    'encrypted_name' => Crypt::encryptString($name),
                    'encrypted_key' => Crypt::encryptString($key),
                ]);
            });
            if (DB::transactionLevel() > 0) {
                DB::afterRollBack(fn () => $disk->delete($path));
            }
        } catch (Throwable $error) {
            if ($writing) {
                $disk->delete($path);
            }
            throw $error;
        } finally {
            fclose($encrypted);
        }
    }

    public function download(User $user, string $id): Response
    {
        $row = $this->owned($user, $id);
        $name = Crypt::decryptString($row->encrypted_name);
        $key = Crypt::decryptString($row->encrypted_key);
        $input = $this->disk()->readStream($this->path($row->id));
        if (! is_resource($input)) {
            throw new RuntimeException('El archivo no está disponible.');
        }

        // Validate the entire immutable file before sending headers. Reuse the same handle
        // to stream without a plaintext temporary file or a full-file memory buffer.
        try {
            $this->readBlocks($input, $row, $key, false);
            if (! rewind($input)) {
                throw new RuntimeException('No se pudo abrir el archivo.');
            }
        } catch (Throwable $error) {
            fclose($input);
            throw $error;
        }

        return response()->streamDownload(function () use ($input, $row, $key) {
            try {
                $this->readBlocks($input, $row, $key, true);
            } finally {
                fclose($input);
            }
        }, $name, [
            'Content-Type' => 'application/octet-stream',
            'Content-Length' => (string) $row->size,
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function delete(User $user, string $id): void
    {
        $disk = $this->disk();
        DB::transaction(function () use ($user, $id, $disk) {
            User::whereKey($user->getKey())->lockForUpdate()->firstOrFail();
            $row = $this->owned($user, $id);
            $path = $this->path($row->id);
            DB::table('klini_plan_files')->where('user_id', $user->getKey())->where('id', $row->id)->delete();
            // On rollback both the wrapped key and the encrypted object must survive.
            DB::afterCommit(function () use ($disk, $path) {
                if (! $disk->delete($path)) {
                    logger()->warning('No se pudo retirar un archivo cifrado del plan.', ['path' => $path]);
                }
            });
        });
    }

    private function owned(User $user, string $id): object
    {
        abort_unless(Str::isUuid($id), 404);
        $row = DB::table('klini_plan_files')->where('user_id', $user->getKey())->where('id', $id)->first();
        abort_unless($row, 404);

        return $row;
    }

    private function path(string $id): string
    {
        abort_unless(Str::isUuid($id), 404);

        return "klini/plan-files/v1/$id.bin";
    }

    private function disk(): LocalFilesystemAdapter
    {
        $disk = Storage::disk('local');
        if (! $disk instanceof LocalFilesystemAdapter || ($disk->getConfig()['visibility'] ?? 'private') !== 'private') {
            throw new RuntimeException('Se necesita almacenamiento local privado.');
        }
        $normalize = static fn (string $path) => rtrim(str_replace('\\', '/', realpath($path) ?: $path), '/').'/';
        $root = $normalize($disk->path(''));
        foreach ([public_path(), storage_path('app/public'), config('filesystems.disks.public.root')] as $public) {
            if ($public && str_starts_with($root, $normalize($public))) {
                throw new RuntimeException('Se necesita almacenamiento local privado.');
            }
        }

        return $disk;
    }

    private function validate(UploadedFile $file): array
    {
        $path = $file->getRealPath();
        $size = $file->isValid() && $path ? filesize($path) : 0;
        if (! $size || $size > self::MAX_FILE) {
            throw ValidationException::withMessages(['file' => 'Selecciona un archivo de hasta 10 MB.']);
        }
        $name = trim($file->getClientOriginalName());
        $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($path);
        $valid = match ($ext) {
            'pdf' => $mime === 'application/pdf'
                && preg_match('/\A%PDF-[12]\.\d/', file_get_contents($path, false, null, 0, 9))
                && preg_match('/%%EOF\s*\z/', file_get_contents($path, false, null, max(0, $size - 1024))),
            'jpg', 'jpeg', 'png' => $mime === ($ext === 'png' ? 'image/png' : 'image/jpeg')
                && (@getimagesize($path)['mime'] ?? null) === $mime,
            default => false,
        };
        if (! $valid || ! mb_check_encoding($name, 'UTF-8') || mb_strlen($name) > 180
            || preg_match('~[\p{C}/\\\\:*?"<>|]~u', $name)) {
            throw ValidationException::withMessages(['file' => 'Selecciona un PDF, JPEG o PNG válido.']);
        }

        return [$name, $size];
    }

    private function readBlocks($input, object $row, #[\SensitiveParameter] string $key, bool $send): void
    {
        $size = (int) $row->size;
        if ($size < 1 || $size > self::MAX_FILE || strlen($key) !== 32) {
            throw new RuntimeException('No se pudo verificar el archivo.');
        }
        for ($offset = 0; $offset < $size; $offset += self::BLOCK) {
            $length = min(self::BLOCK, $size - $offset);
            $block = stream_get_contents($input, self::HEADER + $length);
            if ($block === false || strlen($block) !== self::HEADER + $length) {
                throw new RuntimeException('El archivo está incompleto.');
            }
            $aad = "klini-v1:{$row->user_id}:{$row->id}:$size:$offset";
            $plain = openssl_decrypt(substr($block, self::HEADER), self::CIPHER, $key, OPENSSL_RAW_DATA,
                substr($block, 0, self::NONCE), substr($block, self::NONCE, self::TAG), $aad);
            if ($plain === false) {
                throw new RuntimeException('No se pudo verificar el archivo.');
            }
            if ($send) {
                echo $plain;
            }
        }
        if (fread($input, 1) !== '') {
            throw new RuntimeException('No se pudo verificar el tamaño del archivo.');
        }
    }
}
