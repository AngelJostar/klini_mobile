import { chromium, expect, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';
import { createDoctorDemoModules } from '../src/domain/doctorDemo';
import type { AppState } from '../src/domain/types';
import type { ManagedProfile } from '../src/domain/managedProfiles';

const origin = 'http://127.0.0.1:8102';
const output = 'test-results/doctor-schedule-20261210';
const testNow = new Date('2026-12-10T08:00:00-06:00');
const today = '2026-12-10', tomorrow = '2026-12-11';
const doctorId = 'demo-sofia-medical-oncology-v1';
const fixtures: ManagedProfile[] = [{ id: doctorId, name: 'Sofía Martínez', kind: 'Profesional de la salud', professionalType: 'doctor', licenseNumber: '111111', specialty: 'Oncología Médica', demo: 'sofia-medical-oncology-v1' }];
const saved = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!) as AppState, STORAGE_KEY);
const click = async (page: Page, id: string) => { const target = page.getByTestId(id); await target.scrollIntoViewIfNeeded(); await target.click(); };

async function geometry(page: Page, popup: 'agenda' | 'teleconsult') {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const box = await page.getByTestId(`${popup}-popup`).boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(-.5);
  expect(box!.width).toBeCloseTo(page.viewportSize()!.width, 0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width + .5);
  const content = page.getByTestId(popup === 'agenda' ? 'agenda-scroll' : 'teleconsult-content-scroll');
  const dimensions = await content.evaluate(node => ({ width: node.clientWidth, scrollWidth: node.scrollWidth, height: node.clientHeight }));
  expect(dimensions.height).toBeGreaterThan(50);
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.width + 1);
  await expect(page.getByText('Datos de ejemplo', { exact: true })).toBeAttached();
}

async function assertAgendaRows(page: Page, ids: readonly string[]) {
  await expect(page.locator('[data-testid^="doctor-agenda-open-"]')).toHaveCount(ids.length);
  expect(await page.locator('[data-testid^="doctor-agenda-open-"]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-testid')!.replace('doctor-agenda-open-', '')))).toEqual(ids);
}

async function agendaOptions(page: Page, status: 'all' | 'upcoming' | 'history' | 'cancelled', date: 'all' | 'today' = 'all', apply = true) {
  await click(page, 'doctor-agenda-options');
  await expect(page.getByTestId('agenda-filter-popup')).toBeVisible();
  await click(page, `agenda-date-${date}`);
  await click(page, `agenda-filter-${status}`);
  await click(page, apply ? 'agenda-filter-apply' : 'agenda-filter-close');
  await expect(page.getByTestId('agenda-filter-popup')).toHaveCount(0);
}

async function verifyAgenda(page: Page, width: number) {
  await click(page, 'menu-professional-agenda');
  await expect(page.getByTestId('doctor-module-professional-agenda')).toBeVisible();
  await expect(page.getByText('ATENCIÓN / AGENDA', { exact: true })).toBeVisible();
  await expect(page.getByText('Tu agenda.', { exact: true })).toBeVisible();
  await expect(page.getByTestId('doctor-demo-metrics')).toHaveCount(0);
  await assertAgendaRows(page, ['demo-agenda-1', 'demo-agenda-4', 'demo-agenda-2', 'demo-agenda-3', 'demo-agenda-5', 'demo-agenda-6']);
  await geometry(page, 'agenda');
  await expect(page.getByTestId('doctor-agenda-book')).toBeInViewport();
  await expect(page.getByTestId('doctor-agenda-book')).toHaveCSS('background-color', 'rgb(221, 245, 242)');
  await page.screenshot({ path: `${output}/agenda-list-${width}.png` });

  await click(page, 'doctor-agenda-calendar-toggle');
  await expect(page.getByTestId('doctor-agenda-calendar')).toBeVisible();
  await expect(page.getByTestId('doctor-agenda-calendar')).toContainText('Diciembre 2026');
  await click(page, 'doctor-agenda-prev-month');
  await expect(page.getByTestId('doctor-agenda-calendar')).toContainText('Noviembre 2026');
  await click(page, 'doctor-agenda-next-month');
  await click(page, `doctor-agenda-day-${today}`);
  await assertAgendaRows(page, ['demo-agenda-2', 'demo-agenda-3']);
  await click(page, 'doctor-agenda-calendar-toggle');
  await expect(page.getByTestId('doctor-agenda-calendar')).toHaveCount(0);
  await click(page, 'doctor-agenda-calendar-toggle');
  await page.getByTestId('doctor-agenda-calendar-toggle').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${output}/agenda-calendar-${width}.png` });
  await geometry(page, 'agenda');
  await click(page, 'doctor-agenda-clear-filters');
  await click(page, 'doctor-agenda-calendar-toggle');
  await assertAgendaRows(page, ['demo-agenda-1', 'demo-agenda-4', 'demo-agenda-2', 'demo-agenda-3', 'demo-agenda-5', 'demo-agenda-6']);

  await agendaOptions(page, 'upcoming', 'today', false);
  await assertAgendaRows(page, ['demo-agenda-1', 'demo-agenda-4', 'demo-agenda-2', 'demo-agenda-3', 'demo-agenda-5', 'demo-agenda-6']);
  await click(page, 'doctor-agenda-options');
  await expect(page.getByTestId('agenda-filter-all')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('agenda-date-all')).toHaveAttribute('aria-checked', 'true');
  await page.screenshot({ path: `${output}/agenda-filters-${width}.png` });
  await click(page, 'agenda-filter-close');
  await agendaOptions(page, 'cancelled');
  await assertAgendaRows(page, ['demo-agenda-4']);
  await click(page, 'doctor-agenda-clear-filters');
  await agendaOptions(page, 'history');
  await assertAgendaRows(page, ['demo-agenda-1']);
  await click(page, 'doctor-agenda-clear-filters');
  await agendaOptions(page, 'upcoming');
  await assertAgendaRows(page, ['demo-agenda-2', 'demo-agenda-3', 'demo-agenda-5', 'demo-agenda-6']);
  await click(page, 'doctor-agenda-open-demo-agenda-3');
  await expect(page.getByTestId('doctor-demo-detail-title')).toHaveText('Lucía Herrera');
  await expect(page.getByTestId('doctor-demo-detail')).toContainText('11:00 · 30 min');
  await page.getByTestId('doctor-demo-detail-title').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${output}/agenda-detail-${width}.png` });
  await click(page, 'doctor-agenda-detail-return');
  await assertAgendaRows(page, ['demo-agenda-2', 'demo-agenda-3', 'demo-agenda-5', 'demo-agenda-6']);
  await click(page, 'doctor-agenda-clear-filters');

  await click(page, 'doctor-agenda-book');
  await expect(page.getByTestId('doctor-agenda-form')).toBeVisible();
  await click(page, 'doctor-agenda-save');
  await expect(page.getByTestId('doctor-agenda-form-error')).toContainText('Selecciona un paciente');
  await click(page, 'doctor-agenda-patient-picker');
  await click(page, 'doctor-agenda-patient-demo-agenda-1');
  await page.getByTestId('doctor-agenda-date').fill('');
  await click(page, 'doctor-agenda-save');
  await expect(page.getByTestId('doctor-agenda-form-error')).toContainText('fecha válida');
  await page.getByTestId('doctor-agenda-date').fill('2026-02-30');
  await click(page, 'doctor-agenda-save');
  await expect(page.getByTestId('doctor-agenda-form-error')).toContainText('fecha válida');
  await page.getByTestId('doctor-agenda-date').fill('2026-12-09');
  await click(page, 'doctor-agenda-save');
  await expect(page.getByTestId('doctor-agenda-form-error')).toContainText('fecha válida');
  await page.getByTestId('doctor-agenda-date').fill(today);
  await page.getByTestId('doctor-agenda-time').fill('07:00');
  await click(page, 'doctor-agenda-save');
  await expect(page.getByTestId('doctor-agenda-form-error')).toContainText('futuras');
  await page.getByTestId('doctor-agenda-date').fill(tomorrow);
  await page.getByTestId('doctor-agenda-time').fill('25:99');
  await click(page, 'doctor-agenda-save');
  await expect(page.getByTestId('doctor-agenda-form-error')).toContainText('hora válida');
  await page.getByTestId('doctor-agenda-time').fill('09:00');
  await click(page, 'doctor-agenda-save');
  await expect(page.getByTestId('doctor-agenda-form-error')).toContainText('Ya hay una cita');
  await page.getByTestId('doctor-agenda-time').fill('14:00');
  await page.getByTestId('doctor-agenda-reason').fill('');
  await click(page, 'doctor-agenda-save');
  await expect(page.getByTestId('doctor-agenda-form-error')).toContainText('motivo');
  await page.getByTestId('doctor-agenda-reason').fill('Revisión de diseño QA');
  await click(page, 'doctor-agenda-mode-Teleconsulta');
  await expect(page.getByTestId('doctor-agenda-mode-Teleconsulta')).toHaveAttribute('aria-pressed', 'true');
  await geometry(page, 'agenda');
  await page.getByTestId('doctor-agenda-patient-picker').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${output}/agenda-book-${width}.png` });
  await page.getByTestId('doctor-agenda-save').evaluate(node => { (node as HTMLButtonElement).click(); (node as HTMLButtonElement).click(); });
  await expect(page.getByTestId('doctor-agenda-message')).toHaveText('Cita de ejemplo agregada.');
  await expect(page.getByTestId('doctor-agenda-open-demo-agenda-local-1')).toHaveCount(1);
  await click(page, 'doctor-agenda-clear-filters');
  await expect(page.locator('[data-testid^="doctor-agenda-open-"]')).toHaveCount(7);
  await click(page, 'doctor-agenda-open-demo-agenda-local-1');
  await expect(page.getByTestId('doctor-demo-detail')).toContainText('14:00 · 30 min');
  await click(page, 'agenda-detail-back');
  await click(page, 'agenda-close');
  await expect(page).toHaveURL(url => url.pathname === '/');
  await click(page, 'menu-professional-agenda');
  await expect(page.locator('[data-testid^="doctor-agenda-open-"]')).toHaveCount(6);
  await expect(page.getByTestId('doctor-agenda-open-demo-agenda-local-1')).toHaveCount(0);
  await click(page, 'agenda-close');
  return { width, module: 'agenda', initialRecords: 6, calendarDayMonth: true, statusFilters: true, cancelAndReset: true, detailBackPreservesFilter: true, requiredDateTimeReason: true, impossiblePastAndConflictRejected: true, localBookingSingle: true, localBookingClearedOnReopen: true, noOverflow: true };
}

async function verifyTeleconsult(page: Page, width: number) {
  await click(page, 'menu-professional-teleconsult');
  await expect(page.getByTestId('doctor-teleconsult-list')).toBeVisible();
  await expect(page.getByTestId('doctor-module-title')).toHaveText('Teleconsulta');
  await expect(page.getByTestId('doctor-demo-metrics')).toHaveCount(0);
  await expect(page.locator('[data-testid^="doctor-teleconsult-card-"]')).toHaveCount(2);
  await expect(page.getByTestId('doctor-teleconsult-tab-scheduled')).toHaveAttribute('aria-selected', 'true');
  const card = page.getByTestId('doctor-teleconsult-card-demo-teleconsult-1');
  await expect(card).toContainText('Lucía Herrera');
  await expect(card).toContainText('11:00 h');
  await expect(card).toContainText('Confirmada');
  const info = await page.getByTestId('doctor-teleconsult-appointment-demo-teleconsult-1').boundingBox();
  const join = await page.getByTestId('doctor-teleconsult-join-demo-teleconsult-1').boundingBox();
  expect(join!.x).toBeGreaterThanOrEqual(info!.x + info!.width - .5);
  expect(join!.height).toBeGreaterThanOrEqual(44);
  expect(join!.x + join!.width).toBeLessThanOrEqual(width);
  await expect(page.getByTestId('doctor-teleconsult-book')).toBeInViewport();
  await geometry(page, 'teleconsult');
  await page.screenshot({ path: `${output}/teleconsult-upcoming-${width}.png` });
  await click(page, 'doctor-teleconsult-appointment-demo-teleconsult-1');
  await expect(page.getByTestId('doctor-demo-detail-title')).toHaveText('Lucía Herrera');
  await page.getByTestId('doctor-demo-detail-title').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${output}/teleconsult-detail-${width}.png` });
  await click(page, 'teleconsult-detail-back');
  await expect(page.getByTestId('doctor-teleconsult-tab-scheduled')).toHaveAttribute('aria-selected', 'true');
  await click(page, 'doctor-teleconsult-tab-history');
  await expect(page.locator('[data-testid^="doctor-teleconsult-card-"]')).toHaveCount(2);
  await expect(page.locator('[data-testid^="doctor-teleconsult-join-"]')).toHaveCount(0);
  await expect(page.getByTestId('doctor-teleconsult-card-demo-teleconsult-2')).toContainText('Completada');
  await expect(page.getByTestId('doctor-teleconsult-card-demo-teleconsult-4')).toContainText('Cancelada');
  await page.screenshot({ path: `${output}/teleconsult-history-${width}.png` });
  await click(page, 'doctor-teleconsult-appointment-demo-teleconsult-4');
  await click(page, 'teleconsult-detail-back');
  await expect(page.getByTestId('doctor-teleconsult-tab-history')).toHaveAttribute('aria-selected', 'true');
  await click(page, 'doctor-teleconsult-tab-scheduled');
  await click(page, 'doctor-teleconsult-join-demo-teleconsult-1');
  await expect(page.getByTestId('doctor-teleconsult-prepare')).toBeVisible();
  await geometry(page, 'teleconsult');
  await page.screenshot({ path: `${output}/teleconsult-prepare-${width}.png` });
  await click(page, 'doctor-teleconsult-enter-room');
  await expect(page.getByTestId('doctor-teleconsult-room')).toBeVisible();
  await expect(page.locator('video,audio')).toHaveCount(0);
  await page.screenshot({ path: `${output}/teleconsult-room-${width}.png` });
  await click(page, 'teleconsult-detail-back');
  await expect(page.getByTestId('doctor-teleconsult-prepare')).toBeVisible();
  await click(page, 'doctor-teleconsult-enter-room');
  await click(page, 'doctor-teleconsult-leave-room');
  await expect(page.getByTestId('doctor-teleconsult-list')).toBeVisible();
  await click(page, 'doctor-teleconsult-join-demo-teleconsult-3');
  await expect(page.getByTestId('doctor-teleconsult-prepare')).toContainText('Andrés Navarro');
  await click(page, 'teleconsult-detail-back');

  await click(page, 'doctor-teleconsult-book');
  await expect(page.getByTestId('doctor-teleconsult-book-form')).toBeVisible();
  await page.getByTestId('doctor-teleconsult-book-date').fill('');
  await click(page, 'doctor-teleconsult-book-save');
  await expect(page.getByTestId('doctor-teleconsult-book-error')).toContainText('fecha válida');
  await page.getByTestId('doctor-teleconsult-book-date').fill('31/02/2026');
  await click(page, 'doctor-teleconsult-book-save');
  await expect(page.getByTestId('doctor-teleconsult-book-error')).toContainText('fecha válida');
  await page.getByTestId('doctor-teleconsult-book-date').fill('09/12/2026');
  await click(page, 'doctor-teleconsult-book-save');
  await expect(page.getByTestId('doctor-teleconsult-book-error')).toContainText('futuras');
  await page.getByTestId('doctor-teleconsult-book-date').fill('10/12/2026');
  await page.getByTestId('doctor-teleconsult-book-time').fill('07:00');
  await click(page, 'doctor-teleconsult-book-save');
  await expect(page.getByTestId('doctor-teleconsult-book-error')).toContainText('futuras');
  await page.getByTestId('doctor-teleconsult-book-date').fill('11/12/2026');
  await page.getByTestId('doctor-teleconsult-book-time').fill('');
  await click(page, 'doctor-teleconsult-book-save');
  await expect(page.getByTestId('doctor-teleconsult-book-error')).toContainText('hora');
  await page.getByTestId('doctor-teleconsult-book-time').fill('10:30');
  await click(page, 'doctor-teleconsult-book-save');
  await expect(page.getByTestId('doctor-teleconsult-book-error')).toContainText('coincide');
  await page.getByTestId('doctor-teleconsult-book-time').fill('09:15');
  await click(page, 'doctor-teleconsult-book-save');
  await expect(page.getByTestId('doctor-teleconsult-book-error')).toContainText('coincide');
  await click(page, 'doctor-teleconsult-book-patient-demo-patient-mateo');
  await page.getByTestId('doctor-teleconsult-book-time').fill('10:00');
  await geometry(page, 'teleconsult');
  await page.getByTestId('doctor-teleconsult-book-patient-demo-patient-elena').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${output}/teleconsult-book-${width}.png` });
  await page.getByTestId('doctor-teleconsult-book-save').evaluate(node => { (node as HTMLButtonElement).click(); (node as HTMLButtonElement).click(); });
  await expect(page.getByTestId('doctor-teleconsult-notice')).toHaveText('Cita de ejemplo agregada.');
  await expect(page.getByTestId('doctor-teleconsult-card-demo-teleconsult-local-1')).toHaveCount(1);
  await expect(page.locator('[data-testid^="doctor-teleconsult-card-"]')).toHaveCount(3);
  await click(page, 'doctor-teleconsult-appointment-demo-teleconsult-local-1');
  await expect(page.getByTestId('doctor-demo-detail')).toContainText('Mateo Ruiz');
  await expect(page.getByTestId('doctor-demo-detail')).toContainText('10:00 · 30 min');
  await click(page, 'teleconsult-detail-back');
  await click(page, 'teleconsult-close');
  await expect(page).toHaveURL(url => url.pathname === '/');
  await click(page, 'menu-professional-teleconsult');
  await expect(page.locator('[data-testid^="doctor-teleconsult-card-"]')).toHaveCount(2);
  await expect(page.getByTestId('doctor-teleconsult-card-demo-teleconsult-local-1')).toHaveCount(0);
  await click(page, 'teleconsult-close');
  return { width, module: 'teleconsult', upcoming: 2, previous: 2, separateJoinTarget: true, historicalNoJoin: true, detailTabPreserved: true, prepareRoomExit: true, noMedia: true, requiredDateTime: true, impossiblePastAndConflictRejected: true, adjacencyAccepted: true, localBookingSingle: true, localBookingClearedOnReopen: true, noOverflow: true };
}

async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const results: Record<string, unknown>[] = [];
  let active = 'startup';
  try {
    for (const width of [390, 320]) {
      const seed = createDemoState(testNow);
      const data = createDoctorDemoModules(testNow);
      expect(data['professional-agenda'].items).toHaveLength(6);
      const context = await browser.newContext({ viewport: { width, height: width === 320 ? 640 : 844 }, reducedMotion: 'reduce', serviceWorkers: 'block', timezoneId: 'America/Mexico_City' });
      const errors: string[] = [], external: string[] = [], popups: string[] = [];
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (!['http:', 'https:'].includes(url.protocol) || url.origin === origin) return route.continue();
        external.push(route.request().method() + ' ' + url.origin + url.pathname); return route.abort();
      });
      await context.addInitScript(({ key, seed, profiles }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(seed));
        const managed = 'klini-managed-profiles-v1:' + seed.profile.id;
        if (!localStorage.getItem(managed)) localStorage.setItem(managed, JSON.stringify(profiles));
      }, { key: STORAGE_KEY, seed, profiles: fixtures });
      // Raw source avoids tsx's function-name helper leaking into the browser init function.
      await context.addInitScript(`window.doctorQaMediaCalls = 0;
        if (navigator.mediaDevices) {
          const denyMedia = function () { window.doctorQaMediaCalls++; return Promise.reject(new Error('Media blocked in local design QA')); };
          Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true, value: denyMedia });
          Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', { configurable: true, value: denyMedia });
        }`);
      const page = await context.newPage();
      await page.clock.install({ time: testNow });
      page.on('pageerror', error => errors.push(error.message));
      page.on('popup', popup => { popups.push(popup.url()); });
      try {
        await page.goto(origin, { timeout: 120000 });
        await expect(page.getByTestId('header-profile')).toBeVisible({ timeout: 120000 });
        await click(page, 'header-profile'); await click(page, `profile-select-${doctorId}`);
        await expect(page.getByTestId('profile-drawer')).toHaveCount(0);
        await expect.poll(async () => (await saved(page)).profile.id).toBe(doctorId);
        const original = await saved(page);
        active = `agenda-${width}`; results.push(await verifyAgenda(page, width));
        expect(await saved(page)).toEqual(original);
        active = `teleconsult-${width}`; results.push(await verifyTeleconsult(page, width));
        expect(await saved(page)).toEqual(original);
        const media = await page.evaluate(() => (window as typeof window & { doctorQaMediaCalls: number }).doctorQaMediaCalls);
        expect(media).toBe(0); expect(errors).toEqual([]); expect(external).toEqual([]); expect(popups).toEqual([]);
        results.push({ width, unchangedStore: true, mediaCalls: media, externalRequests: external, pageErrors: errors, popups });
      } catch (error) { await page.screenshot({ path: `${output}/failure-${active}.png` }); throw error; }
      finally { await context.close(); }
    }
    await writeFile(`${output}/result.json`, JSON.stringify({ passed: true, scenarios: results, clock: testNow.toISOString() }, null, 2));
    console.log(JSON.stringify({ passed: true, moduleScenarios: 4, widths: [390, 320], formsValidated: true, localBookingSingle: true, mediaCalls: 0, externalRequests: 0, storeWrites: 0 }));
  } finally { await writeFile(`${output}/partial-result.json`, JSON.stringify(results, null, 2)); await browser.close(); }
}

main().catch(error => { console.error(error.stack); process.exitCode = 1; });
