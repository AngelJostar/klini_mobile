import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY, validateAppState } from '../src/domain/reducer';
import { captureProfile } from '../src/domain/family';
import type { AppState, ClinicalRecord } from '../src/domain/types';

const origin = 'http://127.0.0.1:8105';
const output = 'test-results/history-redesign';
const id = (page: Page, name: string) => page.getByTestId(name);
type Viewport = { width: number; height: number };
type Controls = Window & { __qaHistoryWrites?: number };
const attachmentText = 'Original ficticio QA. Contenido local sin datos de paciente.\n';
const originalAttachment = { uri: `data:text/plain;base64,${Buffer.from(attachmentText).toString('base64')}`, name: 'original-ficticio-qa.txt', mimeType: 'text/plain' };

function fixtureState(empty = false): AppState {
  const state = createDemoState(new Date('2026-11-30T12:00:00-06:00'));
  state.profile = { ...state.profile, id: 'qa-history-owner', name: 'Titular ficticio de historial QA' };
  state.medicationReminderDemoVersion = 1;
  state.medicationCare = { treatments: [], takes: [], alerts: [] };
  const record = (key: string, type: ClinicalRecord['type'], date: string, extra: Partial<ClinicalRecord> = {}): ClinicalRecord => ({
    id: `qa-history-${key}`, type, date, title: `${type} ficticia ${key} QA`, doctorName: 'Profesional ficticio QA', description: `Descripción literal ${key} QA.`, specialty: 'Medicina General', institution: 'Centro ficticio Alfa QA', ...extra,
  });
  state.records = empty ? [] : [
    record('allergy', 'Alergia', '2025-12-31'),
    record('consult-early', 'Consulta', '2026-11-02', { institution: 'Centro ficticio Beta QA', specialty: 'Pediatría', reason: 'Motivo literal temprano QA.' }),
    record('study', 'Estudio', '2026-10-17'),
    record('procedure', 'Procedimiento', '2026-08-02'),
    record('prescription', 'Receta', '2026-11-10'),
    record('note', 'Nota', '2026-09-09', { doctorName: '', description: '', specialty: undefined, institution: undefined }),
    record('vaccine', 'Vacuna', '2026-10-15'),
    record('consult-late', 'Consulta', '2026-11-25', { time: '10:20', reason: 'Motivo literal de seguimiento QA.', description: 'Resumen completo de prueba QA.\nSegunda línea conservada.', attachment: originalAttachment }),
    record('hospital', 'Hospitalización', '2026-10-01'),
    record('background', 'Antecedente', '2026-01-03'),
  ];
  state.medications = empty ? [] : [{ id: 'qa-history-medication', name: 'Medicamento ficticio de historial QA', dose: 'Dosis literal QA', frequency: 'Frecuencia literal QA', startDate: '2026-11-01', active: true }];
  state.family = { ownerId: state.profile.id, profiles: { [state.profile.id]: captureProfile(state, 'Perfil principal') } };
  expect(validateAppState(state)).toBe(true);
  return state;
}

const fixture = fixtureState();
const expectedIds = [...fixture.records].sort((a, b) => b.date.localeCompare(a.date)).map(record => record.id);
const expectedMonths = [...new Set([...fixture.records].sort((a, b) => b.date.localeCompare(a.date)).map(record => record.date.slice(0, 7)))];
async function setup(browser: Browser, viewport: Viewport, empty = false) {
  const context = await browser.newContext({ viewport, timezoneId: 'America/Mexico_City', reducedMotion: 'reduce', acceptDownloads: true });
  const errors: string[] = [], forbidden: string[] = [];
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin || request.method() !== 'GET') {
      forbidden.push(`${request.method()} ${url.origin}${url.pathname}`);
      await route.abort();
    } else await route.continue();
  });
  await context.addInitScript(({ state, key }) => {
    if (!sessionStorage.getItem('qa-history-fixture')) {
      localStorage.setItem(key, JSON.stringify(state));
      sessionStorage.setItem('qa-history-fixture', '1');
    }
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(storageKey: string, value: string) {
      original.call(this, storageKey, value);
      if (this === localStorage && storageKey === key) (window as Controls).__qaHistoryWrites = ((window as Controls).__qaHistoryWrites ?? 0) + 1;
    };
  }, { state: empty ? fixtureState(true) : fixtureState(), key: STORAGE_KEY });
  const page = await context.newPage();
  await page.clock.install({ time: new Date('2026-11-30T12:00:00-06:00') });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${origin}/archive?archiveTab=history`);
  await expect(id(page, 'history-categories')).toBeVisible({ timeout: 90000 });
  await page.evaluate(() => document.fonts.ready);
  return { context, page, errors, forbidden };
}
const readState = (page: Page): Promise<AppState> => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? 'null'), STORAGE_KEY);
const writes = (page: Page) => page.evaluate(() => (window as Controls).__qaHistoryWrites ?? 0);
const displayedIds = (page: Page) => id(page, 'history-records').locator('[data-testid^="history-row-"]').evaluateAll(elements => elements.map(element => element.getAttribute('data-testid')!.replace('history-row-', '')));
const monthIds = (page: Page) => id(page, 'history-records').locator('[data-testid^="history-month-"]').evaluateAll(elements => elements.map(element => element.getAttribute('data-testid')!.replace('history-month-', '')));
async function choose(page: Page, type: 'Todos' | 'Consulta' | 'Receta' | 'Vacuna') { await id(page, `history-category-${type}`).scrollIntoViewIfNeeded(); await id(page, `history-category-${type}`).click(); }
async function selectFilterDate(page: Page, field: 'from' | 'to', iso: string) {
  await id(page, `filter-${field}`).click();
  const [year, month, day] = iso.split('-').map(Number);
  for (const [column, value] of [['year', year], ['month', month], ['day', day]] as const) {
    const option = id(page, `history-filter-wheel-${column}-${value}`);
    await option.scrollIntoViewIfNeeded(); await option.click();
    await expect(option).toHaveAttribute('aria-pressed', 'true');
  }
}
async function selectFilterRange(page: Page, from: string, to: string) {
  await id(page, 'filter-date').click();
  await selectFilterDate(page, 'from', from); await selectFilterDate(page, 'to', to);
  await id(page, 'history-filter-dates-done').click();
}
async function assertNoOverflow(page: Page, viewport: Viewport) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  const bounds = await id(page, 'archive-popup').last().boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(0); expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(bounds!.y).toBeGreaterThanOrEqual(0); expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height + 1);
}

async function verifyViewport(browser: Browser, viewport: Viewport) {
  const { context, page, errors, forbidden } = await setup(browser, viewport);
  const checks: string[] = [];
  try {
    const initial = await readState(page), initialWrites = await writes(page);
    await expect(id(page, 'history-categories').getByRole('button')).toHaveCount(4);
    await expect(id(page, 'history-records')).toBeVisible();
    expect(await displayedIds(page)).toEqual(expectedIds);
    expect(await monthIds(page)).toEqual(expectedMonths);
    for (const type of ['Consulta', 'Receta', 'Vacuna'] as const) {
      await choose(page, type);
      await expect(id(page, 'history-categories').getByRole('button')).toHaveCount(4);
      expect(await displayedIds(page)).toEqual(fixture.records.filter(record => record.type === type).sort((a, b) => b.date.localeCompare(a.date)).map(record => record.id));
    }
    await choose(page, 'Todos');
    expect(await displayedIds(page)).toEqual(expectedIds);
    await assertNoOverflow(page, viewport);
    await id(page, 'history-categories').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${output}/overview-${viewport.width}x${viewport.height}.png` });
    checks.push('Four categories remain visible; all nine record types retained in Mi historial; month groups and dates descending');

    await id(page, 'archive-search').fill('CONSULT-LATE');
    expect(await displayedIds(page)).toEqual(['qa-history-consult-late']);
    await id(page, 'archive-search').fill('sin coincidencias ficticias QA');
    expect(await displayedIds(page)).toEqual([]);
    await expect(id(page, 'history-records')).toContainText(/coincid|registros/i);
    await id(page, 'archive-search').fill('');
    expect(await displayedIds(page)).toEqual(expectedIds);
    checks.push('Search applies in place, supports case differences, shows empty results and clears back to all records');

    await id(page, 'history-filter-button').click();
    await expect(id(page, 'history-filter-panel')).toBeVisible();
    await selectFilterRange(page, '2026-11-01', '2026-11-25');
    await id(page, 'history-filter-close').click();
    expect(await displayedIds(page)).toEqual(expectedIds);
    await id(page, 'history-filter-button').click();
    await expect(id(page, 'filter-date')).toContainText('Cualquier fecha');
    await selectFilterRange(page, '2026-11-25', '2026-11-01');
    await expect(page.getByRole('alert')).toContainText('Desde debe ser anterior');
    await selectFilterDate(page, 'from', '2026-11-01');
    await selectFilterDate(page, 'to', '2026-11-25');
    await id(page, 'history-filter-dates-done').click();
    await id(page, 'history-filter-done').click();
    await expect(id(page, 'history-filter-panel')).toHaveCount(0);
    expect(await displayedIds(page)).toEqual(['qa-history-consult-late', 'qa-history-prescription', 'qa-history-consult-early']);
    await expect(id(page, 'history-categories').getByRole('button')).toHaveCount(4);
    await id(page, 'history-filter-button').click();
    await id(page, 'filter-specialty').click();
    await id(page, 'specialty-catalog-search').fill('Pediatría');
    await page.getByRole('button', { name: 'Pediatría', exact: true }).click();
    await id(page, 'filter-institution').click();
    await page.getByRole('button', { name: 'Centro ficticio Beta QA', exact: true }).click();
    await id(page, 'history-filter-done').click();
    expect(await displayedIds(page)).toEqual(['qa-history-consult-early']);
    await id(page, 'history-clear-filters').click();
    expect(await displayedIds(page)).toEqual(expectedIds);
    checks.push('Date filter cancels local draft, validates dates and applies inclusive range; specialty/institution combine and clear restores all types');

    await choose(page, 'Consulta');
    await id(page, 'history-open-qa-history-consult-late').click();
    await expect(id(page, 'history-record-detail')).toBeVisible();
    const detail = id(page, 'history-record-detail');
    await expect(detail).toContainText('Consulta ficticia consult-late QA');
    for (const text of ['Profesional ficticio QA', 'Medicina General', 'Centro ficticio Alfa QA']) await expect(detail).toContainText(text);
    await expect(id(page, 'history-detail-reason')).toContainText('Motivo literal de seguimiento QA.');
    await expect(id(page, 'history-detail-summary')).toContainText('Resumen completo de prueba QA.');
    await expect(id(page, 'consultation-attachment')).toContainText(originalAttachment.name);
    await id(page, 'history-record-detail').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${output}/detail-${viewport.width}x${viewport.height}.png` });
    const downloadOriginal = page.waitForEvent('download');
    await id(page, 'detail-send').scrollIntoViewIfNeeded();
    await id(page, 'detail-send').click();
    const original = await downloadOriginal;
    expect(original.suggestedFilename()).toBe(originalAttachment.name);
    expect(await readFile((await original.path())!, 'utf8')).toBe(attachmentText);
    await id(page, 'archive-detail-back').click();
    await expect(id(page, 'history-records')).toBeVisible();
    expect(await displayedIds(page)).toEqual(['qa-history-consult-late', 'qa-history-consult-early']);
    await choose(page, 'Receta');
    await id(page, 'history-open-qa-history-prescription').click();
    const downloadSummary = page.waitForEvent('download');
    await id(page, 'detail-send').scrollIntoViewIfNeeded();
    await id(page, 'detail-send').click();
    const summary = await downloadSummary;
    expect(summary.suggestedFilename()).toContain('qa-history-prescription');
    expect(summary.suggestedFilename()).toMatch(/\.txt$/);
    const text = await readFile((await summary.path())!, 'utf8');
    for (const value of ['Titular ficticio de historial QA', 'Receta ficticia prescription QA', 'Descripción literal prescription QA.']) expect(text).toContain(value);
    expect(text).not.toContain('Consulta ficticia consult-late QA');
    await id(page, 'archive-detail-back').click();
    expect(await displayedIds(page)).toEqual(['qa-history-prescription']);
    checks.push('Detail includes stored reason/specialty/institution/summary; share preserves original attachment bytes and exports only selected standalone summary; Back retains category');

    await choose(page, 'Todos');
    await id(page, 'history-open-qa-history-allergy').scrollIntoViewIfNeeded();
    await id(page, 'history-open-qa-history-allergy').click();
    await expect(id(page, 'history-record-detail')).toBeVisible();
    await id(page, 'archive-detail-back').click();
    await expect(id(page, 'history-records')).toBeVisible();
    expect(await displayedIds(page)).toEqual(expectedIds);
    await assertNoOverflow(page, viewport);
    expect(await readState(page)).toEqual(initial); expect(await writes(page)).toBe(initialWrites);
    expect(errors).toEqual([]); expect(forbidden).toEqual([]);
    checks.push('Oldest row/detail/back remain reachable on short screens; browsing/filtering/sharing leave persisted state unchanged');
    return { viewport, checks, errors, forbidden };
  } catch (error) {
    await page.screenshot({ path: `${output}/failure-${viewport.width}x${viewport.height}.png` });
    throw error;
  } finally { await context.close(); }
}

async function verifyEmpty(browser: Browser, viewport: Viewport) {
  const { context, page, errors, forbidden } = await setup(browser, viewport, true);
  try {
    const initial = await readState(page), initialWrites = await writes(page);
    for (const type of ['Todos', 'Consulta', 'Receta', 'Vacuna'] as const) {
      await choose(page, type);
      await expect(id(page, 'history-records')).toBeVisible();
      expect(await displayedIds(page)).toEqual([]);
      await expect(id(page, 'history-records')).toContainText(/registros|historial/i);
      await expect(id(page, 'history-categories').getByRole('button')).toHaveCount(4);
    }
    await assertNoOverflow(page, viewport);
    await page.screenshot({ path: `${output}/empty-${viewport.width}x${viewport.height}.png` });
    expect(await readState(page)).toEqual(initial); expect(await writes(page)).toBe(initialWrites);
    expect(errors).toEqual([]); expect(forbidden).toEqual([]);
    return { viewport, emptyAllFourCategories: true, errors, forbidden };
  } finally { await context.close(); }
}

async function verifyMedicationsReturn(browser: Browser, viewport: Viewport) {
  const { context, page, errors, forbidden } = await setup(browser, viewport);
  try {
    const initial = await readState(page), initialWrites = await writes(page);
    await choose(page, 'Receta');
    await id(page, 'archive-search').fill('prescription');
    await id(page, 'history-filter-button').click();
    await selectFilterRange(page, '2026-11-01', '2026-11-30');
    await id(page, 'history-filter-done').click();
    for (const closeId of ['archive-detail-back', 'archive-close']) {
      await id(page, 'history-medications-link').scrollIntoViewIfNeeded();
      await id(page, 'history-medications-link').click();
      await expect(id(page, 'medications-screen')).toBeVisible();
      await expect(id(page, 'medication-tab-treatments')).toHaveAttribute('aria-selected', 'true');
      await id(page, closeId).click();
      await expect(id(page, 'history-records')).toBeVisible();
      await expect(id(page, 'history-category-Receta')).toHaveAttribute('aria-pressed', 'true');
      await expect(id(page, 'archive-search')).toHaveValue('prescription');
      await expect(id(page, 'history-clear-filters')).toBeVisible();
      expect(await displayedIds(page)).toEqual(['qa-history-prescription']);
    }
    expect(await readState(page)).toEqual(initial); expect(await writes(page)).toBe(initialWrites);
    expect(errors).toEqual([]); expect(forbidden).toEqual([]);
    return { viewport, medicationBackAndCloseReturnToHistoryWithCategoryQueryFilters: true, errors, forbidden };
  } finally { await context.close(); }
}

async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];
  try {
    if (process.env.KLINI_HISTORY_QA_SCOPE === 'medications-return') {
      for (const viewport of [{ width: 393, height: 852 }, { width: 320, height: 640 }, { width: 320, height: 400 }]) results.push(await verifyMedicationsReturn(browser, viewport));
      await writeFile(`${output}/medications-return-result.json`, JSON.stringify({ result: 'PASS', testedAt: new Date().toISOString(), results }, null, 2));
      console.log('PASS medication link returns to filtered history using Back and Close at3 viewports.');
      return;
    }
    for (const viewport of [{ width: 393, height: 852 }, { width: 320, height: 640 }, { width: 320, height: 400 }]) {
      results.push(await verifyViewport(browser, viewport));
      results.push(await verifyEmpty(browser, viewport));
    }
    await writeFile(`${output}/result.json`, JSON.stringify({ result: 'PASS', testedAt: new Date().toISOString(), results, scope: 'Synthetic isolated browser contexts. Localhost GET only; sharing tested as local downloads. No emails, real records, permissions, or native device actions.' }, null, 2));
    console.log('PASS history redesign at3 viewports, populated and empty; nine record types, month order, search, filters, detail and local sharing.');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
