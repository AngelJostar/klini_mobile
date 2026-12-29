import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';
import { switchProfile } from '../src/domain/family';
import type { AppState, ClinicalRecord } from '../src/domain/types';

const origin = 'http://127.0.0.1:8102', output = 'test-results/clinical-record-20261227';
const conditionA = 'Condición demo A', conditionB = 'Condición demo B';
const records: ClinicalRecord[] = [
  { id: 'qa-a-consulta-dec', type: 'Consulta', title: 'Consulta demo alfa', date: '2026-12-20', time: '09:00', doctorName: 'Profesional demo A', description: 'Contenido de ejemplo. Sin datos reales.', condition: conditionA, specialty: 'Especialidad demo A', institution: 'Centro demo A', pinned: false },
  { id: 'qa-a-estudio-dec', type: 'Estudio', title: 'Estudio demo A', date: '2026-12-15', doctorName: 'Profesional demo A', description: 'Contenido de ejemplo. Sin datos reales.', condition: conditionA, specialty: 'Especialidad demo A', institution: 'Centro demo A', pinned: true, attachment: { uri: 'data:text/plain;base64,RG9jdW1lbnRvIGRlIGRlbW8u', name: 'registro-demo.txt', mimeType: 'text/plain' } },
  { id: 'qa-b-consulta-dec', type: 'Consulta', title: 'Consulta demo beta', date: '2026-12-10', doctorName: 'Profesional demo B', description: 'Contenido de ejemplo. Sin datos reales.', condition: conditionB, specialty: 'Especialidad demo B', institution: 'Centro demo B', pinned: true },
  { id: 'qa-b-estudio-nov', type: 'Estudio', title: 'Estudio demo B', date: '2026-11-25', doctorName: 'Profesional demo B', description: 'Contenido de ejemplo. Sin datos reales.', condition: conditionB, pinned: false },
  { id: 'qa-a-nota-nov', type: 'Nota', title: 'Nota demo A', date: '2026-11-20', doctorName: 'Profesional demo A', description: 'Contenido de ejemplo. Sin datos reales.', condition: conditionA, pinned: true },
  { id: 'qa-b-receta-oct', type: 'Receta', title: 'Receta demo B', date: '2026-10-10', doctorName: 'Profesional demo B', description: 'Contenido de ejemplo. Sin datos reales.', condition: conditionB, pinned: false },
];
function fixture(emptyPinned = false, extraRecords: ClinicalRecord[] = []): AppState {
  let state = createDemoState(); state.records = [...records, ...extraRecords].map(record => ({ ...record, pinned: emptyPinned ? false : record.pinned }));
  let family = switchProfile(state, { id: 'demo-mateo', name: 'Mateo Salinas', kind: 'Niño' });
  family = { ...family, records: [{ ...records[0], title: 'Registro familiar demo', condition: 'Condición familiar demo', pinned: false }] };
  state = switchProfile(family); return state;
}
type Controls = { __qaFailPinWrites?: number; __qaPinFailures?: number };
async function setup(browser: Browser, width: number, emptyPinned = false, extraRecords: ClinicalRecord[] = [], reducedMotion: 'reduce' | 'no-preference' = 'reduce') {
  const context = await browser.newContext({ viewport: { width, height: width === 320 ? 640 : 844 }, timezoneId: 'America/Mexico_City', reducedMotion, serviceWorkers: 'block' }); context.setDefaultTimeout(8000);
  const errors: string[] = [], forbidden: string[] = [];
  await context.route('**/*', route => { const r = route.request(), u = new URL(r.url()); if (r.method() === 'GET' && (u.origin === origin || !['http:', 'https:'].includes(u.protocol))) return route.continue(); forbidden.push(r.method() + ' ' + u.origin + u.pathname); return route.abort(); });
  await context.addInitScript(({ key, state }) => {
    if (window !== window.top) return;
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state));
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(this: Storage, name: string, value: string) {
      const control = globalThis as unknown as Controls;
      if (this === localStorage && name === key && (control.__qaFailPinWrites ?? 0) > 0) {
        const next = JSON.parse(value) as { records?: ClinicalRecord[] };
        if (next.records?.some(record => record.id === 'qa-a-consulta-dec' && record.pinned)) {
          control.__qaFailPinWrites!--; control.__qaPinFailures = (control.__qaPinFailures ?? 0) + 1;
          throw new DOMException('Synthetic clinical pin write failure', 'QuotaExceededError');
        }
      }
      original.call(this, name, value);
    };
  }, { key: STORAGE_KEY, state: fixture(emptyPinned, extraRecords) });
  await context.addInitScript('globalThis.__name = function (fn) { return fn; };');
  const p = await context.newPage(); p.on('pageerror', e => errors.push(e.message));
  await p.goto(origin, { timeout: 120000 }); await expect(p.getByTestId('header-profile')).toBeVisible();
  return { context, p, errors, forbidden };
}
const click = async (p: Page, id: string) => { await p.getByTestId(id).scrollIntoViewIfNeeded(); await p.getByTestId(id).click(); };
const saved = (p: Page) => p.evaluate(key => JSON.parse(localStorage.getItem(key)!) as AppState, STORAGE_KEY);
async function openArchive(p: Page) { await click(p, 'home-tab-archive'); await click(p, 'menu-history'); await expect(p.getByTestId('history-tab-all')).toBeVisible(); }
async function list(p: Page) { return p.locator('[data-testid^="history-open-"]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-testid')!.replace('history-open-', ''))); }
async function expected(p: Page, ids: string[]) { await expect.poll(() => list(p)).toEqual(ids); }
async function fits(p: Page, ids: string[]) { expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(p.viewportSize()!.width); for (const id of ids) { const b = (await p.getByTestId(id).boundingBox())!; expect(b.x).toBeGreaterThanOrEqual(-.5); expect(b.x + b.width).toBeLessThanOrEqual(p.viewportSize()!.width + .5); } }
async function option(p: Page, field: string, value: string) { await click(p, 'filter-' + field); await click(p, 'history-filter-option-' + (value || 'all')); await expect(p.getByTestId('history-filter-main')).toBeVisible(); }
async function dateRange(p: Page) {
  await click(p, 'filter-date');
  for (const [field, day] of [['from', 1], ['to', 31]] as const) {
    await click(p, 'filter-' + field);
    for (const [wheel, value] of [['year', 2026], ['month', 12], ['day', day]] as const) await click(p, `history-filter-wheel-${wheel}-${value}`);
  }
  await click(p, 'history-filter-dates-done'); await expect(p.getByTestId('history-filter-main')).toBeVisible();
}
async function switchStyle(p: Page, tabId: string) {
  return p.getByTestId(tabId).evaluate(node => {
    const clinical = node.getAttribute('data-testid')?.startsWith('history-tab-');
    const track = clinical ? document.querySelector('[data-testid="history-tabs-track"]')! : node.parentElement!, surface = clinical ? node.children[0] : node, text = clinical ? surface.children[0] : node.children[0], t = track.getBoundingClientRect(), a = surface.getBoundingClientRect();
    const ts = getComputedStyle(track), ss = getComputedStyle(surface), fs = getComputedStyle(text);
    return { track: { width: t.width, height: t.height, radius: ts.borderRadius, background: ts.backgroundColor }, surface: { width: a.width, height: a.height, radius: ss.borderRadius, background: ss.backgroundColor, boxShadow: ss.boxShadow }, inset: { x: a.x - t.x, y: a.y - t.y }, text: { fontSize: fs.fontSize, lineHeight: fs.lineHeight, fontWeight: fs.fontWeight, color: fs.color } };
  });
}
async function baselineReference() {
  await mkdir(output, { recursive: true }); const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' }); const reports = [];
  try {
    for (const width of [390, 320]) {
      const s = await setup(browser, width);
      try { await s.p.goto(origin + '/body-parameters'); await expect(s.p.getByTestId('body-tab-personal')).toBeVisible();
        const style = await switchStyle(s.p, 'body-tab-personal'); expect((await saved(s.p)).records).toEqual(records); await s.p.screenshot({ path: `${output}/body-reference-${width}.png` }); reports.push({ width, style, demoFixtureAccepted: true });
      } finally { await s.context.close(); }
    }
    await writeFile(`${output}/body-reference.json`, JSON.stringify({ passed: true, reports }, null, 2)); console.log(JSON.stringify({ baseline: true, passed: true, output, reports }));
  } finally { await browser.close(); }
}
async function clearFilters(p: Page) { await click(p, 'history-filter-button'); await click(p, 'history-filter-reset'); await click(p, 'history-filter-done'); }
async function pin(p: Page, value: boolean) {
  await expect(p.getByTestId('history-pin-toggle')).toHaveAttribute('aria-label', value ? 'Anclar registro' : 'Desanclar registro');
  await click(p, 'history-pin-toggle'); await expect(p.getByTestId('history-pin-toggle')).toHaveAttribute('aria-label', value ? 'Desanclar registro' : 'Anclar registro'); await expect(p.getByTestId('history-pin-toggle')).toBeEnabled();
}
async function main() {
  await mkdir(output, { recursive: true }); const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' }); const reports: unknown[] = [], failures: unknown[] = [];
  try {
    for (const width of [390, 320]) {
      const s = await setup(browser, width); const { p } = s; let stage = 'layout';
      try {
        await p.goto(origin + '/body-parameters'); await expect(p.getByTestId('body-tab-personal')).toBeVisible(); const reference = await switchStyle(p, 'body-tab-personal'); await p.goto(origin); await openArchive(p);
        const before = await saved(p); await expected(p, records.map(record => record.id)); const actual = await switchStyle(p, 'history-tab-all'); expect(actual).toEqual(reference);
        await expect(p.getByTestId('history-tab-all')).toHaveAttribute('aria-selected', 'true'); await expect(p.getByTestId('history-categories')).toHaveCount(0);
        const months = await p.locator('[data-testid^="history-month-"]').allTextContents(); expect(months).toHaveLength(3);
        const icons = await p.locator('[data-testid^="history-open-"]').evaluateAll(nodes => nodes.map(node => Array.from(node.querySelectorAll('*')).filter(element => /ionicons|fontawesome/i.test(getComputedStyle(element).fontFamily) && element.childNodes.length && Array.from(element.childNodes).some(child => child.nodeType === Node.TEXT_NODE)).length));
        expect(icons).toEqual([1, 1, 1, 1, 1, 1]);
        expect(await p.getByTestId('add-archive-item').evaluate(node => getComputedStyle(node).backgroundColor)).toBe('rgb(8, 36, 65)'); await expect(p.getByTestId('add-archive-item')).toContainText('Agregar registro');
        await fits(p, ['archive-search', 'history-tab-all', 'history-tab-pinned', 'history-filter-button', 'add-archive-item']); await p.screenshot({ path: `${output}/timeline-${width}.png` });
        stage = 'tabs-and-search'; await p.getByTestId('history-tab-pinned').focus(); await p.keyboard.press('Space'); await expected(p, ['qa-a-estudio-dec', 'qa-b-consulta-dec', 'qa-a-nota-nov']); await expect(p.getByTestId('history-tab-pinned')).toHaveAttribute('aria-selected', 'true');
        await p.getByTestId('history-tab-all').focus(); await p.keyboard.press('Enter'); await expected(p, records.map(record => record.id));
        await p.getByTestId('archive-search').fill('estudio'); await expected(p, ['qa-a-estudio-dec', 'qa-b-estudio-nov']); await click(p, 'history-tab-pinned'); await expected(p, ['qa-a-estudio-dec']);
        stage = 'combined-filters'; await click(p, 'history-filter-button'); await fits(p, ['history-filter-panel']);
        await p.keyboard.press('Tab'); expect(await p.evaluate(() => document.querySelector('[data-testid="history-filter-panel"]')!.contains(document.activeElement))).toBe(true);
        await option(p, 'condition', conditionA); await option(p, 'recordType', 'Estudio'); await dateRange(p); await p.screenshot({ path: `${output}/filters-${width}.png` }); await click(p, 'history-filter-done');
        await expected(p, ['qa-a-estudio-dec']); await click(p, 'history-tab-all'); await expected(p, ['qa-a-estudio-dec']); await expect(p.getByTestId('archive-search')).toHaveValue('estudio');
        await click(p, 'history-open-qa-a-estudio-dec'); await expect(p.getByTestId('history-record-detail')).toContainText('Estudio demo A'); await expect(p.getByTestId('history-detail-condition')).toContainText(conditionA); await expect(p.getByTestId('consultation-attachment')).toContainText('registro-demo.txt'); await click(p, 'archive-detail-back');
        await expected(p, ['qa-a-estudio-dec']); await expect(p.getByTestId('archive-search')).toHaveValue('estudio'); await click(p, 'history-filter-button'); await expect(p.getByTestId('filter-condition')).toContainText(conditionA); await expect(p.getByTestId('filter-recordType')).toContainText('Estudio');
        stage = 'filter-cancel'; await option(p, 'condition', conditionB); await p.keyboard.press('Escape'); await expected(p, ['qa-a-estudio-dec']);
        await click(p, 'history-filter-button'); await expect(p.getByTestId('filter-condition')).toContainText(conditionA); await click(p, 'filter-date'); await p.keyboard.press('Escape'); await expect(p.getByTestId('history-filter-main')).toBeVisible(); await p.keyboard.press('Escape'); await expected(p, ['qa-a-estudio-dec']);
        stage = 'independent-date-and-query'; await p.getByTestId('archive-search').fill(''); await click(p, 'history-filter-button'); await option(p, 'recordType', ''); await click(p, 'history-filter-done');
        await expected(p, ['qa-a-consulta-dec', 'qa-a-estudio-dec']); await click(p, 'history-tab-pinned'); await expected(p, ['qa-a-estudio-dec']); await p.getByTestId('archive-search').fill('alfa'); await expected(p, []); await click(p, 'history-tab-all'); await expected(p, ['qa-a-consulta-dec']);
        await p.getByTestId('archive-search').fill(''); await clearFilters(p); await click(p, 'history-filter-button'); await option(p, 'condition', conditionB); await option(p, 'recordType', 'Estudio'); await click(p, 'history-filter-done'); await expected(p, ['qa-b-estudio-nov']);
        stage = 'sort'; await clearFilters(p); await expected(p, records.map(record => record.id)); await click(p, 'history-filter-button'); await option(p, 'order', 'oldest'); await click(p, 'history-filter-done'); await expected(p, records.map(record => record.id).reverse());
        await clearFilters(p); await expected(p, records.map(record => record.id)); await click(p, 'history-sort'); await expected(p, records.map(record => record.id).reverse()); await click(p, 'history-sort'); await expected(p, records.map(record => record.id)); expect(await saved(p)).toEqual(before); expect(s.errors).toEqual([]); expect(s.forbidden).toEqual([]);
        reports.push({ width, passed: true, reference, actual, noLeadingIcons: true, monthlyGroups: months, filtersAndQueryIntersectWithPinned: true, filtersSurviveTabsAndDetail: true, cancelAndKeyboard: true, order: true, stateUnchanged: true });
      } catch (error) { await p.screenshot({ path: `${output}/failure-layout-${width}.png` }).catch(() => {}); failures.push({ width, stage, message: String(error), errors: s.errors, forbidden: s.forbidden }); }
      finally { await s.context.close(); }
    }
    const persisted = await setup(browser, 390); let stage = 'pin-persistence';
    try {
      const { p } = persisted; await openArchive(p); await click(p, 'history-open-qa-a-consulta-dec'); const original = records[0]; await pin(p, true); await expect.poll(async () => (await saved(p)).records.find(record => record.id === original.id)?.pinned).toBe(true); await p.screenshot({ path: `${output}/pinned-detail-390.png` });
      await p.reload(); await expect(p.getByTestId('history-tab-all')).toBeVisible(); await click(p, 'history-tab-pinned'); await expected(p, ['qa-a-consulta-dec', 'qa-a-estudio-dec', 'qa-b-consulta-dec', 'qa-a-nota-nov']); await p.screenshot({ path: `${output}/pinned-after-reload.png` });
      stage = 'family-isolation'; await click(p, 'archive-close'); await click(p, 'header-profile'); await click(p, 'profile-select-demo-mateo'); await openArchive(p);
      await expected(p, ['qa-a-consulta-dec']); await expect(p.getByTestId('history-open-qa-a-consulta-dec')).toContainText('Registro familiar demo'); await click(p, 'history-tab-pinned'); await expected(p, []); await click(p, 'history-tab-all'); await click(p, 'history-open-qa-a-consulta-dec'); await pin(p, true); await pin(p, false);
      const family = await saved(p); expect(family.records[0].pinned).toBe(false); expect(family.family!.profiles['patient-sofia'].records.find(record => record.id === original.id)?.pinned).toBe(true);
      await click(p, 'archive-close'); await click(p, 'header-profile'); await click(p, 'profile-select-owner'); await openArchive(p); await click(p, 'history-open-qa-a-consulta-dec'); await expect(p.getByTestId('history-pin-toggle')).toHaveAttribute('aria-label', 'Desanclar registro'); await pin(p, false); await expect.poll(async () => (await saved(p)).records.find(record => record.id === original.id)?.pinned).toBe(false);
      const restored = (await saved(p)).records.find(record => record.id === original.id)!; expect(restored).toEqual(original); expect(persisted.errors).toEqual([]); expect(persisted.forbidden).toEqual([]); reports.push({ pinPersistsReload: true, unpinPersists: true, sameIdFamilyIsolation: true, metadataIntact: true, passed: true });
    } catch (error) { await persisted.p.screenshot({ path: `${output}/failure-persistence.png` }).catch(() => {}); failures.push({ stage, message: String(error), errors: persisted.errors, forbidden: persisted.forbidden }); }
    finally { await persisted.context.close(); }
    const failed = await setup(browser, 320); stage = 'pin-rollback';
    try {
      const { p } = failed; await openArchive(p); await click(p, 'history-open-qa-a-consulta-dec'); const before = await saved(p); await p.evaluate(() => { (globalThis as unknown as Controls).__qaFailPinWrites = 1; }); await click(p, 'history-pin-toggle');
      await expect(p.getByTestId('history-pin-error')).toContainText('No se pudo guardar'); await expect(p.getByTestId('history-pin-toggle')).toHaveAttribute('aria-label', 'Anclar registro'); await expect(p.getByTestId('history-pin-toggle')).toBeEnabled();
      expect((await saved(p)).records).toEqual(before.records); expect(await p.evaluate(() => (globalThis as unknown as Controls).__qaPinFailures)).toBe(1); await p.screenshot({ path: `${output}/pin-rollback-320.png` });
      await pin(p, true); await expect(p.getByTestId('history-pin-error')).toHaveCount(0); await expect.poll(async () => (await saved(p)).records.find(record => record.id === 'qa-a-consulta-dec')?.pinned).toBe(true); expect(failed.errors).toEqual([]); expect(failed.forbidden).toEqual([]); reports.push({ rollbackOnFailure: true, retry: true, noFalseSuccess: true, passed: true });
    } catch (error) { await failed.p.screenshot({ path: `${output}/failure-rollback.png` }).catch(() => {}); failures.push({ stage, message: String(error), errors: failed.errors }); }
    finally { await failed.context.close(); }
    const empty = await setup(browser, 320, true); stage = 'empty-pinned';
    try { await openArchive(empty.p); await click(empty.p, 'history-tab-pinned'); await expected(empty.p, []); await expect(empty.p.getByTestId('history-records')).toContainText(/anclad/i); await empty.p.screenshot({ path: `${output}/empty-pinned-320.png` }); expect(empty.errors).toEqual([]); reports.push({ emptyPinned: true, passed: true }); }
    catch (error) { failures.push({ stage, message: String(error), errors: empty.errors }); } finally { await empty.context.close(); }
    const registration = await setup(browser, 390); stage = 'legacy-edit-attachment';
    try {
      const { p } = registration; await openArchive(p); await click(p, 'history-open-qa-a-estudio-dec'); await click(p, 'edit-record'); await expect(p.getByTestId('record-title')).toHaveValue('Estudio demo A'); await expect(p.getByTestId('record-condition')).toHaveValue(conditionA); await p.getByTestId('record-title').fill('Estudio demo A editado');
      const chooser = p.waitForEvent('filechooser'); await click(p, 'attach-record-file'); await (await chooser).setFiles({ name: 'adjunto-demo.txt', mimeType: 'text/plain', buffer: Buffer.from('Documento de demo sin datos reales.') }); await expect(p.getByText('adjunto-demo.txt', { exact: true })).toBeVisible(); await click(p, 'save-record');
      await expect(p.getByTestId('history-tab-all')).toBeVisible(); await expect.poll(async () => (await saved(p)).records.find(record => record.id === 'qa-a-estudio-dec')?.title).toBe('Estudio demo A editado');
      const edited = (await saved(p)).records.find(record => record.id === 'qa-a-estudio-dec')!; expect(edited.pinned).toBe(true); expect(edited.condition).toBe(conditionA); expect(edited.attachment?.name).toBe('adjunto-demo.txt');
      stage = 'legacy-create'; await click(p, 'add-archive-item'); if (await p.getByTestId('registration-choice').count()) await click(p, 'registration-document'); await expect(p.getByTestId('record-entry-screen')).toBeVisible(); await click(p, 'record-type-text'); await p.getByTestId('record-text-input').fill('Registro nuevo demo QA\nTexto de ejemplo sin datos reales.'); await click(p, 'record-text-save'); await click(p, 'record-category-Todos'); await click(p, 'record-category-continue'); await expect(p.getByTestId('record-review-sheet')).toBeVisible();
      await click(p, 'record-review-edit'); await p.getByTestId('photo-review-title').fill('Registro nuevo demo QA'); await p.getByTestId('record-review-condition').fill(conditionB); await click(p, 'save-record'); await expect(p.getByTestId('history-tab-all')).toBeVisible(); await expect.poll(async () => (await saved(p)).records.find(record => record.title === 'Registro nuevo demo QA')?.condition).toBe(conditionB); await p.screenshot({ path: `${output}/created-record-390.png` });
      expect(registration.errors).toEqual([]); expect(registration.forbidden).toEqual([]); reports.push({ editAndAttachmentPreserved: true, existingPinAndConditionPreserved: true, textRegistrationCreatesRecord: true, passed: true });
    } catch (error) { await registration.p.screenshot({ path: `${output}/failure-registration.png` }).catch(() => {}); failures.push({ stage, message: String(error), errors: registration.errors, forbidden: registration.forbidden }); }
    finally { await registration.context.close(); }
    await writeFile(`${output}/result.json`, JSON.stringify({ passed: !failures.length, reports, failures, limits: ['Web UI only. Parent owns native Android verification. All records/conditions are explicitly synthetic demo labels.'] }, null, 2)); console.log(JSON.stringify({ passed: !failures.length, cases: reports.length, failures, output })); if (failures.length) process.exitCode = 1;
  } finally { await browser.close(); }
}
async function focused() {
  await mkdir(output, { recursive: true }); const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' }); const reports = [];
  try {
    for (const width of [390, 320]) {
      const s = await setup(browser, width), p = s.p;
      try {
        await openArchive(p); const before = await saved(p); await click(p, 'history-filter-button'); await option(p, 'condition', conditionA); await dateRange(p); await click(p, 'history-filter-done');
        await expected(p, ['qa-a-consulta-dec', 'qa-a-estudio-dec']); await click(p, 'history-tab-pinned'); await expected(p, ['qa-a-estudio-dec']); await p.getByTestId('archive-search').fill('alfa'); await expected(p, []); await click(p, 'history-tab-all'); await expected(p, ['qa-a-consulta-dec']);
        await p.getByTestId('archive-search').fill(''); await clearFilters(p); await click(p, 'history-filter-button'); await option(p, 'condition', conditionB); await option(p, 'recordType', 'Estudio'); await click(p, 'history-filter-done'); await expected(p, ['qa-b-estudio-nov']);
        await clearFilters(p); await click(p, 'history-sort'); await expected(p, records.map(record => record.id).reverse()); await click(p, 'history-sort'); await expected(p, records.map(record => record.id));
        expect(await saved(p)).toEqual(before); expect(s.errors).toEqual([]); expect(s.forbidden).toEqual([]); reports.push({ width, dateSeparatelyDiscriminatesNovember: true, conditionAndTypeIntersection: true, queryAndPinnedIntersection: true, directSortBothDirections: true, storedStateUnchanged: true, passed: true });
      } finally { await s.context.close(); }
    }
    const s = await setup(browser, 320), p = s.p;
    try {
      await openArchive(p); await click(p, 'history-open-qa-a-consulta-dec'); const before = await saved(p); await p.evaluate(() => { (globalThis as unknown as Controls).__qaFailPinWrites = 1; }); await click(p, 'history-pin-toggle');
      await expect(p.getByTestId('history-pin-error')).toHaveText('No se pudo guardar el anclaje. Intenta de nuevo.'); await expect(p.getByTestId('history-pin-toggle')).toHaveAttribute('aria-label', 'Anclar registro'); await expect(p.getByTestId('history-pin-toggle')).toBeEnabled(); expect((await saved(p)).records).toEqual(before.records);
      await p.screenshot({ path: `${output}/pin-rollback-320.png` }); await pin(p, true); await expect(p.getByTestId('history-pin-error')).toHaveCount(0); await expect.poll(async () => (await saved(p)).records.find(record => record.id === 'qa-a-consulta-dec')?.pinned).toBe(true); expect(s.errors).toEqual([]); expect(s.forbidden).toEqual([]);
      reports.push({ failureCopyExact: true, rollbackAndRetry: true, noFalseSuccess: true, passed: true });
    } finally { await s.context.close(); }
    await writeFile(`${output}/focused-result.json`, JSON.stringify({ passed: true, reports }, null, 2)); console.log(JSON.stringify({ passed: true, focused: true, cases: reports.length, output }));
  } finally { await browser.close(); }
}
async function visual() {
  const reference: { reports: { width: number; style: Awaited<ReturnType<typeof switchStyle>> }[] } = JSON.parse(await readFile(`${output}/body-reference.json`, 'utf8'));
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' }); const reports = [];
  try {
    for (const width of [390, 320]) {
      const s = await setup(browser, width), p = s.p;
      try {
        await openArchive(p); await expected(p, records.map(record => record.id)); const before = await saved(p);
        await expect(p.getByTestId('history-clear-filters')).toHaveCount(0); const allStyle = await switchStyle(p, 'history-tab-all'); expect(allStyle).toEqual(reference.reports.find(row => row.width === width)!.style);
        const track = (await p.getByTestId('history-tabs-track').boundingBox())!;
        const firstMonthGap = await p.evaluate(() => { const search = document.querySelector('[data-testid="archive-search"]')!.parentElement!.getBoundingClientRect(), month = document.querySelector('[data-testid="history-month-2026-12"]')!.getBoundingClientRect(); return { searchBottom: search.bottom, monthTop: month.top, gap: month.top - search.bottom }; });
        await fits(p, ['archive-search', 'history-tabs-track', 'add-archive-item']); await p.screenshot({ path: `${output}/timeline-${width}.png` });
        await click(p, 'history-tab-pinned'); await expected(p, ['qa-a-estudio-dec', 'qa-b-consulta-dec', 'qa-a-nota-nov']); const pinnedStyle = await switchStyle(p, 'history-tab-pinned'); expect(pinnedStyle.inset.x).toBe(allStyle.inset.x + allStyle.surface.width); expect({ ...pinnedStyle, inset: { ...pinnedStyle.inset, x: allStyle.inset.x } }).toEqual(allStyle); expect(await p.getByTestId('history-tabs-track').boundingBox()).toEqual(track); await p.screenshot({ path: `${output}/timeline-pinned-${width}.png` });
        await click(p, 'history-filter-button'); await fits(p, ['history-filter-panel']); await option(p, 'condition', conditionA); await click(p, 'history-filter-done'); await expected(p, ['qa-a-estudio-dec', 'qa-a-nota-nov']); await expect(p.getByTestId('history-clear-filters')).toBeVisible(); expect(await p.getByTestId('history-tabs-track').boundingBox()).toEqual(track);
        await click(p, 'history-clear-filters'); await expected(p, ['qa-a-estudio-dec', 'qa-b-consulta-dec', 'qa-a-nota-nov']); await expect(p.getByTestId('history-clear-filters')).toHaveCount(0); expect(await saved(p)).toEqual(before); expect(s.errors).toEqual([]); expect(s.forbidden).toEqual([]);
        reports.push({ width, passed: true, selectorMatchesBody: true, pinnedAndFilterTrackStable: true, unfilteredClearRowAbsent: true, firstMonthGap, track, stateUnchanged: true });
      } finally { await s.context.close(); }
    }
    await writeFile(`${output}/visual-result.json`, JSON.stringify({ passed: true, reports }, null, 2)); console.log(JSON.stringify({ passed: true, visualOnly: true, widths: [390, 320], output }));
  } finally { await browser.close(); }
}
export { records, conditionA, conditionB, fixture, setup, click, saved, openArchive, list, expected, fits };
if (basename(process.argv[1] ?? '') === 'verify-clinical-record-20261227.ts') (process.argv.includes('--baseline') ? baselineReference() : process.argv.includes('--focused') ? focused() : process.argv.includes('--visual') ? visual() : main()).catch(error => { console.error(error instanceof Error ? error.stack : String(error)); process.exitCode = 1; });
