import assert from 'node:assert/strict';
import test from 'node:test';
import { getPublicFacilities } from '../src/domain/publicFacilities';
import { getHospitalContact } from '../src/domain/publicHospitalContacts';

function unit(id: string) {
  const facility = getPublicFacilities().find(entry => entry.id === id);
  assert.ok(facility, id);
  return facility;
}

test('Balbuena uses the CDMX directory without overwriting the CLUES snapshot', () => {
  const hospital = unit('DFIMB002114');
  assert.equal(hospital.name, 'Hospital General Balbuena');
  assert.deepEqual(getHospitalContact(hospital), {
    address: 'Cecilio Robelo y Sur 103, Aeronáutica Militar',
    phone: '55 5552 0844',
  });
  assert.equal(hospital.address, 'Calle Sur 111 s/n, Aeronáutica Militar');
});

test('shared names and nearby units do not inherit another hospital’s phone', () => {
  assert.equal(getHospitalContact(unit('DFIMB000422')).phone, '55 5577 6707');
  assert.equal(getHospitalContact(unit('DFIMB000451')).phone, '55 5577 8867');
  assert.equal(getHospitalContact(unit('DFIMB001694')).phone, '55 5676 2767');
  assert.equal(getHospitalContact(unit('DFIMB001706')).phone, '55 5676 0555');
  const hospital = unit('DFIMB002114');
  for (const facility of [
    { ...hospital, id: 'DFIMB999999' },
    { ...hospital, kind: 'clinic' as const },
    { ...hospital, state: 'México' },
  ]) {
    assert.deepEqual(getHospitalContact(facility), { address: facility.address });
  }
});

test('the catalog provides only verified CDMX lines and preserves all other addresses', () => {
  const withoutPhone: string[] = [];
  let verified = 0;
  for (const facility of getPublicFacilities()) {
    const contact = getHospitalContact(facility);
    if (facility.id !== 'DFIMB002114') assert.equal(contact.address, facility.address);
    if (facility.kind !== 'hospital' || facility.state !== 'Ciudad de México') {
      assert.equal(contact.phone, undefined);
    } else if (contact.phone === undefined) {
      withoutPhone.push(facility.id);
    } else {
      assert.match(contact.phone, /^55 \d{4} \d{4}$/);
      verified++;
    }
  }
  assert.equal(verified, 32);
  assert.deepEqual(withoutPhone.sort(), ['DFIMB002353', 'DFIMB002435']);
});
