import { chromium, expect, type Locator, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { STORAGE_KEY } from '../src/domain/reducer';
import { createDemoState } from '../src/domain/seed';

const origin = new URL(process.env.BASE_URL || 'http://127.0.0.1:8097').origin;
const output = 'test-results/menu-headers';
const now = new Date('2026-11-09T12:00:00-06:00');
const menus = [
  ['agenda', 'Agenda'], ['directory', 'Directorio médico'], ['teleconsult', 'Teleconsulta'], ['insurance', 'Seguro médico'],
  ['history', 'Expediente clínico'], ['medications', 'Medicamentos'], ['alerts', 'Alertas'], ['records', 'Parámetros corporales'],
] as const;
const filters: Record<string, [string, string, string]> = {
  agenda: ['agenda-options', 'agenda-filter-popup', 'agenda-filter-close'],
  history: ['history-filter-button', 'history-filter-overlay', 'history-filter-close'],
  records: ['body-list-filters', 'body-filters-popup', 'body-filters-close'],
};

async function bounds(control: Locator) {
  await expect(control).toBeInViewport({ ratio: 0.99 });
  return (await control.boundingBox())!;
}

async function appearance(control: Locator) {
  return control.evaluate(element => {
    const { width, height } = element.getBoundingClientRect();
    const { backgroundColor, borderRadius } = getComputedStyle(element);
    const { color, fontSize, fontWeight } = getComputedStyle(element.lastElementChild || element);
    return { width, height, backgroundColor, borderRadius, color, fontSize, fontWeight };
  });
}

async function verifyTabs(page: Page, width: number, headingBottom: number) {
  const tabs = page.getByRole('tablist');
  const box = await bounds(tabs);
  expect(box.x + box.width / 2).toBeCloseTo(width / 2, 0);
  expect(box.y).toBeGreaterThanOrEqual(headingBottom);
  const options = tabs.getByRole('tab');
  await expect(options).toHaveCount(2);
  const selected = tabs.getByRole('tab', { selected: true });
  const other = tabs.getByRole('tab', { selected: false });
  await expect(selected).toHaveCount(1);
  await expect(other).toHaveCount(1);
  const active = await appearance(selected);
  const inactive = await appearance(other);
  expect(active.color).not.toBe(inactive.color);
  expect(active.backgroundColor).not.toBe(inactive.backgroundColor);
  const original = (await options.first().getAttribute('aria-selected')) === 'true' ? 0 : 1;
  for (const index of [1 - original, original]) {
    await options.nth(index).click();
    await expect(options.nth(index)).toHaveAttribute('aria-selected', 'true');
    await expect(options.nth(1 - index)).toHaveAttribute('aria-selected', 'false');
    expect(await appearance(options.nth(index))).toEqual(active);
    expect(await appearance(options.nth(1 - index))).toEqual(inactive);
  }
  const { width: w, height, backgroundColor, borderRadius } = await appearance(tabs);
  return { width: w, height, backgroundColor, borderRadius, active, inactive };
}

async function verifyDirectoryToolbar(page: Page, width: number, rightEdge: number) {
  const id = (name: string) => page.getByTestId(name);
  const favorites = id('directory-tab-favorites');
  const toggle = id('directory-view-toggle');
  await expect(id('directory-tab-all')).toHaveAccessibleName('Todos');
  await expect(id('directory-tab-all')).toHaveAttribute('aria-selected', 'true');
  await expect(favorites).toHaveAccessibleName('Favoritos (1)');
  const heart = await id('directory-favorite-doctor-elena').innerText();
  await expect(favorites.getByText(heart, { exact: true })).toBeVisible();
  await id('directory-favorite-doctor-ana').click();
  await expect(favorites).toHaveAccessibleName('Favoritos (2)');
  await expect(favorites.getByText('Favoritos (2)', { exact: true })).toBeVisible();
  await id('directory-favorite-doctor-ana').click();
  await expect(favorites).toHaveAccessibleName('Favoritos (1)');

  for (const map of [false, true]) {
    await expect(toggle).toHaveAccessibleName(map ? 'Mostrar lista' : 'Mostrar mapa');
    await expect(toggle).toHaveAttribute('aria-pressed', String(map));
    await expect(id('directory-map')).toHaveCount(map ? 1 : 0);
    await expect(id('directory-edit-filters').getByText('Filtros', { exact: true })).toBeVisible();
    const [header, tabs, search, filter, view] = await Promise.all([
      bounds(id('menu-header')), bounds(page.getByRole('tablist')), bounds(id('directory-results-search')),
      bounds(id('directory-edit-filters')), bounds(toggle),
    ]);
    expect(tabs.y).toBeGreaterThanOrEqual(header.y + header.height);
    expect(tabs.x + tabs.width / 2).toBeCloseTo(width / 2, 0);
    expect(Math.min(search.y, filter.y, view.y)).toBeGreaterThanOrEqual(tabs.y + tabs.height);
    expect(search.x + search.width).toBeLessThanOrEqual(filter.x);
    expect(filter.x + filter.width).toBeLessThanOrEqual(view.x);
    expect(view.x + view.width).toBeCloseTo(rightEdge, 0);
    expect(search.y + search.height / 2).toBeCloseTo(filter.y + filter.height / 2, 0);
    expect(view.y + view.height / 2).toBeCloseTo(filter.y + filter.height / 2, 0);
    await toggle.click();
  }
  await expect(id('directory-map')).toHaveCount(0);
}

async function verifyMenu(page: Page, index: number, width: number) {
  const [key, title] = menus[index];
  const id = (name: string) => page.getByTestId(name);
  const home = id(index < 4 ? 'home-tab-today' : 'home-tab-archive');
  const shortcut = id('menu-' + key);
  const header = id('menu-header');
  const heading = header.getByRole('heading');
  const buttons = header.getByRole('button');
  const open = async () => {
    await shortcut.click();
    await expect(heading).toHaveText(title);
    await expect(buttons).toHaveCount(2);
    await expect(header).toBeInViewport({ ratio: 0.99 });
  };
  const leave = async (button: Locator) => {
    await button.click();
    await expect(header).toHaveCount(0);
    await expect(home).toHaveAttribute('aria-selected', 'true');
    await expect(shortcut).toBeInViewport({ ratio: 0.99 });
  };

  await open();
  await page.screenshot({ path: `${output}/${key}-${width}.png` });
  await expect(heading).toHaveCSS('font-size', '18px');
  await expect(heading).toHaveCSS('font-weight', '600');
  const [left, center, right] = await Promise.all([bounds(buttons.first()), bounds(heading), bounds(buttons.last())]);
  expect(center.x + center.width / 2).toBeCloseTo(width / 2, 0);
  expect(left.x + left.width).toBeLessThanOrEqual(center.x + 1);
  expect(center.x + center.width).toBeLessThanOrEqual(right.x + 1);
  expect(left.y + left.height / 2).toBeCloseTo(right.y + right.height / 2, 0);
  const headerStyle = {
    left: await appearance(buttons.first()), right: await appearance(buttons.last()),
    color: await heading.evaluate(element => getComputedStyle(element).color),
  };
  expect(headerStyle.left).toEqual(headerStyle.right);
  expect(headerStyle.left).toMatchObject({ width: 44, height: 44, borderRadius: '22px' });
  expect(headerStyle.color).toBe('rgb(8, 36, 65)');
  const bottom = center.y + center.height;
  const tabs = await verifyTabs(page, width, bottom);
  if (key === 'directory') {
    await verifyDirectoryToolbar(page, width, right.x + right.width);
    await id('directory-results-search').fill('Elena');
    await expect(page.getByText('Dra. Elena Ríos', { exact: true })).toBeVisible();
    await expect(page.getByText('Dra. Ana Mora', { exact: true })).toHaveCount(0);
    await id('directory-edit-filters').click();
    await expect(heading).toHaveText('Filtros');
    await buttons.first().click();
    await expect(id('directory-results-search')).toHaveValue('Elena');
    await id('directory-results-search').fill('');
  }
  if (filters[key]) {
    const [trigger, panel, close] = filters[key];
    const [filter, selector] = await Promise.all([bounds(id(trigger)), bounds(page.getByRole('tablist'))]);
    expect(filter.x).toBeGreaterThanOrEqual(selector.x + selector.width);
    expect(filter.x + filter.width / 2).toBeCloseTo(right.x + right.width / 2, 0);
    expect(filter.y + filter.height / 2).toBeCloseTo(selector.y + selector.height / 2, 0);
    await id(trigger).click();
    await expect(id(panel)).toBeVisible();
    await id(close).click();
    await expect(id(panel)).toHaveCount(0);
    await expect(heading).toHaveText(title);
  }
  await leave(buttons.first());
  await open();
  await leave(buttons.last());
  return { headerStyle, tabs };
}

async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];
  try {
    for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 640 }]) {
      const context = await browser.newContext({ viewport, reducedMotion: 'reduce', timezoneId: 'America/Mexico_City', serviceWorkers: 'block' });
      const errors: string[] = [];
      await context.route('**/*', route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin === origin && request.method() === 'GET') return route.continue();
        // Keep map layout checks offline with blank tiles.
        if (url.origin === 'https://tile.openstreetmap.org' && request.method() === 'GET' && request.resourceType() === 'image') {
          return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>' });
        }
        errors.push(`Blocked ${request.method()} ${url.origin}${url.pathname}`);
        return route.abort();
      });
      await context.addInitScript(({ key, state }) => {
        if (window.top === window && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state));
      }, { key: STORAGE_KEY, state: createDemoState(now) });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      await page.clock.setFixedTime(now);
      await page.goto(origin);
      await expect(page.getByTestId('home-tab-today')).toBeVisible({ timeout: 60000 });
      let reference;
      for (const [index, [key]] of menus.entries()) {
        if (index === 4) await page.getByTestId('home-tab-archive').click();
        try {
          const result = await verifyMenu(page, index, viewport.width);
          reference ??= result;
          expect(result.headerStyle).toEqual(reference.headerStyle);
          expect(result.tabs).toEqual(reference.tabs);
          results.push({ width: viewport.width, key, ...result });
        } catch (error) {
          await page.screenshot({ path: `${output}/error-${key}-${viewport.width}.png` });
          throw new Error(`${key} ${viewport.width}px\n${String(error)}`);
        }
      }
      for (const [trigger, title] of [
        ['header-notifications', 'Notificaciones'], ['menu-interactions', 'Interacciones'],
        ['menu-orders', 'Mis pedidos'], ['nav-pharmacy', 'Farmacia digital'], ['nav-wallet', 'Billetera'],
      ]) {
        const header = page.getByTestId('menu-header');
        if (trigger !== 'header-notifications') await page.getByTestId('header-menu').click();
        await page.getByTestId(trigger).click();
        await expect(header.getByRole('heading')).toHaveText(title);
        await expect(header.getByRole('button')).toHaveCount(2);
        expect(await appearance(header.getByRole('button').first())).toEqual(reference?.headerStyle.left);
        expect(await appearance(header.getByRole('button').last())).toEqual(reference?.headerStyle.right);
        await page.screenshot({ path: `${output}/${trigger}-${viewport.width}.png` });
        await header.getByRole('button').first().click();
        await expect(header).toHaveCount(0);
      }
      expect(errors).toEqual([]);
      await context.close();
    }
    await writeFile(`${output}/result.json`, JSON.stringify(results, null, 2));
    console.log(`PASS · ${results.length} menús verificados`);
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
