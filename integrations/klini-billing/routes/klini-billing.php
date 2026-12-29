<?php

use App\Http\Controllers\Patient\KliniBillingController;
use App\Http\Controllers\SuperAdmin\KliniOfferController;
use Illuminate\Support\Facades\Route;

// The provider registers web and webhook routes separately so only browser forms use CSRF.
Route::middleware(['web', 'auth', 'role:patient'])->prefix('patient/suscripcion')
    ->name('klini.billing.')->controller(KliniBillingController::class)->group(function () {
        Route::get('/', 'show')->name('plan');
        Route::post('/checkout', 'checkout')->middleware('throttle:6,1')->name('checkout');
        Route::post('/portal', 'portal')->middleware('throttle:10,1')->name('portal');
        Route::get('/espacio', 'workspace')->name('workspace');
        Route::post('/espacio/consulta', 'ask')->middleware('throttle:5,1,klini-ask')->name('ask');
        Route::post('/espacio/archivos', 'upload')->middleware('throttle:12,1,klini-upload')->name('upload');
        Route::get('/espacio/archivos/{id}', 'download')->whereUuid('id')->name('download');
        Route::delete('/espacio/archivos/{id}', 'delete')->whereUuid('id')->name('delete');
    });

Route::middleware(['web', 'auth', 'role:superadmin', 'permission:superadmin.settings.update'])
    ->prefix('superadmin/aplicacion-movil/suscripciones/ia-integrada')->group(function () {
        Route::get('/', [KliniOfferController::class, 'show'])->name('klini.billing.admin');
        Route::put('/', [KliniOfferController::class, 'update'])
            ->middleware('throttle:6,1,klini-offer')->name('klini.billing.publish');
    });

Route::middleware(['api', 'throttle:mobile-api', 'auth:sanctum', 'mobile.role:patient'])
    ->get('/api/mobile/v1/subscription', [KliniBillingController::class, 'current'])
    ->name('klini.billing.current');

Route::middleware('api')->post('/api/integrations/stripe/subscriptions', [KliniBillingController::class, 'webhook'])
    ->name('klini.billing.webhook');
