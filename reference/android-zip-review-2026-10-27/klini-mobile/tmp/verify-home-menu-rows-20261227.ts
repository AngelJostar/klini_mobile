import { chromium, expect, type Page } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';
const origin = 'http://127.0.0.1:8102', output = 'test-results/home-menu-rows-20261227', baseline = process.argv.includes('--baseline');
async function row(p: Page, id: string) {
  return p.getByTestId(id).evaluate(node => {
    const style = getComputedStyle(node), icon = node.children[0], glyph = icon.children[0], copy = node.children[1], text = copy.children[0], chevron = node.children[2];
    const i = icon.getBoundingClientRect(), t = getComputedStyle(text), g = getComputedStyle(glyph), c = getComputedStyle(chevron), b = node.getBoundingClientRect();
    return { height: b.height, width: b.width, paddingX: style.paddingLeft, paddingY: style.paddingTop, gap: style.gap, radius: style.borderRadius, background: style.backgroundColor,
      icon: { width: i.width, height: i.height, radius: getComputedStyle(icon).borderRadius, background: getComputedStyle(icon).backgroundColor, fontSize: g.fontSize, color: g.color },
      glyph: glyph.textContent, copyChildren: copy.children.length, label: text.textContent,
      text: { fontSize: t.fontSize, lineHeight: t.lineHeight, fontWeight: t.fontWeight, color: t.color }, chevron: { fontSize: c.fontSize, color: c.color, glyph: chevron.textContent } };
  });
}
async function main() {
  await mkdir(output, { recursive: true }); const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' }); const reports = [];
  const previous: { reports: { width: number; metrics: { x: number; y: number; width: number; height: number; bottom: number; leftRadius: string; rightRadius: string; bottomStyle: string; maxHeight: string } }[] } | null = baseline ? null : JSON.parse(await readFile(`${output}/baseline.json`, 'utf8'));
  const glyphs: Record<string, number> = JSON.parse(await readFile('node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json', 'utf8'));
  try {
    for (const width of [390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 640 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const errors: string[] = [], forbidden: string[] = [];
      await context.route('**/*', route => { const r = route.request(), u = new URL(r.url()); if (r.method() === 'GET' && (u.origin === origin || !['http:', 'https:'].includes(u.protocol))) return route.continue(); forbidden.push(r.method() + ' ' + u.origin); return route.abort(); });
      await context.addInitScript(({ key, state }) => { if (window === window.top && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state)); }, { key: STORAGE_KEY, state: createDemoState() });
      await context.addInitScript('globalThis.__name = function (fn) { return fn; };');
      const p = await context.newPage(); p.on('pageerror', e => errors.push(e.message));
      try {
        await p.goto(origin, { timeout: 120000 }); await p.getByTestId('header-menu').click(); const panel = p.getByTestId('header-panel'); await expect(panel).toBeVisible();
        await p.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        const metrics = await panel.evaluate(node => { const b = node.getBoundingClientRect(), s = getComputedStyle(node); return { x: b.x, y: b.y, width: b.width, height: b.height, bottom: b.bottom, leftRadius: s.borderTopLeftRadius, rightRadius: s.borderTopRightRadius, bottomStyle: s.bottom, minHeight: s.minHeight, maxHeight: s.maxHeight, transform: s.transform }; });
        const notifications = await p.getByTestId('menu-notifications').count(); await p.screenshot({ path: `${output}/${baseline ? 'baseline' : 'final'}-${width}.png` });
        if (baseline) expect(notifications).toBe(0);
        reports.push({ width, metrics, notifications, errors, forbidden }); expect(errors).toEqual([]); expect(forbidden).toEqual([]);
        if (!baseline) {
          const before = previous!.reports.find(item => item.width === width)!.metrics;
          for (const key of ['x', 'width', 'bottom', 'leftRadius', 'rightRadius', 'bottomStyle', 'maxHeight'] as const) expect(metrics[key]).toEqual(before[key]);
          expect(metrics.height).toBe(width === 390 ? 520 : 488); expect(metrics.y).toBe(width === 390 ? 248 : 76); expect(metrics.y).toBeLessThan(before.y); expect(metrics.height - before.height).toBe(before.y - metrics.y);
          const reference = await row(p, 'nav-studies'); const rowReports = [];
          for (const id of ['menu-interactions', 'menu-notifications', 'nav-studies', 'nav-pharmacy', 'nav-adherence-programs']) {
            const actual = await row(p, id); expect({ ...actual, glyph: reference.glyph, label: reference.label }).toEqual(reference); expect(actual.copyChildren).toBe(1); rowReports.push({ id, ...actual });
          }
          expect(rowReports[0].label).toBe('Interacciones'); expect(rowReports[0].glyph).toBe(String.fromCodePoint(glyphs['people-outline']));
          expect(rowReports[1].label).toBe('Notificaciones'); expect(rowReports[1].glyph).toBe(String.fromCodePoint(glyphs['notifications-outline']));
          const stored = await p.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
          await p.getByTestId('menu-interactions').click(); await expect(p.getByTestId('interactions-sheet')).toBeVisible(); await expect(panel).toHaveCount(0);
          for (const id of ['nav-requests', 'nav-messages', 'nav-alerts']) await expect(p.getByTestId(id)).toBeVisible(); await p.getByTestId('interactions-close').click(); await expect(p.getByTestId('interactions-sheet')).toHaveCount(0);
          await p.getByTestId('header-menu').click(); await p.getByTestId('menu-notifications').click(); await expect(p).toHaveURL(/\/notifications$/); await expect(panel).toHaveCount(0);
          await expect(p.getByText('Notificaciones', { exact: true })).toBeVisible(); await expect(p.getByText('Este espacio está por llegar', { exact: true })).toBeVisible();
          await p.getByRole('button', { name: 'Cerrar', exact: true }).click(); await expect(p).toHaveURL(origin + '/');
          expect(await p.evaluate(key => localStorage.getItem(key), STORAGE_KEY)).toBe(stored);
          if (width === 390) {
            await p.getByTestId('header-profile').click(); await p.getByTestId('profile-select-demo-sofia-medical-oncology-v1').click(); await expect(p.getByTestId('profile-drawer')).toHaveCount(0);
            await p.getByTestId('header-menu').click(); await expect(p.getByTestId('menu-interactions')).toBeVisible(); await expect(p.getByTestId('menu-notifications')).toBeVisible();
            for (const id of ['nav-studies', 'nav-pharmacy', 'nav-adherence-programs']) await expect(p.getByTestId(id)).toHaveCount(0); await expect(p.getByText('SOPORTE MÉDICO', { exact: true })).toHaveCount(0);
            await expect(p.getByTestId('nav-professional-agenda')).toBeVisible(); await p.screenshot({ path: `${output}/doctor-390.png` });
          }
          reports.push({ width, matchingFiveRows: rowReports, interactionsPreserved: true, notificationsExplicitlyPending: true, storedStateUnchanged: true, doctorSupportHidden: width === 390 }); expect(errors).toEqual([]); expect(forbidden).toEqual([]);
        }
      } finally { await context.close(); }
    }
    if (!baseline) {
      for (const reduced of [false, true]) {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: reduced ? 'reduce' : 'no-preference', serviceWorkers: 'block' });
        await context.route('**/*', route => { const r = route.request(), u = new URL(r.url()); return r.method() === 'GET' && (u.origin === origin || !['http:', 'https:'].includes(u.protocol)) ? route.continue() : route.abort(); });
        await context.addInitScript(({ key, state }) => { if (window === window.top && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state)); }, { key: STORAGE_KEY, state: createDemoState() }); await context.addInitScript('globalThis.__name = function (fn) { return fn; };');
        const p = await context.newPage();
        try {
          await p.goto(origin); await expect(p.getByTestId('header-menu')).toBeVisible();
          await p.evaluate(() => { const state = { samples: [] as { x: number; y: number }[], done: false }; (globalThis as unknown as { __qaFlag: typeof state }).__qaFlag = state; let first: number | null = null; const sample = () => { const node = document.querySelector('[data-testid="header-panel"]'); if (node) { first ??= performance.now(); const b = node.getBoundingClientRect(); state.samples.push({ x: b.x, y: b.y }); if (performance.now() - first > 850) state.done = true; } if (!state.done) requestAnimationFrame(sample); }; requestAnimationFrame(sample); });
          await p.getByTestId('header-menu').click(); await p.waitForFunction(() => (globalThis as unknown as { __qaFlag: { done: boolean } }).__qaFlag.done);
          const samples = await p.evaluate(() => (globalThis as unknown as { __qaFlag: { samples: { x: number; y: number }[] } }).__qaFlag.samples);
          for (const s of samples) expect(s.y).toBeCloseTo(248, 0); expect(samples.at(-1)!.x).toBeCloseTo(0, 1);
          if (!reduced) { expect(samples[0].x).toBeLessThan(-5); for (let i = 1; i < samples.length; i++) expect(samples[i].x).toBeGreaterThanOrEqual(samples[i - 1].x - .5); }
          else for (const s of samples) expect(Math.abs(s.x) < .5 || Math.abs(s.x + 390) < .5).toBe(true);
          await p.keyboard.press('Escape'); await expect(p.getByTestId('header-panel')).toHaveCount(0); reports.push({ motion: reduced ? 'reduced' : 'normal', upwardSizePreserved: true, samples });
        } finally { await context.close(); }
      }
      await writeFile(`${output}/menu-result.json`, JSON.stringify({ passed: true, reports }, null, 2));
      const context = await browser.newContext({ viewport: { width: 320, height: 640 }, reducedMotion: 'reduce', serviceWorkers: 'block' }); const state = createDemoState(); state.aiSubscription = { ...state.aiSubscription!, status: 'cancelled' };
      await context.route('**/*', route => { const r = route.request(), u = new URL(r.url()); return r.method() === 'GET' && (u.origin === origin || !['http:', 'https:'].includes(u.protocol)) ? route.continue() : route.abort(); });
      await context.addInitScript(({ key, state }) => localStorage.setItem(key, JSON.stringify(state)), { key: STORAGE_KEY, state }); const p = await context.newPage();
      try { await p.goto(origin); await p.getByTestId('home-search').focus(); const panel = p.getByTestId('header-panel'); await expect(panel).toBeVisible(); const info = await panel.evaluate(node => ({ minHeight: getComputedStyle(node).minHeight, maxHeight: parseFloat(getComputedStyle(node).maxHeight), height: node.getBoundingClientRect().height, left: node.getBoundingClientRect().x })); expect(info.minHeight).toBe('0px'); expect(info.height).toBeLessThanOrEqual(320); expect(info.left).toBe(24); await p.screenshot({ path: `${output}/search-320.png` }); reports.push({ searchUnchanged: true, ...info }); } finally { await context.close(); }
    }
    await writeFile(`${output}/${baseline ? 'baseline' : 'result'}.json`, JSON.stringify({ baseline, passed: true, reports }, null, 2)); console.log(JSON.stringify({ baseline, passed: true, reports: reports.length, output }));
  } finally { await browser.close(); }
}
main().catch(e => { console.error(e instanceof Error ? e.stack : String(e)); process.exitCode = 1; });
