import { chromium, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';
import type { AppState } from '../src/domain/types';
import type { ManagedProfile } from '../src/domain/managedProfiles';

const origin = process.env.KLINI_QA_ORIGIN ?? 'http://127.0.0.1:8102';
const output = 'test-results/doctor-home';
const doctorId = 'demo-sofia-medical-oncology-v1';
const fixtures: ManagedProfile[] = [
  { id: doctorId, name: 'Sofía Martínez', kind: 'Profesional de la salud', professionalType: 'doctor', licenseNumber: '111111', specialty: 'Oncología Médica', demo: 'sofia-medical-oncology-v1' },
  { id: 'doctor-home-child', name: 'Paciente infantil ficticio', kind: 'Niño' },
  { id: 'doctor-home-licensed', name: 'Sofía Martínez', kind: 'Profesional de la salud', professionalType: 'licensed', licenseNumber: '222222', degreeType: 'Enfermería' },
  { id: 'doctor-home-legacy', name: 'Sofía Martínez', kind: 'Profesional de la salud', profession: 'Otro' },
  { id: 'doctor-home-legacy-doctor', name: 'Sofía Martínez', kind: 'Profesional de la salud', profession: 'Médico/a' },
];
const doctorToday = [
  { section: 'professional-agenda', label: 'Agenda' },
  { section: 'professional-patients', label: 'Pacientes y recetas' },
  { section: 'professional-teleconsult', label: 'Teleconsulta' },
  { section: 'professional-follow-up', label: 'Seguimiento' },
];
const doctorArchive = [
  { section: 'professional-office', label: 'Mi consultorio' },
  { section: 'professional-hospitals', label: 'Hospitales' },
  { section: 'professional-insurers', label: 'Aseguradoras' },
  { section: 'professional-fees', label: 'Honorarios médicos' },
];
const patientToday = [
  { id: 'menu-agenda', label: 'Agenda', path: '/agenda' },
  { id: 'menu-directory', label: 'Directorio médico', path: '/directory' },
  { id: 'menu-teleconsult', label: 'Teleconsulta', path: '/teleconsult' },
  { id: 'menu-insurance', label: 'Seguro médico', path: '/insurance' },
];
const patientArchive = [
  { id: 'menu-history', label: 'Expediente Clínico', path: '/archive', tab: 'history' },
  { id: 'menu-medications', label: 'Medicamentos', path: '/archive', tab: 'medications' },
  { id: 'menu-alerts', label: 'Alertas', path: '/alerts' },
  { id: 'menu-records', label: 'Parámetros corporales', path: '/body-parameters' },
];
const saved = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!) as AppState, STORAGE_KEY);
const closeEnough = (actual: number, expected: number) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(.6);

async function selectProfile(page: Page, id = 'patient-sofia') {
  await page.getByTestId('header-profile').click();
  await page.getByTestId(id === 'patient-sofia' ? 'profile-select-owner' : `profile-select-${id}`).click();
  await expect(page.getByTestId('profile-drawer')).toHaveCount(0);
  await expect.poll(async () => (await saved(page)).profile.id).toBe(id);
  await activePage(page, 'today');
}

async function activePage(page: Page, tab: 'today' | 'archive') {
  await expect(page.getByTestId(`home-tab-${tab}`)).toHaveAttribute('aria-selected', 'true');
  await expect.poll(async () => Math.abs((await page.getByTestId(`home-${tab}-page`).boundingBox())?.x ?? Infinity)).toBeLessThanOrEqual(.6);
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

async function goTab(page: Page, tab: 'today' | 'archive') {
  await page.getByTestId(`home-tab-${tab}`).click();
  await activePage(page, tab);
}

async function geometry(page: Page, tab: 'today' | 'archive', ids: string[]) {
  return Promise.all(ids.map(async (id, index) => {
    const button = page.getByTestId(id);
    const metrics = await button.evaluate(element => {
      const tileWrapper = element.firstElementChild as HTMLElement;
      const label = element.lastElementChild as HTMLElement;
      const box = element.getBoundingClientRect(), wrapper = tileWrapper.getBoundingClientRect(), text = label.getBoundingClientRect();
      return { x: box.x, y: box.y, width: box.width, tileWrapperHeight: wrapper.height, labelY: text.y, labelCenter: text.x + text.width / 2, labelAlign: getComputedStyle(label).textAlign, labelFontSize: getComputedStyle(label).fontSize };
    });
    const tile = page.getByTestId(`home-${tab}-tile-${index}`);
    return { ...metrics, tile: await tile.boundingBox(), radius: await tile.evaluate(element => getComputedStyle(element).borderRadius) };
  }));
}

type Geometry = Awaited<ReturnType<typeof geometry>>;
function equalGeometry(actual: Geometry, baseline: Geometry, compareFourthTile = true) {
  expect(actual).toHaveLength(4);
  for (let index = 0; index < 4; index++) {
    const value = actual[index], original = baseline[index];
    for (const key of ['x', 'y', 'width', 'tileWrapperHeight', 'labelY', 'labelCenter'] as const) closeEnough(value[key], original[key]);
    expect(value.labelAlign).toBe('center');
    expect(value.labelFontSize).toBe(original.labelFontSize);
    if (index !== 3 || compareFourthTile) {
      expect(value.radius).toBe(original.radius);
      for (const key of ['x', 'y', 'width', 'height'] as const) closeEnough(value.tile![key], original.tile![key]);
    }
  }
  for (let index = 1; index < 4; index++) {
    closeEnough(actual[index].x - actual[index - 1].x, baseline[index].x - baseline[index - 1].x);
    closeEnough(actual[index].tile!.height, actual[0].tile!.height);
    closeEnough(actual[index].tile!.width, actual[0].tile!.width);
  }
}

async function commonGeometry(page: Page) {
  return Promise.all(['home-top-logo', 'home-top-navigation', 'home-tab-today', 'home-tab-archive', 'home-bottom-toolbar', 'quick-register'].map(async id => ({ id, box: await page.getByTestId(id).boundingBox() })));
}

async function sameCommonGeometry(page: Page, original: Awaited<ReturnType<typeof commonGeometry>>) {
  for (const item of original) {
    const box = await page.getByTestId(item.id).boundingBox();
    expect(box).not.toBeNull();
    for (const key of ['x', 'y', 'width', 'height'] as const) closeEnough(box![key], item.box![key]);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
}

async function labels(page: Page, entries: readonly { id: string; label: string }[]) {
  for (const entry of entries) {
    await expect(page.getByTestId(entry.id)).toHaveAccessibleName(entry.label);
    await expect(page.getByTestId(entry.id)).toBeInViewport();
  }
  await expect(page.getByTestId('home-tab-today')).toHaveAccessibleName('Hoy');
  await expect(page.getByTestId('home-tab-archive')).toHaveAccessibleName('Archivo');
}

async function verifyPatientHome(page: Page, pathChecks = false) {
  await activePage(page, 'today');
  await expect(page.getByTestId('home-today-title')).toHaveText('Tu\natención.');
  await labels(page, patientToday);
  await expect(page.locator('[data-testid^="menu-professional-"]')).toHaveCount(0);
  if (pathChecks) {
    for (const item of patientToday) {
      await page.getByTestId(item.id).click();
      await expect(page).toHaveURL(url => url.pathname === item.path);
      await page.goBack();
      await activePage(page, 'today');
    }
  }
  const today = await geometry(page, 'today', patientToday.map(item => item.id));
  await goTab(page, 'archive');
  await expect(page.getByTestId('home-archive-title')).toHaveText('Tu\narchivo.');
  await labels(page, patientArchive);
  const archive = await geometry(page, 'archive', patientArchive.map(item => item.id));
  if (pathChecks) {
    for (const item of patientArchive) {
      await page.getByTestId(item.id).click();
      await expect(page).toHaveURL(url => url.pathname === item.path && (!item.tab || url.searchParams.get('archiveTab') === item.tab));
      await page.goBack();
      await activePage(page, 'archive');
    }
  }
  await page.getByTestId('home-previous-page').click();
  await activePage(page, 'today');
  return { today, archive };
}

async function verifyDoctorRoutes(page: Page, entries: typeof doctorToday, tab: 'today' | 'archive') {
  await goTab(page, tab);
  for (const item of entries) {
    await page.getByTestId(`menu-${item.section}`).click();
    await expect(page).toHaveURL(url => url.pathname === `/${item.section}`);
    await expect(page.getByTestId(`doctor-module-${item.section}`)).toBeVisible();
    if (item.section === 'professional-agenda') {
      await expect(page.getByTestId('agenda-title')).toHaveText('Agenda');
      await expect(page.getByTestId('doctor-agenda-list-toggle')).toHaveAttribute('aria-selected', 'true');
      await page.getByTestId('doctor-agenda-calendar-toggle').click();
      await expect(page.getByTestId('doctor-agenda-calendar')).toBeVisible();
      await page.getByTestId('doctor-agenda-list-toggle').click();
      await expect(page.getByTestId('doctor-agenda-calendar')).toHaveCount(0);
      await expect(page.getByTestId('doctor-agenda-appointments')).toBeVisible();
    } else if (item.section === 'professional-patients') {
      await expect(page.getByRole('heading', { name: 'Tus pacientes', exact: true })).toBeVisible();
      await expect(page.getByTestId('doctor-patients-list')).toBeVisible();
    } else if (item.section === 'professional-teleconsult') {
      await expect(page.getByTestId('doctor-module-title')).toHaveText(item.label);
      await expect(page.getByTestId('doctor-teleconsult-list')).toBeVisible();
    } else if (item.section === 'professional-office') {
      await expect(page.getByTestId('doctor-module-title')).toHaveText('Mi consultorio');
      await expect(page.getByTestId('doctor-offices-list')).toBeVisible();
      await expect(page.locator('[data-testid^="doctor-offices-row-"]')).toHaveCount(3);
    } else if (item.section === 'professional-hospitals') {
      await expect(page.getByTestId('doctor-module-title')).toHaveText('Mis hospitales');
      await expect(page.getByTestId('doctor-hospitals-list')).toBeVisible();
      await expect(page.locator('[data-testid^="doctor-hospitals-row-"]')).toHaveCount(4);
    } else {
      await expect(page.getByTestId('doctor-module-title')).toHaveText(item.label);
      await expect(page.getByTestId('doctor-demo-list')).toBeVisible();
      await expect(page.getByTestId('doctor-demo-disclaimer')).toHaveText('Datos de ejemplo');
    }
    await expect(page.getByTestId('doctor-module-select-profile')).toHaveCount(0);
    const closeId = item.section === 'professional-agenda' ? 'agenda-close'
      : item.section === 'professional-patients' ? 'directory-close'
        : item.section === 'professional-teleconsult' ? 'teleconsult-close'
          : item.section === 'professional-office' ? 'archive-close' : 'doctor-module-back-home';
    await page.getByTestId(closeId).click();
    await expect(page).toHaveURL(url => url.pathname === '/');
    await activePage(page, tab);
  }
}

async function ensureNoClinicalMutations(page: Page, original: AppState) {
  const state = await saved(page);
  const owner = state.family?.profiles['patient-sofia'];
  expect(owner?.records ?? state.records).toEqual(original.records);
  expect(owner?.appointments ?? state.appointments).toEqual(original.appointments);
  expect(owner?.policies ?? state.policies).toEqual(original.policies);
  for (const profile of Object.values(state.family?.profiles ?? {})) {
    if (profile.profile.id === 'patient-sofia') continue;
    expect(profile.records).toEqual([]);
    expect(profile.appointments).toEqual([]);
    expect(profile.policies).toEqual([]);
  }
}

async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  try {
    for (const width of [390, 320]) {
      const seed = createDemoState();
      const context = await browser.newContext({ viewport: { width, height: width === 320 ? 640 : 844 } });
      const errors: string[] = [], forbidden: string[] = [];
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (!['http:', 'https:'].includes(url.protocol) || ['127.0.0.1', 'localhost'].includes(url.hostname)) return route.continue();
        forbidden.push(route.request().method() + ' ' + url.origin);
        return route.abort();
      });
      await context.addInitScript(({ key, seed, profiles }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(seed));
        const managedKey = 'klini-managed-profiles-v1:' + seed.profile.id;
        if (!localStorage.getItem(managedKey)) localStorage.setItem(managedKey, JSON.stringify(profiles));
      }, { key: STORAGE_KEY, seed, profiles: fixtures });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      try {
        await page.goto(origin, { timeout: 120000 });
        await expect(page.getByTestId('home-today-title')).toBeVisible({ timeout: 120000 });
        const baseline = await verifyPatientHome(page, true);
        const chrome = await commonGeometry(page);
        await page.screenshot({ path: `${output}/patient-today-${width}.png` });
        await selectProfile(page, doctorId);
        await expect(page.getByTestId('home-today-title')).toHaveText('Tu\natención.');
        await labels(page, doctorToday.map(item => ({ id: `menu-${item.section}`, label: item.label })));
        equalGeometry(await geometry(page, 'today', doctorToday.map(item => `menu-${item.section}`)), baseline.today);
        await sameCommonGeometry(page, chrome);
        await page.screenshot({ path: `${output}/doctor-today-${width}.png` });
        await page.getByTestId('home-next-page').click();
        await activePage(page, 'archive');
        await expect(page.getByTestId('home-archive-title')).toHaveText('Tu\nOrden.');
        const period = page.getByTestId('home-archive-title').locator(':scope > span, :scope > div').last();
        await expect(period).toHaveText('.');
        expect(await period.evaluate(element => getComputedStyle(element).color)).toBe('rgb(0, 170, 165)');
        await labels(page, doctorArchive.map(item => ({ id: `menu-${item.section}`, label: item.label })));
        equalGeometry(await geometry(page, 'archive', doctorArchive.map(item => `menu-${item.section}`)), baseline.archive, false);
        await sameCommonGeometry(page, chrome);
        const feesLabel = page.getByTestId('menu-professional-fees').locator(':scope > div').last();
        await expect(feesLabel).toHaveText('Honorarios\nmédicos');
        const feesStyle = await feesLabel.evaluate(element => ({ height: element.getBoundingClientRect().height, line: Number.parseFloat(getComputedStyle(element).lineHeight) }));
        closeEnough(feesStyle.height, feesStyle.line * 2);
        await page.screenshot({ path: `${output}/doctor-archive-${width}.png` });
        await page.getByTestId('home-pager').evaluate(element => { element.scrollTo({ left: 0, behavior: 'instant' }); });
        await activePage(page, 'today');
        await verifyDoctorRoutes(page, doctorToday, 'today');
        await verifyDoctorRoutes(page, doctorArchive, 'archive');
        await page.reload();
        await activePage(page, 'today');
        await expect(page.getByTestId('menu-professional-patients')).toBeVisible();
        for (const profileId of ['doctor-home-child', 'doctor-home-licensed', 'doctor-home-legacy', 'patient-sofia']) {
          await selectProfile(page, profileId);
          const preserved = await verifyPatientHome(page);
          equalGeometry(preserved.today, baseline.today);
          await sameCommonGeometry(page, chrome);
          if (profileId !== 'patient-sofia') {
            await page.goto(`${origin}/professional-patients`);
            await expect(page.getByTestId('doctor-module-select-profile')).toBeVisible();
            await expect(page.getByTestId('doctor-module-preparing')).toHaveCount(0);
            await page.goto(origin);
            await expect(page.getByTestId('home-today-title')).toBeVisible();
          }
        }
        for (const item of [...doctorToday, ...doctorArchive].filter(item => !['professional-agenda', 'professional-office'].includes(item.section))) {
          await page.goto(`${origin}/${item.section}`);
          await expect(page.getByTestId('doctor-module-select-profile')).toBeVisible();
          await expect(page.getByTestId('doctor-module-preparing')).toHaveCount(0);
          await expect(page.getByText('Selecciona tu perfil médico', { exact: true })).toBeVisible();
        }
        await page.goto(origin);
        await expect(page.getByTestId('home-today-title')).toBeVisible();
        await selectProfile(page, 'doctor-home-licensed');
        for (const section of ['professional-agenda', 'professional-office']) {
          await page.goto(`${origin}/${section}`);
          await expect(page.getByTestId(`professional-service-${section}`)).toBeVisible();
          await expect(page.getByTestId('doctor-module-select-profile')).toHaveCount(0);
        }
        for (const item of [...doctorToday, ...doctorArchive].filter(item => !['professional-agenda', 'professional-office'].includes(item.section))) {
          await page.goto(`${origin}/${item.section}`);
          await expect(page.getByTestId('doctor-module-select-profile')).toBeVisible();
          await expect(page.getByTestId('doctor-module-preparing')).toHaveCount(0);
        }
        await page.goto(origin);
        await expect(page.getByTestId('home-today-title')).toBeVisible();
        await selectProfile(page, 'doctor-home-legacy-doctor');
        await labels(page, doctorToday.map(item => ({ id: `menu-${item.section}`, label: item.label })));
        equalGeometry(await geometry(page, 'today', doctorToday.map(item => `menu-${item.section}`)), baseline.today);
        await goTab(page, 'archive');
        await expect(page.getByTestId('home-archive-title')).toHaveText('Tu\nOrden.');
        await labels(page, doctorArchive.map(item => ({ id: `menu-${item.section}`, label: item.label })));
        await page.getByTestId('menu-professional-fees').click();
        await expect(page.getByTestId('doctor-module-professional-fees')).toBeVisible();
        await expect(page.getByTestId('doctor-demo-list')).toBeVisible();
        await expect(page.getByTestId('doctor-demo-disclaimer')).toHaveText('Datos de ejemplo');
        await ensureNoClinicalMutations(page, seed);
        expect(errors).toEqual([]);
        expect(forbidden).toEqual([]);
        console.log(`PASS physician-only carousel at ${width}px: geometry, labels/icons,8routes, profile guards and preserved patient/family/licensed/legacy paths.`);
      } catch (error) {
        await page.screenshot({ path: `${output}/failure-${width}.png` });
        throw error;
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
