import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { nptCatalog } from '../src/domain/nptDemoCatalog';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';
import type { ManagedDoctorProfile } from '../src/domain/managedProfiles';

const origin = new URL(process.env.KLINI_QA_ORIGIN ?? 'http://127.0.0.1:8102');
const output = 'test-results/hospital-npt';
const doctor: ManagedDoctorProfile = {
  id: 'qa-hospital-npt', name: 'Sofía Martínez', kind: 'Profesional de la salud',
  professionalType: 'doctor', licenseNumber: '111111', specialty: 'Oncología Médica',
};
const newRequest = 'doctor-hospital-new-request-option';
const history = 'doctor-hospital-request-history-option';
const drafts = 'doctor-hospital-drafts-option';
const calculator = 'doctor-hospital-calculate-npt';
const amounts = '[data-testid^="npt-amount-"]';
const readStore = (page: Page) => page.evaluate(key => localStorage.getItem(key), STORAGE_KEY);

async function exercise(browser: Browser, width: number) {
  const viewport = { width, height: width === 390 ? 844 : 640 };
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const errors: string[] = [];
  const external: string[] = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (!['http:', 'https:'].includes(url.protocol) || url.origin === origin.origin) return route.continue();
    external.push(url.origin);
    return route.abort();
  });
  await context.addInitScript(({ key, seed, profile }) => {
    if (window !== window.top || localStorage.getItem(key)) return;
    localStorage.setItem(key, JSON.stringify(seed));
    localStorage.setItem('klini-managed-profiles-v1:' + seed.profile.id, JSON.stringify([profile]));
  }, { key: STORAGE_KEY, seed: createDemoState(), profile: doctor });

  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  const byId = (id: string) => page.getByTestId(id);
  const click = (id: string) => byId(id).click();
  const capture = (stage: string) => page.screenshot({ path: `${output}/${stage}-${width}.png` });

  async function checkStep(index: number) {
    const body = byId('npt-step-' + index);
    await expect(body).toBeVisible();
    for (const id of ['npt-save', 'npt-close', 'npt-next', ...(index > 1 ? ['npt-back'] : [])]) {
      await expect(byId(id)).toBeInViewport({ ratio: 0.98 });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const overflow = await body.evaluate(element => element.scrollWidth - element.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    if (index >= 3) {
      await expect(byId('npt-search')).toHaveCount(0);
      await expect(body.getByText(/^\d+ opciones?$/)).toHaveCount(0);
      await expect(byId('npt-added')).toHaveCount(0);
      await expect(byId('npt-all')).toHaveCount(0);
      await expect(body.getByText(/Ingresa el volumen indicado/)).toHaveCount(0);
    }
    await capture('step-' + index);
  }

  async function expectRequired(step: number) {
    if (await byId('npt-next').isEnabled()) await click('npt-next');
    await expect(byId('npt-step-' + step)).toBeVisible();
    await expect(byId('npt-step-' + (step + 1))).toHaveCount(0);
  }

  try {
    await page.goto(origin.href, { timeout: 120000 });
    await expect(byId('header-profile')).toBeVisible({ timeout: 120000 });
    await click('header-profile');
    await click('profile-select-' + doctor.id);
    await expect(byId('profile-drawer')).toHaveCount(0);
    await click('home-tab-archive');
    await click('menu-professional-hospitals');
    await click('doctor-hospitals-row-demo-hospital-1');
    await click('doctor-hospital-integral-services');
    await expect(byId('doctor-hospital-service-parenteral')).toHaveAccessibleName('Mezcla de NPT');
    await capture('services');
    for (const [id, name] of [['antibiotics', 'Mezcla de Antibiótico'], ['oncology', 'Mezcla de Quimioterapia']]) {
      const service = byId(`doctor-hospital-service-${id}`);
      await expect(service).toHaveAccessibleName(name);
      await service.click();
      await expect(byId('doctor-hospital-active-menu')).toHaveText(name);
      await page.keyboard.press('Escape');
    }
    await click('doctor-hospital-service-parenteral');
    await expect(byId('doctor-hospital-active-menu')).toHaveText('Mezcla de NPT');
    await expect(byId('doctor-module-title')).toHaveText('Hospital San Gabriel');
    const before = await readStore(page);
    const options = [calculator, newRequest, history, drafts];
    const labels = ['Calcular NPT', 'Nueva solicitud de mezcla', 'Solicitudes enviadas', 'Borradores'];
    let lastY = 0;
    for (const [index, option] of options.entries()) {
      await expect(byId(option)).toHaveAccessibleName(labels[index]);
      const y = (await byId(option).boundingBox())!.y;
      expect(y).toBeGreaterThan(lastY);
      lastY = y;
    }
    await capture('menu');
    await click(calculator);
    await expect(byId('npt-calculator')).toContainText('demostración');
    await page.keyboard.press('Escape');
    await click(drafts);
    await expect(byId('doctor-hospital-active-menu')).toHaveText('Borradores');
    await expect(byId('doctor-hospital-request-history-empty')).toContainText('no hay borradores');
    await page.keyboard.press('Escape');

    await click(newRequest);
    await byId('npt-firstName').fill('Borrador descartado');
    await click('npt-close');
    await click('npt-discard');
    await click(history);
    await expect(byId('doctor-hospital-active-menu')).toHaveText('Solicitudes enviadas');
    await expect(byId('npt-history-0')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await click(newRequest);
    await checkStep(1);
    await click('npt-birth');
    await expect(byId('npt-date-done')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(byId('npt-date-done')).toHaveCount(0);
    await click('npt-sex');
    await click('npt-option-2');
    await expect(byId('npt-sex')).toContainText('Sin especificar');
    await click('npt-sex');
    await click('npt-option-0');
    await expect(byId('npt-weight')).toHaveValue('');
    await expectRequired(1);
    await byId('npt-firstName').fill('Alma');
    await byId('npt-lastName').fill('Torres');
    await byId('npt-weight').fill('60');
    await click('npt-save');
    await expect(byId('doctor-hospital-active-menu')).toHaveText('Borradores');
    await expect(byId('npt-edit-0')).toHaveText('Ver/Editar');
    await expect(byId('npt-history-0')).toContainText(/\d{2}\/\d{2}\/\d{4} · \d{2}:\d{2}/);
    await page.keyboard.press('Escape');
    await click(history);
    await expect(byId('doctor-hospital-request-history-empty')).toBeVisible();
    await page.keyboard.press('Escape');
    await click(drafts);
    await expect(byId('npt-history-0')).toContainText('Alma');
    await click('npt-edit-0');
    await expect(byId('npt-firstName')).toHaveValue('Alma');
    await expect(byId('npt-weight')).toHaveValue('60');
    await byId('npt-firstName').fill('Ana');
    await click('npt-next');

    await checkStep(2);
    await click('npt-route');
    await click('npt-option-1');
    await expect(byId('npt-route')).toContainText('Periférica');
    await click('npt-route');
    await click('npt-option-0');
    await expectRequired(2);
    await click('npt-type');
    await click('npt-option-0');
    await click('npt-back');
    await expect(byId('npt-weight')).toHaveValue('60');
    await click('npt-next');
    await click('npt-next');

    for (const [index, group] of [[3, 'macros'], [4, 'electrolytes'], [5, 'additives']] as const) {
      await checkStep(index);
      const count = nptCatalog[group].length;
      const rows = page.locator(amounts);
      await expect(rows).toHaveCount(count);
      await rows.first().fill('1');
      if (index === 3) {
        await click('npt-save');
        await expect(byId('doctor-hospital-active-menu')).toHaveText('Borradores');
        await expect(byId('npt-history-0')).toContainText('Ana');
        await expect(byId('npt-history-1')).toHaveCount(0);
        await click('npt-edit-0');
        await expect(byId('npt-step-1')).toBeVisible();
        await click('npt-next');
        await expect(byId('npt-type')).toContainText('Adulto');
        await click('npt-next');
        await expect(byId('npt-step-3')).toBeVisible();
        await expect(rows.first()).toHaveValue('1');
      }
      if (index === 5) {
        await expect(rows).toHaveCount(count);
        await expect(rows.first()).toHaveValue('1');
        await click('npt-infusion-set');
        await capture('infusion-set');
      }
      await click('npt-next');
    }

    await checkStep(6);
    await expect(page.locator(amounts)).toHaveCount(nptCatalog.diluents.length);
    await page.locator(amounts).first().fill('1');
    for (let i = 1; i <= 6; i++) await expect(byId('npt-summary-' + i)).toBeVisible();
    await byId('npt-summary-6').scrollIntoViewIfNeeded();
    await expect(byId('npt-next')).toBeInViewport({ ratio: 0.98 });
    await click('npt-next');
    await expect(byId('npt-review')).toBeVisible();
    await expect(byId('npt-save')).toHaveText('Guardar borrador');
    await expect(byId('npt-confirm')).toHaveAccessibleName('Enviar');
    for (const id of ['npt-back', 'npt-save', 'npt-confirm']) {
      await expect(byId(id)).toBeInViewport({ratio: 0.98});
    }
    await capture('review');
    await expect(byId('npt-review')).toContainText('Set de infusiónSí');
    await click('npt-summary-1');
    await expect(byId('npt-firstName')).toHaveValue('Ana');
    await byId('npt-bed').fill('305-A');
    await click('npt-next');
    await expect(byId('npt-review')).toContainText('305-A');
    await click('npt-save');
    await expect(byId('npt-history-0')).toContainText('Ana Torres');
    await page.keyboard.press('Escape');
    await click(newRequest);
    await byId('npt-firstName').fill('Valeria');
    await byId('npt-lastName').fill('Cruz');
    await click('npt-save');
    await expect(byId('npt-history-0')).toContainText('Valeria Cruz');
    await page.keyboard.press('Escape');
    await click(drafts);
    await expect(byId('npt-history-1')).toContainText('Ana Torres');
    await expect(byId('npt-history-2')).toHaveCount(0);
    await capture('drafts');
    await click('npt-edit-1');
    await expect(byId('npt-step-1')).toBeVisible();
    await expect(byId('npt-bed')).toHaveValue('305-A');
    await byId('npt-record').fill('SG-0250');
    for (let step = 1; step <= 6; step++) {
      await expect(byId('npt-step-' + step)).toBeVisible();
      if (step >= 3) await expect(page.locator(amounts).first()).toHaveValue('1');
      await click('npt-next');
    }
    await expect(byId('npt-review')).toContainText('SG-0250');
    await expect(byId('npt-review')).toContainText('Set de infusiónSí');
    await expect(byId('npt-review')).toContainText('305-A');
    await click('npt-confirm');
    await expect(byId('doctor-hospital-active-menu')).toHaveText('Solicitudes enviadas');
    await expect(byId('npt-view-0')).toHaveText('Ver Solicitud');
    await expect(byId('npt-history-0')).toContainText(/\d{2}\/\d{2}\/\d{4} · \d{2}:\d{2}/);
    await expect(byId('npt-history-0')).toContainText('Ana');
    await expect(byId('npt-history-1')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await click(drafts);
    await expect(byId('npt-history-0')).toContainText('Valeria Cruz');
    await expect(byId('npt-history-1')).toHaveCount(0);
    await click('npt-edit-0');
    await expect(byId('npt-firstName')).toHaveValue('Valeria');
    await byId('npt-weight').fill('60');
    await click('npt-next');
    await click('npt-type');
    await click('npt-option-0');
    for (let step = 2; step <= 6; step++) {
      await expect(byId('npt-step-' + step)).toBeVisible();
      await click('npt-next');
    }
    await click('npt-confirm');
    await page.keyboard.press('Escape');
    await click(history);
    await expect(byId('npt-history-0')).toContainText('Valeria Cruz');
    await expect(byId('npt-history-1')).toContainText('Ana Torres');
    await expect(byId('npt-history-2')).toHaveCount(0);
    await capture('history');
    await click('npt-view-0');
    await expect(byId('npt-review')).toContainText('Valeria Cruz');
    await click('npt-close');
    await click('npt-view-1');
    await expect(byId('npt-review')).toBeVisible();
    await expect(byId('npt-review')).toContainText('Ana Torres');
    await expect(byId('npt-review')).toContainText('SG-0250');
    await expect(byId('npt-review')).toContainText('305-A');
    await expect(byId('npt-confirm')).toHaveCount(0);
    await expect(byId('npt-save')).toHaveCount(0);
    await click('npt-return');
    await expect(byId('npt-history-0')).toBeVisible();
    await page.keyboard.press('Escape');
    await click(drafts);
    await expect(byId('doctor-hospital-request-history-empty')).toBeVisible();
    for (const target of [newRequest, 'doctor-hospital-service-antibiotics', 'doctor-hospital-integral-services', 'doctor-hospitals-row-demo-hospital-2']) {
      await page.keyboard.press('Escape');
      await expect(byId(target)).toBeVisible();
    }
    await click('doctor-hospitals-row-demo-hospital-2');
    await click('doctor-hospital-integral-services');
    await click('doctor-hospital-service-parenteral');
    await click(history);
    await expect(byId('doctor-hospital-request-history-empty')).toBeVisible();
    await expect(byId('npt-history-0')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await click(newRequest);
    await expect(byId('doctor-module-title')).toHaveText('Hospital del Valle');
    await expect(byId('npt-step-1')).toBeVisible();
    await expect(byId('npt-weight')).toHaveValue('');
    expect(await readStore(page)).toBe(before);
    expect(errors).toEqual([]);
    expect(external).toEqual([]);
    console.log(`PASS ${width}px · Nutrición parenteral, borrador, 6 pasos, revisión e historial local`);
  } catch (error) {
    await capture('failure').catch(() => undefined);
    throw error;
  } finally {
    await context.close();
  }
}

async function main() {
  if (!['localhost', '127.0.0.1'].includes(origin.hostname)) throw new Error('Esta prueba requiere un servidor local.');
  await mkdir(output, { recursive: true });
  const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({ executablePath: existsSync(chrome) ? chrome : undefined });
  try {
    for (const width of [390, 320]) await exercise(browser, width);
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
