const { chromium, expect } = require('@playwright/test');
const fs = require('node:fs');
const output = 'test-results/profile-edit-drawer-20261208';
const appKey = '@klini/app-state:v1';
const familyIds = ['demo-mateo', 'demo-valentina', 'demo-max', 'demo-luna'];

async function main() {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const results = [];
  try {
    for (const width of [390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: width === 320 ? 640 : 844 }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      const errors = [], forbidden = [];
      page.on('pageerror', error => errors.push(error.message));
      await context.route('**/*', async route => {
        const request = route.request();
        if (new URL(request.url()).origin !== 'http://127.0.0.1:8102' || request.method() !== 'GET') { forbidden.push(request.method() + ' ' + new URL(request.url()).origin); await route.abort(); }
        else await route.continue();
      });
      await page.goto('http://127.0.0.1:8102', { timeout: 90000 });
      await page.getByTestId('header-profile').click();
      await expect(page.getByTestId('managed-profile-demo-mateo')).toBeVisible();
      const drawer = page.getByTestId('profile-drawer');
      const beforeBox = await drawer.boundingBox();
      expect(beforeBox.x + beforeBox.width).toBeCloseTo(width, 0);
      const initial = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), appKey);
      const form = page.getByTestId('profile-edit-popup');
      await page.getByTestId('profile-edit').click();
      await expect(form).toBeVisible();
      expect(await form.evaluate(node => !!node.closest('[data-testid="profile-drawer"]'))).toBe(true);
      const editBox = await drawer.boundingBox();
      expect(editBox).toEqual(beforeBox);
      await expect(drawer).toHaveCount(1);
      await expect(page.getByTestId('profile-select-owner')).toHaveCount(0);
      for (const name of ['name', 'birthDate', 'sex', 'email', 'phone']) await expect(page.getByTestId(`profile-edit-${name}`)).toHaveCount(1);
      await page.screenshot({ path: `${output}/owner-edit-${width}.png` });
      await page.getByTestId('profile-edit-name').fill('Borrador sin guardar');
      await page.getByTestId('profile-edit-close').click();
      await expect(form).toHaveCount(0);
      expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).profile, appKey)).toEqual(initial.profile);
      await page.getByTestId('profile-edit').click();
      await page.getByTestId('profile-edit-email').fill('correo-invalido');
      await page.getByTestId('profile-edit-save').click();
      await expect(page.getByTestId('profile-edit-error')).toContainText('correo');
      await page.getByTestId('profile-edit-email').fill('sofia.demo@example.com');
      await page.evaluate(key => {
        const original = Storage.prototype.setItem;
        let fail = true;
        Storage.prototype.setItem = function (storageKey, value) {
          if (this === localStorage && storageKey === key && fail) { fail = false; throw new DOMException('Synthetic profile save failure', 'QuotaExceededError'); }
          return original.call(this, storageKey, value);
        };
      }, appKey);
      await page.getByTestId('profile-edit-save').click();
      await expect(page.getByTestId('profile-edit-error')).toBeVisible();
      await expect(page.getByTestId('profile-edit-email')).toHaveValue('sofia.demo@example.com');
      await expect(page.getByTestId('profile-close')).toBeEnabled();
      await page.getByTestId('profile-edit-save').evaluate(node => { node.click(); node.click(); });
      await expect(form).toHaveCount(0);
      await expect(page.getByTestId('profile-edit')).toBeVisible();
      expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).profile.email, appKey)).toBe('sofia.demo@example.com');
      await page.getByTestId('managed-profile-demo-mateo').click();
      await page.getByTestId('profile-edit-name').fill('Mateo de ejemplo');
      await page.getByTestId('profile-edit-birthDate').fill('2020-05-15');
      await page.getByTestId('profile-edit-sex').fill('Masculino');
      await page.getByTestId('profile-edit-email').fill('familia@example.com');
      await page.getByTestId('profile-edit-phone').fill('5512345678');
      await page.getByTestId('profile-edit-save').scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${output}/family-edit-scrolled-${width}.png` });
      await page.getByTestId('profile-edit-save').click();
      await expect(form).toHaveCount(0);
      await expect(page.getByTestId('profile-select-demo-mateo')).toContainText('Mateo de ejemplo');
      await page.getByTestId('managed-profile-demo-max').click();
      await expect(form.getByRole('button', { name: 'Mascota', exact: true })).toHaveAttribute('aria-pressed', 'true');
      await page.getByTestId('profile-edit-name').fill('Mascota sin guardar');
      await page.keyboard.press('Escape');
      await expect(form).toHaveCount(0);
      await expect(page.getByTestId('profile-select-demo-max')).toContainText('Max');
      const professionalId = (await page.locator('[data-testid^="managed-profile-"]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-testid').replace('managed-profile-', '')))).find(id => !familyIds.includes(id));
      if (professionalId) {
        await page.getByTestId(`managed-profile-${professionalId}`).click();
        await expect(page.getByTestId('professional-profile-form')).toBeVisible();
        await expect(form).toHaveCount(0);
        await page.getByTestId('profile-back').click();
      }
      await page.getByTestId('profile-edit').click();
      await page.getByTestId('profile-edit-name').fill('Cancelar con X');
      await page.getByTestId('profile-close').click();
      await expect(drawer).toHaveCount(0);
      await page.getByTestId('header-profile').click();
      await page.getByTestId('profile-edit').click();
      await expect(page.getByTestId('profile-edit-name')).toHaveValue(initial.profile.name);
      await expect(page.getByTestId('profile-edit-email')).toHaveValue('sofia.demo@example.com');
      await page.getByTestId('profile-dismiss').click({ position: { x: 3, y: 300 } });
      await expect(drawer).toHaveCount(0);
      await page.reload();
      await page.getByTestId('header-profile').click();
      await expect(page.getByTestId('profile-select-demo-mateo')).toContainText('Mateo de ejemplo');
      const final = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), appKey);
      expect(final.records).toEqual(initial.records);
      expect(final.appointments).toEqual(initial.appointments);
      expect(errors).toEqual([]); expect(forbidden).toEqual([]);
      results.push({ width, drawerGeometry: editBox, sameDrawer: true, ownerAndFamilySave: true, validation: true, failureRetainsDraftAndRetry: true, doubleSaveGuard: true, cancelBackEscapeXBackdrop: true, professionalRoutePreserved: !!professionalId, clinicalDataUnchanged: true, errors, forbidden });
      await context.close();
    }
    fs.writeFileSync(`${output}/result.json`, JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results));
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error.stack); process.exitCode = 1; });
