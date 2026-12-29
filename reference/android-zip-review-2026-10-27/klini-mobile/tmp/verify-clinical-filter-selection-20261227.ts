import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import type { ClinicalRecord } from '../src/domain/types';
import { records, conditionA, conditionB, setup, click, saved, openArchive, expected, fits } from './verify-clinical-record-20261227';

const output = 'test-results/clinical-filter-selection-20261227';
const extraRecords: ClinicalRecord[] = [
  { id: 'qa-future', type: 'Estudio', title: 'Estudio futuro demo', date: '2026-12-28', doctorName: 'Profesional demo', condition: conditionA, description: 'Dato de prueba de límites. Sin datos reales.', pinned: true },
  { id: 'qa-today', type: 'Consulta', title: 'Consulta de hoy demo', date: '2026-12-27', doctorName: 'Profesional demo', condition: conditionA, description: 'Dato de prueba de límites. Sin datos reales.', pinned: true },
  { id: 'qa-edge7', type: 'Estudio', title: 'Estudio límite7 demo', date: '2026-12-21', doctorName: 'Profesional demo', condition: conditionB, description: 'Dato de prueba de límites. Sin datos reales.', pinned: true },
  { id: 'qa-edge30', type: 'Nota', title: 'Nota límite30 demo', date: '2026-11-28', doctorName: 'Profesional demo', condition: conditionA, description: 'Dato de prueba de límites. Sin datos reales.', pinned: false },
  { id: 'qa-outside30', type: 'Receta', title: 'Registro anterior30 demo', date: '2026-11-27', doctorName: 'Profesional demo', condition: conditionA, description: 'Dato de prueba de límites. Sin datos reales.', pinned: true },
  { id: 'qa-year-start', type: 'Nota', title: 'Nota inicio de año demo', date: '2026-01-01', doctorName: 'Profesional demo', condition: conditionB, description: 'Dato de prueba de límites. Sin datos reales.', pinned: true },
  { id: 'qa-before-year', type: 'Estudio', title: 'Estudio año anterior demo', date: '2025-12-31', doctorName: 'Profesional demo', condition: conditionB, description: 'Dato de prueba de límites. Sin datos reales.', pinned: false },
];
const allIds = ['qa-future', 'qa-today', 'qa-edge7', 'qa-a-consulta-dec', 'qa-a-estudio-dec', 'qa-b-consulta-dec', 'qa-edge30', 'qa-outside30', 'qa-b-estudio-nov', 'qa-a-nota-nov', 'qa-b-receta-oct', 'qa-year-start', 'qa-before-year'];
async function session(browser: Browser, width: number, reduced = true) {
  const s = await setup(browser, width, false, extraRecords, reduced ? 'reduce' : 'no-preference'); await s.p.clock.install({ time: new Date('2026-12-27T12:00:00-06:00') }); await openArchive(s.p);
  await expect.poll(() => s.p.getByTestId('archive-popup').evaluate(node => { const value = getComputedStyle(node).transform; return value === 'none' ? 0 : Number(value.split(',').at(-1)?.replace(')', '')); })).toBe(0);
  await expected(s.p, allIds); expect((await saved(s.p)).records).toHaveLength(records.length + extraRecords.length); return s;
}
async function selected(p: Page, id: string) { return p.getByTestId(id).evaluate(node => node.getAttribute('aria-checked') ?? node.getAttribute('aria-pressed') ?? node.getAttribute('aria-selected')); }
async function count(p: Page, value: number) { await expect(p.getByTestId('history-filter-done')).toContainText(new RegExp(`Ver\\s+${value}\\s+registro`)); }
async function panelFits(p: Page, button: string) { await fits(p, ['history-filter-panel', button]); await expect(p.getByTestId(button)).toBeInViewport({ ratio: .99 }); const b = (await p.getByTestId('history-filter-panel').boundingBox())!; expect(b.y).toBeGreaterThanOrEqual(-.5); expect(b.y + b.height).toBeLessThanOrEqual(p.viewportSize()!.height + .5); }
const nestedDone = (p: Page) => p.getByRole('button', { name: /^Listo/ }).last();
async function nestedFits(p: Page) { await fits(p, ['history-filter-panel']); await expect(nestedDone(p)).toBeInViewport({ ratio: .99 }); expect(await p.getByTestId('history-filter-panel').evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true); }
async function chooseTypes(p: Page, types: string[], screenshot?: string) {
  await click(p, 'filter-recordType'); await click(p, 'history-filter-option-all');
  for (const type of types) { await click(p, 'history-filter-option-' + type); expect(await selected(p, 'history-filter-option-' + type)).toBe('true'); }
  await p.getByTestId('history-filter-option-Antecedente').scrollIntoViewIfNeeded(); await nestedFits(p); await p.getByTestId('history-filter-option-Consulta').scrollIntoViewIfNeeded();
  if (screenshot) await p.screenshot({ path: screenshot }); await nestedDone(p).click(); await expect(p.getByTestId('history-filter-main')).toBeVisible();
}
async function chooseCondition(p: Page, value: string) { await click(p, 'filter-condition'); await click(p, 'history-filter-option-' + (value || 'all')); await click(p, 'history-filter-selection-done'); await expect(p.getByTestId('history-filter-main')).toBeVisible(); }
const presetIds: Record<string, string> = { 'Cualquier fecha': 'any', 'Hoy': 'today', 'Últimos 7 días': 'last7', 'Últimos 30 días': 'last30', 'Este año': 'year' };
async function choosePreset(p: Page, label: string, screenshot?: string) {
  await click(p, 'filter-date'); await click(p, 'history-filter-date-preset-' + presetIds[label]); await nestedFits(p); if (screenshot) await p.screenshot({ path: screenshot }); await nestedDone(p).click(); await expect(p.getByTestId('history-filter-main')).toBeVisible();
}
async function openFilters(p: Page) { await click(p, 'history-filter-button'); await expect(p.getByTestId('history-filter-main')).toBeVisible(); }
async function resetApply(p: Page) { await openFilters(p); await click(p, 'history-filter-reset'); await p.getByTestId('history-filter-done').click(); }
async function setRangeField(p: Page, field: 'from' | 'to', day: number) { await click(p, 'filter-' + field); for (const [wheel, value] of [['year', 2026], ['month', 12], ['day', day]] as const) await click(p, `history-filter-wheel-${wheel}-${value}`); }
async function openCustom(p: Page) { await click(p, 'filter-date'); await click(p, 'history-filter-date-preset-custom'); await expect(p.getByTestId('history-filter-date-wheel')).toBeVisible(); }
async function customRange(p: Page, from: number, to: number) { await openCustom(p); await setRangeField(p, 'from', from); await setRangeField(p, 'to', to); await nestedFits(p); }

async function main() {
  await mkdir(output, { recursive: true }); const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' }); const reports: unknown[] = [], failures: unknown[] = [];
  try {
    for (const width of [390, 320]) {
      const s = await session(browser, width), p = s.p; let stage = 'main-layout';
      try {
        const before = await saved(p); await openFilters(p); await count(p, 13); await panelFits(p, 'history-filter-done'); await p.screenshot({ path: `${output}/main-${width}.png` });
        stage = 'nested-draft-and-discard'; await chooseTypes(p, ['Consulta', 'Estudio'], `${output}/types-${width}.png`); await count(p, 8); await expected(p, allIds);
        await chooseCondition(p, conditionA); await count(p, 4); await choosePreset(p, 'Últimos 30 días', `${output}/dates-${width}.png`); await count(p, 3); await expected(p, allIds);
        await click(p, 'history-filter-close'); await expect(p.getByTestId('history-filter-overlay')).toHaveCount(0); await expect(p.getByTestId('history-filter-button')).toBeFocused(); await expected(p, allIds);
        await openFilters(p); await count(p, 13); await click(p, 'filter-recordType'); await click(p, 'history-filter-option-Consulta'); await p.keyboard.press('Escape'); await expect(p.getByTestId('history-filter-main')).toBeVisible(); await count(p, 13);
        await click(p, 'filter-date'); await click(p, 'history-filter-date-preset-today'); await p.keyboard.press('Escape'); await expect(p.getByTestId('history-filter-main')).toBeVisible(); await count(p, 13);
        stage = 'or-and-context'; await chooseTypes(p, ['Consulta', 'Estudio']); await chooseCondition(p, conditionA); await choosePreset(p, 'Últimos 30 días'); await count(p, 3); await click(p, 'history-filter-done'); await expected(p, ['qa-today', 'qa-a-consulta-dec', 'qa-a-estudio-dec']);
        await p.getByTestId('archive-search').fill('estudio'); await click(p, 'history-tab-pinned'); await expected(p, ['qa-a-estudio-dec']); await openFilters(p); await count(p, 1); await click(p, 'history-filter-reset'); await count(p, 3); await expected(p, ['qa-a-estudio-dec']); await click(p, 'history-filter-close'); await expected(p, ['qa-a-estudio-dec']);
        await openFilters(p); await count(p, 1); await click(p, 'history-filter-reset'); await count(p, 3); await click(p, 'history-filter-done'); await expected(p, ['qa-future', 'qa-edge7', 'qa-a-estudio-dec']);
        stage = 'zero-results'; await openFilters(p); await chooseTypes(p, ['Consulta']); await chooseCondition(p, conditionB); await count(p, 0); await panelFits(p, 'history-filter-done');
        const zeroEnabled = await p.getByTestId('history-filter-done').isEnabled(); if (zeroEnabled) { await click(p, 'history-filter-done'); await expected(p, []); } else await click(p, 'history-filter-close');
        await p.getByTestId('archive-search').fill(''); await click(p, 'history-tab-all'); await resetApply(p); await expected(p, allIds);
        stage = 'presets-inclusive';
        const presetCases: { label: string; ids: string[] }[] = [
          { label: 'Hoy', ids: ['qa-today'] },
          { label: 'Últimos 7 días', ids: ['qa-today', 'qa-edge7'] },
          { label: 'Últimos 30 días', ids: ['qa-today', 'qa-edge7', 'qa-a-consulta-dec', 'qa-a-estudio-dec', 'qa-b-consulta-dec', 'qa-edge30'] },
          { label: 'Este año', ids: allIds.filter(id => id !== 'qa-future' && id !== 'qa-before-year') },
          { label: 'Cualquier fecha', ids: allIds },
        ];
        for (const preset of presetCases) { await openFilters(p); await choosePreset(p, preset.label); await count(p, preset.ids.length); await click(p, 'history-filter-done'); await expected(p, preset.ids); }
        stage = 'custom-invalid-cancel'; await openFilters(p); await customRange(p, 20, 10); if (await nestedDone(p).isEnabled()) await nestedDone(p).click(); await expect(p.getByTestId('history-filter-date-error')).toBeVisible(); await expected(p, allIds);
        await p.keyboard.press('Escape'); await expect(p.getByTestId('history-filter-date-wheel')).toHaveCount(0); await p.keyboard.press('Escape'); await expect(p.getByTestId('history-filter-main')).toBeVisible(); await count(p, 13);
        await p.keyboard.press('Escape'); await expect(p.getByTestId('history-filter-overlay')).toHaveCount(0); await expect(p.getByTestId('history-filter-button')).toBeFocused();
        stage = 'custom-valid-draft'; await openFilters(p); await customRange(p, 15, 20); await nestedDone(p).click(); await expect(p.getByTestId('history-filter-date-wheel')).toHaveCount(0); await nestedDone(p).click(); await count(p, 2); await expected(p, allIds); await click(p, 'history-filter-close');
        await openFilters(p); await count(p, 13); await customRange(p, 15, 20); await nestedDone(p).click(); await nestedDone(p).click(); await count(p, 2); await click(p, 'history-filter-done'); await expected(p, ['qa-a-consulta-dec', 'qa-a-estudio-dec']);
        await openFilters(p); await click(p, 'history-filter-reset'); await count(p, 13); await click(p, 'history-filter-close'); await expected(p, ['qa-a-consulta-dec', 'qa-a-estudio-dec']); await openFilters(p); await count(p, 2); await click(p, 'history-filter-reset'); await click(p, 'history-filter-done'); await expected(p, allIds);
        expect(await saved(p)).toEqual(before); expect(s.errors).toEqual([]); expect(s.forbidden).toEqual([]);
        reports.push({ width, passed: true, reducedMotion: true, multiTypeORWithANDConditionDateQueryPinned: true, nestedDraftNotAppliedUntilMainCTA: true, mainXDiscardsAll: true, backAndEscapeToParent: true, draftReset: true, zeroCount: true, zeroEnabled, inclusivePresetsExcludeFuture: true, inclusiveCustomBounds: true, customInvalidAndCancel: true, focusRestored: true, noClippedCTAOrHorizontalScroll: true, stateUnchanged: true });
      } catch (error) { await p.screenshot({ path: `${output}/failure-${width}.png` }).catch(() => {}); const failure = { width, stage, message: String(error), errors: s.errors, forbidden: s.forbidden }; failures.push(failure); console.log(JSON.stringify(failure)); }
      finally { await s.context.close(); }
    }
    const normal = await session(browser, 390, false); let stage = 'normal-motion-layout';
    try { const p = normal.p; const before = await saved(p); await openFilters(p); await count(p, 13); await panelFits(p, 'history-filter-done'); await chooseTypes(p, ['Consulta', 'Estudio']); await count(p, 8); await choosePreset(p, 'Últimos 7 días'); await count(p, 2); await click(p, 'history-filter-close'); await expected(p, allIds); expect(await saved(p)).toEqual(before); expect(normal.errors).toEqual([]); expect(normal.forbidden).toEqual([]); reports.push({ normalMotionLayout: true, mainTypesDateCTAVisible: true, passed: true }); }
    catch (error) { await normal.p.screenshot({ path: `${output}/failure-normal.png` }).catch(() => {}); failures.push({ stage, message: String(error), errors: normal.errors }); } finally { await normal.context.close(); }
    await writeFile(`${output}/result.json`, JSON.stringify({ passed: !failures.length, reports, failures, fixedDate: '2026-12-27 America/Mexico_City', fixture: 'Existing isolated clinical demo + calendar boundary records; no real diagnoses.' }, null, 2)); console.log(JSON.stringify({ passed: !failures.length, cases: reports.length, failures, output })); if (failures.length) process.exitCode = 1;
  } finally { await browser.close(); }
}
async function navigationFocused() {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' }); const s = await session(browser, 390), p = s.p;
  try {
    const before = await saved(p); await openFilters(p); await chooseTypes(p, ['Consulta']); await count(p, 3); await choosePreset(p, 'Hoy'); await count(p, 1);
    await click(p, 'filter-recordType'); await click(p, 'history-filter-option-Estudio'); await click(p, 'history-filter-close'); await expect(p.getByTestId('history-filter-overlay')).toHaveCount(0); await expected(p, allIds); await expect(p.getByTestId('history-filter-button')).toBeFocused();
    await openFilters(p); await count(p, 13); await click(p, 'filter-recordType'); await click(p, 'history-filter-option-Consulta'); await click(p, 'history-filter-selector-close'); await expect(p.getByTestId('history-filter-main')).toBeVisible(); await count(p, 13); await click(p, 'history-filter-close');
    expect(await saved(p)).toEqual(before); expect(s.errors).toEqual([]); expect(s.forbidden).toEqual([]);
    await writeFile(`${output}/navigation-result.json`, JSON.stringify({ passed: true, nestedXDiscardsParentAndChildDraft: true, explicitBackDiscardsUnconfirmedSubselection: true, triggerFocusRestored: true, stateUnchanged: true }, null, 2)); console.log(JSON.stringify({ passed: true, navigationOnly: true, output }));
  } finally { await s.context.close(); await browser.close(); }
}
(process.argv.includes('--navigation-only') ? navigationFocused() : main()).catch(error => { console.error(error instanceof Error ? error.stack : String(error)); process.exitCode = 1; });
