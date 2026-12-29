import test from 'node:test';
import assert from 'node:assert/strict';
import { createDoctorDemoModules } from '../src/domain/doctorDemo';
import {
  createHospitalAffiliationDemoState,
  respondToHospitalInvitation,
} from '../src/domain/hospitalAffiliationsDemo';

const hospitals = () => createDoctorDemoModules()['professional-hospitals'].items;

test('hospital affiliation examples preserve the four existing hospitals and use independent data', () => {
  const initial = hospitals();
  const before = structuredClone(initial);
  const state = createHospitalAffiliationDemoState(initial);
  const another = createHospitalAffiliationDemoState(initial);
  assert.equal(state.affiliated.length, 4);
  assert.deepEqual(state.affiliated, initial);
  assert.notEqual(state.affiliated, initial);
  assert.notEqual(state.affiliated[0], initial[0]);
  assert.notEqual(state.affiliated[0].details, initial[0].details);
  assert.notEqual(state.affiliated[0].details[0], initial[0].details[0]);
  assert.equal(state.invitations.length, 2);
  assert.ok(state.invitations.every(item => item.status === 'pending'));
  assert.equal(new Set(state.invitations.map(item => item.id)).size, 2);
  assert.equal(new Set(state.invitations.map(item => item.hospital.id)).size, 2);
  assert.ok(state.invitations.every(item => !initial.some(hospital => hospital.id === item.hospital.id)));
  assert.notEqual(state.invitations[0].hospital, another.invitations[0].hospital);
  assert.notEqual(state.invitations[0].hospital.details, another.invitations[0].hospital.details);
  assert.deepEqual(initial, before);
});

test('accepting adds the exact invited hospital without changing the original state or other invitation', () => {
  const state = createHospitalAffiliationDemoState(hospitals());
  const before = structuredClone(state);
  const invitation = state.invitations[0];
  const accepted = respondToHospitalInvitation(state, invitation.id, 'accept');
  assert.equal(accepted.affiliated.length, 5);
  assert.deepEqual(accepted.affiliated.at(-1), invitation.hospital);
  assert.notEqual(accepted.affiliated.at(-1), invitation.hospital);
  assert.equal(accepted.invitations[0].status, 'accepted');
  assert.equal(accepted.invitations[1], state.invitations[1]);
  assert.deepEqual(state, before);
  assert.deepEqual(accepted.affiliated.slice(0, 4), state.affiliated);
});

test('declining never affiliates a hospital and resolved or unknown invitations are no-ops', () => {
  const state = createHospitalAffiliationDemoState(hospitals());
  const invitation = state.invitations[0];
  const declined = respondToHospitalInvitation(state, invitation.id, 'decline');
  assert.equal(declined.affiliated, state.affiliated);
  assert.equal(declined.invitations[0].status, 'declined');
  assert.equal(respondToHospitalInvitation(declined, invitation.id, 'accept'), declined);
  assert.equal(respondToHospitalInvitation(declined, invitation.id, 'decline'), declined);
  assert.equal(respondToHospitalInvitation(state, 'unknown-invitation', 'accept'), state);
  const accepted = respondToHospitalInvitation(state, invitation.id, 'accept');
  assert.equal(respondToHospitalInvitation(accepted, invitation.id, 'accept'), accepted);
  assert.equal(respondToHospitalInvitation(accepted, invitation.id, 'decline'), accepted);
});

test('different invitations to the same hospital can be resolved without duplicate affiliation', () => {
  const state = createHospitalAffiliationDemoState(hospitals());
  const first = state.invitations[0];
  const shared = { ...state, invitations: [first, { ...first, id: 'another-invitation-same-hospital' }] };
  const acceptedOnce = respondToHospitalInvitation(shared, first.id, 'accept');
  const acceptedTwice = respondToHospitalInvitation(acceptedOnce, 'another-invitation-same-hospital', 'accept');
  assert.equal(acceptedTwice.affiliated.length, 5);
  assert.equal(acceptedTwice.affiliated.filter(hospital => hospital.id === first.hospital.id).length, 1);
  assert.ok(acceptedTwice.invitations.every(item => item.status === 'accepted'));
});

test('initially affiliated demo hospitals receive no new invitation and separate instances stay pending', () => {
  const initial = hospitals();
  const state = createHospitalAffiliationDemoState(initial);
  const invitation = state.invitations[0];
  const alreadyAffiliated = createHospitalAffiliationDemoState([...initial, invitation.hospital]);
  assert.equal(alreadyAffiliated.affiliated.length, 5);
  assert.equal(alreadyAffiliated.invitations.length, 1);
  assert.ok(alreadyAffiliated.invitations.every(item => item.hospital.id !== invitation.hospital.id));
  const independent = createHospitalAffiliationDemoState(initial);
  respondToHospitalInvitation(state, invitation.id, 'accept');
  assert.equal(independent.affiliated.length, 4);
  assert.ok(independent.invitations.every(item => item.status === 'pending'));
});
