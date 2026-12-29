import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';

const origin = 'http://127.0.0.1:8102';
const output = 'test-results/directory-minimal-20261227';
const rowSelector = '[data-testid^="booking-doctor-doctor-"]';

async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const reports: unknown[] = [], failures: unknown[] = [];
  try {
    for (const width of [390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 640 }, reducedMotion: 'reduce', timezoneId: 'America/Mexico_City', serviceWorkers: 'block' });
      context.setDefaultTimeout(10000);
      const errors: string[] = [], forbidden: string[] = [];
      await context.route('**/*', route => {
        const request = route.request(), url = new URL(request.url());
        if (request.method() === 'GET' && url.origin === origin && !url.pathname.startsWith('/api/')) return route.continue();
        if (!['http:', 'https:'].includes(url.protocol)) return route.continue();
        forbidden.push(request.method() + ' ' + url.origin + url.pathname); return route.abort();
      });
      await context.addInitScript(({ key, seed }) => { if (window === window.top && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(seed)); }, { key: STORAGE_KEY, seed: createDemoState() });
      await context.addInitScript('globalThis.__name = function (fn) { return fn; };');
      const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
      try {
        await page.goto(origin, { timeout: 120000 }); await expect(page.getByTestId('menu-directory')).toBeVisible();
        const before = await page.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
        await page.getByTestId('menu-directory').click(); await page.getByTestId('booking-search-submit').click();
        await expect(page.getByRole('heading', { name: 'Tus médicos.', exact: true })).toBeVisible();
        await expect(page.getByTestId('directory-results-count')).toHaveCount(0);
        await expect(page.locator(rowSelector)).toHaveCount(6);
        const rows: unknown[] = [];
        for (const row of await page.locator(rowSelector).all()) {
          await row.scrollIntoViewIfNeeded(); const text = await row.innerText();
          expect(text).not.toMatch(/\b\d{2}:\d{2}\b|Sin horarios disponibles|(?:lun|mar|mié|jue|vie|sáb|dom)\s+\d/i);
          const geometry = await row.boundingBox(); expect(geometry).not.toBeNull();
          expect(geometry!.height).toBe(64); expect(geometry!.x).toBeGreaterThanOrEqual(0); expect(geometry!.x + geometry!.width).toBeLessThanOrEqual(width);
          expect(await row.locator('[dir="auto"]').count()).toBeGreaterThanOrEqual(3);
          rows.push({ text, geometry });
        }
        await page.locator(rowSelector).first().scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${output}/list-${width}.png` });
        await page.getByTestId('directory-tab-favorites').click(); await expect(page.locator(rowSelector)).toHaveCount(1);
        await expect(page.getByTestId('directory-results-count')).toHaveCount(0);
        await page.getByTestId('directory-tab-all').click();
        await page.getByTestId('directory-results-search').fill('Ana'); await expect(page.locator(rowSelector)).toHaveCount(1); await expect(page.getByTestId('booking-doctor-doctor-ana')).toBeVisible();
        await page.getByTestId('directory-results-search').fill('');
        await page.getByTestId('booking-doctor-doctor-elena').click(); await expect(page.getByTestId('booking-profile-next')).toBeVisible();
        await expect(page.getByText('Horarios', { exact: true })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        expect(await page.evaluate(key => localStorage.getItem(key), STORAGE_KEY)).toBe(before);
        expect(errors).toEqual([]); expect(forbidden).toEqual([]);
        reports.push({ width, rows, counterRemoved: true, availabilityRemoved: true, favoritesAndSearch: true, profileOpened: true, unchangedStoredState: true, errors, forbidden });
      } catch (error) {
        await page.screenshot({ path: `${output}/failure-${width}.png` }).catch(() => {});
        failures.push({ width, error: String(error), errors, forbidden });
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
  await writeFile(`${output}/result.json`, JSON.stringify({ passed: !failures.length, reports, failures }, null, 2));
  console.log(JSON.stringify({ passed: !failures.length, reports: reports.length, failures }));
  if (failures.length) process.exitCode = 1;
}
main().catch(error => { console.error(error); process.exitCode = 1; });
