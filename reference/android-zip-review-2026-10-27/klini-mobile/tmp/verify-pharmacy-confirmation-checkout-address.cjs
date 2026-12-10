const { chromium, expect } = require('@playwright/test');
const fs = require('node:fs');
const output = 'test-results/pharmacy-confirmation-checkout-address-20261206';
const origin = 'http://127.0.0.1:8102';
const storageKey = '@klini/app-state:v1';

async function openPharmacy(page) {
  await page.goto(origin, { timeout: 90000 });
  await page.getByTestId('header-menu').click();
  await page.getByTestId('nav-pharmacy').click();
}

async function main() {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const results = [];
  try {
    for (const width of [390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: width === 320 ? 640 : 844 }, reducedMotion: 'reduce' });
      const blocked = [];
      await context.route('**/*', async route => {
        const request = route.request();
        if (new URL(request.url()).origin !== origin || request.method() !== 'GET') {
          blocked.push(request.method() + ' ' + new URL(request.url()).origin);
          await route.abort();
        } else await route.continue();
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await openPharmacy(page);
      let count = 0;
      let failedSaveTested = false;
      const popup = page.getByTestId('pharmacy-cart-added-popup');
      for (const method of ['confirm', 'close', 'backdrop', 'outer-backdrop', 'escape']) {
        await page.getByTestId('pharmacy-add-featured').click();
        await page.getByTestId('pharmacy-seller-option-demo-sunscreen-farmasoma').click();
        if (width === 390 && method === 'confirm') {
          await page.evaluate(key => {
            const original = Storage.prototype.setItem;
            let fail = true;
            Storage.prototype.setItem = function (storageKey, value) {
              if (this === localStorage && storageKey === key && fail) {
                fail = false;
                throw new DOMException('Synthetic cart save failure', 'QuotaExceededError');
              }
              return original.call(this, storageKey, value);
            };
          }, storageKey);
          await page.getByTestId('pharmacy-seller-add').click();
          await expect(page.getByTestId('pharmacy-seller-error')).toBeVisible();
          await expect(popup).toHaveCount(0);
          await expect(page.getByTestId('pharmacy-cart')).toHaveAttribute('aria-label', 'Carrito, 0 productos');
          failedSaveTested = true;
        }
        await page.getByTestId('pharmacy-seller-add').click();
        count++;
        await expect(popup).toBeVisible();
        await expect(popup).toHaveRole('dialog');
        await expect(page.getByTestId('pharmacy-seller-popup')).toHaveCount(0);
        await expect(page.getByTestId('pharmacy-content').getByText('Producto agregado al carrito.', { exact: true })).toHaveCount(0);
        await expect(page.getByTestId('pharmacy-content')).toHaveAttribute('aria-hidden', 'true');
        await expect(page.getByTestId('pharmacy-cart')).toHaveAttribute('aria-label', `Carrito, ${count} productos`);
        await expect.poll(() => popup.evaluate(node => node.contains(document.activeElement))).toBe(true);
        await page.keyboard.press('Tab');
        await expect.poll(() => popup.evaluate(node => node.contains(document.activeElement))).toBe(true);
        if (method === 'confirm') await page.screenshot({ path: `${output}/added-popup-${width}.png` });
        if (method === 'confirm') await page.getByTestId('pharmacy-cart-added-confirm').click();
        else if (method === 'close') await page.getByTestId('pharmacy-cart-added-popup-close').click();
        else if (method === 'backdrop') await page.getByTestId('pharmacy-cart-added-popup-backdrop').click({ position: { x: 20, y: 60 } });
        else if (method === 'outer-backdrop') await page.getByTestId('pharmacy-backdrop').click({ position: { x: 3, y: 20 } });
        else await page.keyboard.press('Escape');
        await expect(popup).toHaveCount(0);
        await expect(page.getByTestId('pharmacy-popup')).toBeVisible();
        await expect(page.getByTestId('pharmacy-cart')).toBeFocused();
      }
      await page.getByTestId('pharmacy-cart').click();
      const pay = page.getByTestId('pharmacy-checkout');
      await expect(pay).toHaveAccessibleName('Pagar');
      await expect(pay).toBeEnabled();
      const payGeometry = await pay.evaluate(node => {
        const rect = node.getBoundingClientRect();
        const panel = node.closest('[data-testid="pharmacy-popup"]').getBoundingClientRect();
        return { width: rect.width, height: rect.height, centerOffset: rect.x + rect.width / 2 - panel.x - panel.width / 2, background: getComputedStyle(node).backgroundColor };
      });
      expect(payGeometry.height).toBeGreaterThanOrEqual(44);
      expect(Math.abs(payGeometry.centerOffset)).toBeLessThan(1);
      expect(payGeometry.width).toBeLessThan(width * .6);
      await page.screenshot({ path: `${output}/cart-pay-${width}.png` });
      await pay.click();
      await expect(page.getByTestId('pharmacy-address-form')).toBeVisible();
      await expect(page.getByTestId('pharmacy-address-name')).toHaveCount(0);
      const delivery = await page.getByTestId('pharmacy-address-delivery').boundingBox();
      const street = await page.getByTestId('pharmacy-address-street').boundingBox();
      expect(delivery.y + delivery.height).toBeLessThan(street.y);
      await expect(page.getByTestId('pharmacy-address-next')).toBeDisabled();
      await page.getByTestId('pharmacy-address-street').fill('Calle de demostración 123');
      await page.getByTestId('pharmacy-address-neighborhood').fill('Centro');
      await page.getByTestId('pharmacy-address-postal').fill('03100');
      await expect(page.getByTestId('pharmacy-address-next')).toBeEnabled();
      await page.screenshot({ path: `${output}/address-top-${width}.png` });
      await page.getByTestId('pharmacy-address-next').click();
      await page.getByRole('checkbox', { name: 'Acepto las condiciones de la demostración', exact: true }).click();
      await page.getByTestId('pharmacy-submit').click();
      await expect(page.getByText('Pedido de ejemplo guardado', { exact: true })).toBeVisible();
      const saved = await page.evaluate(key => {
        const state = JSON.parse(localStorage.getItem(key));
        return { name: state.profile.name, orders: state.pharmacy.orders, cart: state.pharmacy.cart };
      }, storageKey);
      expect(saved.orders).toHaveLength(1);
      expect(saved.orders[0].address.name).toBe(saved.name.trim());
      expect(saved.orders[0].lines[0].quantity).toBe(5);
      expect(saved.orders[0].lines[0].product.priceCents).toBe(30500);
      expect(saved.cart).toHaveLength(0);
      expect(errors).toEqual([]);
      expect(blocked).toEqual([]);
      results.push({ width, dismissMethods: ['confirm', 'close', 'backdrop', 'outer-backdrop', 'escape'], successOnlyAfterSave: true, failedSaveTested, focusRestoredToCart: true, noInlineSuccess: true, payGeometry, deliveryAboveStreet: true, nameFieldRemoved: true, profileRecipientPersisted: true, errors, blocked });
      await context.close();
    }
    fs.writeFileSync(`${output}/result.json`, JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results));
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error.stack); process.exitCode = 1; });
