import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { captureProfile } from '../src/domain/family';
import { STORAGE_KEY, validateAppState } from '../src/domain/reducer';
import type { AppState } from '../src/domain/types';

const metro = 'http://127.0.0.1:8096', origin = 'http://127.0.0.1:8108';
const output = 'test-results/health-options-accept', fixturePath = 'tmp/health-options-accept-fixture.tmp.tsx';
const heart = 'HKQuantityTypeIdentifierHeartRate', steps = 'HKQuantityTypeIdentifierStepCount';
const fixture = `import React from 'react';
import {AppRegistry,AppState,Platform} from 'react-native';
import Constants from 'expo-constants';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {AppProvider} from '../src/state/store';
import BodyParametersScreen from '../src/screens/BodyParametersScreen';
if(new URLSearchParams(location.search).has('go')){Object.defineProperty(Platform,'OS',{value:'ios',configurable:true});Object.defineProperty(Constants,'executionEnvironment',{value:'storeClient',configurable:true});}
Object.defineProperty(AppState,'currentState',{value:'active',configurable:true});
function Fixture(){return <SafeAreaProvider><AppProvider><BodyParametersScreen onClose={()=>{}}/></AppProvider></SafeAreaProvider>;}
AppRegistry.registerComponent('HealthOptionsAcceptQA',()=>Fixture);AppRegistry.runApplication('HealthOptionsAcceptQA',{rootTag:document.getElementById('root')});`;

function makeState(): AppState {
  const state = createDemoState(new Date('2026-11-30T12:00:00-06:00'));
  state.profile = { ...state.profile, id: 'qa-health-simple-owner', name: 'Titular ficticio QA Salud' };
  state.appointments = []; state.policies = []; state.claims = []; state.medications = []; state.messages = []; state.favorites = []; state.records = [];
  state.medicationCare = { treatments: [], takes: [], alerts: [] }; state.medicationReminderDemoVersion = 1;
  state.aiSubscription = undefined; state.subscriptionPlan = undefined; state.pharmacy = undefined;
  state.settings.appleHealth = { ownerId: state.profile.id, enabled: false, selected: [heart], requested: [heart], sources: { [heart]: { name: 'Reloj guardado QA', bundleIdentifier: 'qa.health.watch' } } };
  state.family = { ownerId: state.profile.id, profiles: { [state.profile.id]: captureProfile(state, 'Perfil principal') } };
  expect(validateAppState(state)).toBe(true);
  return state;
}
const state = makeState();
const id = (page: Page, value: string) => page.getByTestId(value);
const readState = (page: Page): Promise<AppState> => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);
async function geometry(page: Page) {
  const result = await page.evaluate(() => {
    const panel = document.querySelector<HTMLElement>('[data-testid="apple-health-options-popup"]')!;
    const accept = document.querySelector<HTMLElement>('[data-testid="apple-health-connect"]')!;
    const box = panel.getBoundingClientRect(), button = accept.getBoundingClientRect();
    const rows = [...panel.querySelectorAll<HTMLElement>('[data-testid^="apple-health-parameter-row-"]')].map(row => ({ id: row.dataset.testid, height: row.getBoundingClientRect().height }));
    return { panel: { left: box.left, top: box.top, right: box.right, bottom: box.bottom }, accept: { top: button.top, bottom: button.bottom, width: button.width, height: button.height, inScroll: !!accept.closest('[data-testid="apple-health-options"]') }, rows, viewport: { width: innerWidth, height: innerHeight }, overflow: document.documentElement.scrollWidth > innerWidth };
  });
  expect(result.panel.left).toBeGreaterThanOrEqual(15); expect(result.panel.top).toBeGreaterThanOrEqual(15); expect(result.panel.right).toBeLessThanOrEqual(result.viewport.width - 15); expect(result.panel.bottom).toBeLessThanOrEqual(result.viewport.height - 15);
  expect(result.accept.top).toBeGreaterThanOrEqual(result.panel.top); expect(result.accept.bottom).toBeLessThanOrEqual(result.panel.bottom); expect(result.accept.height).toBeGreaterThanOrEqual(44); expect(result.accept.width).toBeGreaterThanOrEqual(44); expect(result.accept.inScroll).toBe(false);
  expect(result.rows).toHaveLength(5); for (const row of result.rows) { expect(row.height).toBeGreaterThanOrEqual(44); expect(Math.abs(row.height - result.rows[0].height)).toBeLessThanOrEqual(.5); }
  expect(result.overflow).toBe(false);
  return result;
}
async function main() {
  await mkdir(output, { recursive: true }); await writeFile(fixturePath, fixture, { flag: 'wx' });
  const server = createServer(async (request, response) => {
    try {
      if (request.url?.startsWith('/assets/')) { const asset = await fetch(metro + request.url); response.setHeader('Content-Type', asset.headers.get('content-type') || 'application/octet-stream'); response.end(Buffer.from(await asset.arrayBuffer())); return; }
      response.setHeader('Content-Type', 'text/html;charset=utf-8');
      response.end('<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{margin:0;width:100%;height:100%;overflow:hidden}#root{display:flex;flex-direction:column}</style><div id="root"></div><script src="' + metro + '/tmp/health-options-accept-fixture.tmp.bundle?platform=web&dev=true&hot=false&lazy=false"></script></html>');
    } catch { response.statusCode = 502; response.end(); }
  });
  let browser: Browser | undefined, page: Page | undefined;
  const results: unknown[] = [];
  try {
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(8108, '127.0.0.1', resolve); });
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const cases = [{ width: 393, height: 852, runtime: 'web' }, { width: 320, height: 640, runtime: 'web' }, { width: 320, height: 400, runtime: 'web' }, { width: 393, height: 852, runtime: 'go' }];
    for (const testCase of cases) {
      const context = await browser.newContext({ viewport: testCase, timezoneId: 'America/Mexico_City', reducedMotion: 'reduce' });
      const errors: string[] = [], forbidden: string[] = [];
      await context.route('**/*', async route => { const req = route.request(), url = new URL(req.url()); if (![metro, origin].includes(url.origin) || req.method() !== 'GET') { forbidden.push(req.method() + ' ' + url.origin + url.pathname); await route.abort(); } else await route.continue(); });
      await context.addInitScript(({ state, key }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state)); }, { state, key: STORAGE_KEY });
      page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
      await page.goto(origin + (testCase.runtime === 'go' ? '?go' : '')); await expect(id(page, 'linked-devices-open')).toBeVisible({ timeout: 90000 }); await page.evaluate(() => document.fonts.ready);
      const before = await page.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
      await id(page, 'linked-devices-open').click(); await id(page, 'apple-health-toggle').locator('input').click();
      await expect(id(page, 'apple-health-parameters')).toBeVisible();
      await expect(id(page, 'apple-health-options-popup').getByRole('switch')).toHaveCount(5);
      await expect(id(page, 'apple-health-connect')).toHaveText('Aceptar'); await expect(id(page, 'apple-health-connect')).toBeEnabled();
      await expect(id(page, 'apple-health-availability')).toHaveCount(0); await expect(page.locator('[data-testid^="apple-health-source-open-"]')).toHaveCount(0);
      await expect(id(page, 'apple-health-parameters')).not.toContainText('Solo lectura'); await expect(id(page, 'apple-health-parameters')).not.toContainText('Expo Go');
      const info = await geometry(page);
      await page.screenshot({ path: output + '/main-' + testCase.width + 'x' + testCase.height + '-' + testCase.runtime + '.png' });
      const heartToggle = id(page, 'apple-health-category-' + heart).locator('input'), stepToggle = id(page, 'apple-health-category-' + steps).locator('input');
      await expect(heartToggle).toBeChecked(); await expect(stepToggle).not.toBeChecked(); await heartToggle.uncheck(); await stepToggle.check();
      await id(page, 'apple-health-options-info').click(); await expect(id(page, 'apple-health-options-about')).toBeVisible();
      for (const heading of ['Conexión', 'Lecturas', 'Permisos', 'Privacidad']) await expect(id(page, 'apple-health-options-about').getByText(heading, { exact: true })).toBeAttached();
      await expect(id(page, 'apple-health-availability')).toContainText('Expo Go');
      await page.screenshot({ path: output + '/about-' + testCase.width + 'x' + testCase.height + '-' + testCase.runtime + '.png' });
      await id(page, 'apple-health-about-back').click(); await expect(heartToggle).not.toBeChecked(); await expect(stepToggle).toBeChecked();
      await heartToggle.check(); await id(page, 'apple-health-options-info').click();
      const advanced = id(page, 'apple-health-options-sources');
      if (await advanced.count()) {
        await advanced.click(); await expect(id(page, 'apple-health-sources-list')).toBeVisible();
        await expect(id(page, 'apple-health-sources-list')).toContainText('Reloj guardado QA');
        await expect(id(page, 'apple-health-source-open-' + heart)).toBeDisabled();
        if (testCase.runtime === 'go') await id(page, 'apple-health-about-back').click(); else await page.keyboard.press('Escape');
        await expect(id(page, 'apple-health-options-about')).toBeVisible();
        await id(page, 'apple-health-about-back').click();
      }
      await expect(heartToggle).toBeChecked(); await expect(stepToggle).toBeChecked();
      await id(page, 'apple-health-options-info').click();
      if (testCase.runtime === 'go') await id(page, 'apple-health-about-back').click(); else await page.keyboard.press('Escape');
      await expect(id(page, 'apple-health-parameters')).toBeVisible();
      await expect(stepToggle).toBeChecked(); await id(page, 'apple-health-options-close').click();
      await expect(id(page, 'linked-devices-popup')).toBeVisible(); await expect(id(page, 'apple-health-toggle').locator('input')).not.toBeChecked(); expect(await page.evaluate(key => localStorage.getItem(key), STORAGE_KEY)).toBe(before);
      await id(page, 'apple-health-open').click(); await expect(heartToggle).toBeChecked(); await expect(stepToggle).not.toBeChecked();
      await id(page, 'apple-health-options-backdrop').click({ position: { x: 1, y: 1 } }); await expect(id(page, 'linked-devices-popup')).toBeVisible();
      await id(page, 'apple-health-open').click(); await heartToggle.uncheck();
      if (testCase.runtime === 'go') await id(page, 'apple-health-options-close').click(); else await page.keyboard.press('Escape');
      await expect(id(page, 'linked-devices-popup')).toBeVisible();
      expect(await page.evaluate(key => localStorage.getItem(key), STORAGE_KEY)).toBe(before);

      // A new selection may be saved locally without claiming that HealthKit was activated or requested.
      await id(page, 'apple-health-open').click(); await expect(heartToggle).toBeChecked(); await expect(stepToggle).not.toBeChecked();
      await stepToggle.check(); await expect(id(page, 'apple-health-connect')).toBeEnabled();
      await id(page, 'apple-health-connect').click();
      await expect(id(page, 'apple-health-options-popup')).toHaveCount(0); await expect(id(page, 'linked-devices-popup')).toBeVisible();
      await expect(id(page, 'apple-health-toggle').locator('input')).not.toBeChecked();
      const expectedPreferences = { ...state.settings.appleHealth!, enabled: false, selected: [heart, steps] };
      const savedPage = page;
      await expect.poll(async () => (await readState(savedPage)).settings.appleHealth).toEqual(expectedPreferences);
      const accepted = await readState(page);
      expect(validateAppState(accepted)).toBe(true);
      expect({ ...accepted, settings: { ...accepted.settings, appleHealth: undefined } }).toEqual({ ...JSON.parse(before!), settings: { ...JSON.parse(before!).settings, appleHealth: undefined } });
      await page.screenshot({ path: output + '/accepted-menu-' + testCase.width + 'x' + testCase.height + '-' + testCase.runtime + '.png' });

      await page.reload(); await expect(id(page, 'linked-devices-open')).toBeVisible();
      for (const category of [steps, 'HKCategoryTypeIdentifierSleepAnalysis']) {
        await expect(id(page, `apple-health-row-${category}-value`)).toHaveText('—');
        await expect(id(page, `apple-health-row-${category}-source`)).toHaveText('Sin medición');
        await expect(id(page, `apple-health-row-${category}`)).toHaveAttribute('aria-label', /Disponible en iPhone/);
      }
      expect((await readState(page)).settings.appleHealth).toEqual(expectedPreferences);
      await id(page, 'linked-devices-open').click(); await expect(id(page, 'apple-health-toggle').locator('input')).not.toBeChecked();
      await id(page, 'apple-health-open').click(); await expect(heartToggle).toBeChecked(); await expect(stepToggle).toBeChecked();
      await page.screenshot({ path: output + '/saved-selection-' + testCase.width + 'x' + testCase.height + '-' + testCase.runtime + '.png' });
      await id(page, 'apple-health-options-info').click(); await id(page, 'apple-health-options-sources').click();
      await expect(id(page, 'apple-health-sources-list')).toContainText('Reloj guardado QA');
      await id(page, 'apple-health-about-back').click(); await id(page, 'apple-health-about-back').click(); await id(page, 'apple-health-options-close').click();
      expect((await readState(page)).settings.appleHealth).toEqual(expectedPreferences); expect(errors).toEqual([]); expect(forbidden).toEqual([]);
      results.push({ ...testCase, pass: true, geometry: info, savedPreferences: accepted.settings.appleHealth, checks: ['five uniform name/switch rows only', 'Aceptar enabled and fixed outside scroll inside viewport', 'About four explanatory sections', 'local draft survives child navigation', 'advanced saved source preserved', 'X/backdrop/Escape discard without storage or preference writes', 'Aceptar closes options and returns to linked menu', 'new selection saved with enabled false and requested unchanged', 'stored source and other account data unchanged', 'reload retains selection and menu stays off', 'no native readings or external traffic'], errors, forbidden });
      await context.close();
    }
    await writeFile(output + '/result.json', JSON.stringify({ pass: true, results }, null, 2)); console.log('PASS Apple Health accept4cases3viewports2runtimes');
  } catch (error) { await page?.screenshot({ path: output + '/failure.png' }); throw error; }
  finally { await browser?.close(); await new Promise<void>(resolve => server.close(() => resolve())); await unlink(fixturePath).catch(() => {}); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
