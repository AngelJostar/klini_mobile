<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('klini_subscriptions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->boolean('live');
            $table->string('account');
            $table->string('price');
            $table->string('product');
            $table->string('state', 24);
            $table->string('session_id')->nullable()->unique();
            $table->string('customer_id')->nullable()->unique();
            $table->string('subscription_id')->nullable()->unique();
            $table->unsignedBigInteger('paid_until')->nullable();
            $table->timestamp('accepted_at')->nullable();
            $table->json('checkout_params')->nullable();
            $table->timestamps();
            $table->boolean('current_slot')->nullable()->default(true);
            $table->unique(['user_id', 'live', 'account', 'current_slot'], 'klini_one_current_plan');
        });

        Schema::create('klini_billing_events', function (Blueprint $table) {
            $table->string('event_id')->primary();
            $table->string('kind');
            $table->string('review_customer')->nullable()->index();
            $table->boolean('live');
            $table->timestamp('recorded_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('klini_billing_events');
        Schema::dropIfExists('klini_subscriptions');
    }
};
