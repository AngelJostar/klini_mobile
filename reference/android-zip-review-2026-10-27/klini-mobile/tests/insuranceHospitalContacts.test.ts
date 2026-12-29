import assert from 'node:assert/strict';
import test from 'node:test';
import { getInsuranceHospitalContact } from '../src/domain/insuranceHospitalContacts';
import { INSURANCE_NETWORK_HOSPITALS } from '../src/domain/insuranceNetwork';

test('each private hospital uses its own switchboard and postal address', () => {
  const expected = [
    ['hospital-angeles-pedregal', '55 5449 5500', 'Camino de Santa Teresa 1055-S', '10700'],
    ['hospital-medica-sur', '55 5424 7200', 'Puente de Piedra 150', '14050'],
    ['hospital-abc-observatorio', '55 5230 8000', 'Sur 136 No. 116', '01120'],
    ['hospital-espanol', '55 5255 9600', 'Ejército Nacional 613', '11520'],
  ];
  const before = structuredClone(INSURANCE_NETWORK_HOSPITALS);
  for (const [id, switchboard, street, postalCode] of expected) {
    const hospital = INSURANCE_NETWORK_HOSPITALS.find(entry => entry.id === id);
    assert.ok(hospital, id);
    const { address, phone } = getInsuranceHospitalContact(hospital);
    assert.equal(phone, switchboard);
    const lines = address.split('\n');
    assert.equal(lines.length, 3);
    assert.equal(lines[0], street + ',');
    assert.match(lines[1], /^.+, .+,$/);
    assert.equal(lines[2], 'C.P. ' + postalCode + ', Ciudad de México');
  }
  assert.deepEqual(INSURANCE_NETWORK_HOSPITALS, before);
});

test('unknown or edited hospitals never inherit phone numbers or addresses from the demo', () => {
  const source = INSURANCE_NETWORK_HOSPITALS[0];
  for (const hospital of [
    { ...source, id: 'custom' },
    { ...source, id: 'hospital-espanol' },
    { ...source, name: 'Otro hospital' },
    { ...source, location: 'Guadalajara' },
    { ...source, description: 'Otra dirección' },
  ]) {
    assert.deepEqual(getInsuranceHospitalContact(hospital), { address: hospital.description });
  }
});
