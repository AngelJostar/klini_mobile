import { chromium, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { bodyParameterRecord } from '../src/domain/bodyParameters';
import { STORAGE_KEY } from '../src/domain/reducer';

const origin = process.env.KLINI_QA_ORIGIN ?? 'http://127.0.0.1:8102';
const output = 'test-results/hospital-parameters';
const expected = [
  { kind: 'oxygen', title: 'Saturación de oxígeno (SpO₂)', unit: '%', fullUnit: '%', devices: ['CPAP', 'BPAP', 'Incubadora neonatal'] },
  { kind: 'pulse', title: 'Pulso', unit: 'lpm', fullUnit: 'latidos/min', devices: ['CPAP', 'BPAP', 'Incubadora neonatal'] },
  { kind: 'heart-rate', title: 'Frecuencia cardiaca', unit: 'lpm', fullUnit: 'latidos/min', devices: ['Cama hospitalaria inteligente'] },
  { kind: 'respiratory-rate', title: 'Frecuencia respiratoria', unit: 'resp/min', fullUnit: 'respiraciones/min', devices: ['BPAP', 'Cama hospitalaria inteligente'] },
  { kind: 'ahi', title: 'Índice de apneas e hipopneas durante la terapia', unit: 'eventos/h', fullUnit: 'eventos/h', devices: ['CPAP', 'BPAP'] },
  { kind: 'tidal-volume', title: 'Volumen corriente', unit: 'mL/resp', fullUnit: 'mL por respiración', devices: ['BPAP'] },
  { kind: 'minute-ventilation', title: 'Ventilación minuto', unit: 'L/min', fullUnit: 'L/min', devices: ['BPAP'] },
  { kind: 'inspiratory-time', title: 'Tiempo inspiratorio', unit: 's', fullUnit: 'segundos', devices: ['BPAP'] },
  { kind: 'ie-ratio', title: 'Relación inspiración/espiración (I:E)', unit: 'I:E', fullUnit: 'I:E', devices: ['BPAP'] },
  { kind: 'trunk-temperature', title: 'Temperatura de la piel del tronco', unit: '°C', fullUnit: '°C', devices: ['Incubadora neonatal'] },
  { kind: 'extremity-temperature', title: 'Temperatura de la piel de una extremidad', unit: '°C', fullUnit: '°C', devices: ['Incubadora neonatal'] },
  { kind: 'weight', title: 'Peso corporal', unit: 'g / kg', fullUnit: 'g / kg', devices: ['Incubadora neonatal', 'Cama hospitalaria'] },
];
const personalIds = ['body-row-heart-rate', 'apple-health-row-HKQuantityTypeIdentifierStepCount', 'apple-health-row-HKCategoryTypeIdentifierSleepAnalysis', 'body-row-weight', 'body-row-blood-pressure', 'body-row-glucose', 'body-row-oxygen', 'body-row-temperature'];
const rows = (page: Page) => page.locator('[data-testid^="hospital-row-"][role="button"]');
const records = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).records, STORAGE_KEY);

async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  const panel = await page.getByTestId('archive-popup').boundingBox();
  const viewport = page.viewportSize()!;
  expect(panel).not.toBeNull();
  expect(panel!.x).toBeGreaterThanOrEqual(0);
  expect(panel!.x + panel!.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(panel!.y + panel!.height).toBeLessThanOrEqual(viewport.height + 1);
}

async function verifyPersonal(page: Page) {
  await expect(page.getByTestId('body-tab-personal')).toHaveAccessibleName('Personales');
  await expect(page.getByTestId('body-tab-personal')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: /Favoritos|Todos/ })).toHaveCount(0);
  for (const id of personalIds) await expect(page.getByTestId(id)).toBeVisible();
  await expect(page.getByTestId('hospital-parameters-list')).toHaveCount(0);
  await expect(page.getByTestId('linked-devices-open')).toBeVisible();
}

async function hospitalFilter(page: Page, equipment: string) {
  await page.getByTestId('body-list-filters').click();
  await expect(page.getByTestId('hospital-filter-popup')).toBeVisible();
  await page.getByTestId(`hospital-filter-option-${equipment}`).click();
  await page.getByTestId('hospital-filter-apply').click();
  await expect(page.getByTestId('hospital-filter-popup')).toHaveCount(0);
}

async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  try {
    for (const width of [390, 320]) {
      const seed = createDemoState();
      const measurement = bodyParameterRecord({ kind: 'weight', value: 69, unit: 'kg', date: new Date().toLocaleDateString('sv-SE'), time: '00:00', source: 'Manual', origin: 'manual', favorite: true });
      seed.records.push({ ...measurement, id: 'hospital-qa-personal-favorite' });
      const context = await browser.newContext({ viewport: { width, height: width === 320 ? 640 : 844 } });
      const errors: string[] = [], forbidden: string[] = [];
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (!['http:', 'https:'].includes(url.protocol) || ['127.0.0.1', 'localhost'].includes(url.hostname)) return route.continue();
        forbidden.push(route.request().method() + ' ' + url.origin);
        return route.abort();
      });
      await context.addInitScript(({ key, seed }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(seed)); }, { key: STORAGE_KEY, seed });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      try {
        await page.goto(origin + '/body-parameters', { timeout: 120000 });
        await expect(page.getByTestId('body-tab-personal')).toBeVisible({ timeout: 120000 });
        await verifyPersonal(page);
        await expect.poll(() => page.getByTestId('archive-popup').evaluate(element => Math.abs(new DOMMatrixReadOnly(getComputedStyle(element).transform).m42))).toBeLessThanOrEqual(.5);
        const originalRecords = await records(page);
        await page.screenshot({ path: `${output}/personal-${width}.png` });
        await page.getByTestId('body-row-weight').click();
        await expect(page.getByTestId('weight-favorite')).toHaveAccessibleName('Quitar de favoritos');
        await page.getByTestId('weight-source-button').click();
        await expect(page.getByTestId('weight-source-popup')).toBeVisible();
        await page.getByTestId('weight-source-close').click();
        await page.getByTestId('archive-detail-back').click();
        await page.getByTestId('body-tab-hospital').click();
        await expect(page.getByTestId('body-tab-hospital')).toHaveAttribute('aria-selected', 'true');
        await expect(rows(page)).toHaveCount(12);
        await expect(page.getByTestId('body-row-weight')).toHaveCount(0);
        const heights = await rows(page).evaluateAll(elements => elements.map(element => element.getBoundingClientRect().height));
        expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(.5);
        expect(Math.min(...heights)).toBeGreaterThanOrEqual(54);
        for (const item of expected) {
          await expect(page.getByTestId(`hospital-row-${item.kind}-value`)).toHaveText(`— ${item.unit}`);
          await expect(page.getByTestId(`hospital-row-${item.kind}-source`)).not.toBeEmpty();
        }
        await fits(page);
        const toolbarBefore = await page.getByTestId('body-list-toolbar').boundingBox();
        const devicesBefore = await page.getByTestId('linked-devices-open').boundingBox();
        await page.screenshot({ path: `${output}/hospital-top-${width}.png` });
        await page.getByTestId('hospital-row-weight').scrollIntoViewIfNeeded();
        await expect(page.getByTestId('hospital-row-weight')).toBeInViewport();
        expect(await page.getByTestId('body-list-toolbar').boundingBox()).toEqual(toolbarBefore);
        expect(await page.getByTestId('linked-devices-open').boundingBox()).toEqual(devicesBefore);
        await page.screenshot({ path: `${output}/hospital-bottom-${width}.png` });
        for (const item of expected) {
          await page.getByTestId(`hospital-row-${item.kind}`).scrollIntoViewIfNeeded();
          await page.getByTestId(`hospital-row-${item.kind}`).click();
          await expect(page.getByTestId('hospital-detail-title')).toHaveText(item.title);
          const detail = page.getByTestId('hospital-parameter-detail');
          await expect(detail).toBeVisible();
          await expect(page.getByTestId('hospital-parameter-detail-value')).toHaveText('—');
          await expect(page.getByTestId('hospital-parameter-detail-unit')).toHaveText(item.unit);
          await expect(detail).toContainText(item.fullUnit);
          for (const device of item.devices) await expect(detail.getByText(device, { exact: true })).toBeVisible();
          await expect(page.getByRole('button', { name: /Agregar registro|favoritos/i })).toHaveCount(0);
          await fits(page);
          if (item.kind === 'weight') {
            await expect(page.getByTestId('hospital-parameter-device-0')).toContainText('Incubadora neonatal');
            await expect(page.getByTestId('hospital-parameter-device-0').getByText('g', { exact: true })).toBeVisible();
            await expect(page.getByTestId('hospital-parameter-device-1')).toContainText('Cama hospitalaria');
            await expect(page.getByTestId('hospital-parameter-device-1')).toContainText('kg');
            await page.screenshot({ path: `${output}/hospital-weight-detail-${width}.png` });
          }
          await page.getByTestId('archive-detail-back').click();
          await expect(page.getByTestId('hospital-parameters-list')).toBeVisible();
        }
        await page.getByTestId('linked-devices-open').click();
        await expect(page.getByTestId('linked-devices-popup')).toBeVisible();
        await page.getByTestId('linked-devices-close').click();
        await page.getByTestId('body-list-filters').click();
        await page.getByTestId('hospital-filter-option-bed').click();
        await page.keyboard.press('Escape');
        await expect(rows(page)).toHaveCount(12);
        for (const [equipment, kinds] of [
          ['cpap', ['oxygen', 'pulse', 'ahi']],
          ['bpap', ['oxygen', 'pulse', 'respiratory-rate', 'ahi', 'tidal-volume', 'minute-ventilation', 'inspiratory-time', 'ie-ratio']],
          ['incubator', ['oxygen', 'pulse', 'trunk-temperature', 'extremity-temperature', 'weight']],
          ['bed', ['heart-rate', 'respiratory-rate', 'weight']],
        ] as const) {
          await hospitalFilter(page, equipment);
          expect(await rows(page).evaluateAll(elements => elements.map(element => element.getAttribute('data-testid')!.replace('hospital-row-', '')))).toEqual([...kinds]);
        }
        await hospitalFilter(page, 'all');
        await expect(rows(page)).toHaveCount(12);
        await page.getByTestId('body-tab-personal').click();
        await verifyPersonal(page);
        await page.getByTestId('body-list-filters').click();
        await page.getByTestId('body-filter-source').click();
        await page.getByTestId('body-filter-source-manual').click();
        await page.getByTestId('body-filters-apply').click();
        await expect(page.getByTestId('body-row-weight')).toBeVisible();
        await expect(page.getByTestId('body-row-heart-rate')).toHaveCount(0);
        await page.getByTestId('body-tab-hospital').click();
        await expect(rows(page)).toHaveCount(12);
        await page.getByTestId('body-tab-personal').click();
        await expect(page.getByTestId('body-row-heart-rate')).toHaveCount(0);
        await page.getByTestId('body-list-clear-filters').click();
        await verifyPersonal(page);
        expect(await records(page)).toEqual(originalRecords);
        await page.reload();
        await verifyPersonal(page);
        await page.getByTestId('body-row-weight').click();
        await expect(page.getByTestId('weight-favorite')).toHaveAccessibleName('Quitar de favoritos');
        expect(await records(page)).toEqual(originalRecords);
        expect(errors).toEqual([]);
        expect(forbidden).toEqual([]);
        console.log(`PASS ${width}: eight personal parameters, twelve hospital rows/details, equal heights, sticky header, filters, favorite/source preservation and no fake readings or remote requests.`);
      } catch (error) {
        await page.screenshot({ path: `${output}/failure-${width}.png` });
        throw error;
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
