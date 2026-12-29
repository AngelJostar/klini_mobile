import { chromium, expect, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';

const origin = 'http://127.0.0.1:8102';
const output = 'test-results/hospital-affiliations-20261226';
const doctorId = 'qa-hospital-affiliations-medical';
const profiles = [{ id: doctorId, name: 'Sofía Martínez', kind: 'Profesional de la salud', professionalType: 'doctor', licenseNumber: '111111', specialty: 'Oncología Médica' }];
const sanRafael = 'doctor-hospital-invitation-demo-hospital-invitation-san-rafael';
const santaMaria = 'doctor-hospital-invitation-demo-hospital-invitation-santa-maria';
const tab = (p: Page, name: 'affiliated' | 'requests') => p.getByTestId('doctor-hospitals-tab-' + name);
const click = async (p: Page, id: string) => { await p.getByTestId(id).scrollIntoViewIfNeeded(); await p.getByTestId(id).click(); };
const back = (p: Page) => click(p, 'archive-detail-back');
const saved = (p: Page) => p.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
const affiliates = (p: Page) => p.locator('[data-testid^="doctor-hospitals-row-"]');
const invitations = (p: Page) => p.locator('[data-testid^="doctor-hospital-invitation-demo-hospital-invitation-"]');

async function layout(p: Page) {
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(p.viewportSize()!.width);
  const measure = await p.getByTestId('archive-content-scroll').evaluate(n => ({ width: n.clientWidth, total: n.scrollWidth, height: n.clientHeight }));
  expect(measure.total).toBeLessThanOrEqual(measure.width + 1);
  expect(measure.height).toBeGreaterThan(45);
}
async function header(p: Page, hospital: string, menu: string) {
  await expect(p.getByTestId('doctor-module-title')).toHaveText(hospital);
  await expect(p.getByTestId('doctor-hospital-active-menu')).toHaveText(menu);
  await expect(p.getByTestId('doctor-module-title')).toBeVisible();
  expect(await p.getByTestId('doctor-module-title').evaluate(n => !document.querySelector('[data-testid="archive-content-scroll"]')!.contains(n))).toBe(true);
  await layout(p);
}
async function list(p: Page, category: 'affiliated' | 'requests', count: number) {
  await expect(tab(p, category)).toHaveAttribute('aria-selected', 'true');
  await expect(tab(p, category === 'affiliated' ? 'requests' : 'affiliated')).toHaveAttribute('aria-selected', 'false');
  await expect(category === 'affiliated' ? affiliates(p) : invitations(p)).toHaveCount(count);
  await expect(p.getByTestId('doctor-module-title')).toHaveText('Mis hospitales');
  await expect(p.getByTestId('doctor-hospital-active-menu')).toHaveCount(0);
  await layout(p);
}
async function fixedTabs(p: Page) {
  const control = tab(p, 'affiliated');
  const before = await control.boundingBox();
  expect(await control.evaluate(n => !document.querySelector('[data-testid="archive-content-scroll"]')!.contains(n))).toBe(true);
  const scroll = await p.getByTestId('archive-content-scroll').evaluate(n => { n.scrollTop = n.scrollHeight; return { top: n.scrollTop, range: n.scrollHeight - n.clientHeight }; });
  const after = await control.boundingBox();
  expect(after!.y).toBe(before!.y);
  return scroll;
}
async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const reports: Record<string, unknown>[] = [];
  try { for (const width of [390, 320]) {
    const seed = createDemoState(), errors: string[] = [], external: string[] = [];
    const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 640 }, reducedMotion: 'reduce', timezoneId: 'America/Mexico_City', serviceWorkers: 'block' });
    await context.route('**/*', route => { const url = new URL(route.request().url()); if (!['http:', 'https:'].includes(url.protocol) || url.origin === origin) return route.continue(); external.push(url.origin); return route.abort(); });
    await context.addInitScript(({ key, seed, profiles }) => { if (window === window.top && !localStorage.getItem(key)) { localStorage.setItem(key, JSON.stringify(seed)); localStorage.setItem('klini-managed-profiles-v1:' + seed.profile.id, JSON.stringify(profiles)); } }, { key: STORAGE_KEY, seed, profiles });
    const p = await context.newPage(); p.on('pageerror', e => errors.push(e.message)); let stage = 'startup';
    try {
      await p.goto(origin, { timeout: 120000 }); await expect(p.getByTestId('header-profile')).toBeVisible({ timeout: 120000 });
      await click(p, 'header-profile'); await click(p, 'profile-select-' + doctorId); await expect(p.getByTestId('profile-drawer')).toHaveCount(0);
      await click(p, 'home-tab-archive'); await expect(p.getByTestId('home-tab-archive')).toHaveAttribute('aria-selected', 'true');
      const before = await saved(p);
      stage = 'initial-affiliated'; await click(p, 'menu-professional-hospitals'); await list(p, 'affiliated', 4);
      await p.screenshot({ path: `${output}/affiliated-${width}.png` });
      const stickyTabs = await fixedTabs(p);
      await click(p, 'doctor-hospitals-row-demo-hospital-1'); await header(p, 'Hospital San Gabriel', 'Menú general');
      await back(p); await list(p, 'affiliated', 4);

      stage = 'requests-keyboard'; await tab(p, 'requests').focus(); await tab(p, 'requests').press('Space');
      const spaceActivates = await tab(p, 'requests').getAttribute('aria-selected') === 'true';
      expect(spaceActivates).toBe(true);
      await list(p, 'requests', 2); await p.screenshot({ path: `${output}/requests-${width}.png` });
      await tab(p, 'affiliated').focus(); await tab(p, 'affiliated').press('Space'); await list(p, 'affiliated', 4);
      await tab(p, 'requests').focus(); await tab(p, 'requests').press('Enter'); await list(p, 'requests', 2);
      await tab(p, 'affiliated').focus(); await tab(p, 'affiliated').press('Enter'); await list(p, 'affiliated', 4);
      await tab(p, 'requests').click(); await list(p, 'requests', 2);

      stage = 'pending-detail'; await click(p, sanRafael); await header(p, 'Hospital San Rafael', 'Solicitud de vinculación');
      await expect(p.getByTestId('doctor-hospital-invitation-detail')).toBeVisible();
      await expect(p.getByTestId('doctor-hospital-invitation-accept')).toBeVisible();
      await expect(p.getByTestId('doctor-hospital-invitation-decline')).toBeVisible();
      await expect(p.getByTestId('doctor-hospital-integral-services')).toHaveCount(0);
      await expect(p.getByTestId('doctor-hospital-services-list')).toHaveCount(0);
      await p.screenshot({ path: `${output}/pending-detail-${width}.png` });
      await back(p); await list(p, 'requests', 2);
      await click(p, sanRafael); await p.keyboard.press('Escape'); await list(p, 'requests', 2);

      stage = 'accept'; await click(p, sanRafael);
      await p.evaluate(() => {
        const accept = document.querySelector('[data-testid="doctor-hospital-invitation-accept"]') as HTMLElement;
        const decline = document.querySelector('[data-testid="doctor-hospital-invitation-decline"]') as HTMLElement;
        accept.click(); accept.click(); decline.click();
      });
      await header(p, 'Hospital San Rafael', 'Menú general');
      await expect(p.getByTestId('doctor-hospital-menu')).toBeVisible();
      await p.screenshot({ path: `${output}/accepted-menu-${width}.png` });
      await click(p, 'doctor-hospital-general-information'); await header(p, 'Hospital San Rafael', 'Información general');
      await expect(p.getByTestId('doctor-hospitals-detail')).toContainText('Hospital San Rafael'); await back(p);
      await click(p, 'doctor-hospital-integral-services'); await header(p, 'Hospital San Rafael', 'Servicios integrales');
      await expect(p.getByTestId('doctor-hospital-services-list').getByRole('button')).toHaveCount(7);
      await click(p, 'doctor-hospital-service-orthopedics'); await header(p, 'Hospital San Rafael', 'Ortopedia');
      await expect(p.getByTestId('doctor-hospital-service-menu').getByRole('button')).toHaveCount(2);
      await back(p); await back(p); await back(p); await list(p, 'affiliated', 5);
      await expect(p.getByTestId('doctor-hospitals-row-demo-hospital-san-rafael')).toHaveCount(1);
      await p.getByTestId('doctor-hospitals-row-demo-hospital-san-rafael').scrollIntoViewIfNeeded();
      await p.screenshot({ path: `${output}/accepted-affiliated-${width}.png` });
      await tab(p, 'requests').click(); await list(p, 'requests', 1);
      await expect(p.getByTestId(sanRafael)).toHaveCount(0);

      stage = 'decline'; await click(p, santaMaria); await header(p, 'Hospital Santa María', 'Solicitud de vinculación');
      await p.evaluate(() => {
        const decline = document.querySelector('[data-testid="doctor-hospital-invitation-decline"]') as HTMLElement;
        const accept = document.querySelector('[data-testid="doctor-hospital-invitation-accept"]') as HTMLElement;
        decline.click(); decline.click(); accept.click();
      });
      await list(p, 'requests', 0);
      await expect(p.getByTestId('doctor-hospital-invitations-empty')).toHaveText('No tienes solicitudes pendientes.');
      await p.screenshot({ path: `${output}/empty-${width}.png` });
      await tab(p, 'affiliated').click(); await list(p, 'affiliated', 5);
      await expect(p.getByTestId('doctor-hospitals-row-demo-hospital-santa-maria')).toHaveCount(0);

      stage = 'reset-close'; await click(p, 'doctor-module-back-home'); await expect(p.getByTestId('archive-popup')).toHaveCount(0);
      await click(p, 'menu-professional-hospitals'); await list(p, 'affiliated', 4);
      await tab(p, 'requests').click(); await list(p, 'requests', 2);
      await click(p, santaMaria); await click(p, 'archive-close'); await expect(p.getByTestId('archive-popup')).toHaveCount(0);
      expect(await saved(p)).toBe(before); expect(errors).toEqual([]); expect(external).toEqual([]);
      reports.push({ width, passed: true, initialAffiliated: 4, pendingInvitations: 2, acceptedAffiliated: 5, noDuplicatesAfterFastClicks: true, declineDoesNotGrantAccess: true, pendingHasNoServiceAccess: true, acceptedHasSevenServices: true, fixedHeaderAndTabs: true, stickyTabs, keyboardSpace: spaceActivates, keyboardEnter: true, backEscapeCloseHome: true, resetsOnClose: true, noOverflow: true, storeUnchanged: true, errors, external });
    } catch (e) {
      await p.screenshot({ path: `${output}/failure-${width}.png` }).catch(() => {});
      await writeFile(`${output}/failure-${width}.json`, JSON.stringify({ stage, errors, external, message: String(e) }, null, 2)); throw e;
    } finally { await context.close(); }
  }
  await writeFile(`${output}/result.json`, JSON.stringify(reports, null, 2)); console.log(JSON.stringify({ passed: true, reports }));
  } finally { await browser.close(); }
}
main().catch(e => { console.error(e.stack); process.exitCode = 1; });
