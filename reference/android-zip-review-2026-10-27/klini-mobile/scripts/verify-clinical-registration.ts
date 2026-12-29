import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { STORAGE_KEY } from '../src/domain/reducer';
import type { AppState } from '../src/domain/types';

const baseURL = new URL(process.env.BASE_URL || 'http://127.0.0.1:8102');
const output = 'test-results/registro-flow';
const viewports = [{ width: 390, height: 844 }, { width: 320, height: 640 }];
const sample = {
  title: 'Análisis de ejemplo',
  type: 'Estudio',
  condition: 'Padecimiento demo',
  specialty: 'Especialidad demo',
  institution: 'Centro de ejemplo',
  pinned: true,
};
const studyLabel = 'Laboratorio o estudio de imagen';
const note = 'Observación ficticia para probar el registro.';

async function samplePDF() {
  const pdf = await PDFDocument.create();
  pdf.addPage([320, 200]).drawText('Documento de prueba sin datos reales.', { x: 24, y: 100, size: 12 });
  return { name: 'estudio-demo.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) };
}

async function storedRecords(page: Page) {
  return page.evaluate(key => {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as AppState).records : [];
  }, STORAGE_KEY);
}

async function verify(browser: Browser, viewport: typeof viewports[number]) {
  const context = await browser.newContext({
    viewport, timezoneId: 'America/Mexico_City', reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  const errors: string[] = [];
  await context.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol) || (url.origin === baseURL.origin && request.method() === 'GET')) {
      return route.continue();
    }
    errors.push(`Solicitud bloqueada: ${request.method()} ${url.origin}${url.pathname}`);
    return route.abort();
  });

  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  const id = (name: string) => page.getByTestId(name);
  const click = (name: string) => id(name).click();
  const capture = (step: string) => page.screenshot({ path: `${output}/${step}-${viewport.width}.png` });
  const searchBar = (name: string) => id(name).evaluate(input => {
    const { x, width, height } = input.parentElement!.getBoundingClientRect();
    return { width, height, center: x + width / 2 };
  });
  const closePopup = async () => {
    await click('archive-close');
    await expect(id('archive-popup')).toHaveCount(0);
  };
  const filterAppearance = (name: string) => id(name).evaluate(element => {
    const { x, width, height } = element.getBoundingClientRect();
    const icon = element.firstElementChild!;
    const { color, fontSize } = getComputedStyle(icon);
    return { x, width, height, glyph: icon.textContent, color, fontSize };
  });
  const actionAppearance = (name: string) => id(name).evaluate(element => {
    const { x, width, height } = element.getBoundingClientRect();
    const { backgroundColor, borderRadius } = getComputedStyle(element);
    const { color, fontSize, fontWeight } = getComputedStyle(element.lastElementChild!);
    return { center: Math.round(x + width / 2), width, height, backgroundColor, borderRadius,
      color, fontSize, fontWeight, glyph: element.firstElementChild?.textContent };
  });
  const title = id('history-records').getByText(sample.title, { exact: true });

  let step = 'inicio';
  try {
    await page.goto(baseURL.href, { timeout: 120000 });
    await expect(id('header-profile')).toBeVisible({ timeout: 30000 });
    const homeSearch = await searchBar('home-search');
    await click('home-tab-archive');
    step = 'botones';
    await click('menu-alerts');
    await expect(id('create-medication-alert')).toBeInViewport({ ratio: 1 });
    const alertBox = await id('create-medication-alert').boundingBox();
    await capture('boton-alerta');
    await closePopup();
    await click('menu-records');
    await expect(id('body-list-filters')).toBeVisible();
    const parameterFilter = await filterAppearance('body-list-filters');
    await capture('boton-parametros');
    await closePopup();
    await click('menu-history');
    await expect(id('history-tab-all')).toHaveAttribute('aria-selected', 'true');
    await expect(id('history-filter-button')).toHaveAccessibleName('Filtros del expediente');
    await expect(id('history-filter-button')).not.toContainText('Filtros');
    await expect.poll(() => filterAppearance('history-filter-button')).toEqual(parameterFilter);
    await expect(id('add-archive-item')).toHaveAccessibleName('Agregar registro');
    await expect.poll(() => id('add-archive-item').boundingBox()).toEqual(alertBox);
    const addAppearance = await actionAppearance('add-archive-item');
    const checkAction = async (name: string, label = 'Listo') => {
      await expect(id(name)).toHaveAccessibleName(label);
      await expect(id(name)).toBeInViewport({ ratio: 1 });
      await expect.poll(() => actionAppearance(name)).toEqual(addAppearance);
    };
    const initial = await storedRecords(page);
    const dotColor = (rowId: string) => id(rowId).getByTestId('record-type-dot')
      .evaluate(element => getComputedStyle(element).backgroundColor);
    const rowColors = new Map<string, string>();
    await expect(title).toHaveCount(0);
    await expect(page.getByTestId(/^history-month-/)).toHaveCount(0);
    for (const record of initial) {
      const row = id('history-open-' + record.id);
      const type = record.type === 'Estudio' ? studyLabel : record.type;
      await expect(row.getByText(type, { exact: true })).toBeVisible();
      if (record.doctorName) await expect(row).not.toContainText(record.doctorName);
      rowColors.set(record.type, await dotColor('history-open-' + record.id));
      await expect(id('history-date-' + record.id)).toHaveText(record.date.split('-').reverse().join('/'));
    }
    await capture('expediente');

    step = 'busqueda';
    const search = id('archive-search');
    const bar = await searchBar('archive-search');
    expect(bar.width).toBe(homeSearch.width);
    expect(bar.height).toBe(homeSearch.height);
    expect(bar.center).toBeCloseTo(viewport.width / 2, 0);
    // En Inicio los controles de 36 y 44 desplazan la barra 4 px hacia la izquierda.
    expect(Math.abs(bar.center - homeSearch.center)).toBeLessThanOrEqual(4);
    await search.fill(initial[0].title);
    const rows = id('history-records').getByTestId(/^history-row-/);
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText(initial[0].title);
    expect(await searchBar('archive-search')).toEqual(bar);
    await capture(step);
    await click('history-clear-search');
    await expect(search).toHaveValue('');
    await expect(rows).toHaveCount(initial.length);

    step = 'orden';
    const sort = id('history-sort');
    const firstRow = id('history-records').getByTestId(/^history-row-/).first();
    const positions = async () => ({
      search: await id('archive-search').boundingBox(),
      sort: await sort.boundingBox(),
      listTop: (await firstRow.boundingBox())?.y,
    });
    const beforeSort = await positions();
    const dates = initial.map(record => record.date).sort();
    for (const [label, date] of [['Más antiguos', dates[0]], ['Más recientes', dates[dates.length - 1]]]) {
      await sort.click();
      await expect(sort).toHaveText(label);
      await expect(firstRow).toContainText(date.split('-').reverse().join('/'));
      await expect(id('history-clear-filters')).toHaveCount(0);
      await expect.poll(positions).toEqual(beforeSort);
      if (label === 'Más antiguos') await capture(step);
    }

    step = 'tipo';
    await click('add-archive-item');
    await expect(id('clinical-type-Estudio')).toBeVisible();
    const choices = page.locator('[data-testid^="clinical-type-"]');
    const types = ['Consulta', 'Receta', 'Medicamento', studyLabel, 'Parámetro corporal', 'Vacuna', 'Procedimiento médico', 'Hospitalización'];
    await expect(choices).toHaveText(types);
    const colors = await choices.getByTestId('record-type-dot').evaluateAll(dots =>
      dots.map(dot => getComputedStyle(dot).backgroundColor));
    expect(new Set(colors).size).toBe(types.length);
    for (const [type, color] of rowColors) expect(await dotColor('clinical-type-' + type)).toBe(color);
    const measurementColor = await dotColor('clinical-type-Parámetro corporal');
    await expect(id('clinical-more-types')).toHaveCount(0);
    await expect(id('clinical-type-Hospitalización')).toBeInViewport({ ratio: 1 });
    await capture(step);
    await click('clinical-type-Estudio');
    await expect(id('clinical-field-type')).toContainText(studyLabel);
    const typeBox = (await id('clinical-field-type').boundingBox())!;
    const nameBox = (await id('clinical-name').boundingBox())!;
    const conditionBox = (await id('clinical-field-condition').boundingBox())!;
    expect(typeBox.y + typeBox.height).toBeLessThan(nameBox.y);
    expect(nameBox.y + nameBox.height).toBeLessThanOrEqual(conditionBox.y);
    await id('clinical-name').fill(sample.title);
    await click('clinical-pin');

    for (const field of ['condition', 'specialty', 'institution'] as const) {
      step = field;
      await click(`clinical-field-${field}`);
      await id('clinical-new-option').fill(sample[field]);
      await click('clinical-add-option');
      await checkAction('clinical-option-done');
      await capture(step);
      await click('clinical-option-done');
      await expect(id('clinical-new-option')).toBeHidden();
    }

    step = 'adjunto';
    const file = await samplePDF();
    await click('clinical-attach');
    await expect(id('clinical-pdf')).toBeVisible();
    await capture(step);
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click('clinical-pdf')]);
    await chooser.setFiles(file);
    await expect(page.getByText(file.name, { exact: true })).toBeVisible();

    step = 'detalles';
    await click('clinical-details');
    await id('clinical-note').fill(note);
    await checkAction('clinical-details-done');
    await capture(step);
    await click('clinical-details-done');
    await expect(id('clinical-note')).toBeHidden();
    await expect(id('clinical-save')).toBeEnabled();
    await checkAction('clinical-save', 'Guardar registro');
    await capture('formulario');
    expect(await storedRecords(page)).toEqual(initial);

    step = 'guardar';
    await click('clinical-save');
    await expect(id('clinical-saved')).toBeVisible();
    await capture(step);
    await expect(title).toBeVisible();
    await expect.poll(async () => (await storedRecords(page)).length).toBe(initial.length + 1);
    const records = await storedRecords(page);
    const [created] = records.filter(record => record.title === sample.title);
    expect(created).toMatchObject({
      ...sample,
      description: expect.stringContaining(note),
      attachment: { name: file.name, mimeType: file.mimeType },
    });
    expect(created.attachment?.uri === `data:application/pdf;base64,${file.buffer.toString('base64')}`).toBe(true);
    expect(records.filter(record => record.id !== created.id)).toEqual(initial);

    step = 'anclados';
    await click('history-tab-pinned');
    await expect(id('history-tab-pinned')).toHaveAttribute('aria-selected', 'true');
    await expect(title).toBeVisible();
    await expect(page.getByTestId(/^history-month-/)).toHaveCount(0);
    await expect(id('history-date-' + created.id)).toHaveText(created.date.split('-').reverse().join('/'));
    await expect(id('history-open-' + created.id)).toContainText(studyLabel);
    await expect(id('history-open-' + created.id)).not.toContainText(sample.institution);
    expect(await dotColor('history-open-' + created.id)).toBe(rowColors.get('Estudio'));
    await expect(id('clinical-saved')).toBeHidden();
    await capture(step);

    step = 'recarga';
    await page.reload({ timeout: 120000 });
    await expect(id('history-tab-all')).toBeVisible({ timeout: 30000 });
    await expect(title).toBeVisible();
    await click('history-tab-pinned');
    await expect(id('history-tab-pinned')).toHaveAttribute('aria-selected', 'true');
    await expect(title).toBeVisible();
    expect(await storedRecords(page)).toEqual(records);
    await capture(step);
    await click(`history-open-${created.id}`);
    await expect(id('history-detail-title')).toHaveText(sample.title);
    await expect(id('history-detail-type')).toHaveText(studyLabel);
    await expect(id('history-detail-condition')).toContainText(sample.condition);
    await expect(id('history-detail-description')).toContainText(note);
    await expect(id('consultation-attachment')).toContainText(file.name);
    await capture('registro');

    await click('archive-detail-back');
    step = 'filtros';
    await click('history-filter-button');
    await click('filter-recordType');
    await expect(id('history-filter-option-Estudio')).toHaveText(studyLabel);
    await expect(id('history-filter-option-Procedimiento')).toHaveText('Procedimiento médico');
    await expect(id('history-filter-option-Laboratorio')).toHaveCount(0);
    await expect(id('history-filter-option-Estudio de imagen')).toHaveCount(0);
    await click('history-filter-option-Estudio');
    await click('history-filter-selection-done');
    await expect(id('filter-recordType')).toContainText(studyLabel);
    await capture(step);
    await click('history-filter-done');
    await expect(id('history-clear-filters')).toHaveCount(0);
    await expect(title).toBeVisible();
    await click('history-filter-button');
    await click('history-filter-reset');
    await click('history-filter-done');
    await expect(id('history-clear-filters')).toHaveCount(0);

    step = 'corregir';
    await click('add-archive-item');
    await click('clinical-type-Consulta');
    await expect(id('clinical-field-type')).toContainText('Consulta');
    await expect(id('clinical-name')).toHaveAccessibleName('Motivo de consulta');
    await capture('consulta');
    await click('clinical-field-type');
    await click('clinical-type-Estudio');
    await click('clinical-save');
    await expect(id('clinical-error')).toContainText('nombre');
    await id('clinical-name').fill('Estudio de ejemplo');
    await click('clinical-attach');
    await click('clinical-sample');
    await expect(id('clinical-preview')).toHaveText('Perfil de lípidos.pdf');
    await click('clinical-field-type');
    await expect(choices).toHaveText(types);
    await expect(id('clinical-more-types')).toHaveCount(0);
    await capture('cambiar-tipo');
    await click('clinical-type-Procedimiento');
    await expect(id('clinical-field-type')).toContainText('Procedimiento médico');
    await expect(id('clinical-name')).toHaveValue('Estudio de ejemplo');
    await expect(id('clinical-preview')).toHaveText('Perfil de lípidos.pdf');
    await click('clinical-remove');
    await click('archive-close');
    await click('clinical-discard');
    await expect(id('history-tab-pinned')).toHaveAttribute('aria-selected', 'true');
    expect(await storedRecords(page)).toEqual(records);

    step = 'medición';
    await click('add-archive-item');
    await click('clinical-type-Parámetro corporal');
    await click('clinical-measure-blood-pressure');
    await id('clinical-value').fill('118');
    await id('clinical-secondary').fill('76');
    await click('clinical-field-date');
    await checkAction('clinical-date-done');
    await capture('fecha');
    await click('clinical-date-done');
    await click('clinical-field-order');
    await click('clinical-order-oldest');
    await click('clinical-save');
    await expect(id('clinical-saved')).toBeVisible();
    await expect(id('history-sort')).toHaveText('Más antiguos');
    await expect(id('history-clear-filters')).toHaveCount(0);
    const measurement = (await storedRecords(page)).find(record => record.type === 'Parámetro corporal');
    expect(measurement?.title).toContain('Presión arterial');
    await expect(id('history-open-' + measurement?.id)).toBeInViewport();
    const measurementRow = id('history-open-' + measurement?.id);
    await expect(measurementRow.getByText('Presión arterial', { exact: true })).toBeVisible();
    await expect(measurementRow.getByText('Parámetro corporal', { exact: true })).toBeVisible();
    await expect(measurementRow).not.toContainText('Registro personal');
    expect(await dotColor('history-open-' + measurement?.id)).toBe(measurementColor);
    await capture('medicion');
    await click('history-open-' + measurement?.id);
    await expect(id('history-detail-value')).toHaveText('118/76');
    await expect(id('history-detail-summary')).not.toContainText('KLINI_BODY_PARAMETER');
    expect(errors).toEqual([]);
    return { viewport, passed: true };
  } catch (error) {
    await capture(`error-${step}`).catch(() => undefined);
    return { viewport, passed: false, step, error: String(error), errors };
  } finally {
    await context.close();
  }
}

async function main() {
  await mkdir(output, { recursive: true });
  const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const executablePath = process.env.KLINI_CHROMIUM_EXECUTABLE_PATH || (existsSync(chrome) ? chrome : undefined);
  const browser = await chromium.launch({ executablePath });
  try {
    const reports = [];
    for (const viewport of viewports) reports.push(await verify(browser, viewport));
    const result = { passed: reports.every(report => report.passed), reports };
    await writeFile(`${output}/result.json`, JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
    if (!result.passed) process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
