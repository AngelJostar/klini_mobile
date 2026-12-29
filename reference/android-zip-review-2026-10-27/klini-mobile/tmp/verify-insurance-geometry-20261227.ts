import { chromium, expect, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';

const origin = 'http://127.0.0.1:8102';
const output = 'test-results/insurance-geometry-20261227';
const baseline = process.argv.includes('--baseline');
type Rect = { x: number; y: number; width: number; height: number };
type Geometry = Record<string, Rect | null>;
const privateCard = 'insurance-home-card-policy-demo';
const publicCard = 'insurance-public-card-demo-public-coverage-imss-bienestar';
const privateRow = 'insurance-select-policy-demo';
const publicRow = 'insurance-public-select-demo-public-coverage-imss-bienestar';
const settle = (p: Page, frames = 2) => p.evaluate(async frames => { for (let i = 0; i < frames; i++) await new Promise<void>(resolve => requestAnimationFrame(() => resolve())); }, frames);
async function geometry(p: Page, kind: 'private' | 'public'): Promise<Geometry> {
  return p.evaluate(({ kind, privateCard, publicCard, privateRow, publicRow }) => {
    const node = (id: string) => document.querySelector(`[data-testid="${id}"]`);
    const rect = (el: Element | null | undefined) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
    const card = node(kind === 'private' ? privateCard : publicCard);
    const row = node(kind === 'private' ? 'insurance-policy-header-policy-demo' : 'insurance-public-header-demo-public-coverage-imss-bienestar') ?? node(kind === 'private' ? privateRow : publicRow)?.children[0]?.children[0];
    const logo = node((kind === 'private' ? privateCard : publicCard) + '-klini-logo');
    const heading = Array.from(document.querySelectorAll('[role="heading"]')).find(el => el.textContent === 'Mi seguro');
    return {
      header: rect(heading), panel: rect(node('insurance-panel')), pill: rect(node('insurance-coverage-tabs')),
      privateTab: rect(node('insurance-type-private')), publicTab: rect(node('insurance-type-public')),
      row: rect(row), shield: rect(row?.children[0]), title: rect(row?.children[1]?.children[0]), subtitle: rect(row?.children[1]?.children[1]),
      card: rect(node((kind === 'private' ? privateCard : publicCard) + '-surface') ?? card?.children[0]), cardOuter: rect(card), middle: rect(card?.children[0]?.children[2]), klini: rect(node((kind === 'private' ? privateCard : publicCard) + '-brand') ?? logo?.parentElement?.parentElement), kliniImage: rect(logo),
      holder: rect(node((kind === 'private' ? privateCard : publicCard) + '-holder')),
      add: rect(node(kind === 'private' ? 'insurance-add-policy' : 'insurance-public-add')),
    };
  }, { kind, privateCard, publicCard, privateRow, publicRow });
}
function differences(a: Geometry, b: Geometry) {
  const result: Record<string, Partial<Rect>> = {};
  for (const key of Object.keys(a)) {
    if (!a[key] || !b[key]) continue;
    const delta: Partial<Rect> = {};
    for (const field of ['x', 'y', 'width', 'height'] as const) {
      const value = Math.round((b[key]![field] - a[key]![field]) * 100) / 100;
      if (Math.abs(value) > .5) delta[field] = value;
    }
    if (Object.keys(delta).length) result[key] = delta;
  }
  return result;
}
async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const reports: unknown[] = [], failures: unknown[] = [];
  try {
    for (const width of [390, 320]) {
      const seed = createDemoState();
      const context = await browser.newContext({ viewport: { width, height: width === 320 ? 640 : 844 }, timezoneId: 'America/Mexico_City', reducedMotion: 'no-preference', serviceWorkers: 'block' });
      context.setDefaultTimeout(8000);
      const errors: string[] = [], external: string[] = [], mutations: string[] = [];
      await context.route('**/*', route => { const request = route.request(), url = new URL(request.url()); if (request.method() !== 'GET') { mutations.push(request.method()); return route.abort(); } if (url.origin === origin || !['http:', 'https:'].includes(url.protocol)) return route.continue(); external.push(url.origin); return route.abort(); });
      await context.addInitScript(({ key, seed }) => { if (window === window.top && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(seed)); }, { key: STORAGE_KEY, seed });
      await context.addInitScript('globalThis.__name = function (fn) { return fn; };');
      const p = await context.newPage(); p.on('pageerror', error => errors.push(error.message));
      try {
        await p.goto(origin, { timeout: 120000 }); await p.getByTestId('menu-insurance').click(); await expect(p.getByTestId('insurance-private-home')).toBeVisible(); await settle(p, 20);
        const storedBefore = await p.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
        const privateGeometry = await geometry(p, 'private'); await p.screenshot({ path: `${output}/${baseline ? 'baseline' : 'final'}-private-${width}.png` });
        await p.getByTestId('insurance-type-public').click();
        const firstSwitch: { frameCount: number; geometry: Geometry }[] = [];
        for (const frameCount of [1, 2, 12, 30]) { await settle(p, frameCount); firstSwitch.push({ frameCount, geometry: await geometry(p, 'public') }); }
        await expect(p.getByTestId('insurance-public-home')).toBeVisible();
        const publicGeometry = await geometry(p, 'public'); await p.screenshot({ path: `${output}/${baseline ? 'baseline' : 'final'}-public-${width}.png` });
        const delta = differences(privateGeometry, publicGeometry);
        reports.push({ width, private: privateGeometry, public: publicGeometry, delta, firstSwitch });
        if (!baseline) {
          for (const key of ['header', 'panel', 'pill', 'privateTab', 'publicTab', 'row', 'shield', 'title', 'subtitle', 'card', 'klini', 'kliniImage', 'holder', 'add']) {
            expect(delta[key], `${width}: matching ${key}`).toBeUndefined();
          }
          for (const sample of firstSwitch) {
            const jumps = differences(publicGeometry, sample.geometry);
            for (const key of ['header', 'pill', 'row', 'shield', 'title', 'subtitle', 'card', 'klini', 'holder', 'add']) {
              expect(sample.geometry[key], `${width}: first switch frame ${sample.frameCount} exists ${key}`).not.toBeNull();
              expect(jumps[key], `${width}: first switch frame ${sample.frameCount} stable ${key}`).toBeUndefined();
            }
          }
          const frames: unknown[] = [];
          for (const kind of ['private', 'public', 'private', 'public'] as const) {
            await p.getByTestId('insurance-type-' + kind).click();
            const inactive = p.getByTestId('insurance-' + (kind === 'private' ? 'public' : 'private') + '-home');
            await expect(inactive).toHaveAttribute('aria-hidden', 'true'); await expect(inactive).toBeHidden();
            await expect(inactive.locator('[tabindex="0"]')).toHaveCount(0);
            for (const frameCount of [1, 2, 12, 30]) {
              await settle(p, frameCount); const measured = await geometry(p, kind);
              const jumps = differences(kind === 'private' ? privateGeometry : publicGeometry, measured);
              frames.push({ kind, frameCount, jumps });
              for (const key of ['header', 'pill', 'row', 'shield', 'title', 'subtitle', 'card', 'klini', 'holder', 'add']) {
                expect(measured[key], `${width}: ${kind} frame ${frameCount} exists ${key}`).not.toBeNull();
                expect(jumps[key], `${width}: ${kind} frame ${frameCount} stable ${key}`).toBeUndefined();
              }
            }
          }
          reports.push({ width, switchFrames: frames });
          await p.getByTestId('insurance-type-private').click(); await settle(p, 30);
          await p.getByTestId(privateCard).scrollIntoViewIfNeeded(); const privateBox = (await p.getByTestId(privateCard).boundingBox())!;
          await p.mouse.click(privateBox.x + privateBox.width / 2, privateBox.y + Math.min(80, privateBox.height / 2));
          await expect(p.getByTestId('insurance-service-coverage')).toBeVisible(); await expect(p.getByTestId('insurance-service-network')).toBeVisible();
          await p.getByTestId('insurance-detail-back').click(); await p.getByTestId('insurance-type-public').click();
          await p.getByTestId(publicCard).scrollIntoViewIfNeeded(); const publicBox = (await p.getByTestId(publicCard).boundingBox())!;
          await p.mouse.click(publicBox.x + publicBox.width / 2, publicBox.y + Math.min(80, publicBox.height / 2));
          await expect(p.getByTestId('public-coverage-detail-institution')).toHaveText('IMSS Bienestar'); await expect(p.getByTestId('public-coverage-detail-holder')).toHaveText(seed.profile.name);
          await p.getByTestId('insurance-detail-back').click();
          const returns: unknown[] = [];
          for (const frameCount of [1, 2, 12, 30]) {
            await settle(p, frameCount); const measured = await geometry(p, 'public'), jumps = differences(publicGeometry, measured); returns.push({ from: 'details', frameCount, jumps });
            for (const key of ['row', 'shield', 'title', 'subtitle', 'card', 'klini', 'holder', 'add']) { expect(measured[key]).not.toBeNull(); expect(jumps[key], `${width}: details return frame ${frameCount} ${key}`).toBeUndefined(); }
          }
          await p.getByTestId('insurance-public-add').click();
          await expect(p.getByTestId('public-coverage-holder')).toHaveText(seed.profile.name); await expect(p.getByTestId('public-coverage-institution-imss-bienestar')).toBeDisabled(); await p.keyboard.press('Escape');
          await expect(p.getByTestId('insurance-public-home')).toBeVisible();
          for (const frameCount of [1, 2, 12, 30]) {
            await settle(p, frameCount); const measured = await geometry(p, 'public'), jumps = differences(publicGeometry, measured); returns.push({ from: 'add', frameCount, jumps });
            for (const key of ['row', 'shield', 'title', 'subtitle', 'card', 'klini', 'holder', 'add']) { expect(measured[key]).not.toBeNull(); expect(jumps[key], `${width}: add return frame ${frameCount} ${key}`).toBeUndefined(); }
          }
          reports.push({ width, returnFrames: returns });
          expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
          expect(await p.evaluate(key => localStorage.getItem(key), STORAGE_KEY)).toBe(storedBefore);
        }
        expect(errors).toEqual([]); expect(external).toEqual([]); expect(mutations).toEqual([]);
      } catch (error) {
        await p.screenshot({ path: `${output}/failure-${width}.png` }).catch(() => {});
        failures.push({ width, message: String(error), errors, external, mutations });
      } finally { await context.close(); }
    }
    if (!baseline) {
      for (const scale of [1, 1.5]) {
        const seed = createDemoState(); const holder = 'Nombre largo de demostración '.repeat(7).trim(); seed.profile.name = holder; seed.policies[0].holder = holder;
        const context = await browser.newContext({ viewport: { width: 320, height: 640 }, timezoneId: 'America/Mexico_City', reducedMotion: 'reduce', serviceWorkers: 'block' });
        context.setDefaultTimeout(8000); const errors: string[] = [], external: string[] = [];
        await context.route('**/*', route => { const request = route.request(), url = new URL(request.url()); if (request.method() === 'GET' && (url.origin === origin || !['http:', 'https:'].includes(url.protocol))) return route.continue(); external.push(request.method() + ' ' + url.origin); return route.abort(); });
        await context.addInitScript(({ key, seed }) => { if (window === window.top && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(seed)); }, { key: STORAGE_KEY, seed });
        await context.addInitScript('globalThis.__name = function (fn) { return fn; };');
        const p = await context.newPage(); p.on('pageerror', error => errors.push(error.message));
        try {
          await p.goto(origin, { timeout: 120000 }); await p.getByTestId('menu-insurance').click(); await expect(p.getByTestId('insurance-private-home')).toBeVisible(); const before = await p.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
          const stressGeometry: Record<string, Geometry> = {};
          for (const kind of ['private', 'public'] as const) {
            if (kind === 'public') await p.getByTestId('insurance-type-public').click();
            await settle(p, 5);
            if (scale !== 1) await p.evaluate(scale => {
              // CSS text enlargement is a web layout stress proxy, not native Dynamic Type.
              for (const element of document.querySelectorAll('[data-testid="insurance-panel"] *')) {
                if (!(element instanceof HTMLElement) || element.dataset.qaScaled || !Array.from(element.childNodes).some(child => child.nodeType === Node.TEXT_NODE && /[A-Za-zÁÉÍÓÚáéíóú0-9]/.test(child.textContent ?? ''))) continue;
                const style = getComputedStyle(element), size = parseFloat(style.fontSize), line = parseFloat(style.lineHeight);
                element.style.fontSize = size * scale + 'px'; if (Number.isFinite(line)) element.style.lineHeight = line * scale + 'px'; element.dataset.qaScaled = 'true';
              }
            }, scale);
            await settle(p, 20);
            const id = kind === 'private' ? privateCard : publicCard;
            await expect(p.getByTestId(id + '-holder')).toHaveText(holder.toLocaleUpperCase('es-MX'));
            expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
            const safe = await p.getByTestId(id).evaluate((element, holderId) => {
              const card = element.children[0].getBoundingClientRect(), text = element.querySelector(`[data-testid="${holderId}"]`)!;
              const h = text.getBoundingClientRect();
              return { card: { x: card.x, y: card.y, width: card.width, height: card.height }, holder: { x: h.x, y: h.y, width: h.width, height: h.height }, clipped: text.scrollHeight > text.clientHeight + 1, contained: h.x >= card.x - .5 && h.right <= card.right + .5 && h.y >= card.y - .5 && h.bottom <= card.bottom + .5 };
            }, id + '-holder');
            expect(safe.clipped).toBe(false); expect(safe.contained).toBe(true); stressGeometry[kind] = await geometry(p, kind);
            await p.getByTestId(id).scrollIntoViewIfNeeded(); await p.screenshot({ path: `${output}/long-${kind}-320-scale-${scale}.png` });
          }
          expect(await p.evaluate(key => localStorage.getItem(key), STORAGE_KEY)).toBe(before); expect(errors).toEqual([]); expect(external).toEqual([]);
          reports.push({ width: 320, holderLength: holder.length, webTextScale: scale, passed: true, geometry: stressGeometry });
        } catch (error) { await p.screenshot({ path: `${output}/failure-long-scale-${scale}.png` }).catch(() => {}); failures.push({ scale, message: String(error), errors, external }); }
        finally { await context.close(); }
      }
    }
    await writeFile(`${output}/${baseline ? 'baseline' : 'result'}.json`, JSON.stringify({ baseline, passed: failures.length === 0, reports, failures, fontScalingLimit: '1.5 CSS text enlargement exercises web reflow; native iOS/Android Dynamic Type requires native QA.' }, null, 2)); console.log(JSON.stringify({ baseline, passed: failures.length === 0, reports, failures })); if (failures.length) process.exitCode = 1;
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error instanceof Error ? error.stack : String(error)); process.exitCode = 1; });
