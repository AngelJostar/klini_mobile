<?php

namespace App\Providers;

use Illuminate\Support\Facades\View;
use Illuminate\Support\ServiceProvider;

final class KliniBillingServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(dirname(__DIR__, 2).'/config/klini-billing.php', 'klini-billing');
    }

    public function boot(): void
    {
        $root = dirname(__DIR__, 2);
        $this->loadMigrationsFrom($root.'/database/migrations');

        // A cache built before this package was installed skips mergeConfigFrom.
        // Keep migrations available but do not advertise or mount incomplete routes.
        if (! is_array($this->app['config']->get('klini-billing'))) {
            return;
        }

        $this->loadRoutesFrom($root.'/routes/klini-billing.php');
        $this->loadViewsFrom($root.'/resources/views/klini-billing', 'klini-billing');
        View::composer('superadmin.mobile-app', static function ($view) {
            $areas = $view->getData()['areas'] ?? [];
            $areas[] = [
                'section' => 'subscriptions', 'title' => 'IA Integrada · Venta web',
                'description' => 'Suscripción de $199 MXN al mes con IVA incluido, IA y 5 GB.',
                'status' => 'Gestión', 'route' => 'klini.billing.admin',
            ];
            $view->with('areas', $areas);
        });
    }
}
