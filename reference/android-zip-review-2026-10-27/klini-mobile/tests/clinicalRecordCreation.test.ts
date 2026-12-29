import assert from 'node:assert/strict';
import test from 'node:test';
import { bodyParameterHistory, bodyParameterRecord, parseBodyParameterRecord } from '../src/domain/bodyParameters';
import { getClinicalRecordPresentation } from '../src/domain/clinicalRecordPresentation';
import { effectiveSelectedRecordTypes, emptyHistoryFilters, historyConditionOptions, matchesHistoryFilters, recordConditions } from '../src/domain/historyFilters';
import { appReducer, hydrateState, parseStoredState, validateAppState } from '../src/domain/reducer';
import { createDemoState } from '../src/domain/seed';
import { clinicalRecordTypes, type ClinicalRecord } from '../src/domain/types';

const measurement = bodyParameterRecord({
  kind: 'weight', value: 68.5, unit: 'kg', source: 'Manual', origin: 'manual',
  date: '2024-01-05', time: '08:15', favorite: false, note: 'Ejemplo',
});
const record = (patch: Partial<ClinicalRecord> = {}): ClinicalRecord => ({
  id: 'sample', type: 'Laboratorio', title: 'Ejemplo', date: '2024-01-05',
  doctorName: '', description: '', ...patch,
});

test('new and legacy records created with a pin survive hydration without changing medications', () => {
  const initial = hydrateState(null).state;
  let state = initial;
  const entries = clinicalRecordTypes.map(type => record({
    ...(type === 'Parámetro corporal' && measurement),
    id: 'test-' + type, type, pinned: true, conditions: ['Etiqueta A', 'Etiqueta B'],
  }));
  for (const entry of entries) state = appReducer(state, { type: 'ADD_RECORD', record: entry });
  const restored = hydrateState(JSON.stringify(state));
  assert.equal(restored.error, null);
  assert.equal(restored.state.schemaVersion, 1);
  assert.deepEqual(restored.state.records.slice(-entries.length), entries.map(entry => ({ ...entry, condition: 'Etiqueta A' })));
  assert.deepEqual(restored.state.medications, initial.medications);
});

test('one study selection covers laboratory and imaging records without rewriting original types', () => {
  const types: ClinicalRecord['type'][] = ['Estudio', 'Laboratorio', 'Estudio de imagen'];
  const filters = { ...emptyHistoryFilters, recordTypes: types };
  assert.deepEqual(effectiveSelectedRecordTypes(filters), ['Estudio']);
  for (const type of types) {
    const entry = record({ type });
    assert.ok(matchesHistoryFilters(entry, { ...emptyHistoryFilters, recordTypes: ['Estudio'] }));
    assert.ok(matchesHistoryFilters(record({ type: 'Estudio' }), { ...emptyHistoryFilters, recordType: type }));
    assert.equal(getClinicalRecordPresentation(entry).typeLabel, 'Laboratorio o estudio de imagen');
    assert.equal(entry.type, type);
  }
  const procedure = record({ type: 'Procedimiento' });
  assert.equal(matchesHistoryFilters(procedure, filters), false);
  assert.equal(getClinicalRecordPresentation(procedure).typeLabel, 'Procedimiento médico');
});

test('manual associations use the primary spelling, collapse duplicates and filter by any selected label', () => {
  const item = record({
    condition: '  Condición  B ', conditions: ['CONDICION B', '  Etiqueta   A ', ' ', 'etiqueta a'], description: 'Etiqueta C',
  });
  assert.deepEqual(recordConditions(item), ['Condición B', 'Etiqueta A']);
  assert.deepEqual(historyConditionOptions([item, record({ condition: 'etiqueta a' })]), ['Condición B', 'Etiqueta A']);
  const filters = { ...emptyHistoryFilters, recordType: 'Laboratorio' as const, condition: ' ETIQUETA a ' };
  assert.ok(matchesHistoryFilters(item, filters));
  assert.ok(matchesHistoryFilters(item, { ...filters, condition: 'condicion b' }));
  assert.ok(!matchesHistoryFilters(item, { ...filters, condition: 'Etiqueta C' }));
  assert.ok(!matchesHistoryFilters(item, { ...filters, recordType: 'Consulta' }));
});

test('partial edits preserve secondary labels, while replacing or clearing the full list updates the primary too', () => {
  const item = record({ conditions: [' A ', 'b', 'B'], pinned: true });
  let state = appReducer(createDemoState(), { type: 'ADD_RECORD', record: item });
  const edit = (patch: Partial<ClinicalRecord>) => {
    state = appReducer(state, { type: 'UPDATE_RECORD', id: item.id, patch });
    return state.records.find(entry => entry.id === item.id)!;
  };
  assert.deepEqual(edit({ title: 'Corrección' }).conditions, ['A', 'b']);
  assert.deepEqual(edit({ condition: 'C' }).conditions, ['C', 'b']);
  assert.equal(edit({ conditions: ['D', 'E'] }).condition, 'D');
  const cleared = edit({ conditions: [] });
  assert.equal(cleared.condition, undefined);
  assert.deepEqual(recordConditions(cleared), []);
  assert.equal(cleared.pinned, true);
  assert.deepEqual(item.conditions, [' A ', 'b', 'B']);
});

test('malformed association lists, unknown types and invalid pin values cannot be added or hydrated', () => {
  const state = createDemoState();
  for (const patch of [{ conditions: 'A' }, { conditions: null }, { conditions: ['A', 1] },
    { conditions: ['x'.repeat(161)] }, { type: 'Desconocido' }, { pinned: 1 }]) {
    const invalid = { ...record(), ...patch };
    const snapshot = { ...state, records: [invalid] };
    assert.equal(validateAppState(snapshot), false);
    assert.throws(() => parseStoredState(JSON.stringify(snapshot)), /formato compatible/);
    assert.throws(() => appReducer(state, { type: 'ADD_RECORD', record: invalid as ClinicalRecord }));
  }
});

test('body parameter history and filters include both record formats without interpreting ordinary notes', () => {
  const legacy = record({ ...measurement, id: 'legacy', type: 'Nota' });
  const current = record({ ...measurement, id: 'current', type: 'Parámetro corporal' });
  const filters = { ...emptyHistoryFilters, recordType: 'Parámetro corporal' as const };
  assert.ok(matchesHistoryFilters(current, filters));
  assert.ok(matchesHistoryFilters(legacy, filters));
  assert.ok(matchesHistoryFilters(legacy, { ...filters, recordType: 'Nota' }));
  assert.ok(!matchesHistoryFilters({ ...legacy, description: 'Peso: 68.5 kg.' }, filters));
  assert.ok(!matchesHistoryFilters({ ...legacy, description: legacy.description + '!' }, filters));
  assert.equal(parseBodyParameterRecord({ ...current, description: 'Peso: 68.5 kg.' }), null);
  assert.deepEqual(getClinicalRecordPresentation(current), getClinicalRecordPresentation(legacy));
  assert.deepEqual(bodyParameterHistory('sample-profile', [legacy, current], 'weight').map(entry => entry.id), ['current', 'legacy']);
});
