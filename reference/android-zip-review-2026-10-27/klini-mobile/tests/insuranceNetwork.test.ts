import assert from 'node:assert/strict';
import test from 'node:test';
import { DEMO_HOSPITALS } from '../src/domain/demoHospitals';
import { DEMO_DOCTORS } from '../src/domain/seed';
import { getDirectoryDoctorLocation } from '../src/domain/directoryMap';
import { INSURANCE_HOSPITAL_SERVICES, INSURANCE_NETWORK_HOSPITALS, filterInsuranceDoctors, filterInsuranceHospitals, getInsuranceHospitalLocation, insuranceDoctorSpecialties, insuranceNetworkInitialViewport, insuranceNetworkSearchKey } from '../src/domain/insuranceNetwork';

test('network catalog retains all four existing institutions and adds demo service filters without changing the source', () => {
  assert.equal(INSURANCE_NETWORK_HOSPITALS.length, 4);
  for (const hospital of INSURANCE_NETWORK_HOSPITALS) {
    const { services, ...identity } = hospital;
    assert.deepEqual(identity, DEMO_HOSPITALS.find(original => original.id === hospital.id));
    assert.ok(services.length > 0);
    assert.equal(new Set(services).size, services.length);
    assert.ok(services.every(service => INSURANCE_HOSPITAL_SERVICES.includes(service)));
  }
  assert.ok(DEMO_HOSPITALS.every(hospital => !Object.hasOwn(hospital, 'services')));
});

test('doctor query and specialty combine accent-insensitively and project the untouched old demo only', () => {
  assert.deepEqual(filterInsuranceDoctors(DEMO_DOCTORS, { query: '  rios   GENERAL ', specialty: 'MEDICINA GENERAL' }).map(doctor => doctor.id), ['doctor-elena']);
  assert.equal(filterInsuranceDoctors(DEMO_DOCTORS, { query: 'Elena', specialty: 'Cardiología' }).length, 0);
  const mateo = DEMO_DOCTORS.find(doctor => doctor.id === 'doctor-mateo')!;
  const old = { ...mateo, city: 'Monterrey', address: 'Consultorio de ejemplo · Centro, Monterrey' };
  const before = structuredClone(old);
  const projected = filterInsuranceDoctors([old], { query: 'Guadalajara', specialty: 'nutricion' });
  assert.equal(projected.length, 1);
  assert.deepEqual(getDirectoryDoctorLocation(projected[0]), getDirectoryDoctorLocation(mateo));
  assert.deepEqual(old, before);
  assert.equal(filterInsuranceDoctors([{ ...old, address: 'Consultorio personal' }], { query: 'Guadalajara' }).length, 0);
});

test('hospital service and query combine independently of the doctor search', () => {
  const before = structuredClone(INSURANCE_NETWORK_HOSPITALS);
  assert.deepEqual(filterInsuranceHospitals(INSURANCE_NETWORK_HOSPITALS, { query: 'ANGELES pedregal', service: 'Cirugía' }).map(hospital => hospital.id), ['hospital-angeles-pedregal']);
  assert.equal(filterInsuranceHospitals(INSURANCE_NETWORK_HOSPITALS, { query: 'espanol', service: 'Imagenología' }).length, 0);
  assert.ok(filterInsuranceHospitals(INSURANCE_NETWORK_HOSPITALS, { service: 'Cirugía' }).length < INSURANCE_NETWORK_HOSPITALS.length);
  assert.equal(filterInsuranceHospitals(INSURANCE_NETWORK_HOSPITALS, { service: 'all', query: '  ' }).length, 4);
  assert.equal(filterInsuranceDoctors(DEMO_DOCTORS, { specialty: 'Cardiología' }).length, 1);
  assert.deepEqual(INSURANCE_NETWORK_HOSPITALS, before);
  assert.equal(insuranceNetworkSearchKey('  MÉDICA   Sur '), 'medica sur');
  assert.equal(insuranceDoctorSpecialties(DEMO_DOCTORS).length, 6);
});

test('known hospital locations are bounded demo points and edited or unknown institutions remain unlocated', () => {
  for (const hospital of INSURANCE_NETWORK_HOSPITALS) {
    const point = getInsuranceHospitalLocation(hospital);
    assert.ok(point);
    assert.equal(point.cityId, 'cdmx');
    assert.ok(point.latitude > 19.2 && point.latitude < 19.5);
    assert.ok(point.longitude > -99.3 && point.longitude < -99.1);
    for (const edited of [{ ...hospital, id: 'custom' }, { ...hospital, name: 'Otra institución' },
      { ...hospital, location: 'Guadalajara' }, { ...hospital, description: 'Otra dirección' }]) {
      assert.equal(getInsuranceHospitalLocation(edited), undefined);
    }
  }
});

test('initial viewport follows each filtered category without mutating shared viewports', () => {
  const hospitals = insuranceNetworkInitialViewport('hospitals');
  assert.equal(hospitals.zoom, 11);
  for (const hospital of INSURANCE_NETWORK_HOSPITALS) {
    const point = getInsuranceHospitalLocation(hospital)!;
    assert.ok(Math.abs(point.latitude - hospitals.latitude) < .08);
    assert.ok(Math.abs(point.longitude - hospitals.longitude) < .04);
  }
  const only = INSURANCE_NETWORK_HOSPITALS[0];
  const single = insuranceNetworkInitialViewport('hospitals', [], [only]);
  assert.equal(single.latitude, getInsuranceHospitalLocation(only)!.latitude);
  assert.equal(single.zoom, 14);
  const guadalajara = DEMO_DOCTORS.filter(doctor => doctor.city === 'Guadalajara');
  assert.equal(insuranceNetworkInitialViewport('doctors', guadalajara).zoom, 14);
  const empty = insuranceNetworkInitialViewport('hospitals', [], []);
  empty.latitude = 0;
  assert.equal(insuranceNetworkInitialViewport('hospitals', [], []).latitude, 19.375);
});
