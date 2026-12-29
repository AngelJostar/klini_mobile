<?php

return [
    // Keep subscriptions independent of the prepaid wallet and its test credentials.
    'enabled' => env('KLINI_BILLING_ENABLED', false),
    'fulfillment_ready' => env('KLINI_BILLING_FULFILLMENT_READY', false),
    'live' => env('KLINI_BILLING_LIVE', false),
    'account' => env('KLINI_BILLING_ACCOUNT'),
    'price' => env('KLINI_BILLING_PRICE', env('KLINI_BILLING_LIVE', false) ? 'price_1Urj7C0GoWEDrPeXZxdjZdgK' : null),
    'product' => env('KLINI_BILLING_PRODUCT', env('KLINI_BILLING_LIVE', false) ? 'prod_VtW94fiOs3f1km' : null),
    'portal' => env('KLINI_BILLING_PORTAL', env('KLINI_BILLING_LIVE', false) ? 'bpc_1Urhs70GoWEDrPeXCPp6FtF8' : null),
    'secret' => env('KLINI_BILLING_SECRET'),
    'webhook_secret' => env('KLINI_BILLING_WEBHOOK_SECRET'),
    'webhook' => env('KLINI_BILLING_WEBHOOK'),
    // Farmasoma handles IVA outside Stripe. Its CFDI key is distinct from Stripe's txcd.
    'clave_prod_serv' => '43231500',
    'tax_mode' => env('KLINI_BILLING_TAX_MODE', 'external'),
    'tax_code' => env('KLINI_BILLING_TAX_CODE', 'txcd_10103000'),
    'openai_key' => env('KLINI_PLAN_OPENAI_KEY', env('OPENAI_API_KEY')),
    'openai_model' => env('KLINI_PLAN_OPENAI_MODEL', env('OPENAI_MODEL')),
];
