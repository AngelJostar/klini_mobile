<?php

declare(strict_types=1);

use Composer\Autoload\ClassLoader;

// Fail closed if PHPUnit was launched without the isolated PHP settings.
foreach (['curl_exec', 'curl_multi_exec', 'stream_socket_client', 'fsockopen', 'pfsockopen', 'socket_connect'] as $function) {
    if (function_exists($function)) {
        throw new RuntimeException('Use qa/run.ps1 to run the billing tests offline.');
    }
}
// Guzzle still needs a handler for Http::fake(), but PHP cannot open remote URLs.
foreach (array_intersect(['http', 'https', 'ftp', 'ftps'], stream_get_wrappers()) as $wrapper) {
    if (! stream_wrapper_unregister($wrapper)) {
        throw new RuntimeException('Unable to disable network streams.');
    }
}

// Keep OS and PHP runtime data only. No database, provider or app configuration
// from the parent process should survive into Laravel's environment repository.
$keep = ['SYSTEMROOT', 'WINDIR', 'PATH', 'COMSPEC', 'PATHEXT', 'TEMP', 'TMP', 'PROCESSOR_ARCHITECTURE'];
foreach (array_keys(getenv() + $_ENV) as $name) {
    if (! in_array(strtoupper((string) $name), $keep, true)) {
        putenv($name);
        unset($_ENV[$name], $_SERVER[$name]);
    }
}

define('KLINI_QA_BACKEND', 'C:/laragon/www/dr-sam');
define('KLINI_QA_PACKAGE', dirname(__DIR__));
define('KLINI_QA_RUNTIME', __DIR__.'/runtime/'.bin2hex(random_bytes(8)));
foreach (['empty', 'storage/framework/views', 'storage/framework/cache', 'storage/framework/sessions', 'storage/logs'] as $path) {
    if (! mkdir(KLINI_QA_RUNTIME.'/'.$path, 0700, true)) {
        throw new RuntimeException('Unable to prepare isolated test storage.');
    }
}

$settings = [
    'APP_ENV' => 'testing',
    'APP_BASE_PATH' => KLINI_QA_BACKEND,
    'APP_KEY' => 'base64:'.base64_encode(random_bytes(32)),
    'APP_URL' => 'https://klini.us',
    'DB_CONNECTION' => 'sqlite',
    'DB_DATABASE' => ':memory:',
    'DB_URL' => '',
    'CACHE_STORE' => 'array',
    'SESSION_DRIVER' => 'array',
    'QUEUE_CONNECTION' => 'sync',
    'MAIL_MAILER' => 'array',
    'LOG_CHANNEL' => 'null',
    'BCRYPT_ROUNDS' => '4',
    'WALLET_PAYMENTS_ENABLED' => 'false',
    'WALLET_PAYMENTS_LIVE_ENABLED' => 'false',
    'WALLET_SERVICE_REDEMPTION_ENABLED' => 'false',
    'WALLET_PAYMENTS_MODE' => 'test',
    'VIEW_COMPILED_PATH' => KLINI_QA_RUNTIME.'/storage/framework/views',
];
foreach (['config', 'routes', 'events', 'packages', 'services'] as $cache) {
    $settings['APP_'.strtoupper($cache).'_CACHE'] = KLINI_QA_RUNTIME.'/'.$cache.'.php';
}
foreach ($settings as $name => $value) {
    putenv($name.'='.$value);
    $_ENV[$name] = $_SERVER[$name] = $value;
}

require KLINI_QA_BACKEND.'/vendor/autoload.php';
if (is_file(KLINI_QA_PACKAGE.'/vendor/autoload.php')) {
    require KLINI_QA_PACKAGE.'/vendor/autoload.php';
}

// The integration wins even if the backend uses an optimized Composer classmap.
$billing = new ClassLoader();
$billing->addPsr4('App\\', KLINI_QA_PACKAGE.'/app');
$billing->register(true);
require __DIR__.'/TestCase.php';
