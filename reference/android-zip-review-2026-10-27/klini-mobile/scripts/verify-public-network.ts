import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { getPublicFacilities } from '../src/domain/publicFacilities';
import { STORAGE_KEY } from '../src/domain/reducer';
import { createDemoState } from '../src/domain/seed';

const origin = process.env.KLINI_QA_ORIGIN ?? 'http://127.0.0.1:8102';
const output = 'test-results/public-network';
const byId = (p: Page, id: string) => p.getByTestId(id);
const click = (p: Page, id: string) => byId(p, id).click();
const frame = (p: Page) => p.frameLocator('[data-testid="directory-map-frame"]');
const mapZoom = async (p: Page) => Number(await frame(p).locator('#map').getAttribute('data-map-zoom'));
const readState = (p: Page) => p.evaluate(key => localStorage.getItem(key), STORAGE_KEY);

async function capture(p: Page, name: string) {
  if (await byId(p, 'directory-map-frame').count()) {
    // Give the street tiles time to fade in, without making an external tile server a test dependency.
    await expect.poll(() => frame(p).locator('.leaflet-tile').evaluateAll(tiles =>
      tiles.length > 0 && tiles.every(tile => (tile as HTMLImageElement).complete && getComputedStyle(tile).opacity === '1')
    ), { timeout: 2500 }).toBeTruthy().catch(() => undefined);
  }
  await p.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await p.screenshot({ path: `${output}/${name}-${p.viewportSize()!.width}.png` });
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(p.viewportSize()!.width);
}

async function menuGeometry(p: Page, prefix: string) {
  return Promise.all(['coverage', 'network'].map(async (key, index) => {
    const row = byId(p, `${prefix}-service-${key}`);
    await expect(row).toHaveAccessibleName(index ? 'Red médica' : 'Coberturas');
    await expect(row).toBeInViewport();
    const box = (await row.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    return box;
  }));
}

async function privateNetwork(p: Page) {
  await click(p, 'insurance-select-policy-demo');
  const menu = await menuGeometry(p, 'insurance');
  await click(p, 'insurance-service-network');
  const popup = byId(p, 'insurance-network-popup');
  for (const category of ['doctors', 'hospitals']) {
    const tab = byId(p, 'insurance-network-' + category);
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    for (const map of [true, false]) {
      await expect(byId(p, 'insurance-network-view-toggle')).toHaveAttribute('aria-pressed', String(map));
      if (map) await expect(byId(p, 'insurance-network-map')).toBeVisible();
      else await expect(p.getByTestId(/^insurance-network-item-/)).toHaveCount(category === 'doctors' ? 6 : 4);
      await expect(byId(p, 'insurance-network-count')).toHaveCount(0);
      await expect(popup).not.toContainText(/\d+\s+(?:médicos?|hospital(?:es)?)\s+disponibles?/i);
      await capture(p, `private-${category}-${map ? 'map' : 'list'}`);
      if (category !== 'hospitals' || map) await click(p, 'insurance-network-view-toggle');
    }
  }
  await click(p, 'directory-detail-back');
  await click(p, 'insurance-detail-back');
  return menu;
}

async function hospitalPopup(p: Page) {
  const iframe = byId(p, 'directory-map-frame');
  const original = await iframe.elementHandle();
  const popup = byId(p, 'public-hospital-popup');
  const marker = frame(p).getByTestId('directory-map-marker-DFIMB002114');
  await marker.click();
  await expect(popup).toBeInViewport();
  for (const text of ['Hospital General Balbuena', 'Cecilio Robelo', 'Sur 103', 'Aeronáutica Militar',
    'Venustiano Carranza', '15970', 'Ciudad de México', '55 5552 0844']) {
    await expect(popup).toContainText(text);
  }
  for (const action of ['call', 'directions', 'close']) {
    await expect(byId(p, 'public-hospital-' + action)).toBeInViewport();
  }
  // Inspect the actions only. This test must never place a call or open an external route.
  await expect(byId(p, 'public-network-detail')).toHaveCount(0);
  await capture(p, 'hospital-popup');
  expect(await iframe.evaluate((current, prior) => current === prior, original)).toBe(true);
  const map = (await iframe.boundingBox())!;
  const card = (await popup.boundingBox())!;
  const pin = (await marker.boundingBox())!;
  expect(card.x).toBeGreaterThanOrEqual(map.x - 1);
  expect(card.y).toBeGreaterThanOrEqual(map.y - 1);
  expect(card.x + card.width).toBeLessThanOrEqual(map.x + map.width + 1);
  expect(card.y + card.height).toBeLessThanOrEqual(map.y + map.height + 1);
  expect(card.y + card.height).toBeLessThanOrEqual(pin.y + pin.height / 2);
  expect(pin.x + pin.width / 2).toBeGreaterThanOrEqual(card.x);
  expect(pin.x + pin.width / 2).toBeLessThanOrEqual(card.x + card.width);
  await click(p, 'public-hospital-close');
  await expect(popup).toHaveCount(0);
  await click(p, 'public-network-recenter');
  await frame(p).getByTestId('directory-map-marker-DFIMB000760').click();
  await expect(popup).toContainText('Hospital Pediátrico Iztacalco');
  await expect(popup).not.toContainText('55 5552 0844');
  await p.keyboard.press('Escape');
  await expect(popup).toHaveCount(0);
  expect(await iframe.evaluate((current, prior) => current === prior, original)).toBe(true);
  await click(p, 'public-network-recenter');
  await marker.click();
  const dismiss = byId(p, 'public-hospital-dismiss');
  await expect(popup).toBeVisible();
  await dismiss.click({ position: { x: 4, y: (await dismiss.boundingBox())!.height - 4 } });
  await expect(popup).toHaveCount(0);
  await original.dispose();
  await click(p, 'public-network-view-toggle');
  await byId(p, 'public-network-search').fill('Balbuena');
  await click(p, 'public-network-item-DFIMB002114');
  await expect(popup).toContainText('Hospital General Balbuena');
  await expect(byId(p, 'public-network-list')).toBeAttached();
  await capture(p, 'hospital-list-popup');
  await popup.getByTestId('public-network-show-map').click();
  await expect(marker).toBeInViewport();
  if (await popup.count()) await click(p, 'public-hospital-close');
  await byId(p, 'public-network-search').fill('');
  await click(p, 'public-network-recenter');
  return { map, card, pin };
}

async function verify(browser: Browser, width: number) {
  const context = await browser.newContext({
    viewport: { width, height: width === 320 ? 640 : 844 }, timezoneId: 'America/Mexico_City',
    reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  context.setDefaultTimeout(10000);
  const blocked: string[] = [], errors: string[] = [];
  let loadedTiles = 0;
  await context.route('**/*', route => {
    const request = route.request(), url = new URL(request.url());
    if (request.method() === 'GET' && (url.origin === origin || url.origin === 'https://tile.openstreetmap.org' ||
      ['data:', 'blob:'].includes(url.protocol))) return route.continue();
    blocked.push(request.method() + ' ' + url.origin);
    return route.abort();
  });
  await context.addInitScript(({ key, seed }) => {
    if (window.top === window && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(seed));
  }, { key: STORAGE_KEY, seed: createDemoState() });
  const p = await context.newPage();
  p.on('pageerror', error => errors.push(error.message));
  p.on('response', response => {
    if (response.url().startsWith('https://tile.openstreetmap.org/') && response.ok()) loadedTiles++;
  });
  try {
    await p.goto(origin, { timeout: 120000 });
    await byId(p, 'menu-insurance').click({ timeout: 90000 });
    await expect(byId(p, 'insurance-private-home')).toBeVisible();
    const original = await readState(p);
    const privateRows = await privateNetwork(p);
    await click(p, 'insurance-type-public');
    await capture(p, 'public-summary');
    await click(p, 'insurance-public-select-demo-public-coverage-imss-bienestar');
    await expect(byId(p, 'public-coverage-menu')).toBeVisible();
    const publicRows = await menuGeometry(p, 'public-coverage');
    expect(publicRows).toEqual(privateRows);
    await capture(p, 'public-menu');
    await click(p, 'public-coverage-service-coverage');
    await expect(byId(p, 'public-coverage-details')).toBeVisible();
    await expect(byId(p, 'public-coverage-detail-institution')).toHaveText('IMSS Bienestar');
    await expect(byId(p, 'public-coverage-detail-holder')).toHaveText('Sofía Martínez');
    await click(p, 'insurance-detail-back');
    await click(p, 'public-coverage-service-network');
    await expect(byId(p, 'public-network-popup')).toBeVisible();
    await expect(byId(p, 'public-network-hospital')).toHaveAttribute('aria-selected', 'true');
    const query = byId(p, 'public-network-search');
    const inputSize = await query.evaluate(element => {
      const ctx = document.createElement('canvas').getContext('2d')!;
      ctx.font = getComputedStyle(element).font;
      const placeholder = (element as HTMLInputElement).placeholder;
      return { placeholder, textWidth: ctx.measureText(placeholder).width, width: element.clientWidth };
    });
    expect(inputSize.textWidth).toBeLessThanOrEqual(inputSize.width + 1);
    await expect(byId(p, 'public-network-state')).toHaveAccessibleName(/Ciudad de México/);
    await expect(frame(p).locator('body')).toHaveAttribute('data-map-ready', 'true');
    await expect(frame(p).getByTestId(/^directory-map-marker-/).first()).toBeAttached();
    const initialZoom = await mapZoom(p);
    await click(p, 'public-network-zoom-in');
    await expect.poll(() => mapZoom(p)).toBe(initialZoom + 1);
    await click(p, 'public-network-zoom-out');
    await expect.poll(() => mapZoom(p)).toBe(initialZoom);
    await click(p, 'public-network-recenter');
    await capture(p, 'public-hospitals-map');
    const hospital = await hospitalPopup(p);
    await click(p, 'public-network-clinic');
    await expect(byId(p, 'public-network-clinic')).toHaveAttribute('aria-selected', 'true');
    await expect(frame(p).getByTestId(/^directory-map-marker-/).first()).toBeAttached();
    await capture(p, 'public-clinics-map');
    await click(p, 'public-network-view-toggle');
    const items = p.getByTestId(/^public-network-item-/);
    await expect(items.first()).toBeInViewport();
    await capture(p, 'public-clinics-list');
    await query.fill('zzzz-no-existe-zzzz');
    await expect(items).toHaveCount(0);
    const clinic = getPublicFacilities().find(entry => entry.kind === 'clinic' && entry.state === 'Ciudad de México' && /^\d{5}$/.test(entry.postalCode))!;
    const row = byId(p, 'public-network-item-' + clinic.id);
    await query.fill(clinic.postalCode);
    await expect(row).toContainText(clinic.name);
    await row.click();
    const detail = byId(p, 'public-network-detail');
    await expect(detail).toContainText(clinic.name);
    await capture(p, 'public-detail');
    await click(p, 'public-network-show-map');
    const marker = frame(p).getByTestId('directory-map-marker-' + clinic.id);
    await expect(marker).toBeInViewport();
    await capture(p, 'public-centered');
    await marker.click();
    await expect(detail).toContainText(clinic.name);
    await click(p, 'directory-detail-back');
    await expect(query).toHaveValue(clinic.postalCode);
    await query.fill('');
    await click(p, 'public-network-state');
    await click(p, 'directory-option-all');
    const clusters = frame(p).getByTestId(/^directory-map-marker-cluster-/);
    await expect.poll(() => mapZoom(p)).toBeLessThan(initialZoom);
    await expect(clusters.first()).toBeInViewport();
    const nationalZoom = await mapZoom(p);
    await capture(p, 'public-national');
    await clusters.first().click();
    await expect.poll(() => mapZoom(p)).toBeGreaterThan(nationalZoom);
    await click(p, 'public-network-state');
    await click(p, 'directory-option-Ciudad de México');
    await expect(byId(p, 'directory-options-popup')).toHaveCount(0);
    await click(p, 'directory-detail-back');
    await expect(byId(p, 'public-coverage-menu')).toBeVisible();
    await click(p, 'insurance-detail-back');
    await expect(byId(p, 'insurance-type-public')).toHaveAttribute('aria-selected', 'true');
    // A different public institution must never inherit the IMSS Bienestar locations.
    await click(p, 'insurance-public-add');
    await click(p, 'public-coverage-institution-issste');
    await click(p, 'public-coverage-save');
    await click(p, 'insurance-public-select-demo-public-coverage-issste');
    await click(p, 'public-coverage-service-network');
    await expect(byId(p, 'public-coverage-network-empty')).toContainText('ISSSTE');
    await expect(byId(p, 'directory-map-frame')).toHaveCount(0);
    await p.keyboard.press('Escape');
    await expect(byId(p, 'public-coverage-menu')).toBeVisible();
    await p.keyboard.press('Escape');
    await expect(byId(p, 'insurance-type-public')).toHaveAttribute('aria-selected', 'true');
    expect(await readState(p)).toBe(original);
    expect(blocked).toEqual([]);
    expect(errors).toEqual([]);
    return { width, publicRows, inputSize, initialZoom, hospital, clinic: clinic.id, loadedTiles, blocked, errors };
  } catch (error) {
    await capture(p, 'failure').catch(() => undefined);
    console.error({ width, blocked, errors });
    throw error;
  } finally {
    await context.close();
  }
}

async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  try {
    const results = [];
    for (const width of [390, 320]) results.push(await verify(browser, width));
    await writeFile(output + '/result.json', JSON.stringify(results, null, 2));
    console.log(results);
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
