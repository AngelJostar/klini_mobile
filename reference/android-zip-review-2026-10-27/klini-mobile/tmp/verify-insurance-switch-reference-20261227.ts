import { chromium, expect, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';

const origin = 'http://127.0.0.1:8102', output = 'test-results/insurance-switch-reference-20261227';
async function measure(p: Page, kind: 'body' | 'insurance') {
  return p.evaluate(kind => {
    const tab = document.querySelector(`[data-testid="${kind === 'body' ? 'body-tab-personal' : 'insurance-type-private'}"]`)!;
    const inactive = document.querySelector(`[data-testid="${kind === 'body' ? 'body-tab-hospital' : 'insurance-type-public'}"]`)!;
    const track = kind === 'body' ? tab.parentElement! : tab.parentElement!.children[0];
    const surface = kind === 'body' ? tab : tab.children[0];
    const inactiveSurface = kind === 'body' ? inactive : inactive.children[0];
    const text = kind === 'body' ? tab.children[0] : surface.children[0];
    const inactiveText = kind === 'body' ? inactive.children[0] : inactiveSurface.children[0];
    const t = track.getBoundingClientRect(), s = surface.getBoundingClientRect(), hit = tab.getBoundingClientRect();
    const trackStyle = getComputedStyle(track), surfaceStyle = getComputedStyle(surface), textStyle = getComputedStyle(text), inactiveStyle = getComputedStyle(inactiveText);
    return {
      track: { width: t.width, height: t.height, radius: trackStyle.borderRadius, background: trackStyle.backgroundColor },
      surface: { width: s.width, height: s.height, radius: surfaceStyle.borderRadius, background: surfaceStyle.backgroundColor, boxShadow: surfaceStyle.boxShadow },
      inset: { x: s.x - t.x, y: s.y - t.y },
      activeText: { fontSize: textStyle.fontSize, lineHeight: textStyle.lineHeight, fontWeight: textStyle.fontWeight, color: textStyle.color },
      inactiveText: { fontSize: inactiveStyle.fontSize, lineHeight: inactiveStyle.lineHeight, fontWeight: inactiveStyle.fontWeight, color: inactiveStyle.color },
      touch: { width: hit.width, height: hit.height },
    };
  }, kind);
}
async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const reports: unknown[] = [];
  try {
    for (const width of [390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: width === 320 ? 640 : 844 }, reducedMotion: 'reduce', timezoneId: 'America/Mexico_City', serviceWorkers: 'block' });
      const errors: string[] = [], external: string[] = [];
      await context.route('**/*', route => { const request = route.request(), url = new URL(request.url()); if (request.method() === 'GET' && (url.origin === origin || !['http:', 'https:'].includes(url.protocol))) return route.continue(); external.push(request.method() + ' ' + url.origin); return route.abort(); });
      await context.addInitScript(({ key, seed }) => { if (window === window.top && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(seed)); }, { key: STORAGE_KEY, seed: createDemoState() });
      await context.addInitScript('globalThis.__name = function (fn) { return fn; };');
      const p = await context.newPage(); p.on('pageerror', error => errors.push(error.message));
      try {
        await p.goto(origin + '/body-parameters', { timeout: 120000 }); await expect(p.getByTestId('body-tab-personal')).toBeVisible();
        const reference = await measure(p, 'body'); await p.screenshot({ path: `${output}/body-${width}.png` });
        await p.goto(origin + '/insurance'); await expect(p.getByTestId('insurance-type-private')).toBeVisible();
        await expect(p.getByTestId('insurance-type-private')).toHaveAttribute('aria-selected', 'true');
        const stored = await p.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
        const actual = await measure(p, 'insurance');
        expect(actual.track).toEqual(reference.track); expect(actual.surface).toEqual(reference.surface); expect(actual.inset).toEqual(reference.inset); expect(actual.activeText).toEqual(reference.activeText); expect(actual.inactiveText).toEqual(reference.inactiveText);
        expect(actual.track.width).toBe(width === 390 ? 210 : 184); expect(actual.track.height).toBe(30); expect(actual.surface.height).toBe(24); expect(actual.touch.height).toBe(44);
        await p.screenshot({ path: `${output}/insurance-private-${width}.png` });
        const addRows = await p.evaluate(() => ['insurance-add-policy', 'insurance-new'].map(id => {
          const node = document.querySelector(`[data-testid="${id}"]`)!, icon = node.children[0], text = node.children[1];
          const box = node.getBoundingClientRect(), style = getComputedStyle(node), iconStyle = getComputedStyle(icon), textStyle = getComputedStyle(text), iconBox = icon.getBoundingClientRect();
          return { id, height: box.height, width: box.width, paddingTop: style.paddingTop, paddingBottom: style.paddingBottom, gap: style.gap, borderBottom: style.borderBottomWidth,
            text: { fontSize: textStyle.fontSize, lineHeight: textStyle.lineHeight, fontWeight: textStyle.fontWeight, color: textStyle.color },
            icon: { width: iconBox.width, height: iconBox.height, fontSize: iconStyle.fontSize, color: iconStyle.color, text: icon.textContent }, children: node.children.length };
        }));
        expect({ ...addRows[1], id: addRows[0].id }).toEqual(addRows[0]); expect(addRows[0].height).toBeGreaterThanOrEqual(44);
        await p.getByTestId('insurance-new').scrollIntoViewIfNeeded(); await p.screenshot({ path: `${output}/insurance-rows-${width}.png` });
        await p.getByTestId('insurance-new').click(); await expect(p.locator('[data-testid^="insurance-plan-"]').first()).toBeVisible(); await p.getByTestId('insurance-detail-back').click(); await expect(p.getByTestId('insurance-private-home')).toBeVisible();
        await p.getByTestId('insurance-type-public').focus(); await p.keyboard.press('Space'); await expect(p.getByTestId('insurance-public-home')).toBeVisible(); await expect(p.getByTestId('insurance-type-public')).toHaveAttribute('aria-selected', 'true');
        await p.screenshot({ path: `${output}/insurance-public-${width}.png` });
        await p.getByTestId('insurance-type-private').focus(); await p.keyboard.press('Enter'); await expect(p.getByTestId('insurance-private-home')).toBeVisible();
        expect(await p.evaluate(key => localStorage.getItem(key), STORAGE_KEY)).toBe(stored); expect(errors).toEqual([]); expect(external).toEqual([]);
        reports.push({ width, passed: true, reference, actual, addRows, enrollmentOpensAndReturns: true, keyboard: true, stateUnchanged: true, errors, external });
      } finally { await context.close(); }
    }
    await writeFile(`${output}/result.json`, JSON.stringify({ passed: true, reports }, null, 2)); console.log(JSON.stringify({ passed: true, widths: [390, 320], output }));
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error instanceof Error ? error.stack : String(error)); process.exitCode = 1; });
