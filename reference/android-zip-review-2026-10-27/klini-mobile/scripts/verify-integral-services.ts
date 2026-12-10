import { chromium, expect, type Page } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';
import type { AppState } from '../src/domain/types';
import type { ManagedDoctorProfile } from '../src/domain/managedProfiles';

// Isolated browser fixtures only. This never changes the simulator or contacts a hospital.
const origin = process.env.KLINI_QA_ORIGIN ?? 'http://127.0.0.1:8102';
const output = 'test-results/integral-services';
const professional: ManagedDoctorProfile = {
  id: 'demo-sofia-medical-oncology-v1', name: 'Sofía Martínez', kind: 'Profesional de la salud',
  professionalType: 'doctor', licenseNumber: '111111', specialty: 'Oncología Médica', demo: 'sofia-medical-oncology-v1',
};
const state = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!) as AppState, STORAGE_KEY);
const tomorrow = (() => { const date = new Date(); date.setDate(date.getDate() + 1); return date.toLocaleDateString('sv-SE'); })();
type Kind = 'parenteral' | 'oncology' | 'antibiotics';

async function selectProfile(page: Page, owner = false) {
  await page.getByTestId('header-profile').click();
  await page.getByTestId(owner ? 'profile-select-owner' : `profile-select-${professional.id}`).click();
  await expect(page.getByTestId('profile-drawer')).toHaveCount(0);
  await expect.poll(async () => (await state(page)).profile.id).toBe(owner ? 'patient-sofia' : professional.id);
}

async function openService(page: Page) {
  await page.getByTestId('header-menu').click();
  await page.getByTestId('nav-professional-services').click();
  await expect(page.getByTestId('integral-home')).toBeVisible();
}

async function chooseHospital(page: Page, exerciseSearch = false) {
  await page.getByTestId('integral-central').click();
  const search = page.getByTestId('integral-hospital-search');
  if (exerciseSearch) {
    await search.fill('qqq sin coincidencias');
    await expect(page.getByText('Hospital del Valle', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Hospital del Parque', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Hospital del Centro', { exact: true })).toHaveCount(0);
    await search.fill('VÁLLE');
    await expect(page.getByText('Hospital del Valle', { exact: true })).toBeVisible();
  }
  await page.getByText('Hospital del Valle', { exact: true }).click();
}

async function fillForm(page: Page, kind: Kind, prescription: Uint8Array) {
  await page.getByTestId(`integral-kind-${kind}`).click();
  const form = page.getByTestId('integral-form-popup');
  await expect(form).toBeVisible();
  await expect(form).toHaveAttribute('aria-modal', 'true');
  await assertFits(page, 'integral-form-popup');
  await page.keyboard.press('Tab');
  expect(await form.evaluate(element => element.contains(document.activeElement))).toBe(true);
  await page.getByTestId('integral-form-review').click();
  await expect(page.getByTestId('integral-form-error')).toBeVisible();
  await page.getByTestId('integral-form-patient').click();
  await page.getByTestId('integral-patient-search').fill('1042');
  await page.getByText(/EXP-1042/).click();
  await page.getByTestId('integral-form-date').click();
  await page.getByTestId('integral-date-input').fill(tomorrow);
  await page.getByTestId('integral-date-done').click();
  await page.getByTestId('integral-form-time').fill('10:00');
  await page.getByTestId('integral-form-prescribed').fill(`Texto ficticio de prescripción para QA: ${kind}.`);
  if (kind === 'parenteral') await page.getByTestId('integral-form-bags').fill('2');
  if (kind === 'oncology') {
    await page.getByTestId('integral-form-cycle').fill('1');
    await page.getByTestId('integral-form-cycle-day').fill('1');
  }
  if (kind === 'antibiotics') await page.getByTestId('integral-form-treatment-period').fill('Periodo ficticio según prescripción adjunta.');
  await page.getByTestId('integral-form-review').click();
  await expect(page.getByTestId('integral-form-error')).toBeVisible();
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('integral-form-attachment').click();
  await (await chooser).setFiles({ name: 'Prescripcion-demo.pdf', mimeType: 'application/pdf', buffer: Buffer.from(prescription) });
  await expect(form).toContainText('Prescripcion-demo.pdf');
  await page.getByTestId('integral-form-review').click();
  await expect(page.getByTestId('integral-review')).toBeVisible();
  await expect(page.getByTestId('integral-form-popup')).toHaveCount(0);
  await expect(page.getByTestId('integral-review')).toContainText('Hospital del Valle');
  await expect(page.getByTestId('integral-review')).toContainText('EXP-1042');
  await expect(page.getByTestId('integral-review')).toContainText('Prescripcion-demo.pdf');
  await expect(page.getByTestId('integral-review')).toContainText(`Texto ficticio de prescripción para QA: ${kind}.`);
}

async function assertFits(page: Page, id: string) {
  const bounds = await page.getByTestId(id).boundingBox();
  const viewport = page.viewportSize()!;
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(-1);
  expect(bounds!.y).toBeGreaterThanOrEqual(-1);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
}

async function main() {
  await mkdir(output, { recursive: true });
  const pdf = await PDFDocument.create();
  pdf.addPage([300, 200]).drawText('Documento ficticio de QA. No es una prescripcion medica.', { x: 12, y: 150, size: 8 });
  const prescription = await pdf.save();
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  try {
    for (const width of [390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: width === 320 ? 640 : 844 }, reducedMotion: 'reduce' });
      const errors: string[] = [], external: string[] = [], remoteMutations: string[] = [];
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (['http:', 'https:'].includes(url.protocol) && !['GET', 'HEAD', 'OPTIONS'].includes(route.request().method())) remoteMutations.push(route.request().method() + ' ' + url.pathname);
        if (!['http:', 'https:'].includes(url.protocol) || ['127.0.0.1', 'localhost'].includes(url.hostname)) return route.continue();
        external.push(route.request().method() + ' ' + url.origin);
        return route.abort();
      });
      await context.addInitScript(({ key, seed, profile }) => {
        if (!localStorage.getItem(key)) {
          localStorage.setItem(key, JSON.stringify(seed));
          localStorage.setItem('klini-managed-profiles-v1:patient-sofia', JSON.stringify([profile]));
        }
      }, { key: STORAGE_KEY, seed: createDemoState(), profile: professional });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      try {
        await page.goto(origin, { timeout: 120000 });
        await expect(page.getByTestId('menu-agenda')).toBeVisible({ timeout: 120000 });
        await page.goto(origin + '/professional-services');
        await expect(page.getByText('Selecciona tu perfil profesional', { exact: true })).toBeVisible();
        await expect(page.getByTestId('integral-home')).toHaveCount(0);
        await page.goto(origin);
        await selectProfile(page);
        await openService(page);
        await page.screenshot({ path: `${output}/home-${width}.png` });
        for (const [index, kind] of (['parenteral', 'oncology', 'antibiotics'] as const).entries()) {
          await chooseHospital(page, index === 0);
          if (index === 0) {
            await page.getByTestId('integral-change-hospital').click();
            await expect(page.getByTestId('integral-hospital-search')).toBeVisible();
            await page.getByText('Hospital del Valle', { exact: true }).click();
            await page.getByTestId('integral-kind-parenteral').click();
            await page.getByTestId('integral-form-prescribed').fill('Borrador ficticio que no se registra.');
            await page.keyboard.press('Escape');
            await expect(page.getByTestId('integral-form-popup')).toHaveCount(0);
            expect((await state(page)).integralServiceRequests ?? []).toEqual([]);
          }
          await fillForm(page, kind, prescription);
          await assertFits(page, 'integral-panel');
          await expect(page.getByTestId('integral-send')).toBeInViewport();
          await page.getByTestId('integral-edit').click();
          await expect(page.getByTestId('integral-form-prescribed')).toHaveValue(`Texto ficticio de prescripción para QA: ${kind}.`);
          await expect(page.getByTestId('integral-form-popup')).toContainText('Prescripcion-demo.pdf');
          await page.screenshot({ path: `${output}/${kind}-form-${width}.png` });
          await page.getByTestId('integral-form-review').click();
          await page.screenshot({ path: `${output}/${kind}-review-${width}.png` });
          if (index === 0) {
            await page.evaluate(key => {
              const original = Storage.prototype.setItem;
              let fail = true;
              Storage.prototype.setItem = function (storageKey: string, value: string) {
                if (this === localStorage && storageKey === key && fail) {
                  fail = false;
                  throw new DOMException('Synthetic single persistence failure', 'QuotaExceededError');
                }
                original.call(this, storageKey, value);
              };
            }, STORAGE_KEY);
            await page.getByTestId('integral-send').click();
            await expect(page.getByTestId('integral-error')).toBeVisible();
            await expect(page.getByText('Solicitud registrada', { exact: true })).toHaveCount(0);
            expect((await state(page)).integralServiceRequests ?? []).toEqual([]);
            await expect(page.getByTestId('integral-review')).toContainText('Prescripcion-demo.pdf');
          }
          await page.getByTestId('integral-send').evaluate(button => {
            (button as HTMLElement).click();
            (button as HTMLElement).click();
          });
          await expect(page.getByText('Solicitud registrada', { exact: true })).toBeVisible();
          await expect.poll(async () => (await state(page)).integralServiceRequests?.length ?? 0).toBe(index + 1);
          await page.screenshot({ path: `${output}/${kind}-success-${width}.png` });
          await page.getByTestId('integral-finish').click();
          await expect(page.getByTestId('integral-home')).toBeVisible();
        }
        const before = (await state(page)).integralServiceRequests!;
        expect(before).toHaveLength(3);
        expect(new Set(before.map(request => request.id)).size).toBe(3);
        expect((await state(page)).records).toEqual([]);
        await page.reload();
        await expect(page.getByTestId('integral-home')).toBeVisible();
        for (const request of before) await expect(page.getByTestId(`integral-request-${request.id}`)).toBeVisible();
        expect((await state(page)).integralServiceRequests).toEqual(before);
        await page.getByTestId(`integral-request-${before[0].id}`).click();
        await expect(page.getByTestId('integral-send')).toHaveCount(0);
        const download = page.waitForEvent('download');
        await page.getByTestId('integral-prescription-open').click();
        const downloaded = await download;
        expect(downloaded.suggestedFilename()).toBe('Prescripcion-demo.pdf');
        expect(await readFile((await downloaded.path())!)).toEqual(Buffer.from(prescription));
        await page.getByTestId('integral-back').click();
        await page.getByTestId('integral-close').click();
        await selectProfile(page, true);
        expect((await state(page)).integralServiceRequests ?? []).toEqual([]);
        await selectProfile(page);
        expect((await state(page)).integralServiceRequests).toEqual(before);
        expect(errors).toEqual([]);
        expect(external).toEqual([]);
        expect(remoteMutations).toEqual([]);
        console.log(`PASS ${width}px: professional guard, hospital search/change, all three forms, required inputs/attachment, edit, one save on repeated tap, persistence/history, profile isolation, no remote requests or JS errors.`);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
