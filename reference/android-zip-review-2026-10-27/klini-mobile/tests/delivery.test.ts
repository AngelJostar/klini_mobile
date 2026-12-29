import test from 'node:test';
import assert from 'node:assert/strict';
import { deliveryRows } from '../src/domain/delivery';
import type { RemotePharmacyOrder } from '../src/services/pharmacy-api';

const remote: RemotePharmacyOrder = {
  id: '2048', createdAt: '2026-11-11T20:00:00Z', status: 'submitted', paymentStatus: 'not_configured',
  lines: [], subtotalCents: 0, shippingCents: 0, totalCents: 0,
};

test('only the two sample orders in transit have a courier and a route', () => {
  const rows = deliveryRows([], true);
  assert.equal(rows.filter(row => row.status === 'preparing').length, 1);
  assert.equal(rows.filter(row => row.status === 'delivered').length, 3);
  const routes = rows.flatMap(row => 'sample' in row && row.sample.status === 'en-route'
    ? [[row.id, row.sample.minutes, row.sample.route]] : []);
  assert.deepEqual(routes, [['2048', 12, 'roma'], ['2047', 24, 'condesa']]);
});

test('connected purchases never receive sample routes, including when a number matches a demo', () => {
  assert.deepEqual(deliveryRows([], false), []);
  for (const status of ['submitted', 'preparing', 'in_transit', 'delivered', 'cancelled']) {
    const purchase = { ...remote, status };
    const rows = deliveryRows([purchase], false);
    assert.equal(rows.length, 1);
    assert.ok('purchase' in rows[0] && rows[0].purchase === purchase);
    assert.equal('sample' in rows[0], false);
  }
});

test('the existing order wins over a sample with the same id without changing the history', () => {
  const purchases = Object.freeze([remote]);
  const matches = deliveryRows(purchases, true).filter(row => row.id === remote.id);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].summary, 'Solicitud enviada');
  assert.equal(purchases.length, 1);
});
