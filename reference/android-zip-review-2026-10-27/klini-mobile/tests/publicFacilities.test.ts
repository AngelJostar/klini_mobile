import assert from 'node:assert/strict';
import test from 'node:test';
import { getPublicFacilities } from '../src/domain/publicFacilities';

test('the CLUES snapshot is reused and contains both fixed facility types across Mexico', () => {
  const units = getPublicFacilities();
  assert.strictEqual(getPublicFacilities(), units);
  assert.equal(new Set(units.map(unit => unit.id)).size, units.length);
  assert.equal(new Set(units.map(unit => unit.state)).size, 25);
  assert.equal(units.filter(unit => unit.kind === 'hospital').length, 591);
  assert.equal(units.filter(unit => unit.kind === 'clinic').length, 8738);
  assert.equal(units.length, 9329);
});

test('only IMB locations with usable public identifiers and coordinates are listed', () => {
  for (const unit of getPublicFacilities()) {
    assert.match(unit.id, /^[A-Z]{2}IMB\d{6}$/);
    assert.match(unit.postalCode, /^\d{5}$/);
    assert.ok(unit.latitude >= 14.4 && unit.latitude <= 32.8);
    assert.ok(unit.longitude >= -118.5 && unit.longitude <= -86.5);
    for (const field of [unit.name, unit.address, unit.municipality, unit.state]) {
      assert.ok(field.length && field.trim() === field);
      assert.doesNotMatch(field, /@|https?:\/\//i);
    }
  }
  assert.ok(!getPublicFacilities().some(unit => unit.id === 'SLIMB003222' || unit.id === 'TCIMB002652'));
});

test('the catalog keeps leading zeros, addresses and distinct hospital and outpatient points in CDMX', () => {
  const units = getPublicFacilities();
  assert.deepEqual(units.find(unit => unit.id === 'DFIMB000026'), {
    id: 'DFIMB000026', kind: 'hospital', name: 'Hospital Pediátrico Azcapotzalco',
    state: 'Ciudad de México', municipality: 'Azcapotzalco', postalCode: '02000',
    address: 'Calle Castilla Oriente 90, Azcapotzalco', latitude: 19.4844068, longitude: -99.185475,
  });
  assert.deepEqual(units.find(unit => unit.id === 'DFIMB000043'), {
    id: 'DFIMB000043', kind: 'clinic', name: 'C.S.T-I Prohogar',
    state: 'Ciudad de México', municipality: 'Azcapotzalco', postalCode: '02600',
    address: 'Calle 22 Esquina 19 s/n, Prohogar', latitude: 19.486, longitude: -99.1818,
  });
});
