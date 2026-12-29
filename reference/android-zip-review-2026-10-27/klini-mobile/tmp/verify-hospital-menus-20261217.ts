import { chromium, expect, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';

const origin = 'http://127.0.0.1:8102';
const output = 'test-results/hospital-menus-20261217';
const doctorId = 'qa-hospital-menus-medical';
const profiles = [{ id: doctorId, name: 'Sofía Martínez', kind: 'Profesional de la salud', professionalType: 'doctor', licenseNumber: '111111', specialty: 'Oncología Médica' }];
const hospitals = [
  ['demo-hospital-1', 'Hospital San Gabriel', 'Roma Norte', 'Ciudad de México'],
  ['demo-hospital-2', 'Hospital del Valle', 'Del Valle', 'Ciudad de México'],
  ['demo-hospital-3', 'Hospital Santa Elena', 'Santa Fe', 'Ciudad de México'],
  ['demo-hospital-4', 'Hospital Las Lomas', 'Interlomas', 'Estado de México'],
] as const;
const services = [
  ['parenteral', 'Central de mezclas Nutrición Parenteral'],
  ['antibiotics', 'Central de mezclas Antibióticos'],
  ['oncology', 'Central de mezclas Quimioterapia'],
  ['outpatient', 'Consulta Externa'], ['hemodynamics', 'Hemodinamia'],
  ['anesthesiology', 'Anestesiología'], ['orthopedics', 'Ortopedia'],
] as const;
const click = async (p: Page, id: string) => { await p.getByTestId(id).scrollIntoViewIfNeeded(); await p.getByTestId(id).click(); };
const back = (p: Page) => click(p, 'archive-detail-back');
const saved = (p: Page) => p.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
async function layout(p: Page) {
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(p.viewportSize()!.width);
  const scroll = await p.getByTestId('archive-content-scroll').evaluate(n => ({ width: n.clientWidth, content: n.scrollWidth, height: n.clientHeight }));
  expect(scroll.content).toBeLessThanOrEqual(scroll.width + 1); expect(scroll.height).toBeGreaterThan(45);
  const popup = await p.getByTestId('archive-popup').boundingBox(); expect(popup).not.toBeNull();
  expect(popup!.x).toBeGreaterThanOrEqual(-.5); expect(popup!.x + popup!.width).toBeLessThanOrEqual(p.viewportSize()!.width + .5);
}
async function openHospitals(p: Page) {
  await click(p, 'menu-professional-hospitals'); await expect(p.getByTestId('doctor-hospitals-list')).toBeVisible();
}
async function general(p: Page, name: string) {
  await expect(p.getByTestId('doctor-module-title')).toHaveText(name);
  await expect(p.getByTestId('doctor-hospital-menu')).toBeVisible();
  await expect(p.getByTestId('doctor-hospital-menu').getByRole('button')).toHaveCount(2);
  await expect(p.getByTestId('doctor-hospital-integral-services')).toHaveAttribute('aria-label', 'Servicios integrales');
  await expect(p.getByTestId('doctor-hospital-general-information')).toHaveAttribute('aria-label', 'Información general');
  const hospital = hospitals.find(item => item[1] === name)!;
  await expect(p.getByTestId('doctor-hospital-hospital').getByText(`${hospital[2]} · ${hospital[3]}`, { exact: true })).toHaveCount(0);
}
async function serviceMenu(p: Page, hospital: string, label: string) {
  await expect(p.getByTestId('doctor-hospital-service-menu')).toBeVisible();
  await expect(p.getByTestId('doctor-hospital-service-menu').getByRole('button')).toHaveCount(2);
  await expect(p.getByTestId('doctor-hospital-selected-name')).toHaveText(hospital);
  await expect(p.getByTestId('doctor-hospital-service-title')).toHaveText(label);
  await expect(p.getByTestId('doctor-hospital-new-request-option')).toHaveAttribute('aria-label', 'Nueva solicitud');
  await expect(p.getByTestId('doctor-hospital-request-history-option')).toHaveAttribute('aria-label', 'Historial de solicitudes');
  await layout(p);
}
async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const reports: Record<string, unknown>[] = [];
  try { for (const width of [390, 320]) {
    const seed = createDemoState(); const errors: string[] = [], external: string[] = [];
    const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 640 }, reducedMotion: 'reduce', timezoneId: 'America/Mexico_City', serviceWorkers: 'block' });
    await context.route('**/*', route => { const url = new URL(route.request().url()); if (!['http:', 'https:'].includes(url.protocol) || url.origin === origin) return route.continue(); external.push(url.origin); return route.abort(); });
    await context.addInitScript(({ key, seed, profiles }) => { if (window === window.top && !localStorage.getItem(key)) { localStorage.setItem(key, JSON.stringify(seed)); localStorage.setItem('klini-managed-profiles-v1:' + seed.profile.id, JSON.stringify(profiles)); } }, { key: STORAGE_KEY, seed, profiles });
    const p = await context.newPage(); p.on('pageerror', e => errors.push(e.message));
    let stage = 'startup';
    try {
      await p.goto(origin, { timeout: 120000 }); await expect(p.getByTestId('header-profile')).toBeVisible({ timeout: 120000 });
      await click(p, 'header-profile'); await click(p, 'profile-select-' + doctorId); await expect(p.getByTestId('profile-drawer')).toHaveCount(0);
      await click(p, 'home-tab-archive'); await expect(p.getByTestId('home-tab-archive')).toHaveAttribute('aria-selected', 'true');
      await openHospitals(p); const before = await saved(p);
      await expect(p.getByTestId('doctor-hospitals-description')).toHaveCount(0);
      await expect(p.getByText('Elige un hospital para ver sus servicios.', { exact: true })).toHaveCount(0);
      await expect(p.locator('[data-testid^="doctor-hospitals-row-"]')).toHaveCount(4); await layout(p);
      await p.screenshot({ path: `${output}/list-${width}.png` });
      let serviceVisits = 0;
      for (const [id, name, zone, city] of hospitals) {
        stage = `${id}-general`; await click(p, 'doctor-hospitals-row-' + id); await general(p, name); await layout(p);
        if (id === 'demo-hospital-1') await p.screenshot({ path: `${output}/general-${width}.png` });
        stage = `${id}-information`; await click(p, 'doctor-hospital-general-information');
        await expect(p.getByTestId('doctor-module-title')).toHaveText('Información general');
        await expect(p.getByTestId('doctor-hospitals-detail')).toContainText(name);
        await expect(p.getByTestId('doctor-hospitals-detail')).toContainText(zone);
        await expect(p.getByTestId('doctor-hospitals-detail')).toContainText(city); await layout(p);
        if (id === 'demo-hospital-4') await p.screenshot({ path: `${output}/information-last-hospital-${width}.png` });
        await p.keyboard.press('Escape'); await general(p, name);
        stage = `${id}-services`; await click(p, 'doctor-hospital-integral-services');
        await expect(p.getByTestId('doctor-module-title')).toHaveText('Servicios integrales');
        await expect(p.getByTestId('doctor-hospital-selected-name')).toHaveCount(0);
        await expect(p.getByTestId('doctor-hospital-services').getByText(name, { exact: true })).toHaveCount(0);
        await expect(p.getByTestId('doctor-hospital-services').getByText(`${zone} · ${city}`, { exact: true })).toHaveCount(0);
        await expect(p.getByTestId('doctor-hospital-services-list').getByRole('button')).toHaveCount(7); await layout(p);
        if (id === 'demo-hospital-1') await p.screenshot({ path: `${output}/services-top-${width}.png` });
        for (const [serviceId, label] of services) {
          stage = `${id}-${serviceId}`;
          const row = p.getByTestId('doctor-hospital-service-' + serviceId);
          await row.scrollIntoViewIfNeeded(); await expect(row).toHaveAttribute('aria-label', label);
          const box = await row.boundingBox(); expect(box!.height).toBeGreaterThanOrEqual(76);
          const labelOverflow = await row.locator('div').first().evaluate(n => ({ scroll: n.scrollWidth, client: n.clientWidth }));
          expect(labelOverflow.scroll).toBeLessThanOrEqual(labelOverflow.client + 1);
          if (id === 'demo-hospital-1' && serviceId === 'orthopedics') await p.screenshot({ path: `${output}/services-bottom-${width}.png` });
          await row.click(); await serviceMenu(p, name, label); serviceVisits++;
          if (id === 'demo-hospital-1' && serviceId === 'parenteral') await p.screenshot({ path: `${output}/service-menu-${width}.png` });
          await click(p, 'doctor-hospital-new-request-option');
          await expect(p.getByTestId('doctor-module-title')).toHaveText('Nueva solicitud');
          await expect(p.getByTestId('doctor-hospital-new-request-note')).toHaveText('Vista de demostración. No se envían solicitudes al hospital.');
          await expect(p.getByTestId('doctor-hospital-selected-name')).toHaveText(name);
          await expect(p.getByTestId('doctor-hospital-service-title')).toHaveText(label);
          await expect(p.getByTestId('archive-popup').getByRole('textbox')).toHaveCount(0);
          await expect(p.getByTestId('archive-popup').getByRole('button', { name: /Enviar|Guardar|Confirmar/i })).toHaveCount(0); await layout(p);
          if (id === 'demo-hospital-1' && serviceId === 'parenteral') await p.screenshot({ path: `${output}/new-request-${width}.png` });
          await back(p); await serviceMenu(p, name, label);
          await click(p, 'doctor-hospital-request-history-option');
          await expect(p.getByTestId('doctor-module-title')).toHaveText('Historial de solicitudes');
          await expect(p.getByTestId('doctor-hospital-request-history-empty')).toHaveText('Aún no hay solicitudes para este servicio.');
          await expect(p.getByTestId('doctor-hospital-selected-name')).toHaveText(name);
          await expect(p.getByTestId('doctor-hospital-service-title')).toHaveText(label); await layout(p);
          if (id === 'demo-hospital-1' && serviceId === 'parenteral') await p.screenshot({ path: `${output}/history-${width}.png` });
          await p.keyboard.press('Escape'); await serviceMenu(p, name, label);
          await back(p); await expect(p.getByTestId('doctor-hospital-services-list')).toBeVisible();
          await expect(p.getByTestId('doctor-hospital-selected-name')).toHaveCount(0);
        }
        await p.keyboard.press('Escape'); await general(p, name);
        await back(p); await expect(p.getByTestId('doctor-hospitals-list')).toBeVisible();
      }
      stage = 'close'; await p.keyboard.press('Escape'); await expect(p.getByTestId('archive-popup')).toHaveCount(0); await expect(p).toHaveURL(url => url.pathname === '/');
      await openHospitals(p); await click(p, 'doctor-hospitals-row-demo-hospital-4'); await general(p, 'Hospital Las Lomas');
      await click(p, 'doctor-hospital-integral-services'); await click(p, 'doctor-hospital-service-orthopedics');
      await click(p, 'doctor-hospital-request-history-option'); await expect(p.getByTestId('doctor-hospital-request-history-empty')).toBeVisible();
      await click(p, 'archive-close'); await expect(p.getByTestId('archive-popup')).toHaveCount(0); await expect(p).toHaveURL(url => url.pathname === '/');
      await openHospitals(p); await click(p, 'doctor-hospitals-row-demo-hospital-1'); await general(p, 'Hospital San Gabriel');
      await click(p, 'doctor-module-back-home'); await expect(p.getByTestId('archive-popup')).toHaveCount(0); await expect(p).toHaveURL(url => url.pathname === '/');
      expect(await saved(p)).toBe(before); expect(errors).toEqual([]); expect(external).toEqual([]);
      reports.push({ width, passed: true, hospitals: 4, generalOptions: 2, services: 7, serviceVisits, serviceOptions: 2, newRequestReadOnlyDemo: true, historyEmptyExact: true, hospitalAndServicePreserved: true, backEscapeCloseHome: true, noHorizontalOverflow: true, storeUnchanged: true, errors, external });
    } catch (e) { await p.screenshot({ path: `${output}/failure-${width}.png` }).catch(() => {}); await writeFile(`${output}/failure-${width}.json`, JSON.stringify({ stage, errors, external, message: String(e) }, null, 2)); throw e; }
    finally { await context.close(); }
  } await writeFile(output + '/result.json', JSON.stringify(reports, null, 2)); console.log(JSON.stringify({ passed: true, reports })); }
  finally { await browser.close(); }
}
main().catch(e => { console.error(e.stack); process.exitCode = 1; });
