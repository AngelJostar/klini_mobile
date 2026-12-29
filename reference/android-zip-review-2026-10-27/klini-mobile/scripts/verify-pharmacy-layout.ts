import { chromium, expect, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';
const origin = new URL(process.env.BASE_URL || 'http://127.0.0.1:8097').origin;

async function verifyDeliveryContact(page: Page, number: string, capture: string) {
  const id = (name: string) => page.getByTestId(name);
  const popup = id('delivery');
  const courier = number === '2048' ? 'Diego R.' : 'Mariana L.';
  const call = id('delivery-call');
  const message = id('delivery-message');
  const contact = id('delivery-contact');
  const close = id('delivery-contact-close');
  await expect(popup).not.toContainText('Ruta de ejemplo');
  await expect(call).toHaveAccessibleName(`Llamar a ${courier}`);
  await expect(message).toHaveAccessibleName(`Enviar mensaje a ${courier}`);
  for (const control of [call, message]) {
    await expect(control).toBeInViewport({ ratio: 1 });
    await expect(control).toHaveCSS('background-color', 'rgb(226, 247, 244)');
    await expect(control).toHaveCSS('border-radius', '24px');
  }
  const destination = (await popup.getByText('Destino', { exact: true }).boundingBox())!;
  const phone = (await call.boundingBox())!;
  const bubble = (await message.boundingBox())!;
  expect(phone.y).toBeGreaterThanOrEqual(destination.y + destination.height);
  expect(phone.x + phone.width).toBeLessThanOrEqual(bubble.x);
  expect(phone.width).toBe(phone.height);
  expect(bubble).toMatchObject({ y: phone.y, width: phone.width, height: phone.height });

  for (const [button, title] of [[call, 'Llamada'], [message, 'Mensaje']] as const) {
    await button.click();
    await expect(close).toBeInViewport();
    await expect(contact.getByRole('heading')).toHaveText(title);
    await expect(contact).toContainText(`Pedido #${number}`);
    await expect(contact).toContainText(courier);
    if (button === message) {
      const text = `Mensaje de prueba para el pedido ${number}`;
      await expect(id('delivery-message-send')).toBeDisabled();
      await id('delivery-message-input').fill(text);
      await id('delivery-message-send').click();
      await expect(id('delivery-message-input')).toHaveValue('');
      await expect(contact.getByText(text, { exact: true })).toBeVisible();
    } else {
      await expect(id('delivery-hang-up')).toBeInViewport();
    }
    await page.screenshot({ path: `test-results/pharmacy-layout/${capture}-${title}.png` });
    if (button === call && number === '2047') await id('delivery-hang-up').click();
    else await close.click();
    await expect(close).toHaveCount(0);
    await expect(popup.getByRole('heading')).toHaveText(`Pedido #${number}`);
    await expect(popup).toContainText(courier);
    await expect(id('delivery-map')).toBeInViewport();
  }
}

async function verifyOrderPopup(page: Page, trigger: string, kind: 'delivery' | 'order-detail', capture: string) {
  const button = page.getByTestId(trigger);
  const map = page.getByTestId('delivery-map');
  const close = page.getByTestId(`${kind}-close`);
  await button.click();
  await expect(close).toBeInViewport();
  const number = trigger.split('-').at(-1)!;
  const popup = page.getByTestId(kind);
  await expect(popup.getByRole('heading')).toHaveText(`Pedido #${number}`);
  if (kind === 'delivery') {
    await expect(map).toBeInViewport({ ratio: 1 });
    await expect(popup).toContainText(number === '2048' ? 'Llega en 12 min' : 'Llega en 24 min');
    const diagram = map.frameLocator('iframe');
    for (const marker of ['route', 'courier', 'destination']) await expect(diagram.locator('#' + marker)).toBeVisible();
    await verifyDeliveryContact(page, number, capture);
    await expect(diagram.locator('#route')).toBeVisible();
  } else {
    await expect(map).toHaveCount(0);
    await expect(page.getByTestId('delivery-call')).toHaveCount(0);
    await expect(page.getByTestId('delivery-message')).toHaveCount(0);
    await expect(popup).toContainText(number === '2046' ? 'En preparación' : 'Entregado');
    if (number === '2039') {
      const delivered = popup.getByTestId('order-status');
      const date = popup.getByTestId('order-delivered-date');
      await expect(date).toHaveText('22 dic 2026');
      await expect(popup.getByText('Fecha', { exact: true })).toHaveCount(0);
      const statusBox = (await delivered.boundingBox())!;
      const dateBox = (await date.boundingBox())!;
      expect(dateBox.x).toBeGreaterThan(statusBox.x + statusBox.width);
      expect(Math.abs((dateBox.y + dateBox.height / 2) - (statusBox.y + statusBox.height / 2))).toBeLessThan(1);
    }
  }
  await page.screenshot({ path: `test-results/pharmacy-layout/${capture}.png` });
  await close.click();
  await expect(close).toHaveCount(0);
  await expect(map).toHaveCount(0);
  await expect(button).toBeVisible();
}

async function verifyNotifications(page: Page, width: number) {
  const id = (name: string) => page.getByTestId(name);
  const bell = id('header-notifications');
  const dot = id('header-notifications-dot');
  const scroll = () => id('home-pager').evaluate(element => Math.round(element.scrollLeft));
  const headerBoxes = () => Promise.all(['home-top-logo', 'home-tab-today', 'home-tab-archive', 'header-notifications', 'header-profile']
    .map(name => id(name).boundingBox()));
  await expect(bell).toHaveAccessibleName('Notificaciones');
  await expect(bell).toBeInViewport({ ratio: 1 });
  await expect(id('header-profile')).toBeInViewport({ ratio: 1 });
  await expect(dot).toBeInViewport({ ratio: 1 });
  const initialHeader = await headerBoxes();
  const dock = await id('home-tab-archive').evaluate(tab => {
    const { left, right } = tab.parentElement!.getBoundingClientRect();
    return { left, right };
  });
  const logo = (await id('home-top-logo').boundingBox())!;
  const icon = (await bell.boundingBox())!;
  const profile = (await id('header-profile').boundingBox())!;
  expect(logo.x + logo.width).toBeLessThanOrEqual(dock.left);
  expect(dock.right).toBeLessThanOrEqual(icon.x);
  expect(icon.x + icon.width).toBeLessThanOrEqual(profile.x);
  expect(icon.y + icon.height / 2).toBeCloseTo(profile.y + profile.height / 2, 0);
  const badge = (await dot.boundingBox())!;
  expect(badge).toMatchObject({ width: 13, height: 13 });
  expect(badge.x + badge.width / 2).toBeGreaterThan(icon.x + icon.width / 2);
  expect(badge.y + badge.height / 2).toBeLessThan(icon.y + icon.height / 2);
  expect(badge.x + badge.width).toBeLessThanOrEqual(profile.x);
  await expect(dot).toHaveCSS('border-width', '2px');
  await expect(dot).toHaveCSS('border-color', 'rgb(255, 255, 255)');
  const { radius, rgb } = await dot.evaluate(element => {
    const style = getComputedStyle(element);
    return { radius: parseFloat(style.borderRadius), rgb: style.backgroundColor.match(/\d+/g)!.map(Number) };
  });
  expect(radius).toBeGreaterThanOrEqual(badge.width / 2);
  expect(rgb[1]).toBeGreaterThan(Math.max(rgb[0], rgb[2]));
  await page.screenshot({ path: `test-results/pharmacy-layout/inicio-campana-${width}.png` });

  await id('home-tab-archive').click();
  await expect.poll(scroll).toBe(width);
  await expect(dot).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: `test-results/pharmacy-layout/archivo-campana-novedades-${width}.png` });
  await id('home-tab-today').click();
  await expect.poll(scroll).toBe(0);
  await expect(dot).toBeVisible();
  await bell.click();
  await expect(id('notifications-sheet')).toBeInViewport({ ratio: 0.99 });
  await expect(id('notifications-title')).toHaveText('Notificaciones');
  await expect(id('notification-appointment-scheduled')).toBeInViewport();
  await expect(id('header-panel')).toHaveCount(0);
  await page.screenshot({ path: `test-results/pharmacy-layout/notificaciones-${width}.png` });
  await id('notifications-close').click();
  await expect(id('notifications-sheet')).toHaveCount(0);
  await expect(id('home-tab-today')).toHaveAttribute('aria-selected', 'true');
  await expect(bell).toBeInViewport();
  await expect(bell).toHaveAccessibleName('Notificaciones');
  await expect(dot).toBeHidden();
  await expect.poll(headerBoxes).toEqual(initialHeader);

  await id('home-tab-archive').click();
  await expect.poll(scroll).toBe(width);
  await expect(dot).toBeHidden();
  await page.screenshot({ path: `test-results/pharmacy-layout/archivo-campana-${width}.png` });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await bell.click();
  await expect(id('notifications-sheet')).toBeInViewport({ ratio: 0.99 });
  await id('notification-appointment-scheduled').click();
  await expect(id('notification-detail-title')).toHaveText('Consulta agendada');
  await id('notifications-back').click();
  await expect(id('notification-appointment-scheduled')).toHaveAccessibleName(/Leída/);
  await id('notifications-close').click();
  await expect(id('notifications-sheet')).toHaveCount(0);
  await expect(id('home-tab-archive')).toHaveAttribute('aria-selected', 'true');
  await expect.poll(scroll).toBe(width);
  await expect(dot).toBeHidden();
  await page.emulateMedia({ reducedMotion: 'reduce' });
}

async function verifyOrders(page: Page, width: number) {
  const id = (name: string) => page.getByTestId(name);
  const screenshot = (name: string) => page.screenshot({ path: `test-results/pharmacy-layout/${name}-${width}.png` });
  const orders = id('menu-orders');
  await expect(orders).toHaveAccessibleName('Mis pedidos');
  await expect(orders).toBeInViewport();
  await expect(id('menu-notifications')).toHaveCount(0);
  await expect(id('header-panel')).not.toContainText('Notificaciones');
  const row = await orders.boundingBox();
  expect(row!.y).toBeGreaterThan((await id('menu-interactions').boundingBox())!.y);
  expect(row!.y).toBeLessThan((await page.getByText('SOPORTE MÉDICO', { exact: true }).boundingBox())!.y);
  await screenshot('menu-pedidos');
  await orders.click();

  await expect(id('orders-active')).toHaveText('Activos');
  await expect(id('orders-previous')).toHaveText('Anteriores');
  await expect(page.getByText('Mis pedidos', { exact: true })).toBeVisible();
  await expect(page.getByText('En camino · 12 min', { exact: true })).toBeVisible();
  await expect(page.getByText('En camino · 24 min', { exact: true })).toBeVisible();
  await expect(page.getByText('En preparación', { exact: true })).toBeVisible();
  await expect(id('order-detail-2046')).toHaveText('Ver detalle');
  await expect(id('order-detail-2046')).toBeInViewport({ ratio: 1 });
  await expect(id('order-track-2046')).toHaveCount(0);
  await expect(id('delivery-map')).toHaveCount(0);
  await screenshot('pedidos');

  for (const number of [2048, 2047]) {
    const track = id(`order-track-${number}`);
    await expect(page.getByText(`Pedido #${number}`, { exact: true })).toBeVisible();
    await expect(track).toHaveText('Ver entrega');
    await expect(track).toBeInViewport({ ratio: 1 });
    await verifyOrderPopup(page, `order-track-${number}`, 'delivery', `entrega-${number}-${width}`);
  }

  await verifyOrderPopup(page, 'order-detail-2046', 'order-detail', `pedido-preparacion-${width}`);
  await id('orders-previous').click();
  await expect(page.getByTestId(/^order-track-/)).toHaveCount(0);
  await expect(id('order-detail-2046')).toHaveCount(0);
  await expect(page.getByText(/^Pedido #\d+$/).first()).toBeVisible();
  await expect(page.getByText('Ver detalle', { exact: true }).first()).toBeInViewport();
  await screenshot('pedidos-anteriores');
  await verifyOrderPopup(page, 'order-detail-2039', 'order-detail', `entregado-${width}`);
  await id('orders-active').click();
  await expect(id('order-track-2048')).toBeVisible();
  await id('orders-close').click();
  await expect(id('orders-active')).toHaveCount(0);
  await expect.poll(() => id('home-pager').evaluate(element => Math.round(element.scrollLeft))).toBe(width);
}

function selectorStyle(page: Page, name: 'body' | 'compras' | 'programs') {
  const ids = name === 'body' ? ['body-tab-personal', 'body-tab-hospital'] : [`${name}-active`, `${name}-previous`];
  return Promise.all(ids.map(id => page.getByTestId(id).evaluate(tab => {
    const capsule = tab.parentElement!;
    const label = tab.firstElementChild!;
    const frame = capsule.getBoundingClientRect();
    const bounds = tab.getBoundingClientRect();
    const text = label.getBoundingClientRect();
    const [capsuleBox, tabBox] = [capsule, tab].map(node => {
      const { width, height } = node.getBoundingClientRect();
      const { backgroundColor, borderRadius, boxShadow } = getComputedStyle(node);
      return { width, height, backgroundColor, borderRadius, boxShadow };
    });
    const { color, fontFamily, fontSize, fontWeight, lineHeight, letterSpacing } = getComputedStyle(label);
    return {
      capsule: capsuleBox,
      centered: Math.abs(frame.left + frame.width / 2 - innerWidth / 2) < 0.5,
      tab: tabBox,
      left: bounds.left - frame.left,
      top: bounds.top - frame.top,
      selected: tab.getAttribute('aria-selected'),
      label: { color, fontFamily, fontSize, fontWeight, lineHeight, letterSpacing,
        centered: Math.abs(text.left + text.width / 2 - bounds.left - bounds.width / 2) < 0.5
          && Math.abs(text.top + text.height / 2 - bounds.top - bounds.height / 2) < 0.5 },
    };
  })));
}

async function parameterReference(page: Page, width: number) {
  await page.getByTestId('menu-records').click();
  await expect(page.getByTestId('body-tab-personal')).toHaveAttribute('aria-selected', 'true');
  const first = await selectorStyle(page, 'body');
  expect(first[0].centered).toBe(true);
  expect(first[0].capsule.width).toBe(Math.min(248, width - 120));
  await page.screenshot({ path: `test-results/pharmacy-layout/parametros-${width}.png` });
  await page.getByTestId('body-tab-hospital').click();
  await expect(page.getByTestId('body-tab-hospital')).toHaveAttribute('aria-selected', 'true');
  const second = await selectorStyle(page, 'body');
  await page.getByTestId('archive-close').click();
  await expect(page.getByTestId('body-tab-personal')).toHaveCount(0);
  return { first, second };
}

type Reference = Awaited<ReturnType<typeof parameterReference>>;

async function verifyPurchases(page: Page, width: number, reference: Reference) {
  const id = (name: string) => page.getByTestId(name);
  const purchases = page.getByRole('tab', { name: 'Mis compras', exact: true });
  await purchases.click();
  await expect(purchases).toHaveAttribute('aria-selected', 'true');
  await expect(id('compras-active')).toHaveText('Por entregar');
  await expect(id('compras-previous')).toHaveText('Entregadas');
  await expect.poll(() => selectorStyle(page, 'compras')).toEqual(reference.first);

  const checkList = async (numbers: number[], name: string) => {
    await expect(page.getByTestId(/^compra-\d+$/)).toHaveCount(numbers.length);
    for (const number of numbers) {
      await expect(id(`compra-${number}`)).toHaveText('Ver pedido');
      await expect(id(`compra-${number}`)).toBeInViewport();
    }
    await expect(page.getByText('Tus pedidos', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Aún no tienes pedidos', { exact: true })).toHaveCount(0);
    await expect(id('delivery-map')).toHaveCount(0);
    await page.screenshot({ path: `test-results/pharmacy-layout/compras-${name}-${width}.png` });
  };

  await checkList([2048, 2047, 2046], 'por-entregar');
  for (const number of [2048, 2047]) {
    await verifyOrderPopup(page, `compra-${number}`, 'delivery', `compra-${number}-${width}`);
  }
  await verifyOrderPopup(page, 'compra-2046', 'order-detail', `compra-2046-${width}`);
  await id('compras-previous').click();
  await expect.poll(() => selectorStyle(page, 'compras')).toEqual(reference.second);
  await checkList([2039, 2024, 2016], 'entregadas');
  await verifyOrderPopup(page, 'compra-2039', 'order-detail', `compra-2039-${width}`);
  await expect(purchases).toHaveAttribute('aria-selected', 'true');
  await id('compras-active').click();
  await expect(id('compra-2048')).toBeVisible();
  await verifyPrograms(page, width, reference);
  await page.getByRole('tab', { name: 'Productos', exact: true }).click();
  await expect(id('pharmacy-search')).toBeVisible();
}

async function verifyPrograms(page: Page, width: number, reference: Reference) {
  const id = (name: string) => page.getByTestId(name);
  const screenshot = (name: string) => page.screenshot({ path: `test-results/pharmacy-layout/apego-${name}-${width}.png` });
  await page.getByRole('tab', { name: 'Apego', exact: true }).click();
  await expect(id('programs-active')).toHaveText('Disponibles');
  await expect(id('programs-previous')).toHaveText('Mis solicitudes');
  await expect.poll(() => selectorStyle(page, 'programs')).toEqual(reference.first);
  const program = id('program-continuidad');
  await expect(program).toHaveText('Ver programa');
  await expect(program).toBeInViewport();
  await screenshot('disponibles');
  await id('programs-previous').click();
  await expect.poll(() => selectorStyle(page, 'programs')).toEqual(reference.second);
  await expect(program).toHaveCount(0);
  await expect(id('program-request-continuidad')).toHaveCount(0);
  await screenshot('sin-solicitudes');
  await id('programs-active').click();
  await program.click();
  await expect(page.getByRole('heading', { name: 'Programa', exact: true })).toBeVisible();
  await expect(page.getByText('Programa Continuidad', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Solicitar inscripción de ejemplo', exact: true })).toBeDisabled();
  await screenshot('detalle');
  await id('pharmacy-back').click();
  await expect(program).toBeVisible();
}

async function verifyDemoEnrollment(page: Page, width: number) {
  const id = (name: string) => page.getByTestId(name);
  await id('program-continuidad').click();
  const submit = page.getByRole('button', { name: 'Solicitar inscripción de ejemplo', exact: true });
  await expect(submit).toBeDisabled();
  await page.getByRole('checkbox', { name: 'Acepto las condiciones del programa de demostración', exact: true }).click();
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(id('program-request-continuidad')).toBeInViewport();
  await expect(page.getByText('En revisión · Demostración', { exact: true })).toBeVisible();
  await page.screenshot({ path: `test-results/pharmacy-layout/apego-solicitud-${width}.png` });
  await id('program-request-continuidad').click();
  await expect(page.getByText('En revisión · Demostración', { exact: true })).toBeVisible();
  await expect(submit).toHaveCount(0);
  await id('pharmacy-back').click();
  await expect(id('program-request-continuidad')).toBeVisible();
}

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];
  await mkdir('test-results/pharmacy-layout', { recursive: true });
  try {
    for (const viewport of [{ width: 372, height: 637 }, { width: 390, height: 844 }, { width: 320, height: 640 }]) {
      const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const errors: string[] = [];
      const forbidden: string[] = [];
      await context.route('**/*', async route => {
        const request = route.request();
        if (new URL(request.url()).origin !== origin || request.method() !== 'GET') { forbidden.push(request.method()); await route.abort(); }
        else await route.continue();
      });
      await context.addInitScript(({ state, key }) => {
        if (window.top === window) localStorage.setItem(key, JSON.stringify(state));
      }, { state: createDemoState(), key: STORAGE_KEY });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(origin);
      await expect(page.getByTestId('header-menu')).toBeVisible({ timeout: 120000 });
      await verifyNotifications(page, viewport.width);
      const reference = await parameterReference(page, viewport.width);
      await page.getByTestId('header-menu').click();
      await verifyOrders(page, viewport.width);
      await page.getByTestId('header-menu').click();
      await page.getByTestId('nav-pharmacy').click();
      await expect(page.getByTestId('pharmacy-popup')).toBeVisible();
      await expect(page.getByTestId('pharmacy-search')).toBeVisible();
      const popup = await page.getByTestId('pharmacy-popup').boundingBox();
      const header = await page.getByTestId('home-top-navigation').boundingBox();
      expect(popup!.y).toBeCloseTo(68, 0);
      expect(popup!.x).toBe(0);
      expect(popup!.width).toBe(viewport.width);
      expect(header!.y + header!.height).toBeLessThanOrEqual(popup!.y);
      await expect(page.getByTestId('home-top-logo')).toHaveCount(1);
      await expect(page.getByText('Tu bienestar, cerca de ti')).toHaveCount(0);
      await page.screenshot({ path: `test-results/pharmacy-layout/catalog-${viewport.width}.png` });
      await page.getByTestId('pharmacy-add-featured').click();
      await expect(page.getByTestId('pharmacy-seller-popup')).toBeVisible();
      await page.getByTestId('pharmacy-seller-option-demo-sunscreen').click();
      await page.getByTestId('pharmacy-seller-add').click();
      await expect(page.getByTestId('pharmacy-cart-added-popup')).toBeVisible();
      await page.getByTestId('pharmacy-cart-added-confirm').click();
      await expect(page.getByTestId('pharmacy-cart-added-popup')).toHaveCount(0);
      await expect(page.getByTestId('pharmacy-cart')).toHaveAttribute('aria-label', 'Carrito, 1 productos');
      await page.getByTestId('pharmacy-product-demo-cleanser').click();
      expect((await page.getByTestId('pharmacy-popup').boundingBox())!.y).toBe(popup!.y);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('pharmacy-search')).toBeVisible();
      await page.getByTestId('pharmacy-filters').click();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('pharmacy-apply-filters')).toHaveCount(0);
      await expect(page.getByTestId('pharmacy-popup')).toBeVisible();
      await verifyPurchases(page, viewport.width, reference);
      await expect(page.getByTestId('pharmacy-cart')).toHaveAttribute('aria-label', 'Carrito, 1 productos');
      await page.getByTestId('pharmacy-close').click();
      await expect(page.getByTestId('pharmacy-popup')).toHaveCount(0);
      await expect.poll(() => page.getByTestId('home-pager').evaluate(element => Math.round(element.scrollLeft))).toBe(viewport.width);
      await page.getByTestId('header-menu').click();
      await page.getByTestId('nav-pharmacy').click();
      await expect(page.getByTestId('pharmacy-search')).toBeVisible();
      await page.getByTestId('pharmacy-backdrop').click({ position: { x: 5, y: 5 } });
      await expect(page.getByTestId('pharmacy-popup')).toHaveCount(0);
      await expect.poll(() => page.getByTestId('home-pager').evaluate(element => Math.round(element.scrollLeft))).toBe(viewport.width);
      await page.getByTestId('home-tab-today').click();
      await page.getByTestId('header-menu').click();
      await page.getByTestId('nav-pharmacy').click();
      await expect(page.getByTestId('pharmacy-search')).toBeVisible();
      await page.screenshot({ path: `test-results/pharmacy-layout/today-${viewport.width}.png` });
      await page.goBack();
      await expect(page.getByTestId('pharmacy-popup')).toHaveCount(0);
      await page.goForward();
      await expect(page.getByTestId('pharmacy-search')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('pharmacy-popup')).toHaveCount(0);
      await page.getByTestId('header-menu').click();
      await page.getByTestId('nav-adherence-programs').click();
      await expect(page.getByRole('tab', { name: 'Apego', exact: true }).getByText('Apego')).toHaveCSS('font-weight', '600');
      await verifyDemoEnrollment(page, viewport.width);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('pharmacy-popup')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
      expect(errors).toEqual([]);
      expect(forbidden).toEqual([]);
      results.push({ viewport, popup, header, preservedHome: true, checks: 'header-notifications,notifications-close,drawer-no-notifications,active-orders,delivery-map,delivery-call,delivery-message,preparing-detail,previous-orders,purchases-pending,purchases-delivered,cart-preserved,full-width,real-home,stable-top,featured-add,product-back,filters-cancel,close,reopen,backdrop,history-back-forward,escape,adherence,program-tabs,program-detail,demo-enrollment,no-overflow', errors });
      await context.close();
    }
    await writeFile('test-results/pharmacy-layout/result.json', JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results));
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
