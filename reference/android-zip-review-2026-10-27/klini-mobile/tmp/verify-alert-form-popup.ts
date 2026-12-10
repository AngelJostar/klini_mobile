import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY, validateAppState } from '../src/domain/reducer';
import { captureProfile } from '../src/domain/family';
import type { AppState } from '../src/domain/types';

const origin = 'http://127.0.0.1:8105';
const output = 'test-results/alert-form-popup';
const id = (page: Page, name: string) => page.getByTestId(name);
const allDays = [0, 1, 2, 3, 4, 5, 6];
type Viewport = { width: number; height: number };
type Controls = Window & { __qaFailAlertWrites?: number; __qaAlertWrites?: number };

function fixtureState(): AppState {
  const state = createDemoState(new Date('2026-11-30T12:00:00-06:00'));
  state.profile = { ...state.profile, id: 'qa-alert-popup-owner', name: 'Titular ficticio QA' };
  state.medicationReminderDemoVersion = 1;
  state.medications = [{ id: 'qa-popup-medication', name: 'Medicamento vinculado QA', dose: 'Dosis literal QA', frequency: 'Según indicación', startDate: '2026-11-01', active: true }];
  state.medicationCare = {
    treatments: [{ id: 'qa-popup-treatment', name: 'Tratamiento ficticio QA', medicationIds: ['qa-popup-medication'], startDate: '2026-11-01', active: true }],
    takes: [],
    alerts: [
      { id: 'qa-popup-active', medicationId: 'qa-popup-medication', treatmentId: 'qa-popup-treatment', time: '23:58', days: [...allDays], enabled: true },
      { id: 'qa-popup-paused', medicationName: 'Recordatorio ficticio QA', concentration: '10 mg literales QA', time: '22:00', days: [...allDays], enabled: false },
    ],
  };
  state.family = { ownerId: state.profile.id, profiles: { [state.profile.id]: captureProfile(state, 'Perfil principal') } };
  expect(validateAppState(state)).toBe(true);
  return state;
}

async function setup(browser: Browser, viewport: Viewport, path = '/alerts') {
  const context = await browser.newContext({ viewport, timezoneId: 'America/Mexico_City', reducedMotion: 'reduce' });
  const pageErrors: string[] = [], forbidden: string[] = [];
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== origin || request.method() !== 'GET') {
      forbidden.push(`${request.method()} ${url.origin}${url.pathname}`);
      await route.abort();
    } else await route.continue();
  });
  await context.addInitScript(({ initial, key }) => {
    if (!sessionStorage.getItem('qa-alert-form-fixture')) {
      localStorage.setItem(key, JSON.stringify(initial));
      sessionStorage.setItem('qa-alert-form-fixture', '1');
    }
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(storageKey: string, value: string) {
      const control = window as Controls;
      if (this === localStorage && storageKey === key) {
        if ((control.__qaFailAlertWrites ?? 0) > 0) {
          control.__qaFailAlertWrites!--;
          throw new DOMException('Synthetic alert write failure', 'QuotaExceededError');
        }
        original.call(this, storageKey, value);
        control.__qaAlertWrites = (control.__qaAlertWrites ?? 0) + 1;
        return;
      }
      original.call(this, storageKey, value);
    };
  }, { initial: fixtureState(), key: STORAGE_KEY });
  const page = await context.newPage();
  await page.clock.install({ time: new Date('2026-11-30T12:00:00-06:00') });
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto(`${origin}${path}`);
  await expect(id(page, 'alerts-folder')).toBeVisible({ timeout: 90000 });
  await expect.poll(() => id(page, 'archive-popup').last().evaluate(element => {
    const transform = getComputedStyle(element).transform;
    return transform === 'none' ? 0 : Math.abs(new DOMMatrixReadOnly(transform).m42);
  })).toBeLessThan(0.5);
  await expect.poll(() => id(page, 'create-medication-alert').evaluate(element => element.childElementCount)).toBe(2);
  await page.evaluate(() => document.fonts.ready);
  return { context, page, pageErrors, forbidden };
}

const readState = (page: Page): Promise<AppState> => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? 'null'), STORAGE_KEY);
const writes = (page: Page) => page.evaluate(() => (window as Controls).__qaAlertWrites ?? 0);
const snapshot = async (page: Page) => Promise.all(['archive-popup', 'alerts-folder', 'medication-alert-tab-active', 'medication-alert-tab-paused', 'create-medication-alert'].map(async name => [name, await id(page, name).last().boundingBox()]));
function sameGeometry(before: unknown[][], after: unknown[][]) {
  for (let i = 0; i < before.length; i++) {
    const a = before[i][1] as { x: number; y: number; width: number; height: number }, b = after[i][1] as typeof a;
    expect(a).not.toBeNull(); expect(b).not.toBeNull();
    for (const key of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(a[key] - b[key]), `${before[i][0]}.${key}`).toBeLessThanOrEqual(1);
  }
}
async function assertContained(page: Page, viewport: Viewport) {
  const bounds = await id(page, 'alert-form-popup').boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(0); expect(bounds!.y).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height + 1);
  expect(Math.abs(bounds!.x + bounds!.width / 2 - viewport.width / 2)).toBeLessThanOrEqual(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  return bounds!;
}
async function closeForm(page: Page) { await id(page, 'alert-form-close').click(); await expect(id(page, 'alert-form-popup')).toHaveCount(0); }

async function verifyViewport(browser: Browser, viewport: Viewport) {
  const { context, page, pageErrors, forbidden } = await setup(browser, viewport);
  const checks: string[] = [];
  try {
    const beforeGeometry = await snapshot(page), initialState = await readState(page), initialWrites = await writes(page);
    for (const method of ['close', 'backdrop', 'escape']) {
      await id(page, 'create-medication-alert').click();
      await expect(id(page, 'alert-form-popup')).toBeVisible();
      await expect(id(page, 'medication-alert-title')).toHaveText('Crear alerta');
      await expect(id(page, 'alerts-folder')).toBeVisible();
      sameGeometry(beforeGeometry, await snapshot(page));
      await assertContained(page, viewport);
      await id(page, 'alert-medication-name').fill('Borrador sin guardar QA');
      await id(page, 'alert-medication-concentration').fill('25 mg literales QA');
      await id(page, 'alert-time').fill('17:40');
      for (let i = 0; i < 20; i++) {
        await page.keyboard.press(i < 10 ? 'Tab' : 'Shift+Tab');
        expect(await id(page, 'alert-form-popup').evaluate(element => element.contains(document.activeElement))).toBe(true);
      }
      if (method === 'close') {
        await page.screenshot({ path: `${output}/create-${viewport.width}x${viewport.height}.png` });
        await closeForm(page);
      } else if (method === 'backdrop') {
        await id(page, 'alert-form-backdrop').click({ position: { x: 4, y: 4 } });
        await expect(id(page, 'alert-form-popup')).toHaveCount(0);
      } else {
        await page.keyboard.press('Escape'); await expect(id(page, 'alert-form-popup')).toHaveCount(0);
      }
      sameGeometry(beforeGeometry, await snapshot(page));
      expect(await readState(page)).toEqual(initialState); expect(await writes(page)).toBe(initialWrites);
    }
    checks.push('Popup within viewport, unchanged list geometry, focus trapped, X/backdrop/Escape cancel with no state writes');

    await id(page, 'create-medication-alert').click();
    await id(page, 'alert-medication-name').fill('Recordatorio nuevo QA');
    await id(page, 'alert-medication-concentration').fill('40 mg literales QA');
    await id(page, 'alert-time').fill('21:35');
    for (const method of ['close', 'backdrop', 'escape']) {
      await id(page, 'alert-repeat-picker').click();
      await expect(id(page, 'alert-recurrence-popup')).toBeVisible();
      await id(page, 'alert-recurrence-monthly').click();
      await id(page, 'alert-recurrence-anchor-date').fill('2027-01-15');
      if (method === 'close') await id(page, 'alert-recurrence-close').click();
      else if (method === 'backdrop') await id(page, 'alert-recurrence-backdrop').click({ position: { x: 4, y: 4 } });
      else await page.keyboard.press('Escape');
      await expect(id(page, 'alert-recurrence-popup')).toHaveCount(0);
      await expect(id(page, 'alert-form-popup')).toBeVisible();
      await expect(id(page, 'alert-medication-name')).toHaveValue('Recordatorio nuevo QA');
      await expect(id(page, 'alert-medication-concentration')).toHaveValue('40 mg literales QA');
      await expect(id(page, 'alert-time')).toHaveValue('21:35');
      await expect(id(page, 'alert-recurrence-value')).toHaveText('Todos los días');
    }
    await id(page, 'alert-repeat-picker').click();
    await id(page, 'alert-recurrence-monday').click();
    await expect(id(page, 'alert-recurrence-value')).toHaveText('Todos los lunes');
    expect(await readState(page)).toEqual(initialState); expect(await writes(page)).toBe(initialWrites);
    checks.push('Recurrence closes first and preserves unsaved name/concentration/time; choosing schedule changes only draft');

    await id(page, 'alert-medication-name').fill('');
    await id(page, 'save-medication-alert').click();
    await expect(id(page, 'medication-alert-error')).toContainText('medicamento');
    await expect(id(page, 'alert-form-popup')).toBeVisible();
    await id(page, 'alert-medication-name').fill('Recordatorio nuevo QA');
    await id(page, 'alert-time').fill('25:99');
    await id(page, 'save-medication-alert').click();
    await expect(id(page, 'medication-alert-error')).toContainText('HH:mm');
    await id(page, 'alert-time').fill('21:35');
    await page.evaluate(() => { (window as Controls).__qaFailAlertWrites = 1; });
    await id(page, 'save-medication-alert').click();
    await expect(id(page, 'medication-alert-error')).toContainText('No se pudo guardar');
    await expect(id(page, 'alert-medication-name')).toHaveValue('Recordatorio nuevo QA');
    expect((await readState(page)).medicationCare!.alerts).toHaveLength(2);
    await id(page, 'save-medication-alert').click({ clickCount: 2, delay: 20 });
    await expect(id(page, 'alert-form-popup')).toHaveCount(0);
    await expect.poll(async () => (await readState(page)).medicationCare!.alerts.length).toBe(3);
    const saved = (await readState(page)).medicationCare!.alerts.find(item => item.medicationName === 'Recordatorio nuevo QA')!;
    expect(saved).toMatchObject({ medicationName: 'Recordatorio nuevo QA', concentration: '40 mg literales QA', time: '21:35', days: [1], enabled: false });
    expect(saved.medicationId).toBeUndefined(); expect(saved.treatmentId).toBeUndefined();
    expect((await readState(page)).medications).toEqual(initialState.medications);
    checks.push('Validation and failed write keep draft; retry/double click saves one paused standalone alert without a medication record');

    await page.clock.runFor(500);
    await id(page, `medication-alert-${saved.id}`).getByRole('button').click();
    await expect(id(page, 'medication-alert-title')).toHaveText('Editar alerta');
    await id(page, 'alert-medication-concentration').fill('50 mg literales QA');
    await id(page, 'save-medication-alert').click();
    await expect(id(page, 'alert-form-popup')).toHaveCount(0);
    expect((await readState(page)).medicationCare!.alerts).toHaveLength(3);
    expect((await readState(page)).medicationCare!.alerts.find(item => item.id === saved.id)).toMatchObject({ concentration: '50 mg literales QA', days: [1], enabled: false });
    await page.reload();
    await expect(id(page, 'alerts-folder')).toBeVisible();
    await id(page, 'medication-alert-tab-paused').click();
    await expect(id(page, `medication-alert-${saved.id}`)).toContainText('50 mg literales QA');
    checks.push('Editing retains ID and schedule; reload retains saved alert');
    expect(pageErrors).toEqual([]); expect(forbidden).toEqual([]);
    return { viewport, checks, pageErrors, forbidden };
  } catch (error) {
    await page.screenshot({ path: `${output}/failure-${viewport.width}x${viewport.height}.png` });
    throw error;
  } finally { await context.close(); }
}

async function verifyTreatment(browser: Browser) {
  const viewport = { width: 393, height: 852 };
  const { context, page, pageErrors, forbidden } = await setup(browser, viewport, '/alerts?treatmentId=qa-popup-treatment&medicationId=qa-popup-medication&activateAlert=true');
  try {
    await expect(id(page, 'alert-form-popup')).toBeVisible();
    await expect(id(page, 'alert-medication-name')).toHaveValue('Medicamento vinculado QA');
    await expect(id(page, 'medication-alert-form')).toContainText('Tratamiento ficticio QA');
    const before = await readState(page), writeCount = await writes(page);
    await closeForm(page);
    await expect(id(page, 'alerts-folder')).toBeVisible();
    expect(await readState(page)).toEqual(before); expect(await writes(page)).toBe(writeCount);
    expect(pageErrors).toEqual([]); expect(forbidden).toEqual([]);
    return { viewport, treatmentPrefillAndCancel: true, pageErrors, forbidden };
  } finally { await context.close(); }
}

async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];
  try {
    for (const viewport of [{ width: 393, height: 852 }, { width: 320, height: 640 }, { width: 320, height: 400 }]) results.push(await verifyViewport(browser, viewport));
    results.push(await verifyTreatment(browser));
    await writeFile(`${output}/result.json`, JSON.stringify({ result: 'PASS', testedAt: new Date().toISOString(), results, scope: 'Synthetic isolated browser contexts. Only localhost GETs; no native notification permissions or real medication/profile changes.' }, null, 2));
    console.log('PASS alert form popup: 3 viewport flows and treatment prefill/cancel.');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
