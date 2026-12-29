import { chromium, expect, type Browser, type Page, type Locator } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';

const origin = 'http://127.0.0.1:8102';
const output = 'test-results/insurance-public-private-20261227';
const demoId = 'demo-public-coverage-imss-bienestar';
const publicRow = (id: string) => `insurance-public-select-${id}`;
const publicCard = (id: string) => `insurance-public-card-${id}`;
const click = async (p: Page, id: string) => { await p.getByTestId(id).scrollIntoViewIfNeeded(); await p.getByTestId(id).click(); };
const stored = (p: Page) => p.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
async function capture(p: Page, name: string) { await p.screenshot({ path: `${output}/${name}.png` }); }
async function fits(p: Page, ids: string[]) {
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(p.viewportSize()!.width);
  for (const id of ids) {
    const box = await p.getByTestId(id).boundingBox(); expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(-.5); expect(box!.x + box!.width).toBeLessThanOrEqual(p.viewportSize()!.width + .5);
  }
}
async function target(p: Page, id: string) { const box = await p.getByTestId(id).boundingBox(); expect(box!.width).toBeGreaterThanOrEqual(44); expect(box!.height).toBeGreaterThanOrEqual(44); }
async function loadedLocalImage(n: Locator) {
  await expect.poll(() => n.evaluate(el => {
    const image = el instanceof HTMLImageElement ? el : el.querySelector('img'); return image?.naturalWidth ?? 0;
  })).toBeGreaterThan(0);
  return n.evaluate(el => {
    const image = el instanceof HTMLImageElement ? el : el.querySelector('img')!;
    return { src: image.currentSrc || image.src, width: image.naturalWidth, height: image.naturalHeight };
  }).then(info => { expect(new URL(info.src).origin).toBe(origin); return info; });
}
async function summary(p: Page) {
  await expect(p.getByTestId('insurance-service-coverage')).toBeVisible(); await expect(p.getByTestId('insurance-service-network')).toBeVisible();
  await expect(p.locator('[data-testid^="insurance-service-"]')).toHaveCount(2);
}
async function setup(browser: Browser, width: number, seed = createDemoState(), customProfile = false) {
  const context = await browser.newContext({ viewport: { width, height: width === 320 ? 640 : 844 }, timezoneId: 'America/Mexico_City', reducedMotion: 'reduce', serviceWorkers: 'block' });
  context.setDefaultTimeout(8000);
  const errors: string[] = [], external: string[] = [], oldMapRequests: string[] = [], mutations: string[] = [];
  await context.route('**/*', route => {
    const request = route.request(), url = new URL(request.url());
    if (request.method() !== 'GET') { mutations.push(request.method() + ' ' + url.pathname); return route.abort(); }
    if (url.origin === origin || !['http:', 'https:'].includes(url.protocol)) return route.continue();
    if (url.hostname.endsWith('tile.openstreetmap.org')) oldMapRequests.push(url.hostname); else external.push(url.origin + url.pathname);
    return route.abort();
  });
  await context.addInitScript(({ key, seed, customProfile }) => {
    if (window !== window.top || localStorage.getItem(key)) return;
    localStorage.setItem(key, JSON.stringify(seed));
    if (customProfile) localStorage.setItem('klini-managed-profiles-v1:patient-sofia', JSON.stringify([
      { id: 'demo-mateo', name: 'Mateo Salinas', kind: 'Niño' }, { id: 'demo-valentina', name: 'Valentina Salinas', kind: 'Niña' },
      { id: 'demo-max', name: 'Max', kind: 'Mascota' }, { id: 'demo-luna', name: 'Luna', kind: 'Mascota' },
      { id: 'qa-public-new-profile', name: 'Persona Nueva', kind: 'Adulto' },
    ]));
  }, { key: STORAGE_KEY, seed, customProfile });
  const p = await context.newPage(); p.on('pageerror', error => errors.push(error.message));
  await p.goto(origin, { timeout: 120000 }); await expect(p.getByTestId('menu-insurance')).toBeVisible({ timeout: 120000 });
  await click(p, 'menu-insurance'); await expect(p.getByTestId('insurance-private-home')).toBeVisible();
  return { context, p, errors, external, oldMapRequests, mutations };
}

async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const reports: unknown[] = [], failures: unknown[] = [];
  try {
    for (const width of [390, 320]) {
      const session = await setup(browser, width); const { context, p, errors, external, oldMapRequests, mutations } = session; let stage = 'private-default';
      try {
        const before = await stored(p), seed = createDemoState();
        await expect(p.getByTestId('insurance-type-private')).toHaveAttribute('aria-selected', 'true'); await expect(p.getByTestId('insurance-type-public')).toHaveAttribute('aria-selected', 'false');
        await expect(p.getByTestId('insurance-home-card-policy-demo-holder')).toHaveText(seed.policies[0].holder.toLocaleUpperCase('es'));
        await expect(p.getByTestId('insurance-home-card-policy-demo-number')).toHaveText('Póliza ••••6001');
        await expect(p.getByTestId('insurance-private-home')).toContainText('GMM Corporativo Plus'); await expect(p.getByTestId('insurance-expiry-policy-demo')).toContainText('12 Dic 2026');
        const privateLogos = [];
        for (const suffix of ['klini-logo', 'insurer-logo-axa']) privateLogos.push(await loadedLocalImage(p.getByTestId('insurance-home-card-policy-demo-' + suffix)));
        await fits(p, ['insurance-coverage-tabs', 'insurance-home-card-policy-demo']);
        for (const id of ['insurance-type-private', 'insurance-type-public', 'insurance-add-policy', 'insurance-new']) await target(p, id);
        await capture(p, `private-${width}`);
        stage = 'private-navigation-row';
        await click(p, 'insurance-select-policy-demo'); await summary(p);
        await click(p, 'insurance-service-coverage'); await expect(p.getByTestId('insurance-popup')).toBeVisible();
        await click(p, 'insurance-coverage-hospitalization'); await expect(p.getByTestId('insurance-service-detail')).toContainText(seed.policies[0].coverage);
        await click(p, 'insurance-popup-back'); await click(p, 'insurance-popup-close'); await summary(p); await click(p, 'insurance-detail-back');
        stage = 'private-navigation-card';
        await p.getByTestId('insurance-home-card-policy-demo').scrollIntoViewIfNeeded();
        const cardBox = (await p.getByTestId('insurance-home-card-policy-demo').boundingBox())!;
        await p.mouse.click(cardBox.x + cardBox.width / 2, cardBox.y + cardBox.height / 2); await summary(p);
        await click(p, 'insurance-service-network'); await expect(p.getByTestId('insurance-network-popup')).toBeVisible();
        await p.getByTestId('insurance-network-popup').getByTestId('directory-close').click(); await summary(p); await click(p, 'insurance-detail-back');
        stage = 'private-add-existing-flows';
        await click(p, 'insurance-add-policy'); await expect(p.getByTestId('insurance-insurer')).toBeVisible(); await click(p, 'insurance-detail-back');
        await expect(p.getByTestId('insurance-private-home')).toBeVisible();
        await click(p, 'insurance-new'); await expect(p.locator('[data-testid^="insurance-plan-"]')).not.toHaveCount(0); await click(p, 'insurance-detail-back'); await expect(p.getByTestId('insurance-private-home')).toBeVisible();
        stage = 'tabs-keyboard';
        await p.getByTestId('insurance-type-public').focus(); await p.keyboard.press('Space'); await expect(p.getByTestId('insurance-public-home')).toBeVisible();
        await p.getByTestId('insurance-type-private').focus(); await p.keyboard.press('Enter'); await expect(p.getByTestId('insurance-private-home')).toBeVisible();
        await click(p, 'insurance-type-public'); await expect(p.getByTestId('insurance-type-public')).toHaveAttribute('aria-selected', 'true'); await expect(p.getByTestId('insurance-type-private')).toHaveAttribute('aria-selected', 'false');
        stage = 'public-card';
        await expect(p.getByTestId(publicRow(demoId))).toHaveCount(1); await expect(p.getByTestId(publicCard(demoId) + '-holder')).toHaveText('SOFÍA MARTÍNEZ');
        const publicLogos = [];
        for (const suffix of ['klini-logo', 'institution-symbol', 'institution-logo']) publicLogos.push(await loadedLocalImage(p.getByTestId(publicCard(demoId) + '-' + suffix)));
        await expect(p.getByTestId(publicCard(demoId))).toContainText('Cobertura pública'); await expect(p.getByTestId(publicCard(demoId))).toContainText('Servicios públicos de salud'); await expect(p.getByTestId(publicCard(demoId))).toContainText('Ver datos');
        await fits(p, ['insurance-coverage-tabs', publicCard(demoId), 'insurance-public-add']); await target(p, 'insurance-public-add'); await capture(p, `public-${width}`);
        stage = 'public-details';
        const rowBox = (await p.getByTestId(publicRow(demoId)).boundingBox())!;
        await p.mouse.click(rowBox.x + rowBox.width / 2, rowBox.y + 25);
        await expect(p.getByTestId('public-coverage-details')).toBeVisible();
        await expect(p.getByTestId('public-coverage-detail-institution')).toHaveText('IMSS Bienestar'); await expect(p.getByTestId('public-coverage-detail-holder')).toHaveText('Sofía Martínez');
        await expect(p.getByTestId('public-coverage-details')).not.toContainText(/CURP|NSS|Vigencia|\d{8}/i); await fits(p, ['public-coverage-details']); await capture(p, `details-${width}`);
        await click(p, 'insurance-detail-back'); await p.getByTestId(publicCard(demoId)).scrollIntoViewIfNeeded(); const publicBox = (await p.getByTestId(publicCard(demoId)).boundingBox())!;
        await p.mouse.click(publicBox.x + publicBox.width / 2, publicBox.y + publicBox.height - 18); await expect(p.getByTestId('public-coverage-detail-institution')).toHaveText('IMSS Bienestar'); await click(p, 'insurance-detail-back');
        stage = 'public-add-cancel';
        await click(p, 'insurance-public-add'); await expect(p.getByTestId('public-coverage-holder')).toHaveText('Sofía Martínez'); await expect(p.getByTestId('public-coverage-add').locator('input')).toHaveCount(0);
        await expect(p.getByTestId('public-coverage-institution-imss-bienestar')).toBeDisabled(); await expect(p.getByTestId('public-coverage-institution-imss')).toHaveAttribute('aria-checked', 'true');
        for (const id of ['public-coverage-save', 'public-coverage-institution-imss-bienestar', 'public-coverage-institution-imss', 'public-coverage-institution-issste']) await target(p, id);
        await fits(p, ['public-coverage-add', 'public-coverage-save']); await capture(p, `add-${width}`);
        await click(p, 'public-coverage-institution-issste'); await p.keyboard.press('Escape'); await expect(p.getByTestId(publicRow(demoId))).toHaveCount(1); await expect(p.locator('[data-testid^="insurance-public-select-"]')).toHaveCount(1);
        await click(p, 'insurance-public-add'); await click(p, 'public-coverage-institution-issste'); await click(p, 'insurance-detail-back'); await expect(p.locator('[data-testid^="insurance-public-select-"]')).toHaveCount(1);
        stage = 'public-add-save';
        await click(p, 'insurance-public-add'); await expect(p.getByTestId('public-coverage-institution-imss')).toHaveAttribute('aria-checked', 'true'); await click(p, 'public-coverage-save');
        await expect(p.locator('[data-testid^="insurance-public-select-"]')).toHaveCount(2); await expect(p.getByTestId(publicCard('demo-public-coverage-imss') + '-institution-logo')).toHaveCount(0); await expect(p.getByTestId(publicCard('demo-public-coverage-imss') + '-institution-name')).toHaveText('IMSS');
        await click(p, 'insurance-public-add'); await expect(p.getByTestId('public-coverage-institution-imss')).toBeDisabled(); await expect(p.getByTestId('public-coverage-institution-issste')).toHaveAttribute('aria-checked', 'true'); await click(p, 'public-coverage-save');
        await expect(p.locator('[data-testid^="insurance-public-select-"]')).toHaveCount(3); await click(p, 'insurance-public-add'); await expect(p.getByTestId('public-coverage-all-added')).toHaveText('Ya agregaste estas instituciones.'); await expect(p.getByTestId('public-coverage-save')).toBeDisabled();
        for (const id of ['imss-bienestar', 'imss', 'issste']) await expect(p.getByTestId('public-coverage-institution-' + id)).toBeDisabled();
        await capture(p, `all-added-${width}`); await click(p, 'insurance-detail-back'); await click(p, 'insurance-type-private');
        await expect(p.getByTestId('insurance-home-card-policy-demo-holder')).toHaveText(seed.policies[0].holder.toLocaleUpperCase('es')); expect(await stored(p)).toBe(before);
        stage = 'public-reset';
        await click(p, 'insurance-close'); await click(p, 'menu-insurance'); await expect(p.getByTestId('insurance-type-private')).toHaveAttribute('aria-selected', 'true'); await click(p, 'insurance-type-public'); await expect(p.locator('[data-testid^="insurance-public-select-"]')).toHaveCount(1); expect(await stored(p)).toBe(before);
        expect(errors).toEqual([]); expect(external).toEqual([]); expect(mutations).toEqual([]);
        reports.push({ width, passed: true, privateLogos, publicLogos, oldMapRequests: oldMapRequests.length, errors, external, mutations, checks: 'default; policy consistency; row/card coverage/network navigation; private add/explore return; tab keyboard/aria; local public logos; details; readonly holder; cancel/Escape; add IMSS/ISSSTE; duplicate/all-added disabled; private state unchanged; reset; 44-point targets; no overflow' });
      } catch (error) { await capture(p, `failure-${width}`).catch(() => {}); const failure = { width, stage, error: String(error), errors, external, mutations }; failures.push(failure); console.log(JSON.stringify(failure)); }
      finally { await context.close(); }
    }
    const session = await setup(browser, 320, createDemoState(), true); let stage = 'profile-isolation';
    try {
      const { p } = session; const before = JSON.parse((await stored(p))!);
      await click(p, 'insurance-close');
      for (const [id, name] of [['demo-mateo', 'Mateo Salinas'], ['demo-valentina', 'Valentina Salinas'], ['demo-max', 'Max'], ['demo-luna', 'Luna'], ['qa-public-new-profile', 'Persona Nueva']] as const) {
        await click(p, 'header-profile'); await click(p, 'profile-select-' + id); await expect(p.getByTestId('profile-drawer')).toHaveCount(0); await click(p, 'menu-insurance'); await click(p, 'insurance-type-public');
        await expect(p.getByTestId('insurance-public-empty')).toBeVisible(); await expect(p.getByTestId('insurance-public-home')).not.toContainText('Sofía');
        await click(p, 'insurance-public-add'); await expect(p.getByTestId('public-coverage-holder')).toHaveText(name); await expect(p.getByTestId('public-coverage-institution-imss-bienestar')).toBeEnabled();
        if (id === 'qa-public-new-profile') await capture(p, 'new-profile-add-320'); await click(p, 'insurance-close');
      }
      await click(session.p, 'header-profile'); await click(session.p, 'profile-select-owner'); await click(session.p, 'menu-insurance'); await click(session.p, 'insurance-type-public'); await expect(session.p.getByTestId(publicCard(demoId) + '-holder')).toHaveText('SOFÍA MARTÍNEZ');
      const after = JSON.parse((await stored(session.p))!); for (const key of ['profile', 'records', 'appointments', 'policies', 'claims', 'medications', 'messages', 'favorites']) expect(after[key]).toEqual(before[key]);
      expect(session.errors).toEqual([]); expect(session.external).toEqual([]); expect(session.mutations).toEqual([]); reports.push({ profileIsolation: true, familyProfiles: 4, newProfiles: 1, fakeOwnerOnly: true, privateClinicalDataUnchanged: true, passed: true });
    } catch (error) { await capture(session.p, 'failure-profiles').catch(() => {}); failures.push({ stage, error: String(error), errors: session.errors, external: session.external }); }
    finally { await session.context.close(); }
    const longSeed = createDemoState(); longSeed.profile.name = 'Nombre largo de demostración '.repeat(7).trim();
    const long = await setup(browser, 320, longSeed); stage = 'long-holder';
    try {
      await click(long.p, 'insurance-type-public'); await expect(long.p.getByTestId(publicCard(demoId) + '-holder')).toHaveText(longSeed.profile.name.toLocaleUpperCase('es-MX'));
      await fits(long.p, [publicCard(demoId), publicCard(demoId) + '-holder']); await long.p.getByTestId(publicCard(demoId)).scrollIntoViewIfNeeded(); await capture(long.p, 'long-holder-320');
      expect(long.errors).toEqual([]); expect(long.external).toEqual([]); reports.push({ longHolder: longSeed.profile.name.length, width: 320, noOverflow: true, passed: true });
    } catch (error) { await capture(long.p, 'failure-long-holder').catch(() => {}); failures.push({ stage, error: String(error), errors: long.errors }); }
    finally { await long.context.close(); }
    await writeFile(`${output}/result.json`, JSON.stringify({ passed: failures.length === 0, reports, failures, limitations: ['Web Playwright only. Parent owns native simulator QA. Native font scaling was not simulated. Existing OSM tile requests were aborted.'] }, null, 2));
    console.log(JSON.stringify({ passed: failures.length === 0, cases: reports.length, failures, output })); if (failures.length) process.exitCode = 1;
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error instanceof Error ? error.stack : String(error)); process.exitCode = 1; });
