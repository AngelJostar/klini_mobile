<?php

// This harness reads backend source/vendor only; all generated files stay here.
$harness = __DIR__;
$backend = 'C:/laragon/www/dr-sam';
$workspace = realpath('C:/laragon/www/klini_mobile');
$resolved = realpath($harness);
if ($workspace === false || $resolved === false || ! str_starts_with(str_replace('\\', '/', $resolved).'/', str_replace('\\', '/', $workspace).'/tmp/')) {
    throw new RuntimeException('Refusing a harness outside the authorized workspace.');
}

// Do not inherit payment credentials from the caller and never print values.
$environment = array_merge(getenv(), $_ENV, $_SERVER);
foreach (array_keys($environment) as $name) {
    if (preg_match('/^(STRIPE_|WALLET_|APPLE_PAY_|EXPO_PUBLIC_.*(?:STRIPE|PAYMENT|WALLET))/', (string) $name)) {
        putenv($name);
        unset($_ENV[$name], $_SERVER[$name]);
    }
}
unset($environment);

$values = [
    'APP_ENV' => 'testing',
    'APP_KEY' => 'base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
    'APP_BASE_PATH' => $backend,
    'APP_URL' => 'http://localhost',
    'DB_CONNECTION' => 'sqlite',
    'DB_DATABASE' => ':memory:',
    'DB_URL' => '',
    'CACHE_STORE' => 'array',
    'SESSION_DRIVER' => 'array',
    'QUEUE_CONNECTION' => 'sync',
    'MAIL_MAILER' => 'array',
    'LOG_CHANNEL' => 'null',
    'BCRYPT_ROUNDS' => '4',
    'DRSAM_REVIEW_PASSWORDLESS' => 'true',
    'WALLET_PAYMENTS_ENABLED' => 'false',
    'WALLET_PAYMENTS_LIVE_ENABLED' => 'false',
    'WALLET_SERVICE_REDEMPTION_ENABLED' => 'false',
    'WALLET_PAYMENTS_MODE' => 'test',
    'APP_CONFIG_CACHE' => $harness.'/runtime/config.php',
    'APP_ROUTES_CACHE' => $harness.'/runtime/routes.php',
    'APP_EVENTS_CACHE' => $harness.'/runtime/events.php',
    'APP_PACKAGES_CACHE' => $harness.'/runtime/packages.php',
    'APP_SERVICES_CACHE' => $harness.'/runtime/services.php',
    'VIEW_COMPILED_PATH' => $harness.'/storage/framework/views',
];
foreach ($values as $name => $value) {
    putenv($name.'='.$value);
    $_ENV[$name] = $value;
    $_SERVER[$name] = $value;
}
foreach (['runtime', 'no-environment', 'storage/framework/views', 'storage/framework/cache', 'storage/framework/sessions', 'storage/logs'] as $directory) {
    if (! is_dir($harness.'/'.$directory) && ! mkdir($harness.'/'.$directory, 0777, true)) {
        throw new RuntimeException('Could not prepare workspace-only test storage.');
    }
}
// Refuse a stale configuration cache that could bypass the isolation callback.
if (is_file($values['APP_CONFIG_CACHE'])) {
    throw new RuntimeException('Refusing a cached application configuration.');
}
require $backend.'/vendor/autoload.php';
require __DIR__.'/TestCase.php';
