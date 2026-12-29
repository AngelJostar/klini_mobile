<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Services\KliniBilling\PlanFiles;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Tests\TestCase;

final class PlanFilesTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;
    private PlanFiles $files;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        Storage::fake('public');
        $this->owner = $this->patient();
        $this->files = new PlanFiles();
    }

    private function patient(): User
    {
        return User::create([
            'name' => 'Titular QA', 'email' => Str::random(12).'@example.invalid', 'username' => Str::random(15),
            'role' => 'patient', 'module' => 'patient', 'status' => 'active', 'account_category' => 'klini',
            'is_demo' => false, 'passwordless_review' => false, 'email_verified_at' => now(),
        ]);
    }

    private function pdf(int $bytes = 512): string
    {
        $tail = "\n%%EOF\n";

        return str_pad("%PDF-1.4\n%contenido de prueba\n", $bytes - strlen($tail), 'X').$tail;
    }

    private function reject(UploadedFile $file): void
    {
        try {
            $this->files->store($this->owner, $file);
            $this->fail('Se aceptó una carga no permitida.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('file', $exception->errors());
        }
    }

    public function test_private_encrypted_storage_and_authenticated_download_across_multiple_blocks(): void
    {
        $contents = $this->pdf(600_001);
        $this->files->store($this->owner, UploadedFile::fake()->createWithContent('Informe único.pdf', $contents));
        $summary = $this->files->summary($this->owner);
        $id = $summary['files'][0]['id'];
        $this->assertTrue(Str::isUuid($id));
        $this->assertSame([
            'used' => 600_001, 'limit' => 5_000_000_000,
            'files' => [['id' => $id, 'name' => 'Informe único.pdf', 'size' => 600_001]],
        ], $summary);
        $this->assertSame([], Storage::disk('public')->allFiles());
        $paths = Storage::disk('local')->allFiles();
        $this->assertCount(1, $paths);
        $this->assertStringNotContainsString('Informe', $paths[0]);
        $this->assertStringNotContainsString('contenido de prueba', Storage::disk('local')->get($paths[0]));
        $this->assertStringNotContainsString('Informe', DB::table('klini_plan_files')->value('encrypted_name'));

        $response = $this->files->download($this->owner, $id);
        $this->assertSame('600001', $response->headers->get('Content-Length'));
        $this->assertSame('nosniff', $response->headers->get('X-Content-Type-Options'));
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $this->assertStringStartsWith('attachment;', $response->headers->get('Content-Disposition'));
        ob_start();
        try {
            $response->sendContent();
            $this->assertSame($contents, ob_get_contents());
        } finally {
            ob_end_clean();
        }
        $this->files->delete($this->owner, $id);
        $this->assertSame([], Storage::disk('local')->allFiles());
        $this->assertSame(['used' => 0, 'limit' => 5_000_000_000, 'files' => []], $this->files->summary($this->owner));
    }

    public function test_other_owners_cannot_read_or_delete_files_and_paths_are_never_identifiers(): void
    {
        $other = $this->patient();
        $this->files->store($this->owner, UploadedFile::fake()->createWithContent('uno.pdf', $this->pdf()));
        $id = $this->files->summary($this->owner)['files'][0]['id'];
        $this->assertSame([], $this->files->summary($other)['files']);
        foreach (['download', 'delete'] as $method) {
            foreach ([[$other, $id], [$this->owner, '../'.$id]] as [$user, $input]) {
                try {
                    $this->files->{$method}($user, $input);
                    $this->fail('Se permitió operar sobre un archivo ajeno o una ruta.');
                } catch (HttpExceptionInterface $error) {
                    $this->assertSame(404, $error->getStatusCode());
                }
            }
        }
        $this->assertSame(512, $this->files->summary($this->owner)['used']);
        $this->assertCount(1, Storage::disk('local')->allFiles());
    }

    public function test_checks_actual_content_extension_and_size_and_accepts_jpeg_png_and_pdf(): void
    {
        $this->reject(UploadedFile::fake()->createWithContent('vacio.pdf', ''));
        $this->reject(UploadedFile::fake()->createWithContent('falso.pdf', '<html>QA</html>')->mimeType('application/pdf'));
        $this->reject(UploadedFile::fake()->createWithContent('cortado.pdf', "%PDF-1.4\nincompleto"));
        $this->reject(UploadedFile::fake()->createWithContent('foto.png', $this->pdf()));
        $this->reject(UploadedFile::fake()->createWithContent('otro.txt', $this->pdf()));
        $this->reject(UploadedFile::fake()->createWithContent('grande.pdf', $this->pdf(10_000_001))->size(1));
        $this->assertSame([], Storage::disk('local')->allFiles());
        $this->files->store($this->owner, UploadedFile::fake()->image('uno.png'));
        $this->files->store($this->owner, UploadedFile::fake()->image('dos.jpg'));
        $this->files->store($this->owner, UploadedFile::fake()->createWithContent('tres.PDF', $this->pdf(10_000_000)));
        $this->assertCount(3, $this->files->summary($this->owner)['files']);
    }

    public function test_five_decimal_gigabytes_are_enforced_per_owner_without_materializing_gigabytes(): void
    {
        $name = Crypt::encryptString('dato.pdf');
        for ($batch = 0; $batch < 5; $batch++) {
            $rows = [];
            for ($i = 0; $i < 100; $i++) {
                $rows[] = [
                    'id' => (string) Str::uuid(), 'user_id' => $this->owner->id,
                    'size' => ($batch === 0 && $i === 0) ? 9_999_488 : 10_000_000,
                    'encrypted_name' => $name, 'encrypted_key' => 'qa', 'created_at' => now(),
                ];
            }
            DB::table('klini_plan_files')->insert($rows);
        }
        $this->reject(UploadedFile::fake()->createWithContent('exceso.pdf', $this->pdf(513)));
        $this->assertSame([], Storage::disk('local')->allFiles());
        $this->files->store($this->owner, UploadedFile::fake()->createWithContent('justo.pdf', $this->pdf()));
        $this->assertSame(5_000_000_000, $this->files->summary($this->owner)['used']);
        $this->reject(UploadedFile::fake()->createWithContent('otro.pdf', $this->pdf()));
        $other = $this->patient();
        $this->files->store($other, UploadedFile::fake()->createWithContent('otro.pdf', $this->pdf()));
        $this->assertSame(512, $this->files->summary($other)['used']);
    }

    public function test_corrupted_last_block_is_rejected_before_a_download_response_exists(): void
    {
        $this->files->store($this->owner, UploadedFile::fake()->createWithContent('uno.pdf', $this->pdf(600_001)));
        $id = $this->files->summary($this->owner)['files'][0]['id'];
        $disk = Storage::disk('local');
        $path = $disk->allFiles()[0];
        $encrypted = $disk->get($path);
        $encrypted[-1] = chr(ord($encrypted[-1]) ^ 1);
        $disk->put($path, $encrypted);
        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('No se pudo verificar el archivo.');
        $this->files->download($this->owner, $id);
    }

    public function test_rollback_removes_an_uncommitted_upload_and_preserves_a_canceled_deletion(): void
    {
        DB::beginTransaction();
        try {
            $this->files->store($this->owner, UploadedFile::fake()->createWithContent('uno.pdf', $this->pdf()));
            $this->assertSame(512, $this->files->summary($this->owner)['used']);
        } finally {
            DB::rollBack();
        }
        $this->assertSame(0, $this->files->summary($this->owner)['used']);
        $this->assertSame([], Storage::disk('local')->allFiles());

        $this->files->store($this->owner, UploadedFile::fake()->createWithContent('dos.pdf', $this->pdf()));
        $original = $this->files->summary($this->owner);
        DB::beginTransaction();
        try {
            $this->files->delete($this->owner, $original['files'][0]['id']);
            $this->assertSame(0, $this->files->summary($this->owner)['used']);
        } finally {
            DB::rollBack();
        }
        $this->assertSame($original, $this->files->summary($this->owner));
        $this->assertCount(1, Storage::disk('local')->allFiles());
    }
}
