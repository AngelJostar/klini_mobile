import { chromium, expect } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';
const origin = 'http://127.0.0.1:8102', output = 'test-results/archive-label-20261227';
async function main() {
  await mkdir(output, { recursive: true });
  const glyphs: Record<string, number> = JSON.parse(await readFile('node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json', 'utf8'));
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' }); const reports = [];
  try {
    for (const width of [390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 640 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const errors: string[] = [], forbidden: string[] = [];
      await context.route('**/*', route => { const r = route.request(), u = new URL(r.url()); if (r.method() === 'GET' && (u.origin === origin || !['http:', 'https:'].includes(u.protocol))) return route.continue(); forbidden.push(r.method() + ' ' + u.origin); return route.abort(); });
      await context.addInitScript(({ key, state }) => { if (window === window.top && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state)); }, { key: STORAGE_KEY, state: createDemoState() });
      const p = await context.newPage(); p.on('pageerror', e => errors.push(e.message));
      try {
        await p.goto(origin, { timeout: 120000 }); await p.getByTestId('home-tab-archive').click();
        const item = p.getByTestId('menu-history'); await expect(item).toBeVisible(); await expect(item).toHaveAttribute('aria-label', 'Expediente Clínico');
        const label = await item.evaluate(node => { const t = node.lastElementChild!, r = t.getBoundingClientRect(), s = getComputedStyle(t); return { text: t.textContent, height: r.height, lineHeight: s.lineHeight, clipped: t.scrollHeight > t.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1 }; });
        expect(label.text).toBe('Expediente\nClínico'); expect(label.height).toBe(34); expect(label.lineHeight).toBe('17px'); expect(label.clipped).toBe(false);
        const icon = await p.getByTestId('home-archive-tile-0').evaluate(node => { const n = node.children[0], r = node.getBoundingClientRect(), s = getComputedStyle(n); return { width: r.width, height: r.height, radius: getComputedStyle(node).borderRadius, text: n.textContent, color: s.color, fontSize: parseFloat(s.fontSize) }; });
        expect(icon.text).toBe(String.fromCodePoint(glyphs['folder-outline'])); expect(icon.width).toBe(icon.height); expect(icon.radius).toBe('14px'); expect(icon.fontSize).toBeCloseTo(icon.width * .58, 1);
        await p.screenshot({ path: `${output}/archive-${width}.png` }); await item.click(); await expect(p).toHaveURL(/\/archive\?archiveTab=history$/);
        expect(errors).toEqual([]); expect(forbidden).toEqual([]); reports.push({ width, label, icon, destination: new URL(p.url()).pathname + new URL(p.url()).search, passed: true });
      } finally { await context.close(); }
    }
    await writeFile(`${output}/result.json`, JSON.stringify({ passed: true, reports }, null, 2)); console.log(JSON.stringify({ passed: true, widths: [390, 320], output }));
  } finally { await browser.close(); }
}
main().catch(e => { console.error(e instanceof Error ? e.stack : String(e)); process.exitCode = 1; });
