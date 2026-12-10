import assert from 'node:assert/strict';
import test from 'node:test';
import { DEMO_DOCTORS } from '../src/domain/seed';
import { DIRECTORY_MAP_CITIES, directoryDoctorView, directoryMapInitialViewport, getDirectoryDoctorLocation } from '../src/domain/directoryMap';

test('all six demo practices have bounded locations in the matching two cities', () => {
  assert.equal(DEMO_DOCTORS.length, 6);
  const counts: Record<string, number> = {};
  for (const doctor of DEMO_DOCTORS) {
    const location = getDirectoryDoctorLocation(doctor);
    assert.ok(location);
    assert.ok(Number.isFinite(location.latitude) && Math.abs(location.latitude) <= 85);
    assert.ok(Number.isFinite(location.longitude) && Math.abs(location.longitude) <= 180);
    const city = DIRECTORY_MAP_CITIES.find(item => item.id === location.cityId)!;
    assert.equal(city.label, doctor.city);
    assert.ok(Math.abs(city.latitude - location.latitude) < .05);
    assert.ok(Math.abs(city.longitude - location.longitude) < .05);
    counts[city.id] = (counts[city.id] ?? 0) + 1;
  }
  assert.deepEqual(counts, { cdmx: 4, guadalajara: 2 });
});

test('the original Mateo demo is projected consistently without mutation or a stored-data migration', () => {
  const current = DEMO_DOCTORS.find(doctor => doctor.id === 'doctor-mateo')!;
  const old = { ...current, city: 'Monterrey', address: 'Consultorio de ejemplo · Centro, Monterrey' };
  const before = structuredClone(old);
  const view = directoryDoctorView(old);
  assert.notEqual(view, old);
  assert.equal(view.city, 'Guadalajara');
  assert.equal(view.address, 'Consultorio de ejemplo · Centro, Guadalajara');
  assert.deepEqual(old, before);
  assert.deepEqual(getDirectoryDoctorLocation(old), getDirectoryDoctorLocation(current));
  assert.equal(directoryMapInitialViewport([view]).latitude, DIRECTORY_MAP_CITIES[1].latitude);
});

test('edited names, addresses, cities and unknown identities do not inherit demo coordinates', () => {
  const doctor = DEMO_DOCTORS[0];
  for (const edited of [{ ...doctor, name: 'Profesional distinto' }, { ...doctor, address: 'Consultorio personalizado' },
    { ...doctor, city: 'Otra ciudad' }, { ...doctor, id: 'custom-doctor' }]) {
    assert.equal(getDirectoryDoctorLocation(edited), undefined);
    assert.equal(directoryDoctorView(edited), edited);
  }
  const mateo = DEMO_DOCTORS.find(item => item.id === 'doctor-mateo')!;
  for (const edited of [{ ...mateo, city: 'Monterrey', address: 'Consultorio personalizado' },
    { ...mateo, name: 'Otro nombre', city: 'Monterrey', address: 'Consultorio de ejemplo · Centro, Monterrey' }]) {
    assert.equal(directoryDoctorView(edited), edited);
    assert.equal(getDirectoryDoctorLocation(edited), undefined);
  }
});

test('initial viewport follows the filtered city and ignores unknown locations without sharing mutable state', () => {
  const guadalajara = DEMO_DOCTORS.filter(doctor => doctor.city === 'Guadalajara');
  const viewport = directoryMapInitialViewport(guadalajara);
  assert.deepEqual(viewport, { latitude: DIRECTORY_MAP_CITIES[1].latitude, longitude: DIRECTORY_MAP_CITIES[1].longitude, zoom: 14 });
  const empty = directoryMapInitialViewport([]);
  assert.equal(empty.latitude, DIRECTORY_MAP_CITIES[0].latitude);
  empty.latitude = 0;
  assert.equal(directoryMapInitialViewport([]).latitude, DIRECTORY_MAP_CITIES[0].latitude);
});
