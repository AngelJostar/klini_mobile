import { chromium, expect, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';
import { createNotificationDemo } from '../src/domain/notificationDemo';

const origin = 'http://127.0.0.1:8102';
const output = 'test-results/notifications-minimal-20261227';
const entries = [
  ['notification-appointment-scheduled', 'Consulta agendada'],
  ['notification-appointment-cancelled', 'Consulta cancelada'],
  ['notification-order-progress', 'Pedido en curso'],
  ['notification-order-shipped', 'Pedido enviado'],
  ['notification-order-delivered', 'Pedido entregado'],
  ['notification-procedure-scheduled', 'Procedimiento agendado'],
  ['notification-wallet-movement', 'Billetera'],
] as const;
type Motion = { y: number; elapsed: number };
type Trace = { samples: Motion[]; done: boolean };
const frames = (p: Page, count = 28) => p.evaluate(async count => {
  for (let index = 0; index < count; index++) await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
}, count);

async function measure(p: Page, sheet: string, title: string) {
  return p.evaluate(({ sheet, title }) => {
    const node = document.querySelector(`[data-testid="${sheet}"]`)!;
    const heading = document.querySelector(`[data-testid="${title}"]`)!;
    const bounds = node.getBoundingClientRect(), style = getComputedStyle(node);
    const header = heading.parentElement!.getBoundingClientRect(), text = getComputedStyle(heading);
    return {
      x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height,
      radii: [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomLeftRadius, style.borderBottomRightRadius],
      background: style.backgroundColor, paddingBottom: style.paddingBottom,
      header: { x: header.x, y: header.y, width: header.width, height: header.height },
      title: { size: text.fontSize, line: text.lineHeight, weight: text.fontWeight, color: text.color },
    };
  }, { sheet, title });
}
function sameFrame(actual: Awaited<ReturnType<typeof measure>>, expected: Awaited<ReturnType<typeof measure>>) {
  for (const field of ['x', 'y', 'width', 'height'] as const) expect(actual[field]).toBeCloseTo(expected[field], 1);
  for (const field of ['radii', 'background', 'paddingBottom', 'header', 'title'] as const) expect(actual[field]).toEqual(expected[field]);
}
async function beginTrace(p: Page, mode: 'open' | 'close') {
  await p.evaluate(mode => {
    const global = globalThis as unknown as { __qaNotificationsMotion?: Trace };
    const trace: Trace = { samples: [], done: false };
    global.__qaNotificationsMotion = trace;
    let first: number | null = null;
    const deadline = performance.now() + 4000;
    const sample = () => {
      const now = performance.now(), node = document.querySelector('[data-testid="notifications-sheet"]');
      if (node) {
        first ??= now;
        trace.samples.push({ y: node.getBoundingClientRect().y, elapsed: now - first });
        if (mode === 'open' && now - first >= 600) trace.done = true;
      } else if (first !== null) trace.done = true;
      if (now > deadline) trace.done = true;
      if (!trace.done) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  }, mode);
}
async function finishTrace(p: Page) {
  await p.waitForFunction(() => (globalThis as unknown as { __qaNotificationsMotion?: Trace }).__qaNotificationsMotion?.done);
  return p.evaluate(() => (globalThis as unknown as { __qaNotificationsMotion: Trace }).__qaNotificationsMotion.samples);
}
async function openMenu(p: Page, id: string, trace = false) {
  await p.getByTestId('header-menu').click();
  await expect(p.getByTestId('header-panel')).toBeVisible();
  if (trace) await beginTrace(p, 'open');
  await p.getByTestId(id).click();
  const sheet = id === 'menu-interactions' ? 'interactions-sheet' : 'notifications-sheet';
  await expect(p.getByTestId(sheet)).toBeAttached();
  await expect(p.getByTestId('header-panel')).toHaveCount(0);
}

async function main() {
  await mkdir(output, { recursive: true });
  const reports: unknown[] = [], failures: unknown[] = [];
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  try {
    for (const reduced of [false, true]) for (const width of [390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 640 }, reducedMotion: reduced ? 'reduce' : 'no-preference', timezoneId: 'America/Mexico_City', serviceWorkers: 'block' });
      context.setDefaultTimeout(8000);
      const errors: string[] = [], forbidden: string[] = [];
      await context.route('**/*', route => {
        const request = route.request(), url = new URL(request.url());
        if (request.method() === 'GET' && url.origin === origin && !url.pathname.startsWith('/api/')) return route.continue();
        if (!['http:', 'https:'].includes(url.protocol)) return route.continue();
        forbidden.push(request.method() + ' ' + url.origin + url.pathname);
        return route.abort();
      });
      await context.addInitScript(({ key, seed }) => { if (window === window.top && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(seed)); }, { key: STORAGE_KEY, seed: createDemoState() });
      await context.addInitScript('globalThis.__name = function (fn) { return fn; };');
      const p = await context.newPage(); p.on('pageerror', error => errors.push(error.message));
      try {
        await p.goto(origin, { timeout: 120000 }); await expect(p.getByTestId('header-menu')).toBeVisible(); await frames(p, 10);
        const before = await p.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
        await openMenu(p, 'menu-interactions'); await frames(p);
        const reference = await measure(p, 'interactions-sheet', 'interactions-title');
        await p.getByTestId('interactions-close').click(); await expect(p.getByTestId('interactions-sheet')).toHaveCount(0);
        await openMenu(p, 'menu-notifications', true);
        const opening = await finishTrace(p); await frames(p, 4);
        const measured = await measure(p, 'notifications-sheet', 'notifications-title'); sameFrame(measured, reference);
        await expect(p.getByTestId('notifications-title')).toHaveText('Notificaciones');
        await expect(p.getByTestId('interactions-sheet')).toHaveCount(0);
        await expect(p.getByTestId('notifications-sheet')).toHaveCount(1);
        await expect(p.locator('[data-testid^="notification-unread-"]')).toHaveCount(7);
        const rows: unknown[] = [];
        const fixtures = createNotificationDemo();
        for (const [id, title] of entries) {
          const row = p.getByTestId(id); await row.scrollIntoViewIfNeeded(); await expect(row).toHaveRole('button');
          const box = (await row.boundingBox())!; expect(box.height).toBeGreaterThanOrEqual(64);
          expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(width + .5);
          expect((await row.innerText()).toLocaleLowerCase('es')).toContain(title.toLocaleLowerCase('es'));
          const fixture = fixtures.find(notice => id === 'notification-' + notice.id)!;
          expect((await row.innerText()).replace(/\s+/g, ' ').trim()).toBe(`${fixture.title} ${fixture.summary} ${fixture.time}`);
          await expect(row.locator('svg,img')).toHaveCount(0);
          const typography = await row.evaluate(element => {
            const left = element.children[0], right = element.children[1];
            const style = (node: Element) => { const value = getComputedStyle(node); return { font: value.fontSize, line: value.lineHeight, weight: value.fontWeight }; };
            const bounds = getComputedStyle(element);
            return { title: style(left.children[0]), summary: style(left.children[1]), time: style(right.children[0]), metadataWidth: right.getBoundingClientRect().width, paddingTop: bounds.paddingTop, paddingBottom: bounds.paddingBottom, children: element.children.length };
          });
          expect(typography).toEqual({ title: { font: '14px', line: '20px', weight: '600' }, summary: { font: '12px', line: '18px', weight: '400' }, time: { font: '10px', line: '15px', weight: '400' }, metadataWidth: 48, paddingTop: '12px', paddingBottom: '12px', children: 2 });
          rows.push({ id, box, typography, exactSummary: fixture.summary });
        }
        expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await p.getByTestId(entries[0][0]).scrollIntoViewIfNeeded();
        await p.screenshot({ path: `${output}/summary-${width}-${reduced ? 'reduced' : 'normal'}.png` });
        const details: unknown[] = [];
        for (let index = 0; index < 1; index++) {
          const [id, title] = entries[index]; const row = p.getByTestId(id); await row.scrollIntoViewIfNeeded(); await row.click();
          await expect(p.getByTestId('notification-detail')).toBeVisible();
          await expect(p.getByTestId('notification-detail-text')).toHaveText(fixtures[index].detail);
          const detailTitle = await p.getByTestId('notification-detail-title').innerText();
          expect(detailTitle.toLocaleLowerCase('es')).toContain(title.toLocaleLowerCase('es'));
          sameFrame(await measure(p, 'notifications-sheet', 'notifications-title'), reference);
          if (!reduced && index === 0) await p.screenshot({ path: `${output}/detail-${width}.png` });
          if (index === 1) await p.keyboard.press('Escape'); else await p.getByTestId('notifications-back').click();
          await expect(p.getByTestId('notification-detail')).toHaveCount(0); await expect(p.getByTestId(id)).toBeAttached();
          await expect(p.getByTestId('notification-unread-' + id.replace(/^notification-/, ''))).toHaveCount(0);
          expect(await p.getByTestId(id).getAttribute('aria-label')).toContain('. Leída.');
          details.push({ id, title: detailTitle, returned: true });
        }
        await expect(p.locator('[data-testid^="notification-unread-"]')).toHaveCount(6);
        await beginTrace(p, 'close'); await p.getByTestId('notifications-close').click(); const closing = await finishTrace(p);
        await expect(p.getByTestId('notifications-sheet')).toHaveCount(0);
        if (!reduced) {
          for (let index = 1; index < opening.length; index++) expect(opening[index].y).toBeLessThanOrEqual(opening[index - 1].y + .75);
          expect(opening[0].y).toBeGreaterThan(measured.y + 5);
          for (let index = 1; index < closing.length; index++) expect(closing[index].y).toBeGreaterThanOrEqual(closing[index - 1].y - .75);
        } else {
          const allowed = (sample: Motion) => Math.abs(sample.y - measured.y) < 1 || sample.y > p.viewportSize()!.height;
          expect(opening.every(allowed)).toBe(true);
        }
        await openMenu(p, 'menu-notifications'); await frames(p);
        await expect(p.locator('[data-testid^="notification-unread-"]')).toHaveCount(7);
        await p.getByTestId(entries[0][0]).click();
        await expect(p.getByTestId('notification-detail')).toBeVisible(); await p.getByTestId('notifications-close').click(); await expect(p.getByTestId('notifications-sheet')).toHaveCount(0);
        await openMenu(p, 'menu-notifications'); await frames(p); await p.getByTestId('notifications-backdrop').click({ position: { x: 5, y: 5 } }); await expect(p.getByTestId('notifications-sheet')).toHaveCount(0);
        await openMenu(p, 'menu-notifications'); await frames(p); await p.keyboard.press('Escape'); await expect(p.getByTestId('notifications-sheet')).toHaveCount(0);
        expect(await p.evaluate(key => localStorage.getItem(key), STORAGE_KEY)).toBe(before);
        expect(errors).toEqual([]); expect(forbidden).toEqual([]);
        reports.push({ width, reduced, reference, measured, opening, closing, rows, details, readReset: true, storedStateUnchanged: true, errors, forbidden });
      } catch (error) {
        await p.screenshot({ path: `${output}/failure-${width}-${reduced}.png` }).catch(() => {});
        failures.push({ width, reduced, message: String(error), url: p.url(), errors, forbidden });
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
  await writeFile(`${output}/result.json`, JSON.stringify({ passed: failures.length === 0, reports, failures }, null, 2));
  console.log(JSON.stringify({ passed: failures.length === 0, reports: reports.length, failures }));
  if (failures.length) process.exitCode = 1;
}
main().catch(error => { console.error(error); process.exitCode = 1; });
