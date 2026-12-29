<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class KliniSubscription extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';
    protected $casts = ['live' => 'boolean', 'checkout_params' => 'array', 'paid_until' => 'integer'];
    protected $hidden = ['checkout_params', 'session_id', 'subscription_id', 'customer_id'];

    public static function forUser(User $user): ?self
    {
        return self::where('user_id', $user->getKey())
            ->where('current_slot', true)
            ->where('live', config('klini-billing.live'))
            ->where('account', config('klini-billing.account'))->first();
    }

    public function hasAccess(): bool
    {
        return $this->current_slot && $this->state === 'active' && $this->paid_until > now()->timestamp
            && $this->live === config('klini-billing.live')
            && $this->account === config('klini-billing.account')
            && $this->product === config('klini-billing.product')
            && ($this->live || ! app()->isProduction());
    }
}
