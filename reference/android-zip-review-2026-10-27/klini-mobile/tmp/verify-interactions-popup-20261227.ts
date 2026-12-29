import { chromium, expect, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';

const origin = 'http://127.0.0.1:8102', output = 'test-results/interactions-popup-20261227';
const baseline = process.argv.includes('--baseline');
type MotionSample = { elapsed: number; y: number; transform: string };
type PopupTrace = { samples: MotionSample[]; done: boolean };
const waitFrames = (p: Page, frames: number) => p.evaluate(async frames => { for (let i = 0; i < frames; i++) await new Promise<void>(resolve => requestAnimationFrame(() => resolve())); }, frames);
async function measure(p: Page, id: string) {
  return p.getByTestId(id).evaluate(element => {
    const r = element.getBoundingClientRect(), s = getComputedStyle(element), header = element.children[1], h = header?.getBoundingClientRect();
    const title = header?.querySelector('[role="heading"]'), text = title ? getComputedStyle(title) : null;
    return { x: r.x, y: r.y, width: r.width, height: r.height, topLeftRadius: s.borderTopLeftRadius, topRightRadius: s.borderTopRightRadius,
      bottomLeftRadius: s.borderBottomLeftRadius, bottomRightRadius: s.borderBottomRightRadius, paddingBottom: s.paddingBottom, background: s.backgroundColor,
      header: h ? { x: h.x, y: h.y, width: h.width, height: h.height } : null, title: text ? { fontSize: text.fontSize, lineHeight: text.lineHeight, fontWeight: text.fontWeight, color: text.color } : null };
  });
}
async function traceOpen(p: Page, id: string) {
  const samples: { elapsed: number; y: number; transform: string }[] = [];
  const start = Date.now();
  for (const frames of [1, 2, 4, 8, 16]) { await waitFrames(p, frames); const sample = await p.getByTestId(id).evaluate(node => ({ y: node.getBoundingClientRect().y, transform: getComputedStyle(node).transform })); samples.push({ elapsed: Date.now() - start, ...sample }); }
  return samples;
}
async function beginTrace(p: Page, id: string, mode: 'open' | 'close') {
  await p.evaluate(({ id, mode }) => {
    const state: PopupTrace = { samples: [], done: false }, global = globalThis as unknown as { __qaPopupTrace?: PopupTrace };
    global.__qaPopupTrace = state; let first: number | null = null; const timeout = performance.now() + 5000;
    const sample = () => {
      const now = performance.now(), node = document.querySelector(`[data-testid="${id}"]`);
      if (node) {
        first ??= now; state.samples.push({ elapsed: now - first, y: node.getBoundingClientRect().y, transform: getComputedStyle(node).transform });
        if (mode === 'open' && now - first >= 650) state.done = true;
      } else if (first !== null) state.done = true;
      if (now > timeout) state.done = true;
      if (!state.done) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  }, { id, mode });
}
async function completeTrace(p: Page): Promise<MotionSample[]> {
  await p.waitForFunction(() => (globalThis as unknown as { __qaPopupTrace?: PopupTrace }).__qaPopupTrace?.done);
  return p.evaluate(() => (globalThis as unknown as { __qaPopupTrace: PopupTrace }).__qaPopupTrace.samples);
}
async function traceClose(p: Page, id: string, control: string) {
  await beginTrace(p, id, 'close'); await p.getByTestId(control).click(); return completeTrace(p);
}
async function openInteractions(p: Page, trace = false) {
  await p.getByTestId('header-menu').click(); await expect(p.getByTestId('header-panel')).toBeVisible();
  if (trace) await beginTrace(p, 'interactions-sheet', 'open');
  await p.getByTestId('menu-interactions').click(); await expect(p.getByTestId('interactions-sheet')).toBeAttached();
  await expect(p.getByTestId('header-panel')).toHaveCount(0); await expect(p.getByTestId('wallet-sheet')).toHaveCount(0); await expect(p.getByTestId('interactions-sheet')).toHaveCount(1);
}
function closeEnough(actual: Awaited<ReturnType<typeof measure>>, reference: Awaited<ReturnType<typeof measure>>) {
  for (const key of ['x', 'y', 'width', 'height'] as const) expect(actual[key]).toBeCloseTo(reference[key], 1);
  for (const key of ['topLeftRadius', 'topRightRadius', 'bottomLeftRadius', 'bottomRightRadius', 'paddingBottom', 'background', 'header', 'title'] as const) expect(actual[key]).toEqual(reference[key]);
}
function monotonicUp(samples: Awaited<ReturnType<typeof traceOpen>>) { for (let i = 1; i < samples.length; i++) expect(samples[i].y).toBeLessThanOrEqual(samples[i - 1].y + .5); expect(samples[0].y).toBeGreaterThan(samples.at(-1)!.y + 5); }
async function main() {
  await mkdir(output, { recursive: true }); const reports: unknown[] = [];
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  try {
    for (const width of [390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 640 }, reducedMotion: 'no-preference', timezoneId: 'America/Mexico_City', serviceWorkers: 'block' }); context.setDefaultTimeout(8000);
      const errors: string[] = [], forbidden: string[] = [];
      await context.route('**/*', route => { const request = route.request(), url = new URL(request.url()); if (request.method() === 'GET' && url.origin === origin && !url.pathname.startsWith('/api/')) return route.continue(); if (!['http:', 'https:'].includes(url.protocol)) return route.continue(); forbidden.push(request.method() + ' ' + url.origin + url.pathname); return route.abort(); });
      await context.addInitScript(({ key, seed }) => { if (window === window.top && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(seed)); }, { key: STORAGE_KEY, seed: createDemoState() });
      await context.addInitScript('globalThis.__name = function (fn) { return fn; };');
      const p = await context.newPage(); p.on('pageerror', error => errors.push(error.message));
      try {
        await p.goto(origin + '/wallet', { timeout: 120000 }); await expect(p.getByTestId('wallet-sheet')).toBeAttached(); const animation = await traceOpen(p, 'wallet-sheet'); await waitFrames(p, 20);
        const wallet = await measure(p, 'wallet-sheet'); await p.screenshot({ path: `${output}/${baseline ? 'wallet-baseline' : 'wallet-updated'}-${width}.png` });
        const closing = await traceClose(p, 'wallet-sheet', 'wallet-close'); await expect(p.getByTestId('wallet-sheet')).toHaveCount(0);
        reports.push({ width, wallet, animation, closing, errors, forbidden });
        expect(errors).toEqual([]); expect(forbidden).toEqual([]);
        if (!baseline) {
          // Start toolbar checks from an ordinary home visit, independent of direct-entry wallet anchoring params.
          await p.goto(origin); await expect(p.getByTestId('header-menu')).toBeVisible();
          const before = await p.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
          await openInteractions(p, true); const interactionsOpen = await completeTrace(p); await waitFrames(p, 20);
          const interactions = await measure(p, 'interactions-sheet'); closeEnough(interactions, wallet); monotonicUp(interactionsOpen);
          await expect(p.getByTestId('interactions-title')).toHaveText('Interacciones');
          for (const id of ['requests', 'messages', 'alerts']) {
            const row = p.getByTestId('nav-' + id); await expect(row).toBeVisible(); const box = (await row.boundingBox())!; expect(box.height).toBeGreaterThanOrEqual(44); expect(box.width).toBeGreaterThanOrEqual(44);
          }
          expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width); await p.screenshot({ path: `${output}/interactions-${width}.png` });
          const interactionsClose = await traceClose(p, 'interactions-sheet', 'interactions-close'); await expect(p.getByTestId('interactions-sheet')).toHaveCount(0);
          const closePositions = interactionsClose;
          for (let i = 1; i < closePositions.length; i++) expect(closePositions[i].y).toBeGreaterThanOrEqual(closePositions[i - 1].y - .5);
          await openInteractions(p); await waitFrames(p, 24); await p.getByTestId('interactions-backdrop').click({ position: { x: 5, y: 5 } }); await expect(p.getByTestId('interactions-sheet')).toHaveCount(0);
          await openInteractions(p); await waitFrames(p, 24); await p.keyboard.press('Escape'); await expect(p.getByTestId('interactions-sheet')).toHaveCount(0);
          const children = [];
          for (const [id, name] of [['requests', 'Solicitudes'], ['messages', 'Mensajes'], ['alerts', 'Alertas']] as const) {
            await openInteractions(p); await waitFrames(p, 24); await p.getByTestId('nav-' + id).click();
            await expect(p).toHaveURL(new RegExp('/' + id + '$'));
            if (id === 'alerts') await expect(p.getByTestId('medication-alert-title')).toHaveText(name); else await expect(p.getByText(name, { exact: true })).toBeVisible();
            await expect(p.getByTestId('interactions-sheet')).toHaveCount(0); await expect(p.getByTestId('header-panel')).toHaveCount(0);
            if (id === 'alerts') await p.getByTestId('archive-close').click(); else await p.getByRole('button', { name: 'Cerrar', exact: true }).click();
            await expect(p).toHaveURL(origin + '/'); await expect(p.getByTestId('interactions-sheet')).toHaveCount(0); children.push({ id, title: name, openedAndClosed: true });
          }
          await openInteractions(p); await waitFrames(p, 24); await p.goBack(); await expect(p.getByTestId('interactions-sheet')).toHaveCount(0); await expect(p).toHaveURL(origin + '/');
          expect(await p.evaluate(key => localStorage.getItem(key), STORAGE_KEY)).toBe(before); expect(errors).toEqual([]); expect(forbidden).toEqual([]);
          reports.push({ width, interactions, interactionsOpen, interactionsClose, children, oneSheet: true, xBackdropEscapeAndHistoryBack: true, storedStateUnchanged: true });
        }
      } catch (error) {
        await p.screenshot({ path: `${output}/failure-${width}.png` }).catch(() => {});
        await writeFile(`${output}/failure-${width}.json`, JSON.stringify({ message: String(error), url: p.url(), errors, forbidden }, null, 2)); throw error;
      } finally { await context.close(); }
    }
    if (!baseline) await writeFile(`${output}/normal-result.json`, JSON.stringify({ passed: true, reports }, null, 2));
    if (!baseline) {
      for (const width of [390, 320]) {
        const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 640 }, reducedMotion: 'reduce', timezoneId: 'America/Mexico_City', serviceWorkers: 'block' }); const errors: string[] = [], forbidden: string[] = [];
        await context.route('**/*', route => { const request = route.request(), url = new URL(request.url()); if (request.method() === 'GET' && url.origin === origin && !url.pathname.startsWith('/api/')) return route.continue(); if (!['http:', 'https:'].includes(url.protocol)) return route.continue(); forbidden.push(request.method() + ' ' + url.origin + url.pathname); return route.abort(); });
        await context.addInitScript(({ key, seed }) => { if (window === window.top && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(seed)); }, { key: STORAGE_KEY, seed: createDemoState() }); await context.addInitScript('globalThis.__name = function (fn) { return fn; };');
        const p = await context.newPage(); p.on('pageerror', error => errors.push(error.message));
        try {
          await p.goto(origin + '/wallet', { timeout: 120000 }); await expect(p.getByTestId('wallet-sheet')).toBeAttached(); const walletReduced = await traceOpen(p, 'wallet-sheet');
          const walletEnd = walletReduced.at(-1)!.y; for (const sample of walletReduced) expect(Math.abs(sample.y - walletEnd) < .5 || Math.abs(sample.y - walletEnd - p.viewportSize()!.height) < .5).toBe(true);
          await p.getByTestId('wallet-close').click(); await expect(p.getByTestId('wallet-sheet')).toHaveCount(0);
          await p.goto(origin, { timeout: 120000 }); await openInteractions(p, true); const samples = await completeTrace(p); const final = samples.at(-1)!.y;
          for (const sample of samples) expect(Math.abs(sample.y - final) < .5 || Math.abs(sample.y - final - p.viewportSize()!.height) < .5, 'Reduced motion has endpoints only, no interpolated slide').toBe(true);
          await p.screenshot({ path: `${output}/interactions-reduced-${width}.png` });
          await p.keyboard.press('Escape'); await expect(p.getByTestId('interactions-sheet')).toHaveCount(0); expect(errors).toEqual([]); expect(forbidden).toEqual([]);
          reports.push({ width, reducedMotion: true, zeroDurationNoIntermediateFrames: true, initialOffscreenFrames: samples.filter(sample => Math.abs(sample.y - final) > .5).length, walletReduced, samples, errors, forbidden });
        } finally { await context.close(); }
      }
    }
    await writeFile(`${output}/${baseline ? 'wallet-baseline' : 'result'}.json`, JSON.stringify({ baseline, passed: true, reports }, null, 2)); console.log(JSON.stringify({ baseline, passed: true, widths: [390, 320], reports: reports.length, output }));
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error instanceof Error ? error.stack : String(error)); process.exitCode = 1; });
