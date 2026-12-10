import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_PRODUCTS, type Product } from '../src/domain/pharmacy';
import { pharmacyDemoImageKey, pharmacyLowestPriceCents } from '../src/domain/pharmacyPresentation';
test('all four demo families and exact seller offers retain their own bundled image, never live products', () => {
  for (const [index, key] of ['sunscreen', 'cleanser', 'glucose', 'medicine'].entries()) {
    const product = DEMO_PRODUCTS[index];
    for (const offer of [product, ...(product.offers ?? [])]) {
      assert.equal(pharmacyDemoImageKey(offer, true), key);
      assert.equal(pharmacyDemoImageKey(offer, false), undefined);
    }
    assert.equal(pharmacyDemoImageKey({ id: 'unknown', catalogItemId: product.id }, true), undefined);
    assert.equal(pharmacyDemoImageKey({ id: product.id, catalogItemId: 'other' }, true), undefined);
  }
});
test('catalog minimum comes from selectable offers without changing the Klini price or offer order', () => {
  const before = JSON.stringify(DEMO_PRODUCTS);
  assert.equal(pharmacyLowestPriceCents(DEMO_PRODUCTS[0]), 30500);
  assert.equal(pharmacyLowestPriceCents(DEMO_PRODUCTS[1]), 16500);
  assert.equal(DEMO_PRODUCTS[0].priceCents, 32000);
  assert.equal(JSON.stringify(DEMO_PRODUCTS), before);
});

test('minimum excludes sold-out offers and remains available when Klini has no stock or no offer', () => {
  const product = DEMO_PRODUCTS[0];
  const missing = { ...product, offers: product.offers!.filter(offer => !offer.provider?.isKlini) };
  assert.equal(pharmacyLowestPriceCents(missing), 30500);
  const exhausted = { ...product, offers: product.offers!.map(offer => offer.provider?.isKlini ? { ...offer, stock: 0 } : offer) };
  assert.equal(pharmacyLowestPriceCents(exhausted), 30500);
  const cheapestExhausted = { ...product, offers: product.offers!.map(offer => offer.priceCents === 30500 ? { ...offer, stock: 0 } : offer) };
  assert.equal(pharmacyLowestPriceCents(cheapestExhausted), 31000);
  assert.equal(pharmacyLowestPriceCents({ ...product, offers: product.offers!.map(offer => ({ ...offer, stock: 0 })) }), undefined);
  assert.equal(pharmacyLowestPriceCents({ ...product, priceCents: -1 } as Product), undefined);
});

test('legacy individual offers retain exact cents including valid zero and never invent stock', () => {
  const product = { ...DEMO_PRODUCTS[0], offers: undefined, priceCents: 12345, stock: 1 };
  assert.equal(pharmacyLowestPriceCents(product), 12345);
  assert.equal(pharmacyLowestPriceCents({ ...product, priceCents: 0 }), 0);
  assert.equal(pharmacyLowestPriceCents({ ...product, stock: 0 }), undefined);
});

test('minimum never advertises a distributor excluded by the current seller selection limit', () => {
  const product = DEMO_PRODUCTS[0];
  const fourthDistributor = { ...product.offers![1], id: 'extra-offer', provider: { id: '9005', name: 'Otro distribuidor' }, priceCents: 100 };
  assert.equal(pharmacyLowestPriceCents({ ...product, offers: [...product.offers!, fourthDistributor] }), 30500);
});
