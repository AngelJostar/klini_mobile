import { chromium, expect, type Locator, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';
import { INSURANCE_NETWORK_HOSPITALS } from '../src/domain/insuranceNetwork';
import { getInsuranceHospitalContact } from '../src/domain/insuranceHospitalContacts';

const origin = process.env.KLINI_QA_ORIGIN ?? 'http://127.0.0.1:8102';
const output = 'test-results/insurance-network';
const doctorIds = ['doctor-elena', 'doctor-ana', 'doctor-daniel', 'doctor-lucia', 'doctor-mateo', 'doctor-vale'];
const hospitalIds = ['hospital-angeles-pedregal', 'hospital-medica-sur', 'hospital-abc-observatorio', 'hospital-espanol'];
const hospitalLogos: Record<string, { name: string; asset: string }> = {
  'hospital-angeles-pedregal': { name: 'Hospital Ángeles Pedregal', asset: 'angeles' },
  'hospital-medica-sur': { name: 'Médica Sur', asset: 'medica-sur' },
  'hospital-abc-observatorio': { name: 'Centro Médico ABC · Observatorio', asset: 'abc' },
  'hospital-espanol': { name: 'Hospital Español', asset: 'espanol' },
};
const popup = (page: Page) => page.getByTestId('insurance-network-popup');
const preview = (page: Page) => page.getByTestId('insurance-network-preview');
const query = (page: Page) => page.getByTestId('insurance-network-search');
const rows = (page: Page) => popup(page).locator('[data-testid^="insurance-network-item-"]');
const frame = (page: Page) => page.frameLocator('[data-testid="directory-map-frame"]');
const marker = (page: Page, id: string) => frame(page).getByTestId(`directory-map-marker-${id}`);
const stored = (page: Page) => page.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
const settle = (page: Page) => page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

async function expectRows(page: Page, ids: readonly string[]) {
  await expect(rows(page)).toHaveCount(ids.length);
  await expect(popup(page)).not.toContainText(/\d+\s+(?:médicos?|hospital(?:es)?)\s+disponibles?/i);
  expect(await rows(page).evaluateAll(nodes => nodes.map(node => node.getAttribute('data-testid')!.replace('insurance-network-item-', '')))).toEqual(ids);
}

async function expectMarkers(page: Page, ids: readonly string[]) {
  await expect(popup(page)).not.toContainText(/\d+\s+(?:médicos?|hospital(?:es)?)\s+disponibles?/i);
  if (!ids.length && !await page.getByTestId('directory-map-frame').count()) return;
  await expect(frame(page).locator('[data-testid^="directory-map-marker-"]')).toHaveCount(ids.length);
  for (const id of ids) await expect(marker(page, id)).toHaveCount(1);
}

async function openPreview(page: Page, id: string, expected: string[]) {
  const iframe = page.getByTestId('directory-map-frame');
  const initial = await iframe.elementHandle();
  const pin = marker(page, id);
  const card = preview(page);
  await pin.click();
  await expect(card).toBeInViewport({ ratio: .99 });
  await expect(page.getByTestId('insurance-network-detail')).toHaveCount(0);
  for (const text of expected) await expect(card).toContainText(text);
  // Inspect external actions only. Never dial a number or launch a route.
  for (const action of ['call', 'directions', 'profile', 'preview-close']) {
    await expect(page.getByTestId('insurance-network-' + action)).toBeInViewport({ ratio: .99 });
  }
  await expect(page.getByTestId('insurance-network-call')).toHaveAccessibleName('Llamar a ' + expected[0]);
  await expect(page.getByTestId('insurance-network-directions')).toHaveAccessibleName('Cómo llegar a ' + expected[0]);
  const favorite = page.getByTestId('insurance-network-favorite');
  if (id.startsWith('doctor-')) await expect(favorite).toBeInViewport();
  else await expect(favorite).toHaveCount(0);
  expect(await iframe.evaluate((current, prior) => current === prior, initial)).toBe(true);
  await initial.dispose();
  await settle(page);
  const map = (await iframe.boundingBox())!;
  const box = (await card.boundingBox())!;
  const point = (await pin.locator('.portrait').boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(map.x - 1);
  expect(box.y).toBeGreaterThanOrEqual(map.y - 1);
  expect(box.x + box.width).toBeLessThanOrEqual(map.x + map.width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(point.y + 1);
  expect(point.y - box.y - box.height).toBeLessThanOrEqual(18);
  expect(point.y + point.height).toBeLessThanOrEqual(map.y + map.height + 1);
  expect(point.x + point.width / 2).toBeGreaterThanOrEqual(box.x);
  expect(point.x + point.width / 2).toBeLessThanOrEqual(box.x + box.width);
  await page.screenshot({ path: `${output}/preview-${id}-${page.viewportSize()!.width}.png` });
}

async function openHospitalPreview(page: Page, id: string) {
  const hospital = INSURANCE_NETWORK_HOSPITALS.find(entry => entry.id === id)!;
  const { phone, address } = getInsuranceHospitalContact(hospital);
  await openPreview(page, id, [hospital.name, phone!, ...address.split('\n')]);
}

async function dismissPreview(page: Page, via: 'back' | 'close' | 'outside' | 'escape') {
  if (via === 'outside') {
    const backdrop = page.getByTestId('insurance-network-dismiss');
    await backdrop.click({ position: { x: 4, y: (await backdrop.boundingBox())!.height - 4 } });
  } else if (via === 'escape') {
    await frame(page).locator('#map').focus();
    await page.keyboard.press('Escape');
  } else {
    await page.getByTestId(via === 'back' ? 'directory-detail-back' : 'insurance-network-preview-close').click();
  }
  await expect(preview(page)).toHaveCount(0);
  await expect(page.getByTestId('insurance-network-map')).toBeVisible();
}

async function hospitalPortrait(holder: Locator, id: string, size: number) {
  const expected = hospitalLogos[id];
  const image = holder.locator('img');
  await expect(image).toHaveCount(1);
  await expect(image).toHaveAttribute('src', new RegExp(`${expected.asset}[^/]*\\.png`));
  await expect.poll(() => image.evaluate(element => (element as HTMLImageElement).complete && (element as HTMLImageElement).naturalWidth > 0)).toBe(true);
  const geometry = await holder.getByRole('img', { name: `Logotipo de ${expected.name}`, exact: true }).evaluate((element, size) => {
    let frame: Element | null = element.parentElement;
    while (frame && (Math.abs(frame.getBoundingClientRect().width - size) > .5 || Math.abs(frame.getBoundingClientRect().height - size) > .5)) frame = frame.parentElement;
    if (!frame) throw new Error('No se encontró el marco circular del logotipo.');
    const box = frame.getBoundingClientRect();
    const fitted = [frame, ...frame.querySelectorAll('*')].some(node => {
      const style = getComputedStyle(node);
      return style.backgroundSize === 'contain' || style.objectFit === 'contain';
    });
    return { width: box.width, height: box.height, radius: getComputedStyle(frame).borderRadius, overflow: getComputedStyle(frame).overflow, fitted };
  }, size);
  expect(geometry).toEqual({ width: size, height: size, radius: `${size / 2}px`, overflow: 'hidden', fitted: true });
}

async function category(page: Page, value: 'doctors' | 'hospitals') {
  await page.getByTestId(`insurance-network-${value}`).click();
  await expect(page.getByTestId(`insurance-network-${value}`)).toHaveAttribute('aria-selected', 'true');
}

async function switchView(page: Page, view: 'list' | 'map') {
  await page.getByTestId('insurance-network-view-toggle').click();
  await expect(page.getByTestId('insurance-network-view-toggle')).toHaveAttribute('aria-pressed', String(view === 'map'));
  await expect(page.getByTestId('insurance-network-view-toggle')).toHaveAccessibleName(view === 'map' ? /lista/i : /mapa/i);
  if (view === 'map' && await page.getByTestId('directory-map-frame').count()) await expect(frame(page).locator('body')).toHaveAttribute('data-map-ready', 'true');
  await settle(page);
}

async function openFilter(page: Page, field: 'specialty' | 'service') {
  await page.getByTestId('insurance-network-filters').click();
  await expect(page.getByTestId('directory-options-popup')).toHaveAccessibleName(field === 'specialty' ? 'Especialidad' : 'Servicio');
  await expect(page.getByTestId(`directory-${field}-search`)).toBeVisible();
}

async function selectFilter(page: Page, field: 'specialty' | 'service', value = '') {
  await openFilter(page, field);
  await page.getByTestId(value ? `directory-option-${value}` : 'directory-option-all').click();
  await expect(page.getByTestId('directory-options-popup')).toHaveCount(0);
}

async function detailText(page: Page) {
  const detail = page.getByTestId('insurance-network-detail');
  await expect(detail).toBeVisible();
  await expect(preview(page)).toHaveCount(0);
  await settle(page);
  return (await detail.innerText()).replace(/\s+/g, ' ').trim();
}

async function backFromDetail(page: Page) {
  await popup(page).getByTestId('directory-detail-back').click();
  await expect(page.getByTestId('insurance-network-detail')).toHaveCount(0);
  await expect(popup(page).getByRole('heading', { name: 'Red médica', exact: true })).toBeVisible();
}

async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  try {
    for (const width of [390, 320]) {
      const context = await browser.newContext({
        viewport: { width, height: width === 320 ? 640 : 844 }, timezoneId: 'America/Mexico_City',
        reducedMotion: 'reduce', serviceWorkers: 'block',
      });
      context.setDefaultTimeout(10000);
      const errors: string[] = [], blocked: string[] = [];
      await context.route('**/*', route => {
        const request = route.request(), url = new URL(request.url());
        if (request.method() === 'GET' && (url.origin === origin || url.origin === 'https://tile.openstreetmap.org'
          || ['data:', 'blob:'].includes(url.protocol))) return route.continue();
        blocked.push(request.method() + ' ' + url.origin);
        return route.abort();
      });
      const fixture = createDemoState();
      const legacyMateo = fixture.doctors.find(doctor => doctor.id === 'doctor-mateo')!;
      legacyMateo.city = 'Monterrey';
      legacyMateo.address = 'Consultorio de ejemplo · Centro, Monterrey';
      await context.addInitScript(({ key, state }) => {
        if (window === window.top && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state));
        (window as unknown as { insuranceNetworkLocationRequests: number }).insuranceNetworkLocationRequests = 0;
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition = () => { (window as unknown as { insuranceNetworkLocationRequests: number }).insuranceNetworkLocationRequests++; };
          navigator.geolocation.watchPosition = () => { (window as unknown as { insuranceNetworkLocationRequests: number }).insuranceNetworkLocationRequests++; return 0; };
        }
      }, { key: STORAGE_KEY, state: fixture });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      try {
        await page.goto(origin, { timeout: 90000 });
        await page.getByTestId('menu-insurance').click({ timeout: 90000 });
        await page.getByTestId('insurance-select-policy-demo').click();
        await page.getByTestId('insurance-service-network').click();
        await expect(popup(page)).toBeVisible();
        await expect.poll(() => popup(page).getByTestId('directory-popup').evaluate(element => Math.abs(new DOMMatrixReadOnly(getComputedStyle(element).transform).m42))).toBeLessThanOrEqual(.5);
        await expect(page.getByTestId('insurance-network-doctors')).toHaveAttribute('aria-selected', 'true');
        await expect(page.getByTestId('insurance-network-view-toggle')).toHaveAttribute('aria-pressed', 'true');
        await expectMarkers(page, doctorIds);
        await switchView(page, 'list');
        await expectRows(page, doctorIds);
        const original = await stored(page);
        for (const id of doctorIds.filter(id => id !== 'doctor-vale')) {
          const image = page.getByTestId(`insurance-network-item-${id}`).locator('img');
          await expect.poll(() => image.evaluate(element => (element as HTMLImageElement).complete && (element as HTMLImageElement).naturalWidth > 0)).toBe(true);
        }
        await settle(page);
        await page.screenshot({ path: `${output}/doctors-list-${width}.png` });
        await page.getByTestId('insurance-network-item-doctor-vale').scrollIntoViewIfNeeded();
        await page.getByTestId('insurance-network-item-doctor-vale').click();
        await expect(page.getByTestId('insurance-network-detail').getByText('Dra. Valeria Cruz', { exact: true })).toBeInViewport();
        await backFromDetail(page);
        await expect(page.getByTestId('insurance-network-item-doctor-elena')).toBeInViewport();

        // Dismissing the option search changes neither the applied filter nor the category query.
        await openFilter(page, 'specialty');
        await page.getByTestId('directory-specialty-search').fill('CARDIOLOGIA');
        await expect(page.getByTestId('directory-option-Cardiología')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('directory-options-popup')).toHaveCount(0);
        await expectRows(page, doctorIds);
        await expect(query(page)).toHaveValue('');
        await selectFilter(page, 'specialty', 'Dermatología');
        await expectRows(page, ['doctor-ana']);
        await query(page).fill('ANA');
        await page.getByTestId('insurance-network-item-doctor-ana').click();
        const doctorDetail = await detailText(page);
        expect(doctorDetail).toContain('Dermatología');
        expect(doctorDetail).toContain('Roma');
        await backFromDetail(page);
        await expect(query(page)).toHaveValue('ANA');
        await expectRows(page, ['doctor-ana']);
        await switchView(page, 'map');
        await expectMarkers(page, ['doctor-ana']);
        await expect.poll(() => frame(page).locator('.leaflet-tile-loaded').count(), { timeout: 20000 }).toBeGreaterThan(0);
        await openPreview(page, 'doctor-ana', ['Dra. Ana Mora', 'Calle de Colima 125', 'Roma', '55 0000 0102 · Ejemplo', '$950']);
        const favorite = page.getByTestId('insurance-network-favorite');
        await favorite.click();
        await expect(marker(page, 'doctor-ana').locator('.favorite')).toBeVisible();
        await favorite.click();
        await expect(marker(page, 'doctor-ana').locator('.favorite')).toBeHidden();
        await page.getByTestId('insurance-network-profile').click();
        expect(await detailText(page)).toBe(doctorDetail);
        await page.screenshot({ path: `${output}/doctor-detail-${width}.png` });
        await backFromDetail(page);
        await expect(page.getByTestId('insurance-network-view-toggle')).toHaveAttribute('aria-pressed', 'true');
        await expect(query(page)).toHaveValue('ANA');

        // Hospitals have independent text/service state while the presentation mode remains shared.
        await category(page, 'hospitals');
        await expect(query(page)).toHaveValue('');
        await expectMarkers(page, hospitalIds);
        await expect(frame(page).locator('.portrait img')).toHaveCount(4);
        await expect.poll(() => frame(page).locator('.portrait img').evaluateAll(images => images.filter(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0).length)).toBe(4);
        await expect(frame(page).locator('.portrait svg')).toHaveCount(0);
        const mapLogoGeometry = await frame(page).locator('.portrait').evaluateAll(nodes => nodes.map(node => ({
          width: node.getBoundingClientRect().width, height: node.getBoundingClientRect().height, radius: getComputedStyle(node).borderRadius,
          fit: getComputedStyle(node.querySelector('img')!).objectFit,
        })));
        for (const logo of mapLogoGeometry) expect(logo).toEqual({ width: 38, height: 38, radius: '50%', fit: 'contain' });
        await openFilter(page, 'service');
        await page.getByTestId('directory-service-search').fill('cirugia');
        await expect(page.getByTestId('directory-option-Cirugía')).toBeVisible();
        await page.getByTestId('directory-options-close').click();
        await expectMarkers(page, hospitalIds);
        await selectFilter(page, 'service', 'Laboratorio');
        await query(page).fill('MÉDICA');
        await expectMarkers(page, ['hospital-medica-sur']);
        await switchView(page, 'list');
        await expect(query(page)).toHaveValue('MÉDICA');
        await expectRows(page, ['hospital-medica-sur']);
        await page.getByTestId('insurance-network-item-hospital-medica-sur').click();
        const hospitalDetail = await detailText(page);
        expect(hospitalDetail).toContain('Puente de Piedra');
        await hospitalPortrait(page.getByTestId('insurance-network-detail'), 'hospital-medica-sur', 64);
        await backFromDetail(page);
        await switchView(page, 'map');
        await expectMarkers(page, ['hospital-medica-sur']);
        await openHospitalPreview(page, 'hospital-medica-sur');
        await page.getByTestId('insurance-network-profile').click();
        expect(await detailText(page)).toBe(hospitalDetail);
        await hospitalPortrait(page.getByTestId('insurance-network-detail'), 'hospital-medica-sur', 64);
        await page.screenshot({ path: `${output}/hospital-detail-${width}.png` });
        await backFromDetail(page);

        await category(page, 'doctors');
        await expect(query(page)).toHaveValue('ANA');
        await expectMarkers(page, ['doctor-ana']);
        await category(page, 'hospitals');
        await expect(query(page)).toHaveValue('MÉDICA');
        await expectMarkers(page, ['hospital-medica-sur']);
        await query(page).fill('ESPAÑOL');
        await expectMarkers(page, ['hospital-espanol']);
        await selectFilter(page, 'service', 'Imagenología');
        await expectMarkers(page, []);
        await switchView(page, 'list');
        await expectRows(page, []);
        await expect(query(page)).toHaveValue('ESPAÑOL');
        await selectFilter(page, 'service');
        await expectRows(page, ['hospital-espanol']);
        await query(page).fill('');
        await expectRows(page, hospitalIds);
        for (const id of hospitalIds) await hospitalPortrait(page.getByTestId(`insurance-network-item-${id}`), id, 46);
        await query(page).evaluate(element => (element as HTMLInputElement).blur());
        await settle(page);
        await page.screenshot({ path: `${output}/hospitals-list-${width}.png` });
        await switchView(page, 'map');
        await expectMarkers(page, hospitalIds);
        await settle(page);
        await page.screenshot({ path: `${output}/hospitals-map-${width}.png` });
        for (const [id, via] of [['hospital-espanol', 'back'], ['hospital-abc-observatorio', 'close'],
          ['hospital-angeles-pedregal', 'outside'], ['hospital-medica-sur', 'escape']] as const) {
          await openHospitalPreview(page, id);
          await dismissPreview(page, via);
          await page.getByTestId('insurance-network-recenter').click();
          await settle(page);
        }
        await selectFilter(page, 'service', 'Cirugía');
        await query(page).fill('ÁNGELES');
        await expectMarkers(page, ['hospital-angeles-pedregal']);
        await category(page, 'doctors');
        await expect(query(page)).toHaveValue('ANA');
        await expectMarkers(page, ['doctor-ana']);
        await selectFilter(page, 'specialty');
        await query(page).fill('MATEO');
        await expectMarkers(page, ['doctor-mateo']);
        await openPreview(page, 'doctor-mateo', ['Dr. Mateo Solís', 'Guadalajara', '33 0000 0105 · Ejemplo', '$700']);
        await page.getByTestId('insurance-network-profile').click();
        const mateo = await detailText(page);
        expect(mateo).toContain('Guadalajara');
        expect(mateo).not.toContain('Monterrey');
        await backFromDetail(page);
        await query(page).fill('');
        await expectMarkers(page, doctorIds);
        await settle(page);
        await page.screenshot({ path: `${output}/doctors-map-${width}.png` });
        expect(await stored(page)).toBe(original);
        expect(await page.evaluate(() => (window as unknown as { insuranceNetworkLocationRequests: number }).insuranceNetworkLocationRequests)).toBe(0);
        expect(await frame(page).locator('body').evaluate(() => (window as unknown as { insuranceNetworkLocationRequests: number }).insuranceNetworkLocationRequests)).toBe(0);
        expect(blocked).toEqual([]);
        expect(errors).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await expect(frame(page).locator('body')).toHaveAttribute('data-map-ready', 'true');
        await page.getByTestId('insurance-network-map-city-toggle').click();
        await expect(page.getByTestId('insurance-network-map-city-guadalajara')).toBeVisible();
        await frame(page).locator('#map').focus();
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('insurance-network-map-city-guadalajara')).toHaveCount(0);
        await expect(popup(page)).toBeVisible();
        await frame(page).locator('#map').focus();
        await page.keyboard.press('Escape');
        await expect(popup(page)).toHaveCount(0);
        await expect(page.getByTestId('insurance-service-network')).toBeVisible();
        await page.getByTestId('insurance-service-network').click();
        await expectMarkers(page, doctorIds);
        await expect(page.getByTestId('insurance-network-doctors')).toHaveAttribute('aria-selected', 'true');
        await popup(page).getByTestId('directory-close').click();
        await expect(popup(page)).toHaveCount(0);
        console.log(`PASS ${width}px: private map previews and dismissal, favorites, list/detail parity, filters/search, reset, unchanged state and no GPS.`);
      } catch (error) {
        await page.screenshot({ path: `${output}/failure-${width}.png` }).catch(() => undefined);
        console.error({ width, blocked, errors });
        throw error;
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
