<?php

namespace App\Http\Controllers\Patient;

use App\Models\KliniSubscription;
use App\Models\User;
use App\Services\KliniBilling\PlanAssistant;
use App\Services\KliniBilling\PlanCheckout;
use App\Services\KliniBilling\PlanFiles;
use App\Services\KliniBilling\SubscriptionEvents;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;
use Stripe\Exception\SignatureVerificationException;
use Stripe\Webhook;
use Symfony\Component\HttpFoundation\Response;
use Throwable;
use UnexpectedValueException;

final class KliniBillingController
{
    private function owner(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User && $user->role === 'patient' && $user->status === 'active'
            && ! $user->is_demo && ! $user->passwordless_review && $user->hasVerifiedEmail(), 403);
        return $user;
    }

    public function show(Request $request, PlanCheckout $billing, SubscriptionEvents $events, PlanFiles $files): Response
    {
        $owner = $this->owner($request);
        $record = KliniSubscription::forUser($owner);
        if ($billing->configured() && $record?->state === 'pending' && $record->session_id) {
            try {
                $events->reconcile($record);
                $record = KliniSubscription::forUser($owner);
            } catch (\RuntimeException) {
                // Keep access unchanged while a delayed webhook or network error resolves.
            }
        }
        $status = match (true) {
            $record?->hasAccess() => 'active',
            $record?->state === 'pending' && ($record->subscription_id || $request->has('retorno')) => 'pending',
            $record && ! in_array($record->state, ['pending', 'expired', 'canceled'], true) => 'attention',
            $billing->canSell() => 'ready',
            default => 'unavailable',
        };
        return response()->view('klini-billing::plan', [
            'status' => $status,
            'hasFiles' => $files->hasFiles($owner),
            'canManage' => $billing->configured() && $record?->customer_id !== null,
            'priceLabel' => '$199 MXN',
            'flash' => $request->session()->get('klini.billing.message'),
        ])->header('Cache-Control', 'private, no-store')->header('Referrer-Policy', 'no-referrer');
    }

    public function checkout(Request $request, PlanCheckout $billing): Response
    {
        $user = $this->owner($request);
        abort_unless($billing->canSell(), 503);
        $request->validate(['consent' => 'required|accepted']);
        try {
            return redirect()->away($billing->begin($user), 303);
        } catch (\RuntimeException) {
            return redirect()->route('klini.billing.plan')->with('klini.billing.message',
                'No se pudo abrir el pago. Consulta el estado de tu suscripción antes de reintentar.');
        }
    }

    public function portal(Request $request, PlanCheckout $billing): Response
    {
        $record = KliniSubscription::forUser($this->owner($request));
        abort_unless($record?->customer_id, 404);
        try {
            return redirect()->away($billing->manage($record), 303);
        } catch (\RuntimeException) {
            return redirect()->route('klini.billing.plan')->with('klini.billing.message',
                'No pudimos abrir tu suscripción. Inténtalo más tarde.');
        }
    }

    public function workspace(Request $request, PlanFiles $files): Response
    {
        return $this->renderSpace($this->owner($request), $files);
    }

    private function renderSpace(User $owner, PlanFiles $files, ?string $answer = null,
        ?string $error = null, int $status = 200): Response
    {
        $active = KliniSubscription::forUser($owner)?->hasAccess() ?? false;
        abort_unless($active || $files->hasFiles($owner), 403);
        return response()->view('klini-billing::workspace', [
            'active' => $active, 'storage' => $files->summary($owner),
            'answer' => $active ? $answer : null, 'error' => $error,
        ], $status)->header('Cache-Control', 'private, no-store')
            ->header('Referrer-Policy', 'no-referrer')
            ->header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
    }

    public function ask(Request $request, PlanAssistant $assistant, PlanFiles $files): Response
    {
        $owner = $this->owner($request);
        abort_unless(KliniSubscription::forUser($owner)?->hasAccess(), 403);
        // Never flash submitted patient text, including on validation failures.
        $validation = Validator::make($request->only(['task', 'text', 'question', 'consent']), [
            'consent' => 'required|accepted',
            'task' => 'required|string|in:summary,terms,question',
            'text' => 'required|string|max:12000',
            'question' => 'required_if:task,question|nullable|string|max:800',
        ]);
        if ($validation->fails()) {
            return $this->renderSpace($owner, $files, error:
                'Revisa el texto, la pregunta si corresponde y la autorización para consultar a OpenAI.', status: 422);
        }
        try {
            $answer = $assistant->answer($validation->validated());
        } catch (\RuntimeException) {
            return $this->renderSpace($owner, $files, error:
                'No se pudo completar la consulta. Inténtalo más tarde.', status: 503);
        }
        return $this->renderSpace($owner, $files, answer: $answer);
    }

    public function upload(Request $request, PlanFiles $files): Response
    {
        $owner = $this->owner($request);
        abort_unless(KliniSubscription::forUser($owner)?->hasAccess(), 403);
        $file = $request->file('file');
        if (! $file instanceof UploadedFile) {
            return $this->renderSpace($owner, $files, error: 'Selecciona un archivo de hasta 10 MB.', status: 422);
        }
        try {
            $files->store($owner, $file);
        } catch (ValidationException $error) {
            return $this->renderSpace($owner, $files, error: $error->errors()['file'][0], status: 422);
        } catch (\RuntimeException) {
            return $this->renderSpace($owner, $files, error: 'No se pudo guardar el archivo.', status: 503);
        }
        return redirect()->route('klini.billing.workspace', [], 303);
    }

    public function download(Request $request, PlanFiles $files, string $id): Response
    {
        return $files->download($this->owner($request), $id);
    }

    public function delete(Request $request, PlanFiles $files, string $id): Response
    {
        $owner = $this->owner($request);
        $files->delete($owner, $id);
        $showSpace = $files->hasFiles($owner) || KliniSubscription::forUser($owner)?->hasAccess();
        return redirect()->route($showSpace ? 'klini.billing.workspace' : 'klini.billing.plan', [], 303);
    }

    public function current(Request $request): Response
    {
        $record = KliniSubscription::forUser($this->owner($request));
        $active = $record?->hasAccess() ?? false;
        return response()->json(['data' => [
            'active' => $active,
            'plan' => $active ? 'integrated-ai' : null,
            'paid_until' => $active ? $record->paid_until : null,
        ]])->header('Cache-Control', 'private, no-store');
    }

    public function webhook(Request $request, SubscriptionEvents $events): Response
    {
        $secret = (string) config('klini-billing.webhook_secret');
        abort_unless(preg_match('/^whsec_[a-zA-Z0-9]{16,}$/D', $secret), 503);
        try {
            $event = Webhook::constructEvent(
                $request->getContent(), (string) $request->header('Stripe-Signature'), $secret, 300
            )->toArray();
        } catch (UnexpectedValueException|SignatureVerificationException) {
            return response('', 400);
        }
        if (($event['livemode'] ?? null) !== config('klini-billing.live')
            || (isset($event['account']) && $event['account'] !== config('klini-billing.account'))
            || ! is_string($event['id'] ?? null) || ! is_array($event['data']['object'] ?? null)) {
            return response('', 400);
        }
        try {
            $events->receive($event);
        } catch (Throwable $error) {
            // Request Stripe retries without logging customer details, API keys or payment URLs.
            logger()->warning('Klini billing event pending', ['event' => $event['id'], 'error' => $error::class]);
            return response('', 503);
        }
        return response()->noContent();
    }
}
