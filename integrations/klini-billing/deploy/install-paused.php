<?php

declare(strict_types=1);

// One-time installer for the private, preflighted Klini VPS package only.
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
ini_set('display_errors', '0');
ini_set('log_errors', '0');
umask(0077);
$site = '/home/klini/htdocs/klini.us';
$root = dirname(__DIR__);
$host = $site.'/app/Providers/AppServiceProvider.php';
$old = __DIR__.'/original-provider.php';
$stage = __DIR__.'/staged-provider.php';
$expected = '6c91964ad634589e6340f59052853ac64cca9971e81709a079b40e12d7858aff';
$mode = $argv[1] ?? '';
$step = 'paths';
function ensureKlini(bool $valid): void
{
    if (!$valid) {
        throw new RuntimeException();
    }
}
function saveNewKlini(string $path, string $data): void
{
    $out = fopen($path, 'xb');
    ensureKlini($out && fwrite($out, $data) === strlen($data) && fclose($out));
}
try {
    ensureKlini(in_array($mode, ['--prepare', '--publish'], true)
        && $root === '/home/klini/klini-billing-vps-1.0.1/klini-billing-1.0.1'
        && realpath($host) === $host && fileowner($host) === fileowner(__DIR__)
        && is_writable(dirname($host))
        && hash_file('sha256', $host) === $expected && chdir($site));
    $step = 'package';
    $lines = [];
    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS)) as $item) {
        $path = $item->getPathname();
        if (dirname($path) === __DIR__ && $item->getFilename() !== 'check.php') {
            continue;
        }
        ensureKlini($item->isFile() && $item->getRealPath() === $path);
        $lines[] = hash_file('sha256', $path).'  '.substr($path, strlen($root)+1);
    }
    sort($lines, SORT_STRING);
    ensureKlini(count($lines) === 495 && hash('sha256', implode("\n", $lines)) === '69754d0f25f3debc94adece151d7e9f8292e3864ab038c04313f37b541286c43');
    $step = 'provider';
    $src = file_get_contents($host);
    $body = <<<'BODY'
        $billing = '/home/klini/klini-billing-vps-1.0.1/klini-billing-1.0.1';
        require_once $billing.'/vendor/autoload.php';
        // Only the cache built before installation needs the paused defaults.
        if ($this->app->configurationIsCached() && !$this->app['config']->has('klini-billing')) {
            $this->app['config']->set('klini-billing', [
                'enabled' => false, 'live' => false, 'fulfillment_ready' => false,
            ] + require ($billing.'/config/klini-billing.php'));
        }
        $this->app->register(\App\Providers\KliniBillingServiceProvider::class);
BODY;
    $patched = str_replace("        //\r\n", str_replace("\n", "\r\n", $body)."\r\n", $src, $count);
    ensureKlini($count === 1 && token_get_all($patched, TOKEN_PARSE) !== []);
    require $site.'/vendor/autoload.php';
    if ($mode === '--publish') {
        ensureKlini(realpath($stage) === $stage && file_get_contents($stage) === $patched
            && hash_file('sha256', $old) === $expected);
        require $stage;
    }
    $step = 'bootstrap';
    $app = require $site.'/bootstrap/app.php';
    $kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
    $kernel->bootstrap();
    ensureKlini($app->isProduction() && !config('app.debug') && !config('drsam.review_passwordless')
        && rtrim(config('app.url'), '/') === 'https://klini.us' && $app->configurationIsCached()
        && !$app->routesAreCached() && $app->getProvider(App\Providers\AppServiceProvider::class) !== null);
    $step = 'routes';
    $names = ['plan','checkout','portal','workspace','ask','upload','download','delete','admin','publish','current','webhook'];
    $actions = ['show','checkout','portal','workspace','ask','upload','download','delete','show','update','current','webhook'];
    $methods = ['GET','POST','POST','GET','POST','POST','GET','DELETE','GET','PUT','GET','POST'];
    $p = 'patient/suscripcion';
    $f = $p.'/espacio/archivos';
    $a = 'superadmin/aplicacion-movil/suscripciones/ia-integrada';
    $uris = [$p,$p.'/checkout',$p.'/portal',$p.'/espacio',$p.'/espacio/consulta',$f,$f.'/{id}',$f.'/{id}',$a,$a,'api/mobile/v1/subscription','api/integrations/stripe/subscriptions'];
    $routes = $app['router']->getRoutes();
    $routes->refreshNameLookups();
    ensureKlini($routes->getByName('patient.dashboard') && $routes->getByName('superadmin.mobile-app')
        && !array_diff(['role','permission','mobile.role'], array_keys($app['router']->getMiddleware()))
        && (bool) $app->make(Illuminate\Cache\RateLimiter::class)->limiter('mobile-api'));
    foreach ($names as $i => $name) {
        $r = $routes->getByName('klini.billing.'.$name);
        $byUri = $routes->getRoutesByMethod()[$methods[$i]][$uris[$i]] ?? null;
        if ($mode === '--prepare') {
            ensureKlini(!$r && !$byUri);
            continue;
        }
        $controller = in_array($i, [8,9], true) ? App\Http\Controllers\SuperAdmin\KliniOfferController::class
            : App\Http\Controllers\Patient\KliniBillingController::class;
        ensureKlini($r && $r === $byUri && ltrim($r->getActionName(), '\\') === $controller.'@'.$actions[$i]
            && method_exists($controller, $actions[$i]));
    }
    $step = 'schema';
    $tables = ['klini_subscriptions', 'klini_billing_events', 'klini_plan_files'];
    foreach (array_merge(['users','platform_modules','audit_logs','migrations'], $tables) as $table) {
        ensureKlini(Illuminate\Support\Facades\Schema::hasTable($table) === !in_array($table, $tables, true));
    }
    if ($mode === '--prepare') {
        $step = 'staging';
        ensureKlini(!config()->has('klini-billing') && !class_exists(Stripe\StripeClient::class));
        saveNewKlini($old, $src);
        saveNewKlini($stage, $patched);
        echo "prepared\n";
        exit;
    }
    $step = 'paused';
    foreach (['enabled','live','fulfillment_ready'] as $flag) {
        ensureKlini(config('klini-billing.'.$flag) === false);
    }
    ensureKlini(!$app->make(App\Services\KliniBilling\PlanCheckout::class)->canSell()
        && $app->make(App\Services\KliniBilling\PlanFiles::class)->ready());
    $step = 'migrations';
    ensureKlini($kernel->call('migrate', ['--path'=>[$root.'/database/migrations'], '--realpath'=>true,
        '--force'=>true, '--no-interaction'=>true]) === 0);
    foreach ($tables as $table) {
        ensureKlini(Illuminate\Support\Facades\Schema::hasTable($table));
    }
    $step = 'publish';
    ensureKlini(hash_file('sha256', $host) === $expected && file_get_contents($stage) === $patched
        && !$app->routesAreCached() && rename($stage, $host));
    echo "published_paused\n";
} catch (Throwable $e) {
    echo 'stopped_at_'.$step.' '.get_class($e)."\n";
    exit(1);
}
