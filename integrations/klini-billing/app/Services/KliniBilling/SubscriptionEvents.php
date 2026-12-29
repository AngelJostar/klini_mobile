<?php

namespace App\Services\KliniBilling;

use App\Models\KliniSubscription;
use Illuminate\Support\Facades\DB;
use RuntimeException;

final class SubscriptionEvents
{
    private const CHECKOUT = [
        'checkout.session.completed', 'checkout.session.async_payment_succeeded',
        'checkout.session.async_payment_failed', 'checkout.session.expired',
    ];
    private const BILLING = [
        'invoice.paid', 'invoice.payment_failed', 'invoice.payment_action_required',
        'customer.subscription.updated', 'customer.subscription.deleted',
        'customer.subscription.paused', 'customer.subscription.resumed',
    ];
    private const REVIEW = [
        'charge.refunded', 'charge.dispute.created', 'radar.early_fraud_warning.created',
    ];

    public function __construct(private StripeGateway $stripe) {}

    public static function requiredEvents(): array
    {
        return array_merge(self::CHECKOUT, self::BILLING, self::REVIEW);
    }

    // When the purchaser returns before a webhook, reconcile through the
    // stored Stripe session only. Never trust session IDs from the browser.
    public function reconcile(KliniSubscription $record): void
    {
        DB::transaction(function () use ($record) {
            $locked = KliniSubscription::whereKey($record->id)->where('current_slot', true)
                ->lockForUpdate()->first();
            if (! $locked || $locked->state !== 'pending') {
                return;
            }
            if ($locked->subscription_id) {
                $this->sync($locked);
            } elseif ($locked->session_id) {
                $this->bindCheckout($locked, $locked->session_id);
            }
        });
    }

    public function receive(array $event): void
    {
        $type = $event['type'] ?? '';
        if (! in_array($type, self::requiredEvents(), true)) {
            return;
        }
        $object = $event['data']['object'];
        DB::transaction(function () use ($event, $type, $object) {
            // Deduplication and access changes commit together. Never store the event payload.
            if (! DB::table('klini_billing_events')->insertOrIgnore([
                'event_id' => $event['id'], 'kind' => $type, 'live' => $event['livemode'], 'recorded_at' => now(),
            ])) {
                return;
            }

            $query = KliniSubscription::where('account', config('klini-billing.account'))
                ->where('live', $event['livemode'])->where('current_slot', true)->lockForUpdate();

            if (in_array($type, self::CHECKOUT, true)) {
                $ref = $object['client_reference_id'] ?? null;
                if (! $ref || ! ($record = $query->whereKey($ref)->first())) {
                    return; // Unrelated Stripe Checkout.
                }
                $this->bindCheckout($record, $object['id']);
                return;
            }

            if (in_array($type, self::REVIEW, true)) {
                $charge = $type === 'charge.refunded' ? $object : $this->stripe->charge($object['charge']);
                // Checkout creates a dedicated customer for each new subscription.
                $customer = $charge['customer'] ?? null;
                if ($customer) {
                    // A refund may arrive before Checkout's customer binding.
                    DB::table('klini_billing_events')->where('event_id', $event['id'])
                        ->update(['review_customer' => $customer]);
                    $query->where('customer_id', $customer)->first()
                        ?->forceFill(['state' => 'review', 'paid_until' => null])->save();
                }
                return;
            }

            $id = str_starts_with($type, 'invoice.')
                ? ($object['parent']['subscription_details']['subscription'] ?? null)
                : ($object['id'] ?? null);
            // An invoice can arrive first. Checkout completion reads the latest invoice too.
            if ($id && ($record = $query->where('subscription_id', $id)->first())) {
                $this->sync($record);
            }
        });
    }

    private function bindCheckout(KliniSubscription $record, string $sessionId): void
    {
        if ($record->session_id !== null && $record->session_id !== $sessionId) {
            throw new RuntimeException('Sesión inesperada.');
        }
        $session = $this->stripe->session($sessionId);
        if (($session['id'] ?? null) !== $sessionId || ($session['mode'] ?? null) !== 'subscription'
            || ($session['client_reference_id'] ?? null) !== $record->id
            || ($session['livemode'] ?? null) !== $record->live) {
            throw new RuntimeException('La sesión no pertenece al pedido.');
        }
        $record->session_id = $sessionId;
        if ($session['status'] === 'open') {
            return;
        }
        if ($session['status'] === 'expired' && ! $record->subscription_id) {
            $record->forceFill(['state' => 'expired', 'checkout_params' => null])->save();
            return;
        }
        if ($session['status'] !== 'complete' || empty($session['subscription']) || empty($session['customer'])
            || ($record->subscription_id && $record->subscription_id !== $session['subscription'])
            || ($record->customer_id && $record->customer_id !== $session['customer'])
            || ($session['currency'] ?? null) !== 'mxn'
            || ($session['amount_total'] ?? null) !== PlanCheckout::AMOUNT
            || ($session['amount_subtotal'] ?? null) !== PlanCheckout::AMOUNT) {
            throw new RuntimeException('El pago no corresponde al plan.');
        }
        $record->customer_id = $session['customer'];
        if (DB::table('klini_billing_events')->where('review_customer', $record->customer_id)
            ->where('live', $record->live)->lockForUpdate()->first()) {
            $record->state = 'review';
        }
        $record->subscription_id = $session['subscription'];
        $record->checkout_params = null;
        $this->sync($record);
    }

    private function sync(KliniSubscription $record): void
    {
        // Resolve fresh state inside the per-subscription lock, even for delayed events.
        $sub = $this->stripe->subscription($record->subscription_id);
        if (($sub['id'] ?? null) !== $record->subscription_id || ($sub['customer'] ?? null) !== $record->customer_id
            || ($sub['livemode'] ?? null) !== $record->live) {
            throw new RuntimeException('Suscripción de otra cuenta.');
        }

        $invoice = $sub['latest_invoice'] ?? [];
        $items = $sub['items']['data'] ?? [];
        $item = $items[0] ?? [];
        $lines = $invoice['lines']['data'] ?? [];
        $line = $lines[0] ?? [];
        $until = $line['period']['end'] ?? 0;
        $matches = count($items) === 1 && empty($sub['items']['has_more']) && ($item['quantity'] ?? null) === 1
            && ($item['price']['id'] ?? null) === $record->price
            && ($item['price']['product'] ?? null) === $record->product;
        $paid = $matches && ($sub['status'] ?? null) === 'active' && empty($sub['pause_collection'])
            && ($invoice['status'] ?? null) === 'paid'
            && ($invoice['customer'] ?? null) === $record->customer_id
            && ($invoice['parent']['subscription_details']['subscription'] ?? null) === $record->subscription_id
            && ($invoice['currency'] ?? null) === 'mxn'
            && count($lines) === 1 && empty($invoice['lines']['has_more'])
            && ($line['pricing']['price_details']['price'] ?? null) === $record->price
            && ($line['pricing']['price_details']['product'] ?? null) === $record->product
            && ($line['parent']['subscription_item_details']['subscription'] ?? null) === $record->subscription_id
            && ($line['parent']['subscription_item_details']['proration'] ?? true) === false
            && ($line['period']['start'] ?? null) === ($item['current_period_start'] ?? -1)
            && $until === ($item['current_period_end'] ?? -1)
            && ($invoice['subtotal'] ?? null) === PlanCheckout::AMOUNT
            && ($invoice['total'] ?? null) === PlanCheckout::AMOUNT
            && ($invoice['amount_paid_off_stripe'] ?? null) === 0
            && ($invoice['amount_paid'] ?? 0) === PlanCheckout::AMOUNT
            && ($invoice['amount_remaining'] ?? null) === 0
            && $until > now()->timestamp;
        $state = match (true) {
            $record->state === 'review' => 'review',
            in_array($sub['status'] ?? null, ['canceled', 'incomplete_expired'], true) => 'canceled',
            ! $matches => 'attention',
            $paid => 'active',
            in_array($sub['status'] ?? null, ['active', 'past_due'], true)
                && empty($sub['pause_collection']) && $record->paid_until > now()->timestamp => 'active',
            ($sub['status'] ?? null) === 'incomplete' => 'pending',
            default => 'attention',
        };
        $record->state = $state;
        $record->paid_until = $state === 'active' ? ($paid ? $until : $record->paid_until) : null;
        $record->save();
    }
}
