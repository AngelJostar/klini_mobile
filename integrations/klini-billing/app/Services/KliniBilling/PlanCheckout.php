<?php

namespace App\Services\KliniBilling;

use App\Models\KliniSubscription;
use App\Models\PlatformModule;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

final class PlanCheckout
{
    public const PATH = '/patient/suscripcion';
    public const AMOUNT = 19900;

    public function __construct(
        private StripeGateway $stripe,
        private PlanAssistant $assistant,
        private PlanFiles $files,
    ) {}

    public function configured(): bool
    {
        $cfg = config('klini-billing');
        if (! is_array($cfg) || ! is_bool($cfg['live'] ?? null)) {
            return false;
        }
        $live = $cfg['live'] === true;
        $url = rtrim((string) config('app.url'), '/');
        return $live === app()->isProduction()
            && (! $live || (! config('app.debug') && ! config('drsam.review_passwordless')
                && $url === 'https://klini.us'))
            && filter_var($url, FILTER_VALIDATE_URL)
            && preg_match('/^(?:rk|sk)_'.($live ? 'live' : 'test').'_[a-zA-Z0-9_]+$/D', (string) $cfg['secret'])
            && preg_match('/^acct_[a-zA-Z0-9]+$/D', (string) $cfg['account'])
            && preg_match('/^bpc_[a-zA-Z0-9]+$/D', (string) $cfg['portal']);
    }

    public function canSell(): bool
    {
        return $this->ready() && $this->published();
    }

    public function published(): bool
    {
        $settings = PlatformModule::where('key', 'patient')->value('settings');
        $offer = $settings['klini_web_offer'] ?? [];
        return ($offer['enabled'] ?? false) === true
            && ($offer['account'] ?? null) === config('klini-billing.account')
            && ($offer['price'] ?? null) === config('klini-billing.price')
            && ($offer['live'] ?? null) === config('klini-billing.live');
    }

    public function ready(): bool
    {
        $cfg = config('klini-billing');
        return $this->configured() && $cfg['enabled'] === true && $cfg['fulfillment_ready'] === true
            && $this->assistant->configured() && $this->files->ready()
            && in_array($cfg['tax_mode'], ['stripe', 'external'], true)
            && preg_match('/^txcd_[0-9]{8}$/D', (string) $cfg['tax_code'])
            && preg_match('/^price_[a-zA-Z0-9]+$/D', (string) $cfg['price'])
            && preg_match('/^prod_[a-zA-Z0-9]+$/D', (string) $cfg['product'])
            && preg_match('/^we_[a-zA-Z0-9]+$/D', (string) $cfg['webhook'])
            && preg_match('/^whsec_[a-zA-Z0-9]{16,}$/D', (string) $cfg['webhook_secret']);
    }

    private function checkAccount(): void
    {
        $account = $this->stripe->account();
        if (($account['id'] ?? null) !== config('klini-billing.account')) {
            throw new RuntimeException('Cuenta de cobro no válida.');
        }
        if (empty($account['charges_enabled']) || empty($account['payouts_enabled'])) {
            throw new RuntimeException('Cuenta de cobro no disponible.');
        }
    }

    public function validateOffer(): void
    {
        if (! $this->ready()) {
            throw new RuntimeException('La venta de este plan no está habilitada.');
        }
        $this->checkAccount();
        $cfg = config('klini-billing');
        $price = $this->stripe->price($cfg['price']);
        $portal = $this->stripe->portalConfig($cfg['portal']);
        $webhook = $this->stripe->webhook($cfg['webhook']);
        $url = rtrim(config('app.url'), '/').'/api/integrations/stripe/subscriptions';
        if (($webhook['status'] ?? null) !== 'enabled' || ($webhook['url'] ?? null) !== $url
            || ($webhook['livemode'] ?? null) !== $cfg['live']
            || ($webhook['api_version'] ?? null) !== StripeGateway::VERSION
            || (($webhook['enabled_events'] ?? []) !== ['*']
                && array_diff(SubscriptionEvents::requiredEvents(), $webhook['enabled_events'] ?? []))) {
            throw new RuntimeException('La recepción de eventos no está lista.');
        }
        if (($price['id'] ?? null) !== $cfg['price']
            || ($price['product']['id'] ?? null) !== $cfg['product'] || empty($price['product']['active'])
            || ($price['livemode'] ?? null) !== $cfg['live'] || empty($price['active'])
            || ($price['currency'] ?? null) !== 'mxn' || ($price['unit_amount'] ?? null) !== self::AMOUNT
            || ($price['recurring']['interval'] ?? null) !== 'month'
            || ($price['recurring']['interval_count'] ?? null) !== 1
            || ($price['recurring']['usage_type'] ?? null) !== 'licensed'
            || ($price['tax_behavior'] ?? null) !== 'inclusive'
            || ($price['product']['tax_code'] ?? null) !== $cfg['tax_code']
            || ($price['product']['metadata']['clave_prod_serv'] ?? null) !== $cfg['clave_prod_serv']
            || ($cfg['tax_mode'] === 'stripe' && ! $this->stripe->hasMexicanTaxRegistration())
            || ($portal['id'] ?? null) !== $cfg['portal'] || empty($portal['active'])
            || ($portal['livemode'] ?? null) !== $cfg['live']
            || empty($portal['features']['subscription_cancel']['enabled'])
            || ($portal['features']['subscription_cancel']['mode'] ?? null) !== 'at_period_end'
            || ! empty($portal['features']['subscription_update']['enabled'])) {
            throw new RuntimeException('El plan o su configuración de cancelación no coinciden.');
        }
    }

    public function begin(User $user): string
    {
        $this->validateOffer();
        // Lock the owner, including when there is no subscription row yet. Commit
        // the exact request before contacting Stripe, so concurrent retries agree.
        $record = DB::transaction(function () use ($user) {
            if (! $this->published()) {
                throw new RuntimeException('Las altas de este plan están pausadas.');
            }
            User::whereKey($user->id)->lockForUpdate()->firstOrFail();
            $existing = KliniSubscription::forUser($user);
            if ($existing && ! in_array($existing->state, ['expired', 'canceled'], true)) {
                if ($existing->state !== 'pending' || $existing->price !== config('klini-billing.price')
                    || $existing->product !== config('klini-billing.product')
                    || ($existing->checkout_params['automatic_tax']['enabled'] ?? null) !== (config('klini-billing.tax_mode') === 'stripe')
                    || $existing->checkout_params === null || $existing->subscription_id !== null) {
                    throw new RuntimeException('Ya hay una suscripción en curso.');
                }
                return $existing;
            }

            $id = (string) Str::uuid();
            $return = rtrim(config('app.url'), '/').self::PATH;
            $params = [
                'mode' => 'subscription',
                'currency' => 'mxn',
                'integration_identifier' => 'klini_web_'.implode('', array_map(fn () => chr(random_int(97, 122)), range(1, 8))),
                'client_reference_id' => $id,
                'line_items' => [['price' => config('klini-billing.price'), 'quantity' => 1]],
                'automatic_tax' => ['enabled' => config('klini-billing.tax_mode') === 'stripe'],
                'adaptive_pricing' => ['enabled' => false],
                'subscription_data' => ['billing_mode' => ['type' => 'flexible']],
                'locale' => 'es-419',
                'success_url' => $return.'?retorno=1',
                'cancel_url' => $return,
            ];
            // Keep checkout URLs and customer payment details out of the database.
            $existing?->forceFill(['current_slot' => null])->save();
            $new = new KliniSubscription();
            $new->forceFill([
                'id' => $id, 'user_id' => $user->id, 'state' => 'pending',
                'account' => config('klini-billing.account'), 'live' => config('klini-billing.live'),
                'price' => config('klini-billing.price'), 'product' => config('klini-billing.product'),
                'accepted_at' => now(), 'checkout_params' => $params,
            ])->save();
            return $new;
        });

        if (! $record->session_id && $record->created_at->lt(now()->subHours(23))) {
            throw new RuntimeException('La operación anterior requiere conciliación.');
        }
        $session = $record->session_id
            ? $this->stripe->session($record->session_id)
            : $this->stripe->checkout($record->checkout_params, 'klini-sub-'.$record->id);

        if (($session['mode'] ?? null) !== 'subscription' || ($session['livemode'] ?? null) !== $record->live
            || ($session['currency'] ?? null) !== 'mxn' || ($session['amount_total'] ?? null) !== self::AMOUNT
            || ($session['client_reference_id'] ?? null) !== $record->id
            || ! preg_match('/^cs_'.($record->live ? 'live' : 'test').'_[A-Za-z0-9]+$/D', $session['id'] ?? '')
            || ($record->session_id && $record->session_id !== $session['id'])) {
            throw new RuntimeException('La sesión no corresponde a la compra.');
        }
        DB::transaction(function () use ($record, $session) {
            $locked = KliniSubscription::whereKey($record->id)->lockForUpdate()->firstOrFail();
            if ($locked->state !== 'pending' || ($locked->session_id && $locked->session_id !== $session['id'])) {
                throw new RuntimeException('La sesión cambió.');
            }
            $locked->session_id = $session['id'];
            if ($session['status'] === 'expired') {
                $locked->state = 'expired';
            }
            $locked->save();
        });
        if (($session['status'] ?? null) !== 'open') {
            throw new RuntimeException('La sesión ya no está abierta.');
        }
        return self::hostedUrl($session['url'] ?? '', 'checkout.stripe.com');
    }

    public function manage(KliniSubscription $record): string
    {
        // Existing customers must still be able to cancel when new sales are paused.
        if (! $this->configured() || ! $record->customer_id) {
            throw new RuntimeException('No se encontró una cuenta de facturación.');
        }
        if (($this->stripe->account()['id'] ?? null) !== $record->account) {
            throw new RuntimeException('Cuenta de facturación no válida.');
        }
        $portal = $this->stripe->portal([
            'customer' => $record->customer_id,
            'configuration' => config('klini-billing.portal'),
            'return_url' => rtrim(config('app.url'), '/').self::PATH,
        ]);
        return self::hostedUrl($portal['url'] ?? '', 'billing.stripe.com');
    }

    private static function hostedUrl(string $url, string $host): string
    {
        if (! str_starts_with($url, 'https://'.$host.'/') || ! filter_var($url, FILTER_VALIDATE_URL)) {
            throw new RuntimeException('Destino de pago no válido.');
        }
        return $url;
    }
}
