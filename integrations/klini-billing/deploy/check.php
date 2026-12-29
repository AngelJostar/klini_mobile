<?php

declare(strict_types=1);

// Site-local readiness check. No changes to the project, schema, settings, or external services.
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
ini_set('display_errors', '0');
ini_set('log_errors', '0');
umask(0077);
$site = '/home/klini/htdocs/klini.us';
$module = dirname(__DIR__);
if (realpath($site) !== $site || !str_starts_with($module, '/home/klini/')
    || str_starts_with($module, $site.'/public/') || !is_file($site.'/artisan')) {
    exit(1);
}
if (count($argv) > 2 || !in_array($argv[1] ?? '', ['', '--after'], true)) {
    exit(1);
}
$after = ($argv[1] ?? '') === '--after';
$report = @fopen(__DIR__.($after ? '/installed.json' : '/readiness.json'), 'xb');
if (!$report) {
    fwrite(STDERR, "No se creó un informe nuevo. Revisa si ya existe o faltan permisos.\n");
    exit(1);
}
$checks = [];
$step = 'runtime';
try {
    $checks['php'] = PHP_MAJOR_VERSION.'.'.PHP_MINOR_VERSION;
    $checks['extensions'] = PHP_INT_SIZE >= 8 && extension_loaded('openssl')
        && extension_loaded('fileinfo') && extension_loaded('curl') && extension_loaded('mbstring');
    $checks['site_layout'] = is_file($site.'/app/Http/Controllers/SuperAdmin/MobileAppController.php')
        && is_file($site.'/resources/views/superadmin/mobile-app.blade.php');
    $checks['provider_version'] = hash_file('sha256', $site.'/app/Providers/AppServiceProvider.php');
    $checks['config_cached'] = is_file($site.'/bootstrap/cache/config.php');
    $step = 'laravel';
    chdir($site);
    require $site.'/vendor/autoload.php';
    $app = require $site.'/bootstrap/app.php';
    $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
    $checks['laravel'] = $app->version();
    $checks['production'] = $app->isProduction();
    $checks['debug_off'] = !config('app.debug');
    $checks['verified_url'] = rtrim((string)config('app.url'), '/') === 'https://klini.us';
    $checks['routes_cached'] = $app->routesAreCached();
    $checks['panel'] = Illuminate\Support\Facades\Route::has('superadmin.mobile-app');
    $checks['patient'] = Illuminate\Support\Facades\Route::has('patient.dashboard');
    $checks['registered'] = Illuminate\Support\Facades\Route::has('klini.billing.plan');
    $checks['admin_route'] = Illuminate\Support\Facades\Route::has('klini.billing.admin');
    $checks['webhook_route'] = Illuminate\Support\Facades\Route::has('klini.billing.webhook');
    $checks['mobile_route'] = Illuminate\Support\Facades\Route::has('klini.billing.current');
    $checks['module_config_loaded'] = is_array(config('klini-billing'));
    $checks['module_provider_loaded'] = (bool) $app->getProvider(App\Providers\KliniBillingServiceProvider::class);
    $checks['review_access_disabled'] = !config('drsam.review_passwordless');
    $checks['middleware'] = !array_diff(['role', 'permission', 'mobile.role'], array_keys($app['router']->getMiddleware()));
    $checks['host_stripe_sdk'] = class_exists(Stripe\StripeClient::class);
    $step = 'dependencies';
    if (!$after) {
        require_once $module.'/vendor/autoload.php';
    }
    $checks['billing_sdk'] = class_exists(App\Services\KliniBilling\PlanCheckout::class)
        && class_exists(Stripe\StripeClient::class);
    if (!$checks['billing_sdk']) {
        throw new RuntimeException();
    }
    $checks['storage'] = (new App\Services\KliniBilling\PlanFiles())->ready();
    $checks['room_for_5gb'] = $checks['storage']
        && disk_free_space(Illuminate\Support\Facades\Storage::disk('local')->path('')) > 5_000_000_000;
    if ($checks['module_config_loaded']) {
        $checks['configured_for_site'] = $app->make(App\Services\KliniBilling\PlanCheckout::class)->configured();
        $checks['configured_assistant'] = $app->make(App\Services\KliniBilling\PlanAssistant::class)->configured();
        $checks['configured_webhook'] = str_starts_with((string)config('klini-billing.webhook_secret'), 'whsec_')
            && str_starts_with((string)config('klini-billing.webhook'), 'we_');
        $checks['new_sales_allowed_by_server'] = config('klini-billing.enabled') === true;
    }
    $step = 'configuration';
    // Only record availability. Never expose key material, identifiers or patient information.
    $env = Dotenv\Dotenv::createArrayBacked($site)->safeLoad();
    $checks['openai_key'] = str_starts_with($env['KLINI_PLAN_OPENAI_KEY'] ?? $env['OPENAI_API_KEY'] ?? '', 'sk-');
    $checks['openai_model'] = !empty($env['KLINI_PLAN_OPENAI_MODEL'] ?? $env['OPENAI_MODEL'] ?? '');
    $checks['billing_key_live'] = preg_match('/^[sr]k_live_/', $env['KLINI_BILLING_SECRET'] ?? '') === 1;
    $checks['existing_stripe_live'] = preg_match('/^[sr]k_live_/', $env['STRIPE_SECRET_KEY'] ?? '') === 1;
    $checks['webhook_key'] = str_starts_with($env['KLINI_BILLING_WEBHOOK_SECRET'] ?? '', 'whsec_');
    unset($env);
    $step = 'schema';
    foreach (['users', 'platform_modules', 'audit_logs', 'klini_subscriptions', 'klini_billing_events', 'klini_plan_files'] as $table) {
        $checks['table_'.$table] = Illuminate\Support\Facades\Schema::hasTable($table);
    }
    $step = 'complete';
} catch (Throwable $error) {
    $checks['error_type'] = $error::class;
}
$result = json_encode(['step'=>$step, 'checks'=>$checks], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
$written = fwrite($report, $result);
fclose($report);
exit($written === strlen($result) && $step === 'complete' ? 0 : 1);
