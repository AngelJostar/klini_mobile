import { chromium, expect, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';

const origin = 'http://127.0.0.1:8102';
const output = 'test-results/hospital-header-20261217';
const doctorId = 'qa-hospital-header-medical';
const profiles = [{ id: doctorId, name: 'Sofía Martínez', kind: 'Profesional de la salud', professionalType: 'doctor', licenseNumber: '111111', specialty: 'Oncología Médica' }];
const hospitals = [
  ['demo-hospital-1', 'Hospital San Gabriel'], ['demo-hospital-2', 'Hospital del Valle'],
  ['demo-hospital-3', 'Hospital Santa Elena'], ['demo-hospital-4', 'Hospital Las Lomas'],
] as const;
const service = 'Central de mezclas Nutrición Parenteral';
const click = async (p: Page, id: string) => { await p.getByTestId(id).scrollIntoViewIfNeeded(); await p.getByTestId(id).click(); };
const back = (p: Page) => click(p, 'archive-detail-back');
const saved = (p: Page) => p.evaluate(key => localStorage.getItem(key), STORAGE_KEY);

async function header(p: Page, name: string, menu: string) {
  const title = p.getByTestId('doctor-module-title'), subtitle = p.getByTestId('doctor-hospital-active-menu');
  await expect(title).toHaveText(name); await expect(subtitle).toHaveText(menu);
  await expect(title).toBeVisible(); await expect(subtitle).toBeVisible();
  const checks = await p.evaluate(() => {
    const title = document.querySelector('[data-testid="doctor-module-title"]')! as HTMLElement;
    const subtitle = document.querySelector('[data-testid="doctor-hospital-active-menu"]')! as HTMLElement;
    const scroll = document.querySelector('[data-testid="archive-content-scroll"]')!;
    const back = document.querySelector('[data-testid="archive-detail-back"]')!;
    const close = document.querySelector('[data-testid="archive-close"]')!;
    const titleBox = title.getBoundingClientRect(), subtitleBox = subtitle.getBoundingClientRect();
    return {
      title: titleBox.toJSON(), subtitle: subtitleBox.toJSON(), back: back.getBoundingClientRect().toJSON(), close: close.getBoundingClientRect().toJSON(),
      titleColor: getComputedStyle(title).color, subtitleColor: getComputedStyle(subtitle).color,
      titleOverflow: title.scrollWidth > title.clientWidth + 1, subtitleOverflow: subtitle.scrollWidth > subtitle.clientWidth + 1,
      outsideScroll: !scroll.contains(title) && !scroll.contains(subtitle), viewport: document.documentElement.scrollWidth,
      contentOverflow: scroll.scrollWidth > scroll.clientWidth + 1,
    };
  });
  expect(checks.titleColor).toBe('rgb(8, 36, 65)'); expect(checks.subtitleColor).toBe('rgb(110, 129, 149)');
  expect(checks.outsideScroll).toBe(true); expect(checks.titleOverflow).toBe(false); expect(checks.subtitleOverflow).toBe(false);
  expect(checks.contentOverflow).toBe(false); expect(checks.viewport).toBeLessThanOrEqual(p.viewportSize()!.width);
  expect(checks.title.x).toBeGreaterThanOrEqual(checks.back.right - .5); expect(checks.subtitle.x).toBeGreaterThanOrEqual(checks.back.right - .5);
  expect(checks.title.right).toBeLessThanOrEqual(checks.close.x + .5); expect(checks.subtitle.right).toBeLessThanOrEqual(checks.close.x + .5);
  expect(checks.subtitle.y).toBeGreaterThanOrEqual(checks.title.bottom - .5);
  const titleCenter = checks.title.y + checks.title.height / 2;
  expect(Math.abs(titleCenter - (checks.back.y + checks.back.height / 2))).toBeLessThanOrEqual(1);
  expect(Math.abs(titleCenter - (checks.close.y + checks.close.height / 2))).toBeLessThanOrEqual(1);
  expect(checks.close.width).toBe(44); expect(checks.close.height).toBe(44); expect(checks.back.width).toBe(28); expect(checks.back.height).toBeGreaterThanOrEqual(44);
  return checks;
}
async function sticky(p: Page, name: string, menu: string) {
  const first = await header(p, name, menu);
  const scroll = p.getByTestId('archive-content-scroll');
  const position = await scroll.evaluate(n => { n.scrollTop = n.scrollHeight; return { top: n.scrollTop, range: n.scrollHeight - n.clientHeight }; });
  expect(position.range).toBeGreaterThan(0); expect(position.top).toBeGreaterThan(0);
  const last = await header(p, name, menu);
  expect(Math.abs(first.title.y - last.title.y)).toBeLessThan(.5); expect(Math.abs(first.subtitle.y - last.subtitle.y)).toBeLessThan(.5);
  return { scroll: position, unchangedTitleY: first.title.y === last.title.y, unchangedSubtitleY: first.subtitle.y === last.subtitle.y };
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
      stage = 'unselected'; await click(p, 'menu-professional-hospitals'); await expect(p.getByTestId('doctor-hospitals-list')).toBeVisible();
      await expect(p.getByTestId('doctor-module-title')).toHaveText('Mis hospitales'); await expect(p.getByTestId('doctor-hospital-active-menu')).toHaveCount(0);
      await p.screenshot({ path: `${output}/list-${width}.png` });
      const identities: string[] = [], stickyReports: unknown[] = [];
      for (const [id, name] of hospitals) {
        stage = `${id}-general`; await click(p, 'doctor-hospitals-row-' + id); await header(p, name, 'Menú general'); identities.push(name);
        if (id === 'demo-hospital-1' || id === 'demo-hospital-4') {
          await p.screenshot({ path: `${output}/general-${id}-${width}.png` });
          stage = `${id}-information`; await click(p, 'doctor-hospital-general-information'); await header(p, name, 'Información general');
          await expect(p.getByTestId('doctor-hospitals-detail')).toContainText(name);
          stickyReports.push({ hospital: id, menu: 'information', ...(await sticky(p, name, 'Información general')) });
          await p.screenshot({ path: `${output}/information-bottom-${id}-${width}.png` });
          await p.keyboard.press('Escape'); await header(p, name, 'Menú general');
          stage = `${id}-services`; await click(p, 'doctor-hospital-integral-services'); await header(p, name, 'Servicios integrales');
          await expect(p.getByTestId('doctor-hospital-services-list').getByRole('button')).toHaveCount(7);
          await p.screenshot({ path: `${output}/services-top-${id}-${width}.png` });
          stickyReports.push({ hospital: id, menu: 'services', ...(await sticky(p, name, 'Servicios integrales')) });
          await expect(p.getByTestId('doctor-hospital-service-orthopedics')).toBeInViewport();
          await p.screenshot({ path: `${output}/services-bottom-${id}-${width}.png` });
          stage = `${id}-service`; await click(p, 'doctor-hospital-service-parenteral');
          const geometry = await header(p, name, service); await expect(p.getByTestId('doctor-hospital-service-title')).toHaveCount(0);
          await expect(p.getByTestId('doctor-hospital-service-menu').getByRole('button')).toHaveCount(2);
          await p.screenshot({ path: `${output}/long-service-${id}-${width}.png` });
          stage = `${id}-new`; await click(p, 'doctor-hospital-new-request-option'); await header(p, name, 'Nueva solicitud');
          await expect(p.getByTestId('doctor-hospital-service-title')).toHaveText(service); await expect(p.getByTestId('doctor-hospital-new-request-note')).toBeVisible();
          await p.screenshot({ path: `${output}/new-${id}-${width}.png` }); await back(p); await header(p, name, service);
          stage = `${id}-history`; await click(p, 'doctor-hospital-request-history-option'); await header(p, name, 'Historial de solicitudes');
          await expect(p.getByTestId('doctor-hospital-service-title')).toHaveText(service); await expect(p.getByTestId('doctor-hospital-request-history-empty')).toBeVisible();
          await p.screenshot({ path: `${output}/history-${id}-${width}.png` }); await p.keyboard.press('Escape'); await header(p, name, service);
          await back(p); await header(p, name, 'Servicios integrales'); await back(p); await header(p, name, 'Menú general');
          stickyReports.push({ hospital: id, menu: 'long-service', subtitleHeight: geometry.subtitle.height, subtitleWidth: geometry.subtitle.width });
        }
        await back(p); await expect(p.getByTestId('doctor-module-title')).toHaveText('Mis hospitales'); await expect(p.getByTestId('doctor-hospital-active-menu')).toHaveCount(0);
      }
      stage = 'home-and-default-header'; await click(p, 'doctor-module-back-home'); await expect(p.getByTestId('archive-popup')).toHaveCount(0);
      await click(p, 'menu-professional-office'); await expect(p.getByTestId('doctor-offices-list')).toBeVisible();
      await expect(p.getByTestId('doctor-module-title')).toHaveText('Mi consultorio'); await expect(p.getByTestId('doctor-hospital-active-menu')).toHaveCount(0);
      const defaultHeader = await p.getByTestId('doctor-module-title').evaluate(n => { const c = getComputedStyle(n); return { flex: c.flex, alignSelf: c.alignSelf, fontSize: c.fontSize, fontWeight: c.fontWeight, color: c.color, parentDisplay: getComputedStyle(n.parentElement!).flexDirection, titleChildren: n.childElementCount }; });
      expect(defaultHeader).toEqual({ flex: '1 1 0%', alignSelf: 'center', fontSize: '16px', fontWeight: '700', color: 'rgb(8, 36, 65)', parentDisplay: 'row', titleChildren: 0 });
      await p.screenshot({ path: `${output}/default-office-${width}.png` }); await click(p, 'archive-close'); await expect(p.getByTestId('archive-popup')).toHaveCount(0);
      stage = 'close-selected-header'; await click(p, 'menu-professional-hospitals'); await click(p, 'doctor-hospitals-row-demo-hospital-4'); await header(p, 'Hospital Las Lomas', 'Menú general');
      await click(p, 'archive-close'); await expect(p.getByTestId('archive-popup')).toHaveCount(0); await expect(p).toHaveURL(url => url.pathname === '/');
      expect(await saved(p)).toBe(before); expect(errors).toEqual([]); expect(external).toEqual([]);
      reports.push({ width, passed: true, generalHospitalIdentities: identities, deepFlowHospitals: 2, stickyReports, titleColor: '#082441', subtitleColor: '#6E8195', firstLineVerticallyCenteredWithBackAndClose: true, subtitleBelowFirstLine: true, noOverlapOverflowOrTruncation: true, defaultHeader, backEscapeCloseHome: true, storeUnchanged: true, errors, external });
    } catch (e) { await p.screenshot({ path: `${output}/failure-${width}.png` }).catch(() => {}); await writeFile(`${output}/failure-${width}.json`, JSON.stringify({ stage, errors, external, message: String(e) }, null, 2)); throw e; }
    finally { await context.close(); }
  } await writeFile(`${output}/result.json`, JSON.stringify(reports, null, 2)); console.log(JSON.stringify({ passed: true, reports })); }
  finally { await browser.close(); }
}
main().catch(e => { console.error(e.stack); process.exitCode = 1; });
