<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\KliniSubscription;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

final class PlanWorkspaceTest extends TestCase
{
    use RefreshDatabase;

    private const RESPONSES = 'https://api.openai.com/v1/responses';
    private const FILE_NAME = 'Notas de la consulta.pdf';
    private const PDF = "%PDF-1.4\n%Archivo exclusivo del titular QA\n%%EOF\n";
    private const TEXT = 'La fecha de prueba QA es el 14 de abril.';
    private const QUESTION = '¿Qué fecha aparece en la nota QA?';
    private const FORM = ['task' => 'question', 'text' => self::TEXT, 'question' => self::QUESTION, 'consent' => '1'];

    private User $owner;
    private KliniSubscription $subscription;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        config([
            'klini-billing.live' => false,
            'klini-billing.account' => 'acct_workspace',
            'klini-billing.product' => 'prod_workspace',
            'klini-billing.price' => 'price_workspace',
            'klini-billing.openai_key' => 'sk-'.Str::random(24),
            'klini-billing.openai_model' => 'qa-model',
        ]);
        $this->owner = $this->patient();
        $this->subscription = $this->activate($this->owner);
    }

    private function patient(): User
    {
        return User::create([
            'name' => 'Titular del espacio QA', 'email' => Str::random(12).'@example.invalid', 'username' => Str::random(15),
            'role' => 'patient', 'module' => 'patient', 'status' => 'active', 'account_category' => 'klini',
            'is_demo' => false, 'passwordless_review' => false, 'email_verified_at' => now(),
        ]);
    }

    private function activate(User $user): KliniSubscription
    {
        $record = new KliniSubscription();
        $record->forceFill([
            'id' => (string) Str::uuid(), 'user_id' => $user->id, 'live' => false, 'current_slot' => true,
            'account' => 'acct_workspace', 'price' => 'price_workspace', 'product' => 'prod_workspace',
            'state' => 'active', 'accepted_at' => now(), 'paid_until' => now()->addMonth()->timestamp,
            'customer_id' => 'cus_'.Str::random(12), 'subscription_id' => 'sub_'.Str::random(12),
        ])->save();

        return $record;
    }

    private function upload(): string
    {
        $this->actingAs($this->owner)->post(route('klini.billing.upload'), [
            'file' => UploadedFile::fake()->createWithContent(self::FILE_NAME, self::PDF),
        ])->assertStatus(303)->assertRedirectToRoute('klini.billing.workspace');

        return DB::table('klini_plan_files')->where('user_id', $this->owner->id)->sole()->id;
    }

    private function fakeAnswer(string $answer): void
    {
        Http::fake([self::RESPONSES => Http::response([
            'status' => 'completed',
            'output' => [[
                'type' => 'message', 'role' => 'assistant',
                'content' => [['type' => 'output_text', 'text' => $answer]],
            ]],
        ])]);
    }

    private function assertNoSubmittedTextInSession(): void
    {
        $session = serialize(session()->all());
        $this->assertStringNotContainsString(self::TEXT, $session);
        $this->assertStringNotContainsString(self::QUESTION, $session);
    }

    public function test_guests_and_unpaid_patients_cannot_use_another_owners_subscription(): void
    {
        Http::fake();
        $this->get(route('klini.billing.workspace'))->assertRedirect();
        $other = $this->patient();
        $this->actingAs($other)->get(route('klini.billing.workspace', ['user_id' => $this->owner->id]))->assertForbidden();
        $this->post(route('klini.billing.ask'), self::FORM + ['user_id' => $this->owner->id])->assertForbidden();
        $this->post(route('klini.billing.upload'), [
            'user_id' => $this->owner->id, 'file' => UploadedFile::fake()->createWithContent(self::FILE_NAME, self::PDF),
        ])->assertForbidden();
        $this->subscription->forceFill(['state' => 'attention'])->save();
        $this->actingAs($this->owner)->get(route('klini.billing.workspace'))->assertForbidden();
        $this->post(route('klini.billing.ask'), self::FORM)->assertForbidden();
        $this->assertDatabaseCount('klini_plan_files', 0);
        Http::assertNothingSent();
    }

    public function test_paid_owner_can_upload_and_download_an_actual_file_while_other_subscribers_cannot_access_it(): void
    {
        Http::fake();
        $id = $this->upload();
        $space = $this->get(route('klini.billing.workspace'))->assertOk()
            ->assertSee('Consulta un texto')->assertSee('Subir archivo')->assertSee(self::FILE_NAME)
            ->assertSee(route('klini.billing.download', $id))->assertHeader('Referrer-Policy', 'no-referrer');
        $this->assertStringContainsString('no-store', $space->headers->get('Cache-Control'));
        if (defined('KLINI_QA_RUNTIME')) {
            $html = preg_replace('/<input\b[^>]*name="_token"[^>]*>/i', '', $space->getContent());
            $this->assertStringNotContainsString('name="_token"', $html);
            $this->assertStringNotContainsString(csrf_token(), $html);
            $html = str_replace(rtrim(config('app.url'), '/').'/', 'https://example.invalid/', $html);
            $this->assertNotFalse(file_put_contents(KLINI_QA_RUNTIME.'/workspace.html', $html));
        }
        $other = $this->patient();
        $this->activate($other);
        $this->actingAs($other)->get(route('klini.billing.workspace'))->assertOk()->assertDontSee(self::FILE_NAME);
        $this->get(route('klini.billing.download', $id))->assertNotFound();
        $this->delete(route('klini.billing.delete', $id))->assertNotFound();
        $this->actingAs($this->owner)->get(route('klini.billing.download', $id))
            ->assertOk()->assertDownload(self::FILE_NAME)->assertStreamedContent(self::PDF);
        Http::assertNothingSent();
    }

    public function test_expired_plan_only_keeps_the_owners_download_and_delete_actions(): void
    {
        Http::fake();
        $id = $this->upload();
        $this->subscription->forceFill(['paid_until' => now()->subMinute()->timestamp])->save();
        $this->get(route('klini.billing.workspace'))->assertOk()->assertSee(self::FILE_NAME)
            ->assertDontSee('Consulta un texto')->assertDontSee('Subir archivo');
        $this->post(route('klini.billing.ask'), self::FORM)->assertForbidden();
        $this->post(route('klini.billing.upload'), [
            'file' => UploadedFile::fake()->createWithContent('otro.pdf', self::PDF),
        ])->assertForbidden();
        $this->get(route('klini.billing.download', $id))->assertOk()->assertStreamedContent(self::PDF);
        $this->delete(route('klini.billing.delete', $id))->assertStatus(303)->assertRedirectToRoute('klini.billing.plan');
        $this->assertDatabaseCount('klini_plan_files', 0);
        $this->assertSame([], Storage::disk('local')->allFiles());
        $this->get(route('klini.billing.workspace'))->assertForbidden();
        Http::assertNothingSent();
    }

    public function test_missing_consent_text_or_required_question_never_sends_or_flashes_input(): void
    {
        Http::fake();
        $this->actingAs($this->owner);
        foreach (['consent', 'question', 'text'] as $field) {
            $form = self::FORM;
            unset($form[$field]);
            $this->post(route('klini.billing.ask'), $form)->assertUnprocessable()
                ->assertDontSee(self::TEXT)->assertDontSee(self::QUESTION);
            $this->assertNoSubmittedTextInSession();
        }
        Http::assertNothingSent();
    }

    public function test_responses_receives_only_the_text_and_question_without_user_details_or_stored_files(): void
    {
        $answer = '<strong>14 de abril</strong>';
        $this->fakeAnswer($answer);
        $id = $this->upload();
        $this->post(route('klini.billing.ask'), self::FORM + [
            'file_id' => $id, 'user_id' => $this->owner->id, 'notes' => 'Dato extra QA',
        ])->assertOk()->assertSee($answer)->assertDontSee($answer, false)
            ->assertDontSee(self::TEXT)->assertDontSee(self::QUESTION);
        $this->assertNoSubmittedTextInSession();
        Http::assertSentCount(1);
        [$request] = Http::recorded()->first();
        $this->assertSame('POST', $request->method());
        $this->assertSame(self::RESPONSES, $request->url());
        $this->assertTrue($request->isJson());
        $payload = $request->data();
        $this->assertEqualsCanonicalizing(['model', 'store', 'max_output_tokens', 'instructions', 'input'], array_keys($payload));
        $this->assertSame('qa-model', $payload['model']);
        $this->assertFalse($payload['store']);
        $this->assertSame(['texto' => self::TEXT, 'pregunta' => self::QUESTION],
            json_decode($payload['input'], true, flags: JSON_THROW_ON_ERROR));
        foreach ([$this->owner->email, $this->owner->name, $this->subscription->customer_id, $id, self::FILE_NAME,
            'Archivo exclusivo del titular QA', 'Dato extra QA'] as $private) {
            $this->assertStringNotContainsString($private, $request->body());
        }
    }

    public function test_other_tasks_do_not_send_a_question_left_in_the_form(): void
    {
        $this->fakeAnswer('Ejemplo de texto.');
        $this->actingAs($this->owner);
        foreach (['summary', 'terms'] as $task) {
            $this->post(route('klini.billing.ask'), ['task' => $task] + self::FORM)->assertOk();
            $this->assertNoSubmittedTextInSession();
        }
        Http::assertSentCount(2);
        foreach (Http::recorded() as [$request]) {
            $this->assertFalse($request['store']);
            $this->assertSame(['texto' => self::TEXT], json_decode($request['input'], true, flags: JSON_THROW_ON_ERROR));
        }
    }

    public function test_provider_failure_returns_a_safe_503_without_credentials_or_patient_text(): void
    {
        $key = config('klini-billing.openai_key');
        Http::fake([self::RESPONSES => Http::response(['error' => ['message' => 'Detalle interno QA '.$key]], 503)]);
        $this->actingAs($this->owner)->post(route('klini.billing.ask'), self::FORM)
            ->assertStatus(503)->assertSee('No se pudo completar la consulta.')
            ->assertDontSee('Detalle interno QA')->assertDontSee($key)
            ->assertDontSee(self::TEXT)->assertDontSee(self::QUESTION);
        $this->assertNoSubmittedTextInSession();
        $this->assertStringNotContainsString($key, serialize(session()->all()));
        Http::assertSentCount(1);
    }
}
