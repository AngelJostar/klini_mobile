import { chromium, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { STORAGE_KEY } from '../src/domain/reducer';
import { createDemoState } from '../src/domain/seed';

const origin = new URL(process.env.BASE_URL || 'http://127.0.0.1:8097').origin;
const output = 'test-results/notification-badge';
const before = new Date('2026-11-09T19:59:00-06:00');

async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 }, timezoneId: 'America/Mexico_City',
      reducedMotion: 'reduce', serviceWorkers: 'block',
    });
    const errors: string[] = [];
    await context.route('**/*', route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === origin && request.method() === 'GET') return route.continue();
      errors.push(`Solicitud bloqueada ${request.method()} ${url.origin}${url.pathname}`);
      return route.abort();
    });
    await context.addInitScript(({ key, state }) => {
      if (window.top === window && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state));
    }, { key: STORAGE_KEY, state: createDemoState(before) });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    const id = (name: string) => page.getByTestId(name);
    const badge = id('header-notifications-dot');
    const reminder = id('notifications-content').getByText('Recordatorio de Klini', { exact: true });
    const open = async () => {
      await id('header-notifications').click();
      await expect(id('notifications-sheet')).toBeInViewport({ ratio: 0.99 });
    };
    const close = async () => {
      await id('notifications-close').click();
      await expect(id('notifications-sheet')).toHaveCount(0);
      await expect(id('header-notifications')).toBeInViewport();
      await expect(badge).toBeHidden();
    };

    await page.clock.setFixedTime(before);
    await page.goto(origin);
    await expect(badge).toBeVisible({ timeout: 60000 });
    await open();
    await expect(reminder).toHaveCount(0);
    await close();

    // Cambia la hora local de la demo y deja que el reloj de Klini detecte el aviso.
    await page.clock.setFixedTime(new Date('2026-11-09T20:00:00-06:00'));
    await expect(id('medication-reminder-popup')).toBeVisible({ timeout: 10000 });
    await expect(id('medication-reminder-name')).toHaveText('Atorvastatina');
    await id('medication-reminder-close').click();
    await expect(id('medication-reminder-popup')).toHaveCount(0);
    await expect(badge).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: `${output}/novedad.png` });
    await open();
    await expect(reminder).toBeVisible();
    await page.screenshot({ path: `${output}/recordatorio.png` });
    await close();
    expect(errors).toEqual([]);
    console.log('PASS · La campana vuelve a mostrar el punto con el recordatorio de las 20:00 y lo oculta al consultar el panel.');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
