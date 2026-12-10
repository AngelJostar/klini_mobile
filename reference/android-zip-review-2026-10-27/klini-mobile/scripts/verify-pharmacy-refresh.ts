import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';
const origin = process.env.KLINI_QA_ORIGIN ?? 'http://127.0.0.1:8102';
const output = 'test-results/pharmacy-min-price-20261206';
async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const reports = [];
  try {
    for (const viewport of [{width:390,height:844},{width:320,height:640}]) {
      const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
      const errors: string[] = [], forbidden: string[] = [];
      await context.route('**/*', async route => {
        const request = route.request();
        if (new URL(request.url()).origin !== origin || request.method() !== 'GET') { forbidden.push(request.method() + ' ' + new URL(request.url()).origin); await route.abort(); }
        else await route.continue();
      });
      await context.addInitScript(({state,key}) => localStorage.setItem(key,JSON.stringify(state)), {state:createDemoState(),key:STORAGE_KEY});
      const page=await context.newPage();
      page.on('pageerror', e=>errors.push(e.message));
      await page.goto(origin);
      await expect(page.getByTestId('header-menu')).toBeVisible({timeout:120000});
      await page.getByTestId('header-menu').click();
      await page.getByTestId('nav-pharmacy').click();
      await expect(page.getByTestId('pharmacy-popup')).toBeVisible();
      await expect(page.getByText('Sin imagen',{exact:true})).toHaveCount(0);
      await expect(page.getByTestId('pharmacy-image-demo-sunscreen').first()).toBeVisible();
      const imageState = () => page.locator('[data-testid^="pharmacy-image-"] img').evaluateAll(images=>images.map(img=>({loaded:(img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth>0,src:(img as HTMLImageElement).currentSrc})));
      await expect.poll(async () => { const images = await imageState(); return images.length >= 5 && images.every(image => image.loaded); }).toBe(true);
      const photos = await imageState();
      const sunscreenPrices = page.getByTestId('pharmacy-price-demo-sunscreen');
      await expect(sunscreenPrices).toHaveCount(2);
      for (const price of await sunscreenPrices.all()) await expect(price).toHaveText('$305');
      const cleanser = page.getByTestId('pharmacy-card-demo-cleanser');
      await expect(cleanser.getByTestId('pharmacy-price-demo-cleanser')).toHaveText('$165');
      for (const scope of [page.getByTestId('pharmacy-featured-product'), page.getByTestId('pharmacy-card-demo-sunscreen'), cleanser]) {
        await expect(scope.locator('[data-testid^="pharmacy-price-"]')).toHaveCount(1);
        for (const seller of ['Klini', 'Farmasoma', 'Surtiplaza', 'Distribuidor C']) await expect(scope.getByText(seller, { exact: true })).toHaveCount(0);
      }
      await expect(page.locator('[data-testid^="pharmacy-price-list-"]')).toHaveCount(0);
      await page.screenshot({path:output+'/catalog-'+viewport.width+'.png'});
      await page.getByTestId('pharmacy-add-featured').click();
      await expect(page.getByTestId('pharmacy-seller-popup')).toBeVisible();
      await expect(page.getByTestId('pharmacy-seller-popup').getByTestId('pharmacy-image-demo-sunscreen')).toBeVisible();
      for (const text of ['Klini', 'Farmasoma', 'Surtiplaza', 'Distribuidor C', '$320', '$305', '$310', '$330']) await expect(page.getByTestId('pharmacy-seller-popup').getByText(text, { exact: true })).toHaveCount(1);
      await page.getByTestId('pharmacy-seller-option-demo-sunscreen-farmasoma').click();
      await page.screenshot({path:output+'/seller-'+viewport.width+'.png'});
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('pharmacy-seller-popup')).toHaveCount(0);
      await expect(page.getByTestId('pharmacy-cart')).toHaveAttribute('aria-label','Carrito, 0 productos');
      await page.getByTestId('pharmacy-add-featured').click();
      await page.getByTestId('pharmacy-seller-option-demo-sunscreen-farmasoma').click();
      await page.getByTestId('pharmacy-seller-add').click();
      await expect(page.getByTestId('pharmacy-cart-added-popup')).toBeVisible();
      await page.getByTestId('pharmacy-cart-added-confirm').click();
      await expect(page.getByTestId('pharmacy-cart-added-popup')).toHaveCount(0);
      await expect(page.getByTestId('pharmacy-cart')).toHaveAttribute('aria-label','Carrito, 1 productos');
      await page.getByTestId('pharmacy-cart').click();
      await expect(page.getByTestId('pharmacy-cart-seller-demo-sunscreen-farmasoma')).toHaveText('Farmasoma');
      await expect(page.getByTestId('pharmacy-cart-line-demo-sunscreen-farmasoma').getByText('$305', { exact: true })).toHaveCount(1);
      await expect(page.getByTestId('pharmacy-image-demo-sunscreen-farmasoma')).toBeVisible();
      await page.screenshot({path:output+'/cart-'+viewport.width+'.png'});
      await page.getByTestId('pharmacy-checkout').click();
      await expect(page.getByTestId('pharmacy-address-form')).toBeVisible();
      await expect(page.getByTestId('pharmacy-address-next')).toBeDisabled();
      const area=await page.getByTestId('pharmacy-address-neighborhood').boundingBox();
      const postal=await page.getByTestId('pharmacy-address-postal').boundingBox();
      const street=await page.getByTestId('pharmacy-address-street').boundingBox();
      expect(area!.y).toBeCloseTo(postal!.y,0);
      expect(street!.width).toBeGreaterThan(area!.width+postal!.width);
      const delivery=await page.getByTestId('pharmacy-address-delivery').boundingBox();
      const next=await page.getByTestId('pharmacy-address-next').boundingBox();
      expect(delivery!.y+delivery!.height).toBeLessThanOrEqual(Math.min(street!.y,area!.y,postal!.y));
      expect(next!.y+next!.height).toBeLessThanOrEqual(viewport.height);
      await page.getByTestId('pharmacy-address-street').fill('Calle Ejemplo 123');
      await page.getByTestId('pharmacy-address-neighborhood').fill('Colonia Centro');
      await page.getByTestId('pharmacy-address-postal').fill('0310');
      await expect(page.getByTestId('pharmacy-address-next')).toBeDisabled();
      await page.getByTestId('pharmacy-address-postal').fill('03100');
      await page.getByTestId('pharmacy-address-reference').fill('Referencia ficticia');
      await expect(page.getByTestId('pharmacy-address-next')).toBeEnabled();
      await page.screenshot({path:output+'/address-'+viewport.width+'.png'});
      await page.getByTestId('pharmacy-address-next').click();
      await expect(page.getByTestId('pharmacy-submit')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('pharmacy-address-street')).toHaveValue('Calle Ejemplo 123');
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('pharmacy-cart-seller-demo-sunscreen-farmasoma')).toHaveText('Farmasoma');
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('pharmacy-search')).toBeVisible();
      await page.getByTestId('pharmacy-close').click();
      await expect(page.getByTestId('pharmacy-popup')).toHaveCount(0);
      await page.getByTestId('header-menu').click();
      await page.getByTestId('nav-pharmacy').click();
      await expect(page.getByTestId('pharmacy-cart')).toHaveAttribute('aria-label','Carrito, 1 productos');
      expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
      expect(errors).toEqual([]); expect(forbidden).toEqual([]);
      reports.push({viewport,photos:photos.length,imagesLoaded:true,oneLowestPricePerProduct:true,featuredAndCatalogSunscreenCents:30500,cleanserCents:16500,sellerPricesRetainedInPopup:true,cancelPreservesCart:true,selectedSellerRetained:true,addressGeometry:{area,postal,street,delivery,next},errors,forbidden});
      await context.close();
    }
    await writeFile(output+'/result.json',JSON.stringify(reports,null,2));
    console.log(JSON.stringify(reports));
  } finally { await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
