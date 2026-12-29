import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createOfficeTeamState,
  officeSectionFields,
  setOfficeRolePermission,
  toggleOfficeTeamUser,
  type OfficePermissionId,
  type OfficeRoleId,
} from '../src/domain/officeAdministrationDemo';
import { createDoctorDemoModules } from '../src/domain/doctorDemo';

test('office demo teams are independent across offices, repeated openings and roles', () => {
  const roma = createOfficeTeamState();
  const anotherRoma = createOfficeTeamState('demo-office-roma');
  const valle = createOfficeTeamState('demo-office-valle');
  roma.assignments.medical.push('marta-cruz');
  roma.permissions.medical.billing = true;
  assert.deepEqual(anotherRoma.assignments.medical, ['ana-ruiz', 'luis-vega']);
  assert.equal(anotherRoma.permissions.medical.billing, false);
  assert.deepEqual(valle.assignments.medical, ['luis-vega']);
  assert.deepEqual(roma.assignments.administrative, ['sofia-leon']);
  assert.equal(roma.permissions.administrative.records, false);
  assert.deepEqual(createOfficeTeamState('unknown-office').assignments, { medical: [], administrative: [], accounting: [] });
});

test('multiple users can share a role and each assignment can be removed independently', () => {
  const initial = createOfficeTeamState();
  const snapshot = structuredClone(initial);
  const third = toggleOfficeTeamUser(initial, 'medical', 'marta-cruz');
  assert.deepEqual(third.assignments.medical, ['ana-ruiz', 'luis-vega', 'marta-cruz']);
  const removed = toggleOfficeTeamUser(third, 'medical', 'ana-ruiz');
  assert.deepEqual(removed.assignments.medical, ['luis-vega', 'marta-cruz']);
  const accounting = toggleOfficeTeamUser(removed, 'accounting', 'luis-vega');
  assert.deepEqual(accounting.assignments.accounting, ['luis-vega']);
  assert.deepEqual(accounting.assignments.medical, ['luis-vega', 'marta-cruz']);
  assert.deepEqual(initial, snapshot);
  assert.equal(accounting.permissions, initial.permissions);
});

test('assignment helpers ignore unknown identities and normalize duplicate selected members', () => {
  const state = createOfficeTeamState();
  assert.equal(toggleOfficeTeamUser(state, 'medical', 'unknown-user'), state);
  assert.equal(toggleOfficeTeamUser(state, '__proto__' as OfficeRoleId, 'ana-ruiz'), state);
  const malformed = { ...state, assignments: { ...state.assignments, medical: ['ana-ruiz', 'ana-ruiz', 'unknown-user'] } };
  const normalized = toggleOfficeTeamUser(malformed, 'medical', 'luis-vega');
  assert.deepEqual(normalized.assignments.medical, ['ana-ruiz', 'luis-vega']);
  assert.deepEqual(toggleOfficeTeamUser(normalized, 'medical', 'ana-ruiz').assignments.medical, ['luis-vega']);
});

test('editing a permission changes only its role and preserves all team assignments', () => {
  const state = createOfficeTeamState();
  const snapshot = structuredClone(state);
  const changed = setOfficeRolePermission(state, 'accounting', 'reports', false);
  assert.equal(changed.permissions.accounting.reports, false);
  assert.equal(changed.permissions.accounting.billing, true);
  assert.equal(changed.permissions.medical, state.permissions.medical);
  assert.equal(changed.permissions.administrative, state.permissions.administrative);
  assert.equal(changed.assignments, state.assignments);
  assert.deepEqual(state, snapshot);
  assert.equal(setOfficeRolePermission(state, 'accounting', 'reports', true), state);
  assert.equal(setOfficeRolePermission(state, 'unknown' as OfficeRoleId, 'reports', false), state);
  assert.equal(setOfficeRolePermission(state, 'accounting', 'unknown' as OfficePermissionId, false), state);
});

test('read-only office menu data derives its selected office without changing its fixture', () => {
  const offices = createDoctorDemoModules()['professional-office'].items;
  const snapshot = structuredClone(offices);
  const roma = officeSectionFields(offices[0], 'schedule');
  const valle = officeSectionFields(offices[1], 'schedule');
  assert.equal(roma.rows.find(row => row.id === 'hours')?.value, '09:00–14:00');
  assert.equal(valle.rows.find(row => row.id === 'hours')?.value, '15:00–18:00');
  assert.equal(officeSectionFields(offices[2], 'inventory').rows[0].id, 'camera');
  const details = officeSectionFields(offices[0], 'details');
  assert.equal(details.rows[0].value, 'Consultorio Roma');
  assert.notEqual(details.rows, offices[0].details);
  assert.deepEqual(offices, snapshot);
});
