import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';

const require = createRequire(import.meta.url);
const scriptPath = fileURLToPath(new URL('../scripts/eas-build-ios-test.cjs', import.meta.url));
const source = readFileSync(scriptPath, 'utf8');
type Launch = { executable: string; args: string[]; options: { cwd: string; env: Record<string, string>; shell: boolean } };

/** Execute only the wrapper in an isolated VM: its child process is recorded, never launched. */
function command(profile?: string, env: Record<string, string> = {}, additionalArgs: string[] = [], launches: Launch[] = []) {
  const child = { once: () => child };
  const isolatedProcess = {
    execPath: process.execPath, argv: [process.execPath, scriptPath, ...(profile ? [profile] : []), ...additionalArgs],
    env: { npm_execpath: process.execPath, ...env }, exitCode: 0,
  };
  const load = (name: string) => {
    if (name === 'node:child_process') return { spawn: (executable: string, args: string[], options: Launch['options']) => { launches.push({ executable, args, options }); return child; } };
    if (name === './payment-build-config.cjs') return require('../scripts/payment-build-config.cjs');
    return require(name);
  };
  new Script(source, { filename: scriptPath }).runInNewContext({ require: load, __dirname: path.dirname(scriptPath), process: isolatedProcess, console });
  return launches;
}

test('LIVE build command launches only the app archive with explicit public configuration and frozen credentials', () => {
  const launches = command('payments-live');
  assert.equal(launches.length, 1);
  const launch = launches[0];
  assert.equal(launch.executable, process.execPath);
  assert.deepEqual(Array.from(launch.args), [process.execPath, 'exec', '--yes', '--package=eas-cli@latest', '--', 'eas', 'build', '--platform', 'ios', '--profile', 'payments-live', '--non-interactive', '--freeze-credentials', '--no-wait']);
  assert.equal(launch.options.shell, false);
  assert.equal(launch.options.env.EAS_NO_VCS, '1');
  assert.equal(launch.options.env.EAS_PROJECT_ROOT, launch.options.cwd);
  assert.equal(launch.options.env.EAS_BUILD_PROFILE, 'payments-live');
  assert.equal(launch.options.env.EXPO_NO_DOTENV, '1');
  assert.equal(launch.options.env.EXPO_PUBLIC_PAYMENTS_API_URL, 'https://klini.us/api/mobile/v1');
  assert.equal(launch.options.env.EXPO_PUBLIC_PAYMENTS_MODE, 'live');
  assert.equal(launch.options.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY, undefined);
});

test('LIVE command fails before any child process for inherited diagnostic credentials or disabled public variables', () => {
  const invalidEnvironments: Record<string, string>[] = [
    { EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY: 'pk_test_syntheticPublishable123456' },
    { EXPO_PUBLIC_PAYMENTS_TEST_API_URL: 'http://192.168.1.10:8099' },
    { EXPO_PUBLIC_PAYMENTS_DEV_TOKEN: 'synthetic-development-token' },
    { EXPO_NO_CLIENT_ENV_VARS: '1' },
  ];
  for (const env of invalidEnvironments) assert.throws(() => command('payments-live', env));
});

test('LIVE command rejects public private-key aliases and disguised secret values before spawning EAS', () => {
  const invalidEnvironments: Record<string, string>[] = [
    { EXPO_PUBLIC_STRIPE_PRIVATE_KEY: 'synthetic-private-value' },
    { EXPO_PUBLIC_STORAGE_ACCESS_KEY_ID: 'synthetic-access-value' },
    ...['sk_live_', 'sk_test_', 'rk_live_', 'rk_test_', 'whsec_'].map(prefix => ({ EXPO_PUBLIC_KLINI_AI_URL: prefix + 'syntheticCredentialOnlyForTests' })),
    { EXPO_PUBLIC_KLINI_AI_URL: '-----BEGIN PRIVATE KEY-----\nsynthetic\n-----END PRIVATE KEY-----' },
    { EXPO_PUBLIC_KLINI_AI_URL: '-----BEGIN RSA PRIVATE KEY-----\nsynthetic\n-----END RSA PRIVATE KEY-----' },
  ];
  for (const env of invalidEnvironments) {
    const launches: Launch[] = [];
    assert.throws(() => command('payments-live', env, [], launches), error => {
      assert.ok(error instanceof Error);
      for (const value of Object.values(env)) assert.equal(error.message.includes(value), false, 'build errors must omit credential values');
      return true;
    });
    assert.equal(launches.length, 0, 'no EAS process may start with a public credential');
  }
});

test('existing development and TEST aliases retain their explicit profile and reject arbitrary CLI options', () => {
  assert.ok(command()[0].args.includes('development'));
  assert.ok(command('payments-test')[0].args.includes('payments-test'));
  assert.throws(() => command('production'));
  assert.throws(() => command('payments-live', {}, ['--clear-cache']));
  const scripts = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts;
  assert.equal(scripts['build:ios:test'], 'node ./scripts/eas-build-ios-test.cjs');
  assert.equal(scripts['build:ios:payments-test'], 'node ./scripts/eas-build-ios-test.cjs payments-test');
  assert.equal(scripts['build:ios:payments-live'], 'node ./scripts/eas-build-ios-test.cjs payments-live');
});
