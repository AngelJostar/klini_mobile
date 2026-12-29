import { chromium, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createDemoState } from '../src/domain/seed';
import { hydrateState, STORAGE_KEY, validateAppState } from '../src/domain/reducer';
import type { AppState } from '../src/domain/types';

// Isolated UI fixtures only. This never contacts Stripe, authenticated APIs, or native payment SDKs.
const origin = 'http://127.0.0.1:8097';
const output = resolve('test-results/subscription-upgrade');
const fixedTime = '2026-11-12T18:00:00.000Z';
const readonlyRoute = resolve('src/app/subscription-upgrade-qa.tsx');
const readonlySource = `// TEMPORARY: generated and removed by scripts/verify-subscription-upgrade.ts.
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import SubscriptionPackagesPanel from '../components/SubscriptionPackagesPanel';
export default function SubscriptionUpgradeQA() {
  const [open, setOpen] = useState(true);
  return <View style={{ flex: 1, paddingTop: 30, paddingBottom: 20, backgroundColor: 'white' }}>{open ? <SubscriptionPackagesPanel onBack={() => setOpen(false)} onClose={() => setOpen(false)} previewOnly={true} /> : <Text testID="subscription-readonly-closed">Panel cerrado</Text>}</View>;
}
`;
const viewports = [{ width: 393, height: 852 }, { width: 320, height: 640 }, { width: 320, height: 400 }];
const orderedPlans = [
  { id: 'free', name: 'Gratuita', price: 0 },
  { id: 'basic', name: 'Básica', price: 50 },
  { id: 'pro', name: 'Pro', price: 99 },
  { id: 'integrated-ai', name: 'IA Integrada', price: 199 },
  { id: 'ai-max', name: 'IA MAX', price: 299 },
];
type ProbeWindow = Window & { __subscriptionWrites?: number };
type Run = { context: BrowserContext; page: Page; before: AppState; errors: string[]; forbidden: string[] };

async function open(browser: Browser, viewport: typeof viewports[number], path: '/wallet' | '/subscription-upgrade-qa'): Promise<Run> {
  const demo = createDemoState(new Date(fixedTime));
  const { state: before, error } = hydrateState(JSON.stringify(demo), demo);
  if (error || !validateAppState(before) || !before.aiSubscription || before.subscriptionPlan || !before.wallet) {
    throw new Error('Invalid synthetic Pro subscription fixture.');
  }
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const forbidden: string[] = [], errors: string[] = [];
  let watchingCatalog = false;
  await context.route('**/*', route => {
    const request = route.request(), url = new URL(request.url());
    // The wallet refreshes its token balance on mount, independently of the catalog.
    if (!watchingCatalog && request.method() === 'GET' && url.pathname.endsWith('/wallet/tokens')) {
      return route.fulfill({ status: 503, json: {} });
    }
    // Expo loads local icon fonts via fetch the first time a plan badge appears.
    const dataRequest = ['fetch', 'xhr', 'ping'].includes(request.resourceType()) && !url.pathname.endsWith('.ttf');
    if (url.origin === origin && request.method() === 'GET' && !(watchingCatalog && dataRequest)) return route.continue();
    forbidden.push(request.method() + ' ' + url.origin + url.pathname);
    return route.abort();
  });
  await context.addInitScript(({ key, state }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state));
  }, { key: STORAGE_KEY, state: before });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', cause => errors.push(cause.stack || cause.message));
  page.on('requestfailed', req => errors.push(new URL(req.url()).pathname + ' ' + req.failure()?.errorText));
  page.on('response', res => {
    if (res.status() >= 400 && !new URL(res.url()).pathname.endsWith('/wallet/tokens')) errors.push(new URL(res.url()).pathname + ' ' + res.status());
  });
  await page.clock.setFixedTime(new Date(fixedTime));
  await page.goto(origin + path, { waitUntil: 'domcontentloaded', timeout: 120000 });
  const entry = path === '/wallet' ? 'wallet-packages-open' : 'subscription-packages';
  await expect(page.getByTestId(entry)).toBeVisible({ timeout: 120000 });
  watchingCatalog = true;
  await page.evaluate(key => {
    const original = Storage.prototype.setItem;
    const probe = Object.assign(window, { __subscriptionWrites: 0 });
    Storage.prototype.setItem = function (storageKey: string, value: string) {
      if (this === localStorage && storageKey === key) probe.__subscriptionWrites++;
      return original.call(this, storageKey, value);
    };
  }, STORAGE_KEY);
  return { context, page, before, errors, forbidden };
}

async function untouched({ page, before, errors, forbidden }: Run) {
  const snapshot = await page.evaluate(key => ({
    state: JSON.parse(localStorage.getItem(key) ?? 'null') as AppState,
    writes: (window as ProbeWindow).__subscriptionWrites,
  }), STORAGE_KEY);
  expect(snapshot.state).toEqual(before);
  expect(snapshot.writes).toBe(0);
  expect(forbidden).toEqual([]);
  expect(errors).toEqual([]);
}

async function noPaymentControls(page: Page) {
  const panel = page.getByTestId('subscription-packages');
  await expect(panel.locator('input, [role="radio"], [role="checkbox"]')).toHaveCount(0);
  await expect(panel.getByTestId(/^subscription-(?:payment-|checkout-(?:apple-pay|visa|mastercard|pay|simulate|success)|upgrade-(?:continue|confirm|success))/)).toHaveCount(0);
  await expect(panel.getByRole('button', { name: /apple pay|\bvisa\b|mastercard|simular|pagar|activar/i })).toHaveCount(0);
}

async function allPlansInPriceOrder(page: Page) {
  const list = page.getByTestId('subscription-plan-list');
  await expect(list).toBeVisible();
  await expect(page.getByTestId('subscription-all-plans')).toHaveCount(0);
  await expect(list.locator('[data-testid^="subscription-package-"][data-testid$="-name"]')).toHaveText(orderedPlans.map(plan => plan.name));
  await expect(list.locator('[data-testid^="subscription-package-"][data-testid$="-price"]')).toHaveText(orderedPlans.map(plan => `$${plan.price} MXN / mes`));
  for (const plan of orderedPlans) await expect(list.getByTestId('subscription-package-' + plan.id)).toHaveCount(1);
}

async function layout(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  const panel = page.getByTestId('subscription-packages'), viewport = page.viewportSize()!;
  const bounds = await panel.boundingBox(); expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(-1); expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(bounds!.y).toBeGreaterThanOrEqual(-1); expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height + 1);
  expect(await panel.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
}

async function snapshot(page: Page, name: string) {
  await layout(page);
  await page.screenshot({ path: resolve(output, name + '.png') });
}

async function demoScenario(browser: Browser, viewport: typeof viewports[number], overviewOnly: boolean) {
  const run = await open(browser, viewport, '/wallet');
  const { page } = run;
  const size = viewport.width + 'x' + viewport.height;
  const start = page.getByTestId('subscription-upgrade-start');
  const title = page.getByTestId('subscription-upgrade-title');
  const done = page.getByTestId('subscription-checkout-done');
  await page.getByTestId('wallet-packages-open').click();
  await allPlansInPriceOrder(page);
  await expect(title).toHaveText('Tu suscripción');
  await expect(page.getByTestId('subscription-current-plan')).toContainText('Pro');
  await expect(page.getByTestId('subscription-next-plan')).toContainText('IA Integrada');
  await expect(start).toBeEnabled();
  await expect(start).toHaveText('Ver siguiente plan');
  await expect(start).toBeInViewport({ ratio: 1 });
  await noPaymentControls(page);
  await snapshot(page, 'overview-' + size);
  await untouched(run);

  if (!overviewOnly) {
    for (const exit of ['done', 'back', 'escape']) {
      await start.click();
      await expect(title).toHaveText('Detalle del plan');
      await expect(page.getByTestId('subscription-checkout-plan')).toHaveText('IA Integrada');
      await expect(page.getByTestId('subscription-checkout-amount')).toHaveText('$199 MXN');
      await expect(page.getByTestId('subscription-purchase-status')).toContainText('no está disponible');
      await expect(done).toBeEnabled();
      await noPaymentControls(page);
      await untouched(run);
      if (exit === 'done') {
        await done.scrollIntoViewIfNeeded();
        await expect(done).toBeInViewport({ ratio: 0.99 });
        await snapshot(page, 'detail-' + size);
        await done.click();
      } else if (exit === 'back') {
        await page.getByTestId('subscription-upgrade-back').click();
      } else {
        await page.keyboard.press('Escape');
      }
      await expect(title).toHaveText('Tu suscripción');
      await expect(done).toBeHidden();
      await allPlansInPriceOrder(page);
      await expect(page.getByTestId('subscription-current-plan')).toContainText('Pro');
      await untouched(run);
    }
  }
  await page.getByTestId('subscription-upgrade-back').click();
  await expect(page.getByTestId('wallet-subscription-current')).toHaveText('Pro');
  await expect(page.getByTestId('wallet-balance')).toHaveText('$860.00');
  await untouched(run);
  await run.context.close();
  return { viewport, scenario: overviewOnly ? 'catalog' : 'next-plan-detail-and-return', noStateChanges: true };
}

async function readonlyScenario(browser: Browser) {
  const run = await open(browser, viewports[0], '/subscription-upgrade-qa');
  const { page } = run;
  await allPlansInPriceOrder(page);
  await expect(page.getByText('Planes de Klini', { exact: true })).toBeVisible();
  await expect(page.getByTestId('subscription-current-plan').getByText('Plan de ejemplo', { exact: true })).toBeVisible();
  await expect(page.getByTestId('subscription-next-plan').getByText('SIGUIENTE NIVEL', { exact: true })).toBeVisible();
  await expect(page.getByText('Comparación de planes de ejemplo', { exact: true })).toBeVisible();
  await expect(page.getByText('Un plan para toda tu cuenta', { exact: true })).toHaveCount(0);
  const start = page.getByTestId('subscription-upgrade-start');
  await expect(start).toBeDisabled();
  await start.evaluate(element => (element as HTMLElement).click());
  await expect(page.getByTestId('subscription-checkout-plan')).toHaveCount(0);
  await noPaymentControls(page);
  await snapshot(page, 'connected-catalog-readonly');
  await page.getByTestId('subscription-upgrade-close').click();
  await expect(page.getByTestId('subscription-readonly-closed')).toBeVisible();
  await untouched(run);
  await run.context.close();
  return { scenario: 'connected-catalog-readonly', noStateChanges: true };
}

async function main() {
  await mkdir(output, { recursive: true });
  await writeFile(readonlyRoute, readonlySource, { encoding: 'utf8', flag: 'wx' });
  let browser: Browser | undefined;
  const results: Record<string, unknown>[] = [];
  const overviewOnly = process.argv.includes('--overview-only');
  const reportFile = resolve(output, overviewOnly ? 'overview-result.json' : 'result.json');
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    for (const viewport of viewports) results.push(await demoScenario(browser, viewport, overviewOnly));
    results.push(await readonlyScenario(browser));
    await writeFile(reportFile, JSON.stringify({ passed: true, syntheticOnly: true, noExternalTraffic: true, noNativePayments: true, unchangedLegacyAiAndWallet: true, results }, null, 2));
    console.log('Subscription catalog QA passed for ' + results.length + ' isolated scenarios.');
  } catch (error) {
    const page = browser?.contexts().flatMap(context => context.pages()).at(-1);
    if (page) await page.screenshot({ path: resolve(output, 'failure.png') }).catch(() => undefined);
    await writeFile(reportFile, JSON.stringify({ passed: false, completed: results, error: error instanceof Error ? error.message : String(error) }, null, 2)); throw error;
  } finally {
    await browser?.close();
    if (await readFile(readonlyRoute, 'utf8') === readonlySource) await unlink(readonlyRoute);
    else throw new Error('The temporary subscription QA route changed externally; it was not removed.');
  }
}
void main().catch(error => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
