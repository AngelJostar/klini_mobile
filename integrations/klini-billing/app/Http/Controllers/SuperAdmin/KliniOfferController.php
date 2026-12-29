<?php

declare(strict_types=1);

namespace App\Http\Controllers\SuperAdmin;

use App\Models\PlatformModule;
use App\Services\KliniBilling\PlanAssistant;
use App\Services\KliniBilling\PlanCheckout;
use App\Services\KliniBilling\PlanFiles;
use App\Services\Platform\PlatformAuditService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

final class KliniOfferController
{
    public function show(PlanCheckout $billing, PlanAssistant $assistant, PlanFiles $files): Response
    {
        $cfg = config('klini-billing');

        return response()->view('klini-billing::admin', [
            'live' => $cfg['live'] === true, 'ready' => $billing->ready(),
            'published' => $billing->published(),
            'checks' => [
                'Configuración de cobro' => $billing->configured(),
                'Configuración de OpenAI' => $assistant->configured(),
                'Disco privado' => $files->ready(),
                'Entrega verificada por el operador' => $cfg['fulfillment_ready'] === true,
                'Altas permitidas por el servidor' => $cfg['enabled'] === true,
            ],
        ])->header('Cache-Control', 'private, no-store');
    }

    public function update(Request $request, PlanCheckout $billing, PlatformAuditService $audit): Response
    {
        $request->validate(['enabled' => 'required|boolean']);
        $enabled = $request->boolean('enabled');
        if ($enabled) {
            try {
                // Read-only checks. Publishing never creates a Checkout session or a charge.
                $billing->validateOffer();
            } catch (\RuntimeException) {
                return redirect()->route('klini.billing.admin')->with('offer_error',
                    'No se pudo verificar el servicio, el precio, la cuenta o la recepción de eventos de Stripe. No se cambiaron las altas.');
            }
        }

        DB::transaction(function () use ($enabled, $request, $audit) {
            PlatformModule::firstOrCreate(['key' => 'patient'], [
                'label' => 'Portal del paciente', 'target' => 'patient.dashboard',
                'enabled' => true, 'roles' => ['patient', 'superadmin', 'admin'], 'settings' => [],
            ]);
            $module = PlatformModule::where('key', 'patient')->lockForUpdate()->firstOrFail();
            $settings = $module->settings ?? [];
            $settings['klini_web_offer'] = [
                'enabled' => $enabled, 'account' => config('klini-billing.account'),
                'price' => config('klini-billing.price'), 'live' => config('klini-billing.live'),
            ];
            $module->update(['settings' => $settings]);
            $audit->record($request, 'superadmin.klini.billing.updated', $module, 'superadmin', [
                'enabled' => $enabled, 'live' => config('klini-billing.live'),
            ]);
        });
        return redirect()->route('klini.billing.admin')->with('offer_success',
            $enabled ? 'Se habilitaron las nuevas suscripciones.' : 'Se pausaron las nuevas suscripciones.');
    }
}
