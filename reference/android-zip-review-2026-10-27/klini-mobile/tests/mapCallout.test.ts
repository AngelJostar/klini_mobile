import assert from 'node:assert/strict';
import test from 'node:test';
import { getDoctorMapContact, getDirectoryDoctorLocation } from '../src/domain/directoryMap';
import { getInsuranceHospitalContact } from '../src/domain/insuranceHospitalContacts';
import { INSURANCE_NETWORK_HOSPITALS } from '../src/domain/insuranceNetwork';
import { callUrl, directionsUrl, mapCalloutLayout, mapY } from '../src/domain/mapCallout';
import { getPublicFacilities } from '../src/domain/publicFacilities';
import { publicHospitalMapContact } from '../src/domain/publicHospitalContacts';
import { filterPublicFacilities } from '../src/domain/publicNetwork';
import { DEMO_DOCTORS } from '../src/domain/seed';

test('the public popup, search and dialer use the same Balbuena contact', () => {
  const hospitals = filterPublicFacilities(getPublicFacilities(), 'hospital', 'Ciudad de México', 'Cecilio Robelo');
  const hospital = hospitals.find(item => item.id === 'DFIMB002114');
  assert.ok(hospital);
  const { address, phone } = publicHospitalMapContact(hospital);
  assert.equal(address, 'Cecilio Robelo y Sur 103\nAeronáutica Militar, Venustiano Carranza\nC.P. 15970 · Ciudad de México');
  assert.equal(callUrl(phone), 'tel:+525555520844');
  assert.equal(directionsUrl(hospital), 'https://www.google.com/maps/dir/?api=1&destination=19.4239639%2C-99.1145699');
});

test('only national phone numbers are passed to the dialer and only the destination goes to Maps', () => {
  for (const phone of [undefined, '', '55-123', '5555555555#', '+52 5555555555', 'tel:5555555555']) {
    assert.equal(callUrl(phone), undefined);
  }
  for (const hospital of INSURANCE_NETWORK_HOSPITALS) {
    const { address, phone } = getInsuranceHospitalContact(hospital);
    assert.match(callUrl(phone)!, /^tel:\+52\d{10}$/);
    const route = new URL(directionsUrl(address));
    assert.equal(route.origin + route.pathname, 'https://www.google.com/maps/dir/');
    assert.deepEqual([...route.searchParams], [['api', '1'], ['destination', address.replaceAll('\n', ' ')]]);
  }
});

test('fictional contacts stay limited to the original six demo practices', () => {
  const phones = new Set<string>();
  for (const doctor of DEMO_DOCTORS) {
    const { address, phone } = getDoctorMapContact(doctor);
    assert.ok(address.includes(doctor.address.split(' · ')[1]));
    assert.ok(phone && callUrl(phone));
    phones.add(phone);
    const point = getDirectoryDoctorLocation(doctor)!;
    assert.equal(new URL(directionsUrl(point)).searchParams.get('destination'), point.latitude + ',' + point.longitude);
    for (const edited of [{ ...doctor, id: 'custom' }, { ...doctor, address: 'Otra dirección' }, { ...doctor, name: 'Otro médico' }]) {
      assert.deepEqual(getDoctorMapContact(edited), { address: edited.address });
    }
  }
  assert.equal(phones.size, 6);
});

test('the card and its pointer stay above the selected marker after panning near any edge', () => {
  const camera = Object.freeze({ latitude: 19.406, longitude: -99.175, zoom: 13 });
  const scale = 256 * 2 ** camera.zoom;
  for (const size of [{ width: 320, height: 180 }, { width: 390, height: 480 }]) {
    for (const latitude of [19.37, 19.406, 19.44]) {
      for (const longitude of [-99.205, -99.175, -99.145]) {
        for (const height of [155, 400]) {
          const frame = mapCalloutLayout(camera, size, { latitude, longitude }, height);
          const x = size.width / 2 + (longitude - frame.viewport.longitude) * scale / 360;
          const y = size.height / 2 + (mapY(frame.viewport.latitude) - mapY(latitude)) * scale;
          assert.equal(frame.viewport.zoom, camera.zoom);
          assert.ok(frame.top >= 9.99 && frame.left >= 10 && frame.left + frame.width <= size.width - 10);
          assert.ok(frame.tip && Math.abs(frame.left + frame.tip - x) < .01);
          assert.ok(Math.abs(frame.top + Math.min(frame.maxHeight, height) + 59 - y) < .01);
          assert.ok(y + 5 < size.height);
        }
      }
    }
  }
  const list = mapCalloutLayout(camera, { width: 320, height: 300 }, undefined, 150);
  assert.equal(list.tip, null);
  assert.equal(list.viewport, camera);
  assert.equal(list.top, 75);
  assert.equal(list.left + list.width / 2, 160);
});
