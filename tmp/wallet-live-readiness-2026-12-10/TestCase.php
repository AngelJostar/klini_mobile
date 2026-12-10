<?php

namespace Tests;

use Illuminate\Foundation\Bootstrap\LoadConfiguration;
use Illuminate\Support\Facades\Http;

abstract class TestCase extends \Illuminate\Foundation\Testing\TestCase
{
    public function createApplication()
    {
        $harness = __DIR__;
        $app = require 'C:/laragon/www/dr-sam/bootstrap/app.php';
        $app->addAbsoluteCachePathPrefix('C:');
        $app->useEnvironmentPath($harness.'/no-environment');
        $app->loadEnvironmentFrom('harness-no-env');
        $app->useStoragePath($harness.'/storage');
        $app->afterBootstrapping(LoadConfiguration::class, function ($application) use ($harness): void {
            $config = $application->make('config');
            if ($application->environmentPath() !== $harness.'/no-environment'
                || $config->get('database.default') !== 'sqlite'
                || $config->get('database.connections.sqlite.database') !== ':memory:'
                || $config->get('database.connections.sqlite.url')) {
                throw new \RuntimeException('Refusing a non-isolated environment or database.');
            }
            // No accidental named MySQL/PostgreSQL/Redis connection is available.
            $sqlite = $config->get('database.connections.sqlite');
            $config->set('database.connections', ['sqlite' => $sqlite]);
            $config->set('database.redis', []);
            $config->set('filesystems.disks.local.root', $harness.'/storage/app/private');
            $config->set('filesystems.disks.public.root', $harness.'/storage/app/public');
        });
        $app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();
        if (! $app->environment('testing') || $app->storagePath() !== $harness.'/storage') {
            throw new \RuntimeException('Refusing application outside the isolated harness.');
        }
        Http::preventStrayRequests();

        return $app;
    }
}
