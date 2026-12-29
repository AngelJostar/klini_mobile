import { chromium, expect, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';

const origin = 'http://127.0.0.1:8102';
const output = 'test-results/office-list-20261217';
const doctorId = 'qa-office-admin-medical';
const profiles = [{ id: doctorId, name: 'Sofía Martínez', kind: 'Profesional de la salud', professionalType: 'doctor', licenseNumber: '111111', specialty: 'Oncología Médica' }];
const sections = [
  ['team', 'Administrar equipo'], ['schedule', 'Agenda y horarios'], ['services', 'Servicios y tarifas'],
  ['billing', 'Cobros y facturación'], ['expenses', 'Gastos'], ['inventory', 'Inventario'],
  ['reports', 'Reportes'], ['details', 'Datos del consultorio'],
] as const;
const saved = (p: Page) => p.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
const user = (p: Page, role: string, id: string) => p.getByTestId(`office-team-user-${role}-${id}`);
const click = async (p: Page, id: string) => { await p.getByTestId(id).scrollIntoViewIfNeeded(); await p.getByTestId(id).click(); };
const back = (p: Page) => click(p, 'archive-detail-back');
async function layout(p: Page) {
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(p.viewportSize()!.width);
  const scroll = await p.getByTestId('archive-content-scroll').evaluate(n => ({ width: n.clientWidth, content: n.scrollWidth, height: n.clientHeight }));
  expect(scroll.content).toBeLessThanOrEqual(scroll.width + 1); expect(scroll.height).toBeGreaterThan(45);
  const popup = await p.getByTestId('archive-popup').boundingBox(); expect(popup).not.toBeNull();
  expect(popup!.x).toBeGreaterThanOrEqual(-.5); expect(popup!.x + popup!.width).toBeLessThanOrEqual(p.viewportSize()!.width + .5);
  await expect(p.getByRole('button', { name: 'Listo', exact: true })).toHaveCount(0);
  await expect(p.getByTestId('doctor-module-back-home')).toHaveCount(0);
}
async function office(p: Page, name: 'roma' | 'valle' | 'virtual') {
  await click(p, `doctor-offices-row-demo-office-${name}`); await expect(p.getByTestId('office-admin-panel')).toBeVisible();
}
async function team(p: Page) { await click(p, 'office-admin-option-team'); await expect(p.getByTestId('office-team-panel')).toBeVisible(); }
async function teamToList(p: Page) { await back(p); await expect(p.getByTestId('office-admin-panel')).toBeVisible(); await back(p); await expect(p.getByTestId('doctor-offices-list')).toBeVisible(); }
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
      await click(p, 'menu-professional-office'); await expect(p.getByTestId('doctor-offices-list')).toBeVisible(); const before = await saved(p);
      stage = 'minimal-list';
      await expect(p.getByTestId('doctor-module-title')).toHaveText('Mi consultorio');
      await expect(p.getByTestId('doctor-offices-description')).toHaveText('Elige un consultorio para administrarlo.');
      await expect(p.locator('[data-testid^="doctor-offices-row-"]')).toHaveCount(3);
      await expect(p.getByTestId('archive-popup').getByRole('textbox')).toHaveCount(0);
      await expect(p.getByTestId('archive-popup').getByRole('img')).toHaveCount(0);
      await expect(p.getByTestId('archive-popup').getByText('3 registros')).toHaveCount(0);
      await expect(p.getByTestId('archive-popup').getByText('Modalidades', { exact: true })).toHaveCount(0);
      await expect(p.getByTestId('archive-popup').getByText('Todos', { exact: true })).toHaveCount(0);
      await expect(p.getByTestId('archive-popup').getByText('Datos de ejemplo', { exact: true })).toHaveCount(0);
      const listGeometry = await p.getByTestId('doctor-offices-row-demo-office-roma').evaluate(n => ({
        rect: { x: n.getBoundingClientRect().x, y: n.getBoundingClientRect().y, width: n.getBoundingClientRect().width, height: n.getBoundingClientRect().height },
        padding: getComputedStyle(n).padding, gap: getComputedStyle(n).gap,
        font: getComputedStyle(n.firstElementChild!.firstElementChild!).font,
      }));
      expect(listGeometry.rect.height).toBeGreaterThanOrEqual(94);
      expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await p.screenshot({ path: `${output}/list-${width}.png` });
      await click(p, 'doctor-module-back-home'); await expect(p.getByTestId('archive-popup')).toHaveCount(0);
      await click(p, 'menu-professional-hospitals'); await expect(p.getByTestId('doctor-hospitals-list')).toBeVisible();
      const hospitalGeometry = await p.getByTestId('doctor-hospitals-row-demo-hospital-1').evaluate(n => ({
        rect: { x: n.getBoundingClientRect().x, y: n.getBoundingClientRect().y, width: n.getBoundingClientRect().width, height: n.getBoundingClientRect().height },
        padding: getComputedStyle(n).padding, gap: getComputedStyle(n).gap,
        font: getComputedStyle(n.firstElementChild!.firstElementChild!).font,
      }));
      expect(listGeometry).toEqual(hospitalGeometry);
      await click(p, 'archive-close'); await expect(p).toHaveURL(url => url.pathname === '/');
      await click(p, 'menu-professional-office'); await expect(p.getByTestId('doctor-offices-list')).toBeVisible();
      await p.keyboard.press('Escape'); await expect(p.getByTestId('archive-popup')).toHaveCount(0);
      await expect(p).toHaveURL(url => url.pathname === '/');
      await click(p, 'menu-professional-office'); await expect(p.getByTestId('doctor-offices-list')).toBeVisible();
      await back(p); await expect(p.getByTestId('archive-popup')).toHaveCount(0); await expect(p).toHaveURL(url => url.pathname === '/');
      await click(p, 'menu-professional-office'); await expect(p.getByTestId('doctor-offices-list')).toBeVisible();
      await office(p, 'virtual'); await expect(p.getByTestId('office-admin-panel')).toContainText('CONSULTORIO VIRTUAL');
      await p.keyboard.press('Escape'); await expect(p.getByTestId('doctor-offices-list')).toBeVisible();
      stage = 'office-isolation-baseline'; await office(p, 'valle'); await team(p);
      const valleBaseline = await p.getByTestId('office-team-role-medical').innerText(); await teamToList(p);
      stage = 'main'; await office(p, 'roma'); await layout(p);
      await expect(p.getByTestId('office-admin-heading')).toContainText('Administrar consultorio');
      await expect(p.locator('[data-testid^="office-admin-option-"]')).toHaveCount(8);
      for (const [id, label] of sections) { await expect(p.getByTestId('office-admin-option-' + id)).toContainText(label); const box = await p.getByTestId('office-admin-option-' + id).boundingBox(); expect(box!.height).toBeGreaterThanOrEqual(44); }
      await p.screenshot({ path: `${output}/main-${width}.png` });
      for (const [id] of sections.filter(([id]) => id !== 'team')) { await click(p, 'office-admin-option-' + id); await expect(p.getByTestId('office-admin-section-' + id)).toBeVisible(); await layout(p); await back(p); await expect(p.getByTestId('office-admin-panel')).toBeVisible(); }
      stage = 'team'; await team(p); await layout(p);
      await expect(p.getByTestId('office-team-role-medical')).toContainText('Ana Ruiz'); await expect(p.getByTestId('office-team-role-medical')).toContainText('Luis Vega');
      await expect(p.getByTestId('office-team-role-accounting')).toContainText('Sin asignar'); await p.screenshot({ path: `${output}/team-${width}.png` });
      stage = 'multiple-members'; await click(p, 'office-team-role-medical'); await expect(p.getByTestId('office-team-members')).toBeVisible(); await layout(p);
      await expect(p.getByRole('checkbox')).toHaveCount(6); await expect(p.getByRole('checkbox', { checked: true })).toHaveCount(2);
      await user(p, 'medical', 'carlos-mora').click(); await expect(p.getByRole('checkbox', { checked: true })).toHaveCount(3);
      await user(p, 'medical', 'ana-ruiz').click(); await expect(p.getByRole('checkbox', { checked: true })).toHaveCount(2);
      const search = p.getByTestId('office-team-search'); await search.fill('SOFIA'); await expect(p.getByRole('checkbox')).toHaveCount(1); await expect(user(p, 'medical', 'sofia-leon')).toContainText('Sofía León');
      await search.fill('zz-no-example'); await expect(p.getByRole('checkbox')).toHaveCount(0); await search.fill(''); await expect(p.getByRole('checkbox', { checked: true })).toHaveCount(2);
      await p.screenshot({ path: `${output}/members-${width}.png` });
      await user(p, 'medical', 'luis-vega').focus(); await p.keyboard.press('Space'); await expect(user(p, 'medical', 'luis-vega')).toHaveAttribute('aria-checked', 'false'); await p.keyboard.press('Space'); await expect(user(p, 'medical', 'luis-vega')).toHaveAttribute('aria-checked', 'true');
      await back(p); await expect(p.getByTestId('office-team-role-medical')).toContainText('Luis Vega'); await expect(p.getByTestId('office-team-role-medical')).toContainText('Carlos Mora'); await expect(p.getByTestId('office-team-role-medical')).not.toContainText('Ana Ruiz');
      stage = 'empty-and-shared-roles'; await click(p, 'office-team-role-accounting'); await expect(p.getByRole('checkbox', { checked: true })).toHaveCount(0);
      await user(p, 'accounting', 'luis-vega').click(); await user(p, 'accounting', 'marta-cruz').click(); await expect(p.getByRole('checkbox', { checked: true })).toHaveCount(2);
      await back(p); await expect(p.getByTestId('office-team-role-accounting')).toContainText('Luis Vega'); await click(p, 'office-team-role-medical'); await expect(user(p, 'medical', 'luis-vega')).toHaveAttribute('aria-checked', 'true'); await back(p);
      await click(p, 'office-team-role-accounting'); await user(p, 'accounting', 'luis-vega').click(); await user(p, 'accounting', 'marta-cruz').click(); await back(p); await expect(p.getByTestId('office-team-role-accounting')).toContainText('Sin asignar');
      stage = 'permissions'; await click(p, 'office-team-permissions-entry'); await expect(p.getByTestId('office-team-permissions')).toBeVisible(); await click(p, 'office-team-permission-role-medical'); await expect(p.getByTestId('office-team-role-permissions')).toBeVisible();
      const permission = p.getByTestId('office-team-permission-medical-billing').getByRole('switch'); const originalPermission = await permission.isChecked(); await permission.click(); await expect(permission).toBeChecked({ checked: !originalPermission });
      await p.screenshot({ path: `${output}/permissions-${width}.png` }); await layout(p); await back(p); await click(p, 'office-team-permission-role-medical'); await expect(permission).toBeChecked({ checked: !originalPermission });
      await p.keyboard.press('Escape'); await expect(p.getByTestId('office-team-permissions')).toBeVisible(); await p.keyboard.press('Escape'); await expect(p.getByTestId('office-team-panel')).toBeVisible();
      await teamToList(p); await office(p, 'valle'); await team(p); expect(await p.getByTestId('office-team-role-medical').innerText()).toBe(valleBaseline); await teamToList(p);
      await office(p, 'roma'); await team(p); await expect(p.getByTestId('office-team-role-medical')).toContainText('Carlos Mora'); await expect(p.getByTestId('office-team-role-medical')).not.toContainText('Ana Ruiz');
      stage = 'close-reset'; await click(p, 'archive-close'); await expect(p.getByTestId('archive-popup')).toHaveCount(0); expect(await saved(p)).toBe(before);
      await click(p, 'menu-professional-office'); await office(p, 'roma'); await team(p); await expect(p.getByTestId('office-team-role-medical')).toContainText('Ana Ruiz'); await expect(p.getByTestId('office-team-role-medical')).not.toContainText('Carlos Mora');
      await click(p, 'archive-close'); await expect(p.getByTestId('archive-popup')).toHaveCount(0); expect(await saved(p)).toBe(before);
      expect(errors).toEqual([]); expect(external).toEqual([]);
      reports.push({ width, passed: true, list: { offices: 3, sameGeometryAsHospitals: true, noSearchFiltersMetricsImagesCount: true, geometry: listGeometry, backEscapeHomeClose: true, virtualOffice: true }, options: 8, multipleSelection: '2→3→2', emptyRole: true, sharedMemberAcrossRoles: true, accentSearch: true, keyboardSpace: true, rolePermissionsRetained: true, officeIsolation: true, closeResetsDemo: true, storeUnchanged: true, noDoneButton: true, errors, external });
    } catch (e) { await p.screenshot({ path: `${output}/failure-${width}.png` }).catch(() => {}); await writeFile(`${output}/failure-${width}.json`, JSON.stringify({ stage, errors, external, message: String(e) }, null, 2)); throw e; }
    finally { await context.close(); }
  } await writeFile(output + '/result.json', JSON.stringify(reports, null, 2)); console.log(JSON.stringify({ passed: true, reports })); }
  finally { await browser.close(); }
}
main().catch(e => { console.error(e.stack); process.exitCode = 1; });

