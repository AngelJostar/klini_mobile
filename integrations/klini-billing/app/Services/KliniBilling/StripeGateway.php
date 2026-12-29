<?php

declare(strict_types=1);

namespace App\Services\KliniBilling;

use RuntimeException;
use SensitiveParameter;
use Stripe\Exception\ExceptionInterface as StripeException;
use Stripe\StripeClient;

class StripeGateway
{
    public const VERSION = '2026-12-16.endive';

    public function account(): array
    {
        return $this->request(fn (StripeClient $stripe) => $stripe->accounts->retrieve());
    }

    public function hasMexicanTaxRegistration(): bool
    {
        if (($this->request(fn (StripeClient $stripe) => $stripe->tax->settings->retrieve())['status'] ?? '') !== 'active') {
            return false;
        }
        $registrations = $this->request(fn (StripeClient $stripe) => $stripe->tax->registrations->all([
            'status' => 'active', 'limit' => 100,
        ]));
        foreach ($registrations['data'] ?? [] as $registration) {
            if ($registration['country'] === 'MX' && $registration['status'] === 'active') {
                return true;
            }
        }
        return false;
    }

    public function price(string $id): array
    {
        $this->requireId($id, 'price_');

        return $this->request(fn (StripeClient $stripe) => $stripe->prices->retrieve($id, [
            'expand' => ['product'],
        ]));
    }

    public function portalConfig(string $id): array
    {
        $this->requireId($id, 'bpc_');

        return $this->request(fn (StripeClient $stripe) => $stripe->billingPortal->configurations->retrieve($id));
    }

    public function checkout(#[SensitiveParameter] array $params, #[SensitiveParameter] string $idempotencyKey): array
    {
        if (!preg_match('/\A[\x21-\x7e]{1,255}\z/', $idempotencyKey)) {
            throw new RuntimeException('La clave de idempotencia no es válida.');
        }

        unset($params['payment_method_types']);

        return $this->request(fn (StripeClient $stripe) => $stripe->checkout->sessions->create(
            $params,
            ['idempotency_key' => $idempotencyKey],
        ));
    }

    public function session(string $id): array
    {
        $this->requireId($id, str_starts_with($id, 'cs_live_') ? 'cs_live_' : 'cs_test_');

        return $this->request(fn (StripeClient $stripe) => $stripe->checkout->sessions->retrieve($id));
    }

    public function webhook(string $id): array
    {
        $this->requireId($id, 'we_');
        return $this->request(fn (StripeClient $stripe) => $stripe->webhookEndpoints->retrieve($id));
    }

    public function charge(string $id): array
    {
        $this->requireId($id, 'ch_');

        return $this->request(fn (StripeClient $stripe) => $stripe->charges->retrieve($id));
    }

    public function subscription(string $id): array
    {
        $this->requireId($id, 'sub_');

        return $this->request(fn (StripeClient $stripe) => $stripe->subscriptions->retrieve($id, [
            'expand' => ['latest_invoice', 'latest_invoice.amount_paid_off_stripe'],
        ]));
    }

    public function portal(#[SensitiveParameter] array $params): array
    {
        unset($params['payment_method_types']);

        return $this->request(fn (StripeClient $stripe) => $stripe->billingPortal->sessions->create($params));
    }

    private function requireId(string $id, string $prefix): void
    {
        if (!str_starts_with($id, $prefix) || strlen($id) > 255 || !preg_match('/\A[A-Za-z0-9_]+\z/', substr($id, strlen($prefix)))) {
            throw new RuntimeException('El identificador de Stripe no es válido.');
        }
    }

    private function request(#[SensitiveParameter] callable $operation): array
    {
        $secret = config('klini-billing.secret');
        if (!is_string($secret) || !preg_match('/\A[rs]k_(?:test|live)_[A-Za-z0-9_]+\z/', $secret)) {
            throw new RuntimeException('La configuración de Stripe no está disponible.');
        }

        try {
            $client = new StripeClient([
                'api_key' => $secret,
                'stripe_version' => self::VERSION,
            ]);

            return $operation($client)->toArray();
        } catch (StripeException) {
            // El mensaje y la excepción original pueden incluir datos de la solicitud.
            throw new RuntimeException('No se pudo completar la operación con Stripe.');
        }
    }
}
