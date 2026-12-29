import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';

const origin = 'http://127.0.0.1:8102';
const output = 'test-results/account-photos-20261217';
const proId = 'demo-sofia-medical-oncology-v1';
const managedKey = 'klini-managed-profiles-v1:patient-sofia';
const members = [
  ['demo-mateo', 'Mateo Salinas'], ['demo-valentina', 'Valentina Salinas'],
  ['demo-max', 'Max'], ['demo-luna', 'Luna'],
] as const;
const click = async (p: Page, id: string) => { const n = p.getByTestId(id); await n.scrollIntoViewIfNeeded(); await n.click(); };
const saved = (p: Page) => p.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
async function openAccount(p: Page) { await click(p, 'header-profile'); await expect(p.getByTestId('profile-drawer')).toBeVisible(); await expect(p.getByTestId('profile-select-' + proId)).toBeVisible(); }
async function image(p: Page, id: string, size: number) {
  const node = p.getByTestId(id); await expect(node).toBeVisible();
  await expect.poll(() => node.evaluate(n => { const i = n.tagName === 'IMG' ? n as HTMLImageElement : n.querySelector('img'); return i?.naturalWidth ?? 0; })).toBe(256);
  const info = await node.evaluate(n => {
    const i = n.tagName === 'IMG' ? n as HTMLImageElement : n.querySelector('img')!;
    return { src: i.currentSrc || i.src, width: i.naturalWidth, height: i.naturalHeight, box: n.getBoundingClientRect().toJSON(), radius: getComputedStyle(n).borderRadius, hidden: n.closest('[aria-hidden="true"]') !== null };
  });
  expect(info.box.width).toBe(size); expect(info.box.height).toBe(size); expect(info.radius).toBe(size / 2 + 'px'); expect(info.hidden).toBe(true);
  expect(new URL(info.src).origin).toBe(origin); return info;
}
async function layout(p: Page) {
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(p.viewportSize()!.width);
  const drawer = p.getByTestId('profile-drawer'); const b = await drawer.boundingBox(); expect(b).not.toBeNull();
  expect(b!.x).toBeGreaterThanOrEqual(-.5); expect(b!.x + b!.width).toBeLessThanOrEqual(p.viewportSize()!.width + .5);
}
async function setup(browser: Browser, width: number, extra?: { unknown?: boolean; failSofia?: boolean }) {
  const errors: string[] = [], external: string[] = [], imageFailures: string[] = [];
  const seed = createDemoState();
  const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 640 }, timezoneId: 'America/Mexico_City', reducedMotion: 'reduce', serviceWorkers: 'block' });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (extra?.failSofia && url.href.includes('account-sofia')) { imageFailures.push(url.pathname); return route.abort(); }
    if (!['http:', 'https:'].includes(url.protocol) || url.origin === origin) return route.continue();
    external.push(url.origin); return route.abort();
  });
  await context.addInitScript(({ key, seed, managedKey, unknown }) => {
    if (window !== window.top || localStorage.getItem(key)) return;
    localStorage.setItem(key, JSON.stringify(seed));
    if (unknown) localStorage.setItem(managedKey, JSON.stringify([{ id: 'qa-custom-profile', name: 'Persona Nueva', kind: 'Adulto' }]));
  }, { key: STORAGE_KEY, seed, managedKey, unknown: !!extra?.unknown });
  const p = await context.newPage(); p.on('pageerror', e => errors.push(e.message));
  await p.goto(origin, { timeout: 120000 }); await expect(p.getByTestId('header-profile')).toBeVisible({ timeout: 120000 });
  await openAccount(p); return { context, p, errors, external, imageFailures };
}
async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const reports: unknown[] = [];
  try {
    for (const width of [390, 320]) {
      const { context, p, errors, external } = await setup(browser, width); let stage = 'initial';
      try {
        const before = await saved(p), original = JSON.parse(before!), managedBefore = await p.evaluate(key => localStorage.getItem(key), managedKey);
        const owner = await image(p, 'account-portrait-owner-image', 36);
        const others: Awaited<ReturnType<typeof image>>[] = [];
        for (const [id] of members) others.push(await image(p, 'account-portrait-' + id + '-image', 36));
        const professional = await image(p, 'professional-avatar-' + proId + '-image', 30);
        expect(professional.src).toBe(owner.src); expect(new Set([owner, ...others, professional].map(x => x.src)).size).toBe(5);
        expect((await p.getByTestId('professional-avatar-' + proId).boundingBox())!.width).toBe(44);
        await expect(p.getByTestId('profile-info-avatar')).toHaveAttribute('aria-label', 'Ver información de Sofía Martínez');
        await layout(p); await p.screenshot({ path: `${output}/account-${width}.png` });
        stage = 'information';
        const entries = [['owner', 'Sofía Martínez', owner.src], ...members.map(([id, name], i) => [id, name, others[i].src])] as const;
        for (const [id, name, src] of entries) {
          await click(p, id === 'owner' ? 'profile-info-avatar' : 'profile-info-avatar-' + id);
          await expect(p.getByTestId('profile-info-popup')).toBeVisible(); await expect(p.getByTestId('profile-info-popup')).toContainText(name);
          const photo = await image(p, 'profile-info-portrait-image', 42); expect(photo.src).toBe(src);
          await expect(p.getByTestId('profile-info-popup')).toContainText('No. de Usuario Klini');
          await expect(p.getByTestId('profile-info-popup')).toContainText('Sin asignar');
          const popup = await p.getByTestId('profile-info-popup').boundingBox(); expect(popup!.x).toBeGreaterThanOrEqual(0); expect(popup!.x + popup!.width).toBeLessThanOrEqual(width);
          if (id === 'owner' || id === 'demo-max') { await p.waitForTimeout(400); await p.screenshot({ path: `${output}/info-${id}-${width}.png` }); }
          await click(p, 'profile-info-close'); await expect(p.getByTestId('profile-info-popup')).toHaveCount(0);
        }
        stage = 'edit'; await click(p, 'profile-edit'); await expect(p.getByTestId('profile-edit-popup')).toBeVisible();
        await expect(p.getByTestId('profile-edit-name')).toHaveValue('Sofía Martínez'); await click(p, 'profile-back'); await expect(p.getByTestId('profile-edit-popup')).toHaveCount(0);
        expect(await saved(p)).toBe(before);
        stage = 'professional-selection'; await click(p, 'profile-info-avatar-' + proId); await expect(p.getByTestId('profile-drawer')).toHaveCount(0);
        expect((await image(p, 'header-professional-avatar-image', 30)).src).toBe(owner.src); await expect(p.getByTestId('profile-info-popup')).toHaveCount(0);
        await expect(p.getByTestId('menu-professional-patients')).toBeVisible();
        await p.screenshot({ path: `${output}/selected-medical-${width}.png` });
        stage = 'family-selection';
        for (const [id, name] of [members[0], members[2]]) {
          await openAccount(p); await click(p, 'profile-select-' + id); await expect(p.getByTestId('profile-drawer')).toHaveCount(0);
          const expected = id === 'demo-mateo' ? others[0].src : others[2].src;
          expect((await image(p, 'header-account-portrait-image', 36)).src).toBe(expected);
          await expect(p.getByTestId('header-profile')).toHaveAttribute('aria-label', `Perfil activo: ${name}. Abrir mi perfil`);
        }
        stage = 'restore-owner'; await openAccount(p); await click(p, 'profile-select-owner'); await expect(p.getByTestId('profile-drawer')).toHaveCount(0);
        expect((await image(p, 'header-account-portrait-image', 36)).src).toBe(owner.src);
        const after = JSON.parse((await saved(p))!);
        for (const key of ['profile', 'records', 'appointments', 'policies', 'claims', 'medications', 'messages', 'favorites']) expect(after[key]).toEqual(original[key]);
        expect(await p.evaluate(key => localStorage.getItem(key), managedKey)).toBe(managedBefore);
        expect(errors).toEqual([]); expect(external).toEqual([]);
        reports.push({ width, passed: true, photos: 6, uniqueSources: 5, ownerSharedWithMedical: true, avatarSizes: [36, 30, 44, 42], infoPhotosConsistent: true, editAndSelectionPreserved: true, clinicalDataUnchanged: true, managedProfilesUnchanged: true, noOverflow: true, errors, external });
      } catch (e) { await p.screenshot({ path: `${output}/failure-${width}.png` }).catch(() => {}); await writeFile(`${output}/failure-${width}.json`, JSON.stringify({ stage, errors, external, message: String(e) }, null, 2)); throw e; }
      finally { await context.close(); }
    }
    const unknown = await setup(browser, 320, { unknown: true });
    try {
      await expect(unknown.p.getByTestId('account-portrait-qa-custom-profile-image')).toHaveCount(0);
      await expect(unknown.p.getByTestId('account-portrait-qa-custom-profile')).toHaveText('PN');
      await click(unknown.p, 'profile-info-avatar-qa-custom-profile'); await expect(unknown.p.getByTestId('profile-info-portrait')).toHaveText('PN');
      await expect(unknown.p.getByTestId('profile-info-portrait-image')).toHaveCount(0); await click(unknown.p, 'profile-info-close');
      expect(unknown.errors).toEqual([]); expect(unknown.external).toEqual([]);
      reports.push({ unknownProfile: true, initialsFallback: true, passed: true });
    } finally { await unknown.context.close(); }
    const failed = await setup(browser, 320, { failSofia: true });
    try {
      await expect(failed.p.getByTestId('account-portrait-owner-image')).toHaveCount(0);
      await expect(failed.p.getByTestId('account-portrait-owner')).toHaveText('SM');
      await expect(failed.p.getByTestId('professional-avatar-' + proId + '-image')).toHaveCount(0);
      await expect(failed.p.getByTestId('professional-avatar-' + proId)).toHaveText('SM');
      await click(failed.p, 'profile-info-avatar'); await expect(failed.p.getByTestId('profile-info-portrait-image')).toHaveCount(0);
      await expect(failed.p.getByTestId('profile-info-portrait')).toHaveText('SM');
      await failed.p.screenshot({ path: `${output}/image-error-fallback-320.png` });
      await click(failed.p, 'profile-info-close'); expect(failed.imageFailures.length).toBeGreaterThan(0);
      expect(failed.errors).toEqual([]); expect(failed.external).toEqual([]);
      reports.push({ imageFailure: true, ownerInfoProfessionalFallback: true, passed: true });
    } finally { await failed.context.close(); }
    await writeFile(`${output}/result.json`, JSON.stringify(reports, null, 2)); console.log(JSON.stringify({ passed: true, reports }));
  } finally { await browser.close(); }
}
main().catch(e => { console.error(e.stack); process.exitCode = 1; });
