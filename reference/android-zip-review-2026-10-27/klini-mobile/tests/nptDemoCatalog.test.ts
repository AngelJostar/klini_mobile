import test from 'node:test';
import assert from 'node:assert/strict';
import { nptCatalog, nptTypes } from '../src/domain/nptDemoCatalog';

test('the demo has all options shown in the request flow', () => {
  assert.equal(nptCatalog.macros.length, 8);
  assert.equal(nptCatalog.electrolytes.length, 7);
  assert.equal(nptCatalog.additives.length, 19);
  assert.equal(nptCatalog.diluents.length, 2);
});

test('NPT draft keys and visible presentations are unique across all four steps', () => {
  const items = Object.values(nptCatalog).flat();
  const keys = new Set(items.map(item => item.id));
  const presentations = new Set(items.map(item => [item.name, item.detail].join(' ')));
  assert.equal(keys.size, items.length);
  assert.equal(presentations.size, items.length);
  for (const item of items) {
    assert.match(item.id, /^[a-z][a-z0-9_]*$/);
    assert.ok(item.name.trim() && item.unit.trim());
    if (item.detail !== undefined) assert.ok(item.detail.trim());
  }
});

test('NPT variants can be distinguished in the form and the review', () => {
  const variants = nptCatalog.macros.filter(item => item.name === 'Aminoácidos cristalinos');
  assert.deepEqual(variants.map(item => item.detail), ['8.5%', '10%']);
  assert.ok(nptCatalog.macros.every(item => item.unit === 'g/kg'));
  assert.ok(nptCatalog.electrolytes.every(item => item.unit === 'mEq/kg'));
  assert.ok(nptCatalog.diluents.every(item => item.unit === 'mL'));
  assert.equal(nptCatalog.additives.filter(item => item.name.startsWith('Albúmina')).length, 2);
  assert.deepEqual(nptTypes, ['Adulto', 'Pediátrico']);
});
