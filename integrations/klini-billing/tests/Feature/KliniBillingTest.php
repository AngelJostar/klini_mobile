<?php

namespace Tests\Feature;

use App\Models\KliniSubscription;
use App\Models\PlatformModule;
use App\Models\User;
use App\Providers\KliniBillingServiceProvider;
use App\Services\KliniBilling\PlanCheckout;
use App\Services\KliniBilling\StripeGateway;
use App\Services\KliniBilling\SubscriptionEvents;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\RouteCollection;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class KliniBillingTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;
    private BillingDouble $stripe;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = $this->patient();
        $this->stripe = new BillingDouble();
        $this->app->instance(StripeGateway::class, $this->stripe);
        Storage::fake('local');
        config(['klini-billing' => [
            'enabled' => true, 'fulfillment_ready' => true, 'live' => false,
            'account' => 'acct_klini', 'price' => 'price_ia', 'product' => 'prod_ia',
            'webhook' => 'we_local',
            'clave_prod_serv' => '43231500', 'openai_key' => 'sk-'.Str::random(20), 'openai_model' => 'qa-model',
            'portal' => 'bpc_klini', 'tax_mode' => 'stripe', 'tax_code' => 'txcd_10103000',
            'secret' => 'rk_test_'.Str::random(20), 'webhook_secret' => 'whsec_'.Str::random(28),
        ]]);
        PlatformModule::updateOrCreate(['key' => 'patient'], [
            'label' => 'Portal del paciente', 'target' => 'patient.dashboard',
            'enabled' => true, 'roles' => ['patient', 'superadmin', 'admin'],
            'settings' => ['klini_web_offer' => [
                'enabled' => true, 'account' => 'acct_klini', 'live' => false, 'price' => 'price_ia',
            ]],
        ]);
    }

    private function patient(): User
    {
        return User::create([
            'name' => 'Usuario QA', 'email' => Str::random(12).'@example.invalid', 'username' => Str::random(15),
            'role' => 'patient', 'module' => 'patient', 'status' => 'active', 'account_category' => 'klini',
            'is_demo' => false, 'passwordless_review' => false, 'email_verified_at' => now(),
        ]);
    }

    private function begin(): void
    {
        $this->actingAs($this->owner)->post(route('klini.billing.checkout'), [
            'consent' => '1', 'price' => 'price_other', 'amount' => 1, 'user_id' => 12345,
        ])->assertRedirect('https://checkout.stripe.com/c/pay/opaque');
    }

    private function webhook(string $kind, array $object, string $id = '', bool $live = false): TestResponse
    {
        $body = json_encode([
            'id' => $id ?: 'evt_'.Str::random(12), 'object' => 'event', 'type' => $kind,
            'livemode' => $live, 'data' => ['object' => $object],
        ], JSON_THROW_ON_ERROR);
        $time = time();
        $mac = hash_hmac('sha256', $time.'.'.$body, config('klini-billing.webhook_secret'));
        return $this->call('POST', route('klini.billing.webhook'), [], [], [], [
            'HTTP_STRIPE_SIGNATURE' => 't='.$time.',v1='.$mac, 'CONTENT_TYPE' => 'application/json',
        ], $body);
    }

    private function complete(): void
    {
        $this->stripe->sessionStatus = 'complete';
        $this->webhook('checkout.session.completed', $this->stripe->session('cs_test_first'), 'evt_paid')->assertNoContent();
    }

    public function test_only_a_verified_real_patient_can_purchase_with_explicit_consent(): void
    {
        $this->get(route('klini.billing.plan'))->assertRedirect();
        $response = $this->actingAs($this->owner)->get(route('klini.billing.plan'))->assertOk()
            ->assertSee('Continuar a Stripe')->assertSee('$199 MXN')->assertSee('renueve automáticamente');
        if (defined('KLINI_QA_RUNTIME')) {
            $html = preg_replace('/<input[^>]+name="_token"[^>]+>/', '', $response->getContent());
            file_put_contents(KLINI_QA_RUNTIME.'/plan.html', str_replace('https://klini.us/', 'https://example.invalid/', $html));
        }
        $this->postJson(route('klini.billing.checkout'))->assertUnprocessable();
        foreach (['is_demo' => true, 'passwordless_review' => true, 'email_verified_at' => null, 'status' => 'inactive', 'role' => 'doctor'] as $key => $value) {
            $patient = $this->patient();
            $patient->{$key} = $value;
            $this->actingAs($patient)->post(route('klini.billing.checkout'), ['consent' => 1])->assertForbidden();
        }
        $this->assertSame([], $this->stripe->requests);
    }

    public function test_preexisting_laravel_cache_without_package_config_cannot_open_a_checkout(): void
    {
        $router = $this->app['router'];
        $previous = $router->getRoutes();
        $cfg = config('klini-billing');
        try {
            $router->setRoutes(new RouteCollection());
            config(['klini-billing' => null]);
            $provider = new KliniBillingServiceProvider($this->app);
            $provider->boot();
            $this->assertCount(0, $router->getRoutes());
            $this->assertFalse($this->app->make(PlanCheckout::class)->canSell());
            $this->assertSame([], $this->stripe->requests);

            config(['klini-billing' => $cfg]);
            $provider->boot();
            $router->getRoutes()->refreshNameLookups();
            $this->assertTrue($router->has('klini.billing.admin'));
            $this->assertTrue($router->has('klini.billing.plan'));
            $this->assertTrue($router->has('klini.billing.webhook'));
        } finally {
            config(['klini-billing' => $cfg]);
            $router->setRoutes($previous);
        }
    }

    public function test_missing_business_decisions_or_wrong_environment_do_not_open_checkout(): void
    {
        $this->actingAs($this->owner);
        foreach (['enabled' => false, 'fulfillment_ready' => false, 'tax_mode' => null, 'live' => true,
            'webhook_secret' => '', 'product' => '', 'portal' => '', 'openai_key' => '', 'openai_model' => ''] as $key => $value) {
            $previous = config('klini-billing.'.$key);
            $this->actingAs($this->patient());
            config(['klini-billing.'.$key => $value]);
            $this->get(route('klini.billing.plan'))->assertOk()->assertDontSee('Continuar a Stripe');
            $this->post(route('klini.billing.checkout'), ['consent' => 1])->assertStatus(503);
            config(['klini-billing.'.$key => $previous]);
        }
        $this->assertSame([], $this->stripe->requests);
    }

    public function test_price_and_payout_account_are_pinned_before_checkout(): void
    {
        $this->actingAs($this->owner);
        $this->stripe->amount = 1;
        $this->post(route('klini.billing.checkout'), ['consent' => 1])->assertSessionHas('klini.billing.message');
        $this->stripe->amount = 19900;
        $this->stripe->merchantId = 'acct_other';
        $this->post(route('klini.billing.checkout'), ['consent' => 1])->assertSessionHas('klini.billing.message');
        $this->assertDatabaseCount('klini_subscriptions', 0);
        $this->assertSame([], $this->stripe->requests);
    }

    public function test_inclusive_price_and_stripe_tax_require_registration_if_managed_by_stripe(): void
    {
        $this->stripe->registered = false;
        $this->actingAs($this->owner)->get(route('klini.billing.plan'))->assertSee('IVA incluido');
        $this->post(route('klini.billing.checkout'), ['consent' => 1])->assertSessionHas('klini.billing.message');
        $this->assertCount(0, $this->stripe->requests);
        config(['klini-billing.tax_mode' => 'external']);
        $this->begin();
        $this->assertFalse($this->stripe->requests[0][0]['automatic_tax']['enabled']);
    }

    public function test_wrong_clave_or_webhook_version_blocks_sales_and_wrong_invoice_total_cannot_grant_access(): void
    {
        $this->actingAs($this->owner);
        $this->stripe->clave = '00000000';
        $this->post(route('klini.billing.checkout'), ['consent' => 1])->assertSessionHas('klini.billing.message');
        $this->stripe->clave = '43231500';
        $this->stripe->apiVersion = 'old';
        $this->post(route('klini.billing.checkout'), ['consent' => 1])->assertSessionHas('klini.billing.message');
        $this->assertSame([], $this->stripe->requests);
        $this->stripe->apiVersion = StripeGateway::VERSION;
        $this->begin();
        $this->stripe->invoiceTotal = 1;
        $this->complete();
        $this->assertFalse(KliniSubscription::forUser($this->owner)->hasAccess());
    }

    public function test_timeout_and_double_submit_preserve_one_request_and_return_url_never_grants_access(): void
    {
        $this->stripe->timeout = true;
        $this->actingAs($this->owner)->post(route('klini.billing.checkout'), ['consent' => 1])
            ->assertSessionHas('klini.billing.message');
        $this->stripe->timeout = false;
        $this->begin();
        $this->begin();
        $this->assertCount(2, $this->stripe->requests);
        $this->assertSame($this->stripe->requests[0], $this->stripe->requests[1]);
        [$params] = $this->stripe->requests[0];
        $this->assertSame([['price' => 'price_ia', 'quantity' => 1]], $params['line_items']);
        $this->assertSame('subscription', $params['mode']);
        $this->assertSame('mxn', $params['currency']);
        $this->assertArrayNotHasKey('payment_method_types', $params);
        $this->assertMatchesRegularExpression('/^klini_web_[a-z]{8}$/', $params['integration_identifier']);
        $this->get(route('klini.billing.plan').'?retorno=1')->assertSee('Confirmación pendiente')->assertDontSee('Suscripción activa');
        $this->assertFalse(KliniSubscription::forUser($this->owner)->hasAccess());
        $this->assertDatabaseCount('klini_subscriptions', 1);
    }

    public function test_only_signed_matching_events_can_activate_service_once_and_refresh_it(): void
    {
        $this->begin();
        $this->postJson(route('klini.billing.webhook'), ['type' => 'invoice.paid'])->assertBadRequest();
        $this->webhook('invoice.paid', ['id' => 'in_test'], 'evt_wrong', true)->assertBadRequest();
        $this->assertDatabaseCount('klini_billing_events', 0);
        $this->complete();
        $this->complete();
        $this->assertDatabaseCount('klini_billing_events', 1);
        $this->assertTrue(KliniSubscription::forUser($this->owner)->hasAccess());
        $this->get(route('klini.billing.plan'))->assertSee('Suscripción activa')->assertSee('Gestionar suscripción');
        $this->post(route('klini.billing.checkout'), ['consent' => 1])->assertSessionHas('klini.billing.message');
        $this->assertCount(1, $this->stripe->requests);
        config(['klini-billing.enabled' => false]);
        $this->post(route('klini.billing.portal'), ['customer' => 'cus_other'])->assertRedirect('https://billing.stripe.com/p/session/opaque');
        $this->assertSame('cus_owner', $this->stripe->portalCustomer);
        $this->actingAs($this->patient())->post(route('klini.billing.portal'))->assertNotFound();
        $this->travel(33)->days();
        $this->assertFalse(KliniSubscription::forUser($this->owner)->hasAccess());
        $this->webhook('invoice.paid', $this->stripe->invoice())->assertNoContent();
        $this->assertTrue(KliniSubscription::forUser($this->owner)->hasAccess());
        $this->stripe->status = 'canceled';
        $this->webhook('customer.subscription.deleted', ['id' => 'sub_owner'])->assertNoContent();
        $this->webhook('invoice.paid', $this->stripe->invoice())->assertNoContent();
        $this->assertFalse(KliniSubscription::forUser($this->owner)->hasAccess());
    }

    public function test_no_free_access_from_incomplete_wrong_price_or_refunded_invoices(): void
    {
        $this->begin();
        $this->stripe->paid = false;
        $this->complete();
        $this->assertFalse(KliniSubscription::forUser($this->owner)->hasAccess());
        $this->stripe->paid = true;
        $this->stripe->itemPrice = 'price_other';
        $this->webhook('invoice.paid', $this->stripe->invoice())->assertNoContent();
        $this->assertFalse(KliniSubscription::forUser($this->owner)->hasAccess());
        $this->stripe->itemPrice = 'price_ia';
        $this->webhook('invoice.paid', $this->stripe->invoice())->assertNoContent();
        $this->assertTrue(KliniSubscription::forUser($this->owner)->hasAccess());
        $this->webhook('charge.refunded', ['customer' => 'cus_owner'])->assertNoContent();
        $this->webhook('invoice.paid', $this->stripe->invoice())->assertNoContent();
        $this->assertFalse(KliniSubscription::forUser($this->owner)->hasAccess());
    }

    public function test_webhook_configuration_and_delayed_delivery(): void
    {
        $this->stripe->listening = false;
        $this->actingAs($this->owner)->post(route('klini.billing.checkout'), ['consent' => 1])
            ->assertSessionHas('klini.billing.message');
        $this->assertCount(0, $this->stripe->requests);
        $this->stripe->listening = true;
        $this->begin();
        $this->stripe->sessionStatus = 'complete';
        $this->get(route('klini.billing.plan').'?retorno=1&session_id=cs_test_foreign')
            ->assertOk()->assertSee('Suscripción activa');
        $this->assertTrue(KliniSubscription::forUser($this->owner)->hasAccess());
        $this->complete();
        $this->assertDatabaseCount('klini_subscriptions', 1);
    }

    public function test_sales_switch_is_admin_only_checks_delivery_and_never_charges(): void
    {
        $admin = User::create([
            'name' => 'Admin QA', 'username' => 'admin.qa', 'role' => 'superadmin',
            'module' => 'superadmin', 'status' => 'active', 'account_category' => User::CATEGORY_OPERATIONAL,
        ]);
        $url = route('klini.billing.publish');
        $this->actingAs($this->owner)->get($url)->assertForbidden();
        $this->put($url, ['enabled' => 0])->assertForbidden();
        $this->actingAs($admin)->get(route('superadmin.mobile-app', ['section' => 'subscriptions']))
            ->assertOk()->assertSee('IA Integrada · Venta web')->assertSee($url);
        $this->get($url)->assertOk()->assertSee('Pausar altas')->assertDontSee(config('klini-billing.secret'));
        $this->put($url, ['enabled' => 0])->assertRedirect($url);
        $this->actingAs($this->owner)->post(route('klini.billing.checkout'), ['consent' => 1])->assertStatus(503);
        $this->stripe->listening = false;
        $this->actingAs($admin)->put($url, ['enabled' => 1])->assertSessionHas('offer_error');
        $this->get($url)->assertSee('Altas pausadas');
        $this->stripe->listening = true;
        $this->put($url, ['enabled' => 1])->assertSessionHas('offer_success');
        $this->get($url)->assertSee('Altas habilitadas');
        $this->assertSame([], $this->stripe->requests);
        $this->begin();
    }

    public function test_mobile_status_only_reports_service_to_the_paid_owner(): void
    {
        $this->begin();
        $this->complete();
        Sanctum::actingAs($this->owner, ['mobile:access']);
        $this->getJson(route('klini.billing.current'))->assertOk()->assertJsonPath('data.plan', 'integrated-ai');
        Sanctum::actingAs($this->patient(), ['mobile:access']);
        $this->getJson(route('klini.billing.current'))->assertOk()->assertJsonPath('data.active', false);
    }

    public function test_early_refund_blocks_activation_and_pending_events_are_deduplicated(): void
    {
        $this->begin();
        $this->webhook('charge.refunded', ['customer' => 'cus_owner'], 'evt_return')->assertNoContent();
        $this->complete();
        $this->assertSame('review', KliniSubscription::forUser($this->owner)->state);
        $this->assertFalse(KliniSubscription::forUser($this->owner)->hasAccess());
    }

    public function test_outdated_period_does_not_extend_access_and_price_rotation_keeps_paid_access(): void
    {
        $this->begin();
        $this->stripe->periodMismatch = true;
        $this->complete();
        $this->assertFalse(KliniSubscription::forUser($this->owner)->hasAccess());
        $this->stripe->periodMismatch = false;
        $this->webhook('invoice.paid', $this->stripe->invoice())->assertNoContent();
        $until = KliniSubscription::forUser($this->owner)->paid_until;
        config(['klini-billing.price' => 'price_new']);
        $this->stripe->status = 'past_due';
        $this->webhook('invoice.payment_failed', $this->stripe->invoice())->assertNoContent();
        $this->assertTrue(KliniSubscription::forUser($this->owner)->hasAccess());
        $this->assertSame($until, KliniSubscription::forUser($this->owner)->paid_until);
        $this->travel(31)->days();
        $this->assertFalse(KliniSubscription::forUser($this->owner)->hasAccess());
    }
}

final class BillingDouble extends StripeGateway
{
    public array $requests = [];
    public int $amount = 19900;
    public string $merchantId = 'acct_klini';
    public string $apiVersion = self::VERSION;
    public string $clave = '43231500';
    public int $invoiceTotal = 19900;
    public bool $timeout = false;
    public bool $registered = true;
    public bool $listening = true;
    public bool $paid = true;
    public bool $periodMismatch = false;
    public string $status = 'active';
    public string $sessionStatus = 'open';
    public string $itemPrice = 'price_ia';
    public string $portalCustomer = '';

    public function account(): array
    {
        return ['id' => $this->merchantId, 'charges_enabled' => true, 'payouts_enabled' => true];
    }

    public function hasMexicanTaxRegistration(): bool
    {
        return $this->registered;
    }

    public function price(string $id): array
    {
        return [
            'id' => $id, 'currency' => 'mxn', 'active' => true, 'livemode' => false, 'tax_behavior' => 'inclusive',
            'product' => ['id' => 'prod_ia', 'active' => true, 'tax_code' => 'txcd_10103000',
                'metadata' => ['clave_prod_serv' => $this->clave]], 'unit_amount' => $this->amount,
            'recurring' => ['interval' => 'month', 'interval_count' => 1, 'usage_type' => 'licensed'],
        ];
    }

    public function webhook(string $id): array
    {
        return ['status' => $this->listening ? 'enabled' : 'disabled',
            'url' => 'https://klini.us/api/integrations/stripe/subscriptions',
            'livemode' => false, 'api_version' => $this->apiVersion, 'enabled_events' => SubscriptionEvents::requiredEvents()];
    }

    public function portalConfig(string $id): array
    {
        return ['id' => $id, 'active' => true, 'livemode' => false,
            'features' => ['subscription_cancel' => ['enabled' => true, 'mode' => 'at_period_end']]];
    }

    public function checkout(array $params, string $idempotencyKey): array
    {
        $this->requests[] = [$params, $idempotencyKey];
        if ($this->timeout) {
            throw new \RuntimeException('Timeout');
        }
        return $this->session('cs_test_first');
    }

    public function session(string $id): array
    {
        return [
            'id' => $id, 'url' => 'https://checkout.stripe.com/c/pay/opaque', 'mode' => 'subscription',
            'livemode' => false, 'client_reference_id' => $this->requests[0][0]['client_reference_id'],
            'status' => $this->sessionStatus, 'subscription' => 'sub_owner', 'customer' => 'cus_owner',
            'currency' => 'mxn', 'amount_subtotal' => 19900, 'amount_total' => 19900,
        ];
    }

    public function invoice(): array
    {
        return ['status' => $this->paid ? 'paid' : 'open', 'customer' => 'cus_owner', 'currency' => 'mxn',
            'parent' => ['subscription_details' => ['subscription' => 'sub_owner']],
            'amount_paid_off_stripe' => 0,
            'lines' => ['data' => [[
                'pricing' => ['price_details' => ['price' => 'price_ia', 'product' => 'prod_ia']],
                'parent' => ['subscription_item_details' => ['subscription' => 'sub_owner', 'proration' => false]],
                'period' => ['start' => now()->startOfDay()->timestamp,
                    'end' => now()->startOfDay()->addDays($this->periodMismatch ? 31 : 30)->timestamp],
            ]]],
            'subtotal' => 19900, 'total' => $this->invoiceTotal, 'amount_paid' => $this->paid ? 19900 : 0,
            'amount_remaining' => $this->paid ? 0 : 19900];
    }

    public function subscription(string $id): array
    {
        return [
            'id' => $id, 'customer' => 'cus_owner', 'livemode' => false, 'status' => $this->status,
            'items' => ['data' => [['quantity' => 1, 'price' => ['id' => $this->itemPrice, 'product' => 'prod_ia'],
                'current_period_start' => now()->startOfDay()->timestamp,
                'current_period_end' => now()->startOfDay()->addDays(30)->timestamp]]],
            'latest_invoice' => $this->invoice(),
        ];
    }

    public function portal(array $params): array
    {
        $this->portalCustomer = $params['customer'];
        return ['url' => 'https://billing.stripe.com/p/session/opaque'];
    }
}
