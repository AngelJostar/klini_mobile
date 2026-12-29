<?php

declare(strict_types=1);

namespace Tests;

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Bootstrap\LoadConfiguration;
use Illuminate\Support\Facades\Http;
use RuntimeException;

abstract class TestCase extends \Illuminate\Foundation\Testing\TestCase
{
    public function createApplication(): Application
    {
        $this->traitsUsedByTest = array_flip(class_uses_recursive(static::class));
        $app = require KLINI_QA_BACKEND.'/bootstrap/app.php';
        $app->addAbsoluteCachePathPrefix('C:');
        $app->useEnvironmentPath(KLINI_QA_RUNTIME.'/empty');
        $app->loadEnvironmentFrom('no-environment');
        $app->useStoragePath(KLINI_QA_RUNTIME.'/storage');
        if (is_file($app->getCachedConfigPath()) || is_file($app->getCachedRoutesPath())) {
            throw new RuntimeException('Cached configuration or routes are not allowed in the billing tests.');
        }
        $app->afterBootstrapping(LoadConfiguration::class, static function (Application $application): void {
            $config = $application->make('config');
            $sqlite = $config->get('database.connections.sqlite');
            if (! $application->environment('testing')
                || $application->environmentPath() !== KLINI_QA_RUNTIME.'/empty'
                || $application->storagePath() !== KLINI_QA_RUNTIME.'/storage'
                || $config->get('database.default') !== 'sqlite'
                || $sqlite['driver'] !== 'sqlite'
                || $sqlite['database'] !== ':memory:'
                || ! empty($sqlite['url'])) {
                throw new RuntimeException('Refusing to use a non-isolated environment or database.');
            }
            $config->set('database.connections', ['sqlite' => $sqlite]);
            $config->set('database.redis', []);
            $config->set('filesystems.disks.local.root', $application->storagePath('app/private'));
            $config->set('filesystems.disks.public.root', $application->storagePath('app/public'));
        });
        $app->make(Kernel::class)->bootstrap();
        Http::preventStrayRequests();
        $app->register(\App\Providers\KliniBillingServiceProvider::class);
        $routes = $app->make('router')->getRoutes();
        $routes->refreshNameLookups();
        $routes->refreshActionLookups();

        return $app;
    }
}
