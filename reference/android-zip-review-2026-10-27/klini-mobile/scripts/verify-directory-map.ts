import { chromium, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';
import type { AppState } from '../src/domain/types';

const origin = process.env.KLINI_QA_ORIGIN ?? 'http://127.0.0.1:8102';
const output = 'test-results/directory-map';
const canvasOnly = process.argv.includes('--canvas-only');
const doctorIds = ['doctor-elena', 'doctor-ana', 'doctor-daniel', 'doctor-lucia', 'doctor-mateo', 'doctor-vale'];
const stored = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!) as AppState, STORAGE_KEY);
const settle = (page: Page) => page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

async function results(page: Page) {
  await expect(page.getByRole('heading', { name: 'Tus médicos.', exact: true })).toBeVisible();
  await expect(page.getByTestId('directory-view-toggle')).toBeVisible();
  await settle(page);
}

async function compactToolbar(page: Page, width: number) {
  const search = await page.getByTestId('directory-results-search').boundingBox();
  const filters = page.getByTestId('directory-edit-filters');
  const filtersBox = await filters.boundingBox();
  const toggle = await page.getByTestId('directory-view-toggle').boundingBox();
  const title = await page.getByRole('heading', { name: 'Tus médicos.', exact: true }).boundingBox();
  await expect(filters.getByText('Filtros', { exact: true })).toBeVisible();
  expect(search).not.toBeNull();
  expect(filtersBox).not.toBeNull();
  expect(toggle).not.toBeNull();
  expect(title).not.toBeNull();
  const centers = [search!, filtersBox!, toggle!].map(box => box.y + box.height / 2);
  expect(Math.max(...centers) - Math.min(...centers)).toBeLessThanOrEqual(2);
  expect(search!.x + search!.width).toBeLessThan(filtersBox!.x);
  expect(filtersBox!.x + filtersBox!.width).toBeLessThanOrEqual(toggle!.x);
  expect(toggle!.y).toBeGreaterThan(title!.y + title!.height);
  expect(toggle!.width).toBeGreaterThanOrEqual(44);
  expect(toggle!.height).toBeGreaterThanOrEqual(44);
  expect(toggle!.x + toggle!.width).toBeLessThanOrEqual(width);
  expect(search!.width).toBeGreaterThanOrEqual(80);
}

async function compactRows(page: Page, width: number) {
  const rows = await page.locator('[data-testid^="booking-doctor-doctor-"]').evaluateAll(nodes => nodes.map(node => {
    const rect = node.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  }));
  expect(rows).toHaveLength(6);
  const heights = rows.map(row => row.height);
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(70);
  expect(Math.max(...heights)).toBeLessThanOrEqual(80);
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1);
  for (let index = 1; index < rows.length; index++) {
    const gap = rows[index].y - (rows[index - 1].y + rows[index - 1].height);
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThanOrEqual(2);
    expect(rows[index].x).toBe(rows[0].x);
    expect(rows[index].width).toBe(rows[0].width);
  }
  console.log(`LAYOUT ${width}px: uniform doctor rows ${heights.join(', ')}px; search, Filtros and toggle share one toolbar.`);
}

async function switchView(page: Page, view: 'list' | 'map') {
  await page.getByTestId('directory-view-toggle').click();
  await expect(page.getByTestId('directory-view-toggle')).toHaveAttribute('aria-pressed', view === 'map' ? 'true' : 'false');
  if (view === 'list') await expect(page.getByTestId('directory-map')).toHaveCount(0);
  await expect(page.getByTestId('directory-view-toggle')).toHaveAccessibleName(view === 'map' ? /lista/i : /mapa/i);
  if (view === 'map' && await page.getByTestId('directory-map-frame').count()) await expect(page.frameLocator('[data-testid="directory-map-frame"]').locator('body')).toHaveAttribute('data-map-ready', 'true');
  await settle(page);
}

async function markers(page: Page, ids: readonly string[]) {
  const frame = page.frameLocator('[data-testid="directory-map-frame"]');
  if (!ids.length && !await page.getByTestId('directory-map-frame').count()) return;
  await expect(frame.locator('[data-testid^="directory-map-marker-"]')).toHaveCount(ids.length);
  for (const id of ids) await expect(frame.getByTestId(`directory-map-marker-${id}`)).toHaveCount(1);
}

const marker = (page: Page, id: string) => page.frameLocator('[data-testid="directory-map-frame"]').getByTestId(`directory-map-marker-${id}`);

async function mapCity(page: Page, city: 'cdmx' | 'guadalajara') {
  await page.getByTestId('directory-map-city-toggle').click();
  await page.getByTestId(`directory-map-city-${city}`).click();
}

async function canvasDismissAndGeometry(page: Page, width: number) {
  const menu = page.getByTestId('directory-map-city-menu');
  const toggle = page.getByTestId('directory-map-city-toggle');
  await toggle.click();
  await expect(menu).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByTestId('directory-map')).toBeVisible();
  await expect(page.getByTestId('directory-view-toggle')).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(menu).toBeVisible();
  const dismiss = page.getByTestId('directory-map-city-dismiss');
  const dismissBox = await dismiss.boundingBox();
  expect(dismissBox).not.toBeNull();
  await dismiss.click({ position: { x: dismissBox!.width - 70, y: dismissBox!.height - 70 } });
  await expect(menu).toHaveCount(0);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('heading', { name: 'Tus médicos.', exact: true })).toBeVisible();
  await expect(page.getByTestId('directory-view-toggle')).toHaveAttribute('aria-pressed', 'true');
  await markers(page, doctorIds);

  for (const city of ['guadalajara', 'cdmx'] as const) {
    await mapCity(page, city);
    const frame = page.frameLocator('[data-testid="directory-map-frame"]');
    await expect(frame.locator('#map')).toHaveAttribute('data-map-zoom', city === 'cdmx' ? '13' : '14');
    await settle(page);
    const cards = await frame.locator('[data-testid^="directory-map-marker-"]').evaluateAll(nodes => nodes.map(node => {
      const card = node.getBoundingClientRect();
      const portrait = node.querySelector('.portrait')!.getBoundingClientRect();
      const name = node.querySelector('.name') as HTMLElement;
      return { id: node.getAttribute('data-testid')!, x: card.x, y: card.y, width: card.width, height: card.height,
        portraitWidth: portrait.width, portraitHeight: portrait.height,
        nameHeight: name.getBoundingClientRect().height, whiteSpace: getComputedStyle(name).whiteSpace,
        captionClipped: name.scrollWidth > name.clientWidth + 1 };
    }));
    expect(cards).toHaveLength(6);
    for (const card of cards) {
      expect(card.height).toBe(52);
      expect(card.portraitWidth).toBe(38);
      expect(card.portraitHeight).toBe(38);
      expect(card.nameHeight).toBe(12);
      expect(card.whiteSpace).toBe('nowrap');
      expect(card.captionClipped).toBe(false);
    }
    const cityIds = city === 'cdmx' ? ['doctor-elena', 'doctor-ana', 'doctor-daniel', 'doctor-vale'] : ['doctor-lucia', 'doctor-mateo'];
    const cityCards = cards.filter(card => cityIds.some(id => card.id === `directory-map-marker-${id}`));
    for (let index = 0; index < cityCards.length; index++) for (const other of cityCards.slice(index + 1)) {
      const card = cityCards[index];
      const overlapWidth = Math.min(card.x + card.width, other.x + other.width) - Math.max(card.x, other.x);
      const overlapHeight = Math.min(card.y + card.height, other.y + other.height) - Math.max(card.y, other.y);
      expect(overlapWidth > 0 && overlapHeight > 0).toBe(false);
    }
  }
  await page.screenshot({ path: `${output}/map-${width}.png` });
  console.log(`CANVAS ${width}px: Escape/outside dismiss keep map open; six 52px cards, 38px portraits, unclipped single-line captions, no city marker overlap.`);
}

async function pick(page: Page, field: 'city' | 'specialty' | 'insurer', label: string) {
  await page.getByTestId(`directory-${field}`).click();
  await page.getByRole('button', { name: label, exact: true }).click();
  await expect(page.getByTestId('directory-options-popup')).toHaveCount(0);
}

async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  try {
    for (const width of [390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: width === 320 ? 640 : 844 }, timezoneId: 'America/Mexico_City' });
      const fixture = createDemoState();
      // Existing installations retain this stock demo entry. Presentation may update it without rewriting storage.
      const previousMateo = fixture.doctors.find(doctor => doctor.id === 'doctor-mateo')!;
      previousMateo.city = 'Monterrey';
      previousMateo.address = 'Consultorio de ejemplo · Centro, Monterrey';
      await context.addInitScript(({ key, state }) => {
        if (window === window.top && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state));
        (window as unknown as { directoryMapLocationRequests: number }).directoryMapLocationRequests = 0;
        const geolocation = navigator.geolocation;
        if (geolocation) {
          geolocation.getCurrentPosition = () => { (window as unknown as { directoryMapLocationRequests: number }).directoryMapLocationRequests++; };
          geolocation.watchPosition = () => { (window as unknown as { directoryMapLocationRequests: number }).directoryMapLocationRequests++; return 0; };
        }
      }, { key: STORAGE_KEY, state: fixture });
      const page = await context.newPage();
      const errors: string[] = [], remoteWrites: string[] = [], tileReferers: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', request => {
        const url = new URL(request.url());
        if (!['127.0.0.1', 'localhost'].includes(url.hostname) && !['GET', 'HEAD', 'OPTIONS'].includes(request.method())) remoteWrites.push(`${request.method()} ${url.origin}`);
        if (url.hostname === 'tile.openstreetmap.org') tileReferers.push(request.headers().referer ?? '');
      });
      try {
        await page.goto(origin, { timeout: 90000 });
        await page.getByTestId('menu-directory').click();
        await page.getByTestId('booking-search-submit').click();
        await results(page);
        await expect(page.getByTestId('directory-map')).toHaveCount(0);
        await expect(page.locator('[data-testid^="booking-doctor-doctor-"]')).toHaveCount(6);
        const initialState = await stored(page);
        const clinicalBefore = JSON.stringify({ appointments: initialState.appointments, records: initialState.records, doctors: initialState.doctors });
        const query = page.getByTestId('directory-results-search');
        if (!canvasOnly) {
          await compactToolbar(page, width);
          await compactRows(page, width);
          await page.screenshot({ path: `${output}/list-${width}.png` });
        }

        await switchView(page, 'map');
        if (!canvasOnly) await compactToolbar(page, width);
        await markers(page, doctorIds);
        const firstFrame = page.frameLocator('[data-testid="directory-map-frame"]');
        await expect.poll(() => firstFrame.locator('.leaflet-tile-loaded').count(), { timeout: 20000 }).toBeGreaterThan(0);
        await expect.poll(() => firstFrame.locator('.klini-marker img').evaluateAll(images => images.filter(image => (image as HTMLImageElement).naturalWidth > 0).length)).toBeGreaterThanOrEqual(5);
        await canvasDismissAndGeometry(page, width);
        if (canvasOnly) {
          expect(errors).toEqual([]);
          continue;
        }
        await expect(query).toHaveValue('');
        await marker(page, 'doctor-elena').click();
        const preview = page.getByTestId('directory-map-preview');
        await expect(preview).toContainText('Dra. Elena Ríos');
        await expect(preview).toContainText('Medicina general');
        await expect(preview).toContainText('Del Valle');
        await expect(preview).toContainText('650');
        const specialty = preview.getByText('Medicina general', { exact: true });
        await expect(specialty).toBeVisible();
        expect((await specialty.boundingBox())!.height).toBeGreaterThanOrEqual(16);
        await settle(page);
        await page.screenshot({ path: `${output}/map-preview-${width}.png` });
        await specialty.screenshot({ path: `${output}/specialty-${width}.png` });
        await page.getByTestId('directory-map-profile').click();
        await expect(page.getByTestId('booking-profile-next')).toBeVisible();
        await page.getByTestId('directory-detail-back').click();
        await results(page);
        await expect(page.getByTestId('directory-map')).toBeVisible();

        // Both demo cities share the result set. Changing city only moves the map.
        await mapCity(page, 'guadalajara');
        await markers(page, doctorIds);
        await marker(page, 'doctor-lucia').click();
        await expect(preview).toContainText('Dra. Lucía Torres');
        await expect(preview).toContainText('Guadalajara');
        await expect(preview).toContainText('800');
        await page.screenshot({ path: `${output}/map-guadalajara-${width}.png` });
        await marker(page, 'doctor-mateo').click();
        await expect(preview).toContainText('Dr. Mateo Solís');
        await expect(preview).toContainText('Guadalajara');
        await page.getByTestId('directory-map-profile').click();
        await expect(page.getByText('Guadalajara', { exact: true }).first()).toBeVisible();
        await page.getByTestId('directory-detail-back').click();
        await results(page);
        await expect(page.getByTestId('directory-map')).toBeVisible();
        await mapCity(page, 'cdmx');
        const frame = page.frameLocator('[data-testid="directory-map-frame"]');
        const map = frame.locator('#map');
        // Leaflet reports a city camera after its moveend debounce, not in the button's React frame.
        await expect(map).toHaveAttribute('data-map-zoom', '13');
        const beforeZoom = Number(await map.getAttribute('data-map-zoom'));
        await page.getByTestId('directory-map-zoom-in').click();
        await expect.poll(async () => Number(await map.getAttribute('data-map-zoom'))).toBeGreaterThan(beforeZoom);
        await page.getByTestId('directory-map-zoom-out').click();
        await expect.poll(async () => Number(await map.getAttribute('data-map-zoom'))).toBe(beforeZoom);
        const beforePan = await frame.locator('.leaflet-map-pane').getAttribute('style');
        const mapBox = await map.boundingBox();
        expect(mapBox).not.toBeNull();
        await page.mouse.move(mapBox!.x + 45, mapBox!.y + mapBox!.height - 75);
        await page.mouse.down();
        await page.mouse.move(mapBox!.x + 95, mapBox!.y + mapBox!.height - 115, { steps: 8 });
        await page.mouse.up();
        await expect.poll(() => frame.locator('.leaflet-map-pane').getAttribute('style')).not.toBe(beforePan);
        await page.getByTestId('directory-map-recenter').click();

        // Search and result identities must be the same across both presentations.
        await query.fill('DERMATOLOGIA');
        await markers(page, ['doctor-ana']);
        await switchView(page, 'list');
        await expect(query).toHaveValue('DERMATOLOGIA');
        await expect(page.locator('[data-testid^="booking-doctor-doctor-"]')).toHaveCount(1);
        await expect(page.getByTestId('booking-doctor-doctor-ana')).toBeVisible();
        await switchView(page, 'map');
        await expect(query).toHaveValue('DERMATOLOGIA');
        await markers(page, ['doctor-ana']);
        await query.fill('');
        await markers(page, doctorIds);

        // City, specialty and insurer remain in the existing shared search state.
        await page.getByTestId('directory-edit-filters').click();
        await pick(page, 'city', 'Ciudad de México');
        await pick(page, 'specialty', 'Cardiología');
        await pick(page, 'insurer', 'Protección Salud Demo');
        await page.getByTestId('booking-search-submit').click();
        await results(page);
        await expect(page.getByTestId('directory-map')).toBeVisible();
        await markers(page, ['doctor-daniel']);
        await switchView(page, 'list');
        await expect(page.locator('[data-testid^="booking-doctor-doctor-"]')).toHaveCount(1);
        await expect(page.getByTestId('booking-doctor-doctor-daniel')).toBeVisible();
        await page.getByTestId('directory-edit-filters').click();
        await expect(page.getByTestId('directory-city')).toContainText('Ciudad de México');
        await expect(page.getByTestId('directory-specialty')).toContainText('Cardiología');
        await expect(page.getByTestId('directory-insurer')).toContainText('Protección Salud Demo');
        await pick(page, 'city', 'Todas las ciudades');
        await pick(page, 'specialty', 'Todas las especialidades');
        await pick(page, 'insurer', 'Cualquier aseguradora');
        await page.getByTestId('booking-search-submit').click();
        await results(page);
        await switchView(page, 'map');
        await markers(page, doctorIds);

        await page.getByTestId('directory-tab-favorites').click();
        await markers(page, ['doctor-elena']);
        await switchView(page, 'list');
        await expect(page.getByTestId('booking-doctor-doctor-elena')).toBeVisible();
        await expect(page.locator('[data-testid^="booking-doctor-doctor-"]')).toHaveCount(1);
        await switchView(page, 'map');
        await marker(page, 'doctor-elena').click();
        await page.getByTestId('directory-map-favorite').click();
        await expect.poll(async () => (await stored(page)).favorites.includes('doctor-elena')).toBe(false);
        await markers(page, []);
        await expect(page.getByText('No encontramos coincidencias', { exact: true })).toBeVisible();
        await page.getByTestId('directory-tab-all').click();
        await markers(page, doctorIds);
        await marker(page, 'doctor-elena').click();
        await page.getByTestId('directory-map-favorite').click();
        await expect.poll(async () => (await stored(page)).favorites.includes('doctor-elena')).toBe(true);
        await switchView(page, 'list');
        await expect(page.getByTestId('directory-favorite-doctor-elena')).toHaveAccessibleName(/Quitar de favoritos/);
        await switchView(page, 'map');

        await query.fill('ningun-medico-qa');
        await markers(page, []);
        await expect(page.getByText('No encontramos coincidencias', { exact: true })).toBeVisible();
        await switchView(page, 'list');
        await expect(query).toHaveValue('ningun-medico-qa');
        await expect(page.getByText('No encontramos coincidencias', { exact: true })).toBeVisible();
        await query.fill('');
        await switchView(page, 'map');
        await markers(page, doctorIds);
        const finalState = await stored(page);
        expect(JSON.stringify({ appointments: finalState.appointments, records: finalState.records, doctors: finalState.doctors })).toBe(clinicalBefore);
        expect(await page.evaluate(() => (window as unknown as { directoryMapLocationRequests: number }).directoryMapLocationRequests)).toBe(0);
        expect(await page.frameLocator('[data-testid="directory-map-frame"]').locator('body').evaluate(() => (window as unknown as { directoryMapLocationRequests: number }).directoryMapLocationRequests)).toBe(0);
        expect(remoteWrites).toEqual([]);
        expect(tileReferers.length).toBeGreaterThan(0);
        for (const referer of tileReferers) expect(new URL(referer).origin).toBe(new URL(origin).origin);
        expect(errors).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await page.getByTestId('directory-map-preview-close').click();
        const attribution = page.frameLocator('[data-testid="directory-map-frame"]').locator('.leaflet-control-attribution');
        await expect(attribution).toContainText('OpenStreetMap');
        await expect(attribution).toBeVisible();
        const noteBox = await page.getByText('Ubicaciones de ejemplo', { exact: true }).boundingBox();
        const attributionBox = await attribution.boundingBox();
        expect(noteBox).not.toBeNull();
        expect(attributionBox).not.toBeNull();
        expect(noteBox!.x + noteBox!.width).toBeLessThanOrEqual(attributionBox!.x);
        await settle(page);
        await page.screenshot({ path: `${output}/map-${width}.png` });
        console.log(`PASS ${width}px: list/map state, six markers, details, favorites, filters, profile return and no clinical/remote writes.`);
      } catch (error) {
        await page.screenshot({ path: `${output}/failure-${width}.png` }).catch(() => undefined);
        throw error;
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
