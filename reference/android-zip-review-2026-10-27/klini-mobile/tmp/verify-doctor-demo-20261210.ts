import { chromium, expect, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';
import { createDoctorDemoModules, type DoctorDemoItem } from '../src/domain/doctorDemo';
import { DOCTOR_TODAY_SHORTCUTS, DOCTOR_ARCHIVE_SHORTCUTS } from '../src/domain/doctorHome';
import type { AppState } from '../src/domain/types';
import type { ManagedProfile } from '../src/domain/managedProfiles';

const origin = 'http://127.0.0.1:8102';
const output = 'test-results/doctor-demo-20261210';
const doctorId = 'demo-sofia-medical-oncology-v1';
const fixtures: ManagedProfile[] = [
  { id: doctorId, name: 'Sofía Martínez', kind: 'Profesional de la salud', professionalType: 'doctor', licenseNumber: '111111', specialty: 'Oncología Médica', demo: 'sofia-medical-oncology-v1' },
];
const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es-MX');
const saved = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!) as AppState, STORAGE_KEY);
const row = (page: Page, item: DoctorDemoItem) => page.getByTestId(`doctor-demo-row-${item.id}`);

async function homeTab(page: Page, tab: 'today' | 'archive') {
  await page.getByTestId(`home-tab-${tab}`).click();
  await expect(page.getByTestId(`home-tab-${tab}`)).toHaveAttribute('aria-selected', 'true');
  await expect.poll(async () => Math.abs((await page.getByTestId(`home-${tab}-page`).boundingBox())?.x ?? Infinity)).toBeLessThan(1);
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const popup = await page.getByTestId('archive-popup').boundingBox();
  expect(popup).not.toBeNull();
  expect(popup!.x).toBeGreaterThanOrEqual(-.5);
  expect(popup!.x + popup!.width).toBeLessThanOrEqual(page.viewportSize()!.width + .5);
  const scroll = page.getByTestId('archive-content-scroll');
  const sizes = await scroll.evaluate(node => ({ width: node.clientWidth, contents: node.scrollWidth, height: node.clientHeight }));
  expect(sizes.height).toBeGreaterThan(40);
  expect(sizes.contents).toBeLessThanOrEqual(sizes.width + 1);
  await expect(page.getByTestId('doctor-demo-disclaimer')).toHaveText('Datos de ejemplo');
  await expect(page.getByTestId('doctor-demo-disclaimer')).toBeInViewport();
  await expect(page.getByTestId('doctor-module-back-home')).toBeInViewport();
}

async function detail(page: Page, item: DoctorDemoItem) {
  await row(page, item).scrollIntoViewIfNeeded();
  await row(page, item).click();
  await expect(page.getByTestId('doctor-demo-detail')).toBeVisible();
  await expect(page.getByTestId('doctor-demo-detail-title')).toHaveText(item.title);
  await expect(page.locator('[data-testid^="doctor-demo-detail-field-"]')).toHaveCount(item.details.length);
  for (let index = 0; index < item.details.length; index++) {
    const field = page.getByTestId(`doctor-demo-detail-field-${index}`);
    await expect(field).toContainText(item.details[index].label);
    await expect(field).toContainText(item.details[index].value);
  }
  const lastField = page.getByTestId(`doctor-demo-detail-field-${item.details.length - 1}`);
  await lastField.scrollIntoViewIfNeeded();
  await expect(lastField).toBeInViewport({ ratio: .1 });
  await noOverflow(page);
}

async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const result: Record<string, unknown>[] = [];
  let active = 'startup';
  try {
    for (const width of [390, 320]) {
      const seed = createDemoState();
      const modules = createDoctorDemoModules();
      const context = await browser.newContext({ viewport: { width, height: width === 320 ? 640 : 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const errors: string[] = [], external: string[] = [];
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (!['http:', 'https:'].includes(url.protocol) || url.origin === origin) return route.continue();
        external.push(route.request().method() + ' ' + url.origin + url.pathname);
        return route.abort();
      });
      await context.addInitScript(({ key, seed, profiles }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(seed));
        const managed = 'klini-managed-profiles-v1:' + seed.profile.id;
        if (!localStorage.getItem(managed)) localStorage.setItem(managed, JSON.stringify(profiles));
      }, { key: STORAGE_KEY, seed, profiles: fixtures });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      try {
        await page.goto(origin, { timeout: 120000 });
        await expect(page.getByTestId('header-profile')).toBeVisible({ timeout: 120000 });
        await page.getByTestId('header-profile').click();
        await page.getByTestId(`profile-select-${doctorId}`).click();
        await expect(page.getByTestId('profile-drawer')).toHaveCount(0);
        await expect.poll(async () => (await saved(page)).profile.id).toBe(doctorId);
        const original = await saved(page);
        for (const [tab, shortcuts] of [['today', DOCTOR_TODAY_SHORTCUTS], ['archive', DOCTOR_ARCHIVE_SHORTCUTS]] as const) {
          await homeTab(page, tab);
          for (const module of shortcuts) {
            active = `${module.section}-${width}`;
            const data = modules[module.section];
            await page.getByTestId(`menu-${module.section}`).click();
            await expect(page).toHaveURL(url => url.pathname === `/${module.section}`);
            await expect(page.getByTestId('doctor-demo-list')).toBeVisible();
            await expect(page.getByTestId('doctor-module-title')).toHaveText(module.label.replace('\n', ' '));
            await expect(page.getByTestId('doctor-demo-count')).toHaveText(`${data.items.length} registros`);
            await expect(page.locator('[data-testid^="doctor-demo-row-"]')).toHaveCount(data.items.length);
            await expect(page.getByTestId('doctor-module-preparing')).toHaveCount(0);
            await noOverflow(page);
            await page.screenshot({ path: `${output}/${active}.png` });

            await detail(page, data.items[0]);
            await page.getByTestId('doctor-demo-detail-title').scrollIntoViewIfNeeded();
            await expect(page.getByTestId('doctor-demo-detail-title')).toBeInViewport();
            await page.screenshot({ path: `${output}/${active}-detail.png` });
            await page.getByTestId('archive-detail-back').click();
            await expect(page.getByTestId('doctor-demo-list')).toBeVisible();
            await detail(page, data.items.at(-1)!);
            await page.getByTestId('archive-detail-back').click();

            for (const category of data.categories) {
              await page.getByTestId(`doctor-demo-filter-${category}`).click();
              const expected = data.items.filter(item => item.category === category);
              await expect(page.locator('[data-testid^="doctor-demo-row-"]')).toHaveCount(expected.length);
              for (const item of expected) await expect(row(page, item)).toHaveCount(1);
            }
            await page.getByTestId('doctor-demo-filter-Todos').click();
            const query = module.section === 'professional-office' ? 'ROMA' : module.section === 'professional-insurers' ? 'axa' : 'LUCIA';
            const expected = data.items.filter(item => normalize([item.title, item.subtitle, item.meta, item.status ?? ''].join(' ')).includes(normalize(query)));
            expect(expected.length).toBeGreaterThan(0);
            await page.getByTestId('doctor-demo-search').fill(query);
            await expect(page.locator('[data-testid^="doctor-demo-row-"]')).toHaveCount(expected.length);
            const selectedCategory = expected[0].category;
            await page.getByTestId(`doctor-demo-filter-${selectedCategory}`).click();
            await detail(page, expected[0]);
            await page.getByTestId('archive-detail-back').click();
            await expect(page.getByTestId('doctor-demo-search')).toHaveValue(query);
            await expect(page.getByTestId(`doctor-demo-filter-${selectedCategory}`)).toHaveAttribute('aria-pressed', 'true');
            await page.getByTestId('doctor-demo-clear-search').click();
            await expect(page.getByTestId('doctor-demo-search')).toHaveValue('');
            await page.getByTestId('doctor-demo-filter-Todos').click();
            await expect(page.locator('[data-testid^="doctor-demo-row-"]')).toHaveCount(data.items.length);
            await page.getByTestId('doctor-demo-search').fill('no-existe-xyz-000');
            await expect(page.getByTestId('doctor-demo-empty')).toBeVisible();
            await expect(page.getByTestId('doctor-demo-count')).toHaveText('0 registros');
            await page.getByRole('button', { name: 'Mostrar todos', exact: true }).click();
            await expect(page.getByTestId('doctor-demo-search')).toHaveValue('');
            await expect(page.locator('[data-testid^="doctor-demo-row-"]')).toHaveCount(data.items.length);
            await noOverflow(page);
            expect(await saved(page)).toEqual(original);
            result.push({ width, section: module.section, records: data.items.length, firstLastDetails: true, allFilters: true, searchAccentCase: true, emptyClearRecovery: true, backPreservesQueryFilter: true, noOverflow: true, unchangedStore: true });
            await page.getByTestId('doctor-module-back-home').click();
            await expect(page).toHaveURL(url => url.pathname === '/');
            await homeTab(page, tab);
          }
        }
        expect(errors).toEqual([]);
        expect(external).toEqual([]);
        await page.getByTestId('header-profile').click();
        await page.getByTestId('profile-select-owner').click();
        await expect(page.getByTestId('profile-drawer')).toHaveCount(0);
        await expect.poll(async () => (await saved(page)).profile.id).toBe(seed.profile.id);
        await page.goto(`${origin}/professional-patients`);
        await expect(page.getByTestId('doctor-module-select-profile')).toBeVisible();
        await expect(page.getByTestId('doctor-demo-list')).toHaveCount(0);
        result.push({ width, patientGuard: true, externalRequests: external, pageErrors: errors });
      } catch (error) {
        await page.screenshot({ path: `${output}/failure-${active}.png` });
        throw error;
      } finally { await context.close(); }
    }
    await writeFile(`${output}/result.json`, JSON.stringify({ passed: true, staticOnly: false, scenarios: result }, null, 2));
    console.log(JSON.stringify({ passed: true, moduleScenarios: result.filter(row => row.section).length, profileGuardScenarios: 2, screenshots: 32, unchangedStore: true, externalRequests: 0, pageErrors: 0 }));
  } finally {
    await writeFile(`${output}/partial-result.json`, JSON.stringify(result, null, 2));
    await browser.close();
  }
}

main().catch(error => { console.error(error.stack); process.exitCode = 1; });
