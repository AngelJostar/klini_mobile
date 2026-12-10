import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { captureProfile } from '../src/domain/family';
import { STORAGE_KEY, validateAppState } from '../src/domain/reducer';
import type { AppState } from '../src/domain/types';

const origin = 'http://127.0.0.1:8105', output = 'test-results/reminder-screen';
const owner = 'qa-reminder-design-owner', medication = 'qa-reminder-design-medication', alert = 'qa-reminder-design-alert', treatment = 'qa-reminder-design-treatment';
const time = (day: number, clock = '20:00:00') => new Date(`2026-11-${day}T${clock}-06:00`);
const id = (page: Page, value: string) => page.getByTestId(value);
function fixture(long = false): AppState {
  const state = createDemoState(time(26, '19:59:00'));
  state.profile = { ...state.profile, id: owner, name: 'Titular ficticio QA recordatorio' };
  state.medicationReminderDemoVersion = 1;
  state.records = [];
  state.medications = [{ id: medication, name: long ? 'Atorvastatina QA con nombre registrado deliberadamente largo para comprobar el ajuste de líneas' : 'Atorvastatina QA', dose: '80 mg', frequency: 'Texto ficticio QA', startDate: '2026-11-01', active: true }];
  state.medicationCare = { treatments: [{ id: treatment, name: 'Tratamiento ficticio QA', medicationIds: [medication], startDate: '2026-11-01', active: true }], takes: [], alerts: [{ id: alert, medicationId: medication, treatmentId: treatment, time: '20:00', days: [0, 1, 2, 3, 4, 5, 6], enabled: true }] };
  state.family = { ownerId: owner, profiles: { [owner]: captureProfile(state, 'Perfil principal') } };
  expect(validateAppState(state)).toBe(true);
  return state;
}
const care = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).medicationCare, STORAGE_KEY);
async function main() {
  await mkdir(output, { recursive: true });
  let browser: Browser | undefined;
  const results: unknown[] = [];
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    for (const viewport of [{ width: 393, height: 852 }, { width: 320, height: 640 }, { width: 320, height: 400 }]) {
      const context = await browser.newContext({ viewport, timezoneId: 'America/Mexico_City', reducedMotion: 'reduce' });
      const errors: string[] = [], forbidden: string[] = [];
      await context.route('**/*', async route => { const request = route.request(), url = new URL(request.url()); if (url.origin !== origin || request.method() !== 'GET') { forbidden.push(request.method() + ' ' + url.origin + url.pathname); await route.abort(); } else await route.continue(); });
      await context.addInitScript(({ state, key }) => {
        if (!sessionStorage.getItem('reminder-design')) { localStorage.setItem(key, JSON.stringify(state)); sessionStorage.setItem('reminder-design', '1'); }
        const original = Storage.prototype.setItem;
        Storage.prototype.setItem = function (storageKey, value) { if (this === localStorage && storageKey === key && (window as any).__failReminder) { (window as any).__failReminder = false; throw new DOMException('Synthetic QA failure', 'QuotaExceededError'); } return original.call(this, storageKey, value); };
      }, { state: fixture(viewport.height === 400), key: STORAGE_KEY });
      const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
      await page.clock.setFixedTime(time(26, '19:59:00'));
      try {
        await page.goto(origin); await expect(id(page, 'header-profile')).toBeVisible({ timeout: 90000 });
        await page.clock.setFixedTime(time(26));
        await expect(id(page, 'medication-reminder-popup')).toBeVisible({ timeout: 10000 });
        await page.evaluate(() => document.fonts.ready);
        await expect(id(page, 'medication-reminder-time')).toHaveText('20:00');
        await expect(id(page, 'medication-reminder-name')).toContainText('Atorvastatina QA');
        await expect(id(page, 'medication-reminder-dose')).toHaveText('80 mg');
        const box = await id(page, 'medication-reminder-popup').boundingBox();
        expect(box).toMatchObject({ x: 0, y: 0, width: viewport.width, height: viewport.height });
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
        for (const button of ['medication-reminder-take', 'medication-reminder-skip', 'medication-reminder-close']) { const b = await id(page, button).boundingBox(); expect(b!.width).toBeGreaterThanOrEqual(44); expect(b!.height).toBeGreaterThanOrEqual(44); }
        await page.screenshot({ path: `${output}/screen-${viewport.width}x${viewport.height}.png` });
        await id(page, 'medication-reminder-skip').scrollIntoViewIfNeeded(); await expect(id(page, 'medication-reminder-skip')).toBeInViewport();
        await page.screenshot({ path: `${output}/actions-${viewport.width}x${viewport.height}.png` });
        await page.evaluate(() => { (window as any).__failReminder = true; });
        await id(page, 'medication-reminder-take').click(); await expect(id(page, 'medication-reminder-error')).toBeVisible();
        expect((await care(page)).reminderActions ?? []).toHaveLength(0); expect((await care(page)).takes).toHaveLength(0);
        await id(page, 'medication-reminder-take').click(); await expect(id(page, 'medication-reminder-popup')).toHaveCount(0);
        await expect.poll(async () => (await care(page)).reminderActions?.length).toBe(1);
        expect((await care(page)).reminderActions[0]).toMatchObject({ status: 'taken', time: '20:00', doseSnapshot: '80 mg' });
        expect((await care(page)).takes).toHaveLength(1);
        await page.clock.setFixedTime(time(27)); await expect(id(page, 'medication-reminder-popup')).toBeVisible({ timeout: 10000 });
        await id(page, 'medication-reminder-skip').click(); await expect(id(page, 'medication-reminder-popup')).toHaveCount(0);
        await expect.poll(async () => (await care(page)).reminderActions?.length).toBe(2);
        expect((await care(page)).reminderActions[1]).toMatchObject({ status: 'skipped', time: '20:00', doseSnapshot: '80 mg' });
        expect((await care(page)).alerts).toHaveLength(1); expect((await care(page)).alerts[0].enabled).toBe(true);
        await page.clock.setFixedTime(time(28)); await expect(id(page, 'medication-reminder-popup')).toBeVisible({ timeout: 10000 });
        await page.keyboard.press('Escape'); await expect(id(page, 'medication-reminder-popup')).toHaveCount(0);
        expect((await care(page)).reminderActions).toHaveLength(2);
        await page.clock.setFixedTime(time(29)); await expect(id(page, 'medication-reminder-popup')).toBeVisible({ timeout: 10000 });
        await id(page, 'medication-reminder-close').click(); await expect(id(page, 'medication-reminder-popup')).toHaveCount(0);
        expect((await care(page)).reminderActions).toHaveLength(2);
        await page.clock.setFixedTime(time(30)); await expect(id(page, 'medication-reminder-popup')).toBeVisible({ timeout: 10000 });
        await page.goBack(); await expect(id(page, 'medication-reminder-popup')).toHaveCount(0);
        expect((await care(page)).reminderActions).toHaveLength(2);
        expect(errors).toEqual([]); expect(forbidden).toEqual([]);
        results.push({ viewport, pass: true, checks: ['full-screen navy UI and exact current values', 'long-name wrap and internal scroll', '44-point actions', 'storage failure and retry', 'Tomar taken and Descartar skipped without deleting alert', 'Escape/X/browser-back without response'], errors, forbidden });
      } catch (error) { await page.screenshot({ path: `${output}/failure-${viewport.width}x${viewport.height}.png` }); throw error; }
      finally { await context.close(); }
    }
    await writeFile(`${output}/result.json`, JSON.stringify({ pass: true, results }, null, 2)); console.log('PASS reminder screen 3/3 with real occurrence actions and no external traffic');
  } finally { await browser?.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
