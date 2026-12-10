import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';

type Plugin = string | [string, Record<string, unknown>?];
type Config = {
  plugins?: Plugin[];
  extra?: Record<string, unknown>;
  ios?: { infoPlist?: Record<string, unknown>; [key: string]: unknown };
  [key: string]: unknown;
};
type GeneratedConfig = Config & {
  plugins: Plugin[];
  extra: Record<string, unknown>;
  ios: { infoPlist: Record<string, unknown>; [key: string]: unknown };
};
const require = createRequire(import.meta.url);
const appConfig = require('../app.config.js') as (input: { config: Config }) => GeneratedConfig;
const MODE = 'EXPO_PUBLIC_PAYMENTS_MODE';
const MERCHANT = 'EXPO_PUBLIC_APPLE_MERCHANT_ID';
const PUBLIC_KEY = 'EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY';
const API = 'EXPO_PUBLIC_PAYMENTS_API_URL';
const TEST_API = 'EXPO_PUBLIC_PAYMENTS_TEST_API_URL';
const PROFILE = 'EAS_BUILD_PROFILE';
const NO_DOTENV = 'EXPO_NO_DOTENV';
const NO_CLIENT_ENV = 'EXPO_NO_CLIENT_ENV_VARS';
const PUBLIC_SECRET = 'EXPO_PUBLIC_STRIPE_SECRET_KEY';
const PUBLIC_TOKEN = 'EXPO_PUBLIC_PAYMENTS_DEV_TOKEN';
const PUBLIC_PRIVATE = 'EXPO_PUBLIC_STRIPE_PRIVATE_KEY';
const PUBLIC_ACCESS = 'EXPO_PUBLIC_ACCESS_KEY_ID';
const PUBLIC_URL = 'EXPO_PUBLIC_KLINI_AI_URL';
const publicVariables = [MODE, MERCHANT, PUBLIC_KEY, API, TEST_API, PROFILE, NO_DOTENV, NO_CLIENT_ENV, PUBLIC_SECRET, PUBLIC_TOKEN, PUBLIC_PRIVATE, PUBLIC_ACCESS, PUBLIC_URL] as const;
const merchant = 'merchant.mx.klini.review';
const testKey = 'pk_test_syntheticPublishable123456';
const liveKey = 'pk_live_syntheticPublishable123456';

/** No dotenv or private configuration: isolate build inputs, then restore. */
function configured(env: Partial<Record<typeof publicVariables[number], string>> = {}, config: Config = {}): GeneratedConfig {
  const previous = publicVariables.map(name => [name, process.env[name]] as const);
  try {
    for (const name of publicVariables) {
      const value = env[name];
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    return appConfig({ config });
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

function options(config: GeneratedConfig, name: string): Record<string, unknown> {
  const matches = config.plugins.filter(plugin => (Array.isArray(plugin) ? plugin[0] : plugin) === name);
  assert.equal(matches.length, 1, `${name} must be configured exactly once`);
  assert.ok(Array.isArray(matches[0]));
  return matches[0][1] ?? {};
}

test('payment config defaults to TEST without requiring a public key or enabling an Apple merchant', () => {
  const output = configured();
  assert.equal(output.extra.walletPaymentMode, 'test');
  assert.equal(output.extra.walletPaymentMerchantIdentifier, '');
  assert.deepEqual(options(output, 'expo-build-properties'), { ios: { useFrameworks: 'dynamic' } });
  assert.equal(output.plugins.some(plugin => (Array.isArray(plugin) ? plugin[0] : plugin) === '@stripe/stripe-react-native'), false);
  assert.equal(output.ios.infoPlist.CFBundleAllowMixedLocalizations, true);
  assert.deepEqual(output.ios.infoPlist.CFBundleLocalizations, ['es']);
});

test('existing embedded TEST configuration retains its merchant and does not opt into LIVE', () => {
  for (const mode of [undefined, 'test']) {
    const output = configured({ [MODE]: mode, [MERCHANT]: merchant, [PUBLIC_KEY]: testKey });
    assert.equal(output.extra.walletPaymentMode, 'test');
    assert.equal(output.extra.walletPaymentMerchantIdentifier, merchant);
    assert.deepEqual(options(output, '@stripe/stripe-react-native'), { merchantIdentifier: merchant, enableGooglePay: false });
  }
});

test('LIVE requires an explicit mode but accepts backend-supplied keys without embedding one', () => {
  const withoutKey = configured({ [MODE]: 'live', [MERCHANT]: merchant });
  assert.equal(withoutKey.extra.walletPaymentMode, 'live');
  assert.equal(withoutKey.extra.walletPaymentMerchantIdentifier, merchant);
  assert.deepEqual(options(withoutKey, '@stripe/stripe-react-native'), { merchantIdentifier: merchant, enableGooglePay: false });
  assert.equal(Object.hasOwn(withoutKey.extra, 'publishableKey'), false);
  assert.equal(Object.hasOwn(withoutKey.extra, 'stripePublishableKey'), false);
  assert.equal(configured({ [MODE]: 'live', [MERCHANT]: merchant, [PUBLIC_KEY]: liveKey }).extra.walletPaymentMode, 'live');
  assert.throws(() => configured({ [MODE]: 'live', [MERCHANT]: merchant, [PUBLIC_KEY]: testKey }));
});

const liveProfile = JSON.parse(readFileSync(new URL('../eas.json', import.meta.url), 'utf8')).build['payments-live'];
const liveBuild = { ...liveProfile.env, [PROFILE]: 'payments-live' };

test('dedicated LIVE profile selects the authenticated production wallet and signed iPhone merchant', () => {
  assert.equal(liveProfile.extends, undefined, 'must not inherit disabled client variables from standalone');
  assert.equal(liveProfile.environment, 'production');
  assert.equal(liveProfile.developmentClient, false);
  assert.equal(liveProfile.distribution, 'internal');
  assert.equal(liveProfile.autoIncrement, true);
  assert.equal(liveProfile.ios.simulator, false);
  assert.equal(liveProfile.ios.buildConfiguration, 'Release');
  const output = configured(liveBuild);
  assert.equal(output.extra.walletPaymentMode, 'live');
  assert.equal(output.extra.walletPaymentMerchantIdentifier, merchant);
  assert.deepEqual(options(output, '@stripe/stripe-react-native'), { merchantIdentifier: merchant, enableGooglePay: false });
  assert.equal(liveBuild[API], 'https://klini.us/api/mobile/v1');
  assert.equal(liveBuild[PUBLIC_KEY], undefined);
});

test('LIVE release rejects a missing or different origin, mode or merchant before creating a bundle', () => {
  for (const [name, values] of [
    [API, ['', 'http://klini.us/api/mobile/v1', 'https://other.example/api/mobile/v1', 'https://klini.us/api/mobile/v1?mode=test']],
    [MODE, ['', 'test']],
    [MERCHANT, ['', 'merchant.other.account']],
  ] as const) for (const value of values) assert.throws(() => configured({ ...liveBuild, [name]: value }));
  for (const value of ['1', 'true', 'yes']) assert.throws(() => configured({ ...liveBuild, [NO_CLIENT_ENV]: value }));
  for (const value of ['', '0']) assert.throws(() => configured({ ...liveBuild, [NO_DOTENV]: value }));
  for (const value of [undefined, '', '0', 'false']) assert.equal(configured({ ...liveBuild, [NO_CLIENT_ENV]: value }).extra.walletPaymentMode, 'live');
});

test('LIVE release cannot embed a Stripe key, developer endpoint or public credential', () => {
  for (const [name, value] of [
    [PUBLIC_KEY, testKey], [PUBLIC_KEY, liveKey],
    [TEST_API, 'http://192.168.1.10:8099'],
    [PUBLIC_SECRET, 'synthetic-private-key'], [PUBLIC_TOKEN, 'synthetic-development-token'],
  ] as const) assert.throws(() => configured({ ...liveBuild, [name]: value }));
});

test('LIVE release rejects private credential aliases and secret values without reflecting them in errors', () => {
  const credentials = [
    [PUBLIC_PRIVATE, 'synthetic-private-value'], [PUBLIC_ACCESS, 'synthetic-access-value'],
    ...['sk_live_', 'sk_test_', 'rk_live_', 'rk_test_', 'whsec_'].map(prefix => [PUBLIC_URL, prefix + 'syntheticCredentialOnlyForTests']),
    [PUBLIC_URL, '  -----BEGIN PRIVATE KEY-----\nsynthetic\n-----END PRIVATE KEY-----'],
    [PUBLIC_URL, '-----BEGIN RSA PRIVATE KEY-----\nsynthetic\n-----END RSA PRIVATE KEY-----'],
    [PUBLIC_URL, '-----BEGIN EC PRIVATE KEY-----\nsynthetic\n-----END EC PRIVATE KEY-----'],
    [PUBLIC_URL, '-----BEGIN ENCRYPTED PRIVATE KEY-----\nsynthetic\n-----END ENCRYPTED PRIVATE KEY-----'],
  ];
  for (const [name, value] of credentials) assert.throws(() => configured({ ...liveBuild, [name]: value }), error => {
    assert.ok(error instanceof Error);
    assert.equal(error.message.includes(value), false, 'configuration errors must omit credential values');
    return true;
  });
});

test('malformed payment modes, keys and merchants fail closed, including LIVE keys in TEST', () => {
  for (const mode of ['LIVE', 'TEST', 'production', 'sandbox', ' ', 'live,test']) assert.throws(() => configured({ [MODE]: mode }));
  for (const mode of [undefined, 'test']) assert.throws(() => configured({ [MODE]: mode, [PUBLIC_KEY]: liveKey }));
  for (const publicKey of ['public-invalid', 'pk_test_short', 'pk_live_short', 'pk_test_invalid-key-123456']) {
    assert.throws(() => configured({ [PUBLIC_KEY]: publicKey }));
    assert.throws(() => configured({ [MODE]: 'live', [PUBLIC_KEY]: publicKey }));
  }
  for (const invalidMerchant of ['merchant.', 'mx.klini.review', 'merchant.mx/klini', `merchant.${'a'.repeat(202)}`]) assert.throws(() => configured({ [MERCHANT]: invalidMerchant }));
});

test('payment plugins deduplicate and merge existing iOS, Android and unrelated options', () => {
  const unrelated: Plugin = ['expo-camera', { cameraPermission: 'Permiso existente' }];
  const input: Config = {
    name: 'Klini', scheme: 'klini-review', android: { package: 'mx.klini.review' },
    plugins: [
      'expo-font', unrelated,
      '@stripe/stripe-react-native', ['@stripe/stripe-react-native', { merchantIdentifier: 'merchant.old.value', enableGooglePay: true }],
      'expo-build-properties',
      ['expo-build-properties', { customOption: 'keep', ios: { useFrameworks: 'static', deploymentTarget: '16.0' }, android: { minSdkVersion: 26 } }],
      ['expo-build-properties', { otherOption: true, ios: { buildReactNativeFromSource: true }, android: { compileSdkVersion: 36 } }],
    ],
  };
  const before = structuredClone(input);
  const output = configured({ [MERCHANT]: merchant }, input);
  assert.deepEqual(input, before, 'configuration must not mutate its input');
  assert.deepEqual(output.plugins.slice(0, 2), ['expo-font', unrelated]);
  assert.deepEqual(options(output, '@stripe/stripe-react-native'), { merchantIdentifier: merchant, enableGooglePay: false });
  assert.deepEqual(options(output, 'expo-build-properties'), {
    customOption: 'keep', otherOption: true,
    ios: { useFrameworks: 'dynamic', deploymentTarget: '16.0', buildReactNativeFromSource: true },
    android: { minSdkVersion: 26, compileSdkVersion: 36 },
  });
  assert.equal(output.name, 'Klini'); assert.equal(output.scheme, 'klini-review');
  assert.deepEqual(output.android, { package: 'mx.klini.review' });
});

test('Spanish PaymentSheet localization preserves other locales, Info.plist fields and extra values', () => {
  const output = configured({ [MODE]: 'test', [MERCHANT]: merchant }, {
    extra: { existing: { keep: true }, walletPaymentMode: 'live', walletPaymentMerchantIdentifier: 'merchant.old.value' },
    ios: { bundleIdentifier: 'mx.klini.review', supportsTablet: false, infoPlist: {
      CFBundleAllowMixedLocalizations: false, CFBundleLocalizations: ['en', 'fr', 'es', 'en'],
      NSCameraUsageDescription: 'Texto existente', NSAppTransportSecurity: { NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: true },
    } },
  });
  assert.deepEqual(output.extra, { existing: { keep: true }, walletPaymentMode: 'test', walletPaymentMerchantIdentifier: merchant });
  assert.equal(output.ios.bundleIdentifier, 'mx.klini.review'); assert.equal(output.ios.supportsTablet, false);
  assert.equal(output.ios.infoPlist.CFBundleAllowMixedLocalizations, true);
  assert.deepEqual(output.ios.infoPlist.CFBundleLocalizations, ['en', 'fr', 'es']);
  assert.equal(output.ios.infoPlist.NSCameraUsageDescription, 'Texto existente');
  assert.deepEqual(output.ios.infoPlist.NSAppTransportSecurity, { NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: true });
});
