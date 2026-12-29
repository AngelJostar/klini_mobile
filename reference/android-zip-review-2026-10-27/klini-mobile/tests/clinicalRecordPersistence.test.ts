import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoState } from '../src/domain/seed';
import { switchProfile } from '../src/domain/family';
import { appReducer, createPersistenceQueue, parseStoredState, validateAppState } from '../src/domain/reducer';
import { createClinicalRecordPinWriter, profileClinicalRecords, rollbackClinicalRecordPin } from '../src/domain/clinicalRecordPersistence';
import type { AppState, ClinicalRecord } from '../src/domain/types';

const child = { id: 'record-pin-child', name: 'Perfil de prueba', kind: 'Niño' as const };
const record = (id = 'pin-record'): ClinicalRecord => ({ id, type: 'Nota', title: 'Registro de prueba', date: '2026-11-09', doctorName: '', description: 'Contenido original', attachment: { uri: 'file:///demo/document.pdf', name: 'Documento.pdf', mimeType: 'application/pdf' } });
const add = (state: AppState, item = record()) => appReducer(state, { type: 'ADD_RECORD', record: item });
const deferred = () => {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
};
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

test('legacy records remain valid without metadata and malformed optional metadata is rejected', () => {
  const state = add(createDemoState());
  const restored = parseStoredState(JSON.stringify(state));
  assert.equal(restored.schemaVersion, 1);
  assert.deepEqual(restored.records, state.records);
  assert.equal(Object.hasOwn(restored.records.at(-1)!, 'pinned'), false);
  for (const patch of [{ pinned: 'yes' }, { pinned: null }, { condition: 42 }, { condition: null }, { condition: 'x'.repeat(161) }]) {
    const invalid = { ...state, records: state.records.map(item => item.id === 'pin-record' ? { ...item, ...patch } : item) };
    assert.equal(validateAppState(invalid), false);
    assert.throws(() => parseStoredState(JSON.stringify(invalid)), /formato compatible/);
  }
});

test('manual conditions are normalized and ordinary edits preserve pins, conditions and attachment', () => {
  let state = add(createDemoState(), { ...record(), pinned: true, condition: '  Padecimiento   capturado  ' });
  const initial = state.records.find(item => item.id === 'pin-record')!;
  assert.equal(initial.condition, 'Padecimiento capturado');
  state = appReducer(state, { type: 'UPDATE_RECORD', id: initial.id, patch: { title: 'Título corregido' } });
  const edited = state.records.find(item => item.id === initial.id)!;
  assert.equal(edited.pinned, true);
  assert.equal(edited.condition, initial.condition);
  assert.equal(edited.description, initial.description);
  assert.equal(edited.attachment, initial.attachment);
  state = appReducer(state, { type: 'UPDATE_RECORD', id: initial.id, patch: { condition: '  ' } });
  assert.equal(state.records.find(item => item.id === initial.id)!.condition, undefined);
  assert.throws(() => appReducer(state, { type: 'UPDATE_RECORD', id: initial.id, patch: { condition: 'x'.repeat(161) } }), /máximo 160/);
});

test('a scoped pin updates the captured owner and cannot affect a child record with the same ID', () => {
  const owner = add(createDemoState());
  let current = add(switchProfile(owner, child));
  const childRecords = current.records;
  current = appReducer(current, { type: 'SET_RECORD_PIN', profileId: owner.profile.id, id: 'pin-record', pinned: true });
  assert.equal(current.records, childRecords);
  assert.equal(current.records[0].pinned, undefined);
  assert.equal(switchProfile(current).records.find(item => item.id === 'pin-record')!.pinned, true);
  assert.equal(validateAppState(current), true);
});

test('the promise awaits FIFO storage and captures the profile before its queued operation starts', async () => {
  let current = add(createDemoState());
  const ownerId = current.profile.id;
  const gate = deferred();
  let durable = '';
  const queue = createPersistenceQueue({ async setItem(_key, snapshot) { await gate.promise; durable = snapshot; } });
  const write = createClinicalRecordPinWriter({ current: () => current, generation: () => 0, publish: next => { current = next; }, persist: next => queue.write(JSON.stringify(next)), reduce: appReducer });
  let completed = false;
  const pending = write(ownerId, 'pin-record', true).then(() => { completed = true; });
  current = add(switchProfile(current, child));
  await tick();
  assert.equal(completed, false);
  assert.equal(current.profile.id, child.id);
  assert.equal(current.records[0].pinned, undefined);
  assert.equal(profileClinicalRecords(current, ownerId)!.find(item => item.id === 'pin-record')!.pinned, true);
  gate.release();
  await pending;
  assert.equal(completed, true);
  assert.equal(switchProfile(parseStoredState(durable)).records.find(item => item.id === 'pin-record')!.pinned, true);
});

test('a failed pin rolls back only its flag, retaining later content, new records and profile switches', async () => {
  let current = add(createDemoState());
  const ownerId = current.profile.id;
  const gate = deferred();
  let durable = '';
  let calls = 0;
  const queue = createPersistenceQueue({ async setItem(_key, snapshot) {
    calls += 1;
    if (calls === 1) { await gate.promise; throw new Error('storage unavailable'); }
    durable = snapshot;
  } });
  const write = createClinicalRecordPinWriter({ current: () => current, generation: () => 0, publish: next => { current = next; }, persist: next => queue.write(JSON.stringify(next)), reduce: appReducer });
  const attempted = write(ownerId, 'pin-record', true);
  const rejected = assert.rejects(attempted, /storage unavailable/);
  await tick();
  current = appReducer(current, { type: 'UPDATE_RECORD', id: 'pin-record', patch: { description: 'Corrección posterior', condition: 'Etiqueta manual' } });
  current = add(current, record('later-record'));
  current = add(switchProfile(current, child));
  const concurrent = queue.write(JSON.stringify(current));
  gate.release();
  await rejected;
  await concurrent;
  await queue.flush();
  const restored = parseStoredState(durable);
  const ownerRecords = switchProfile(restored).records;
  const original = ownerRecords.find(item => item.id === 'pin-record')!;
  assert.equal(Object.hasOwn(original, 'pinned'), false);
  assert.equal(original.description, 'Corrección posterior');
  assert.equal(original.condition, 'Etiqueta manual');
  assert.deepEqual(original.attachment, record().attachment);
  assert.ok(ownerRecords.some(item => item.id === 'later-record'));
  assert.equal(restored.profile.id, child.id);
  assert.equal(restored.records[0].pinned, undefined);
  assert.equal(calls, 3, 'Rollback is persisted after the later queued snapshot.');
});

test('a failed pin cannot resurrect a record deleted while saving or reverse a newer flag', async () => {
  let current = add(createDemoState());
  const ownerId = current.profile.id;
  const gate = deferred();
  let durable = '';
  let calls = 0;
  const queue = createPersistenceQueue({ async setItem(_key, snapshot) {
    calls += 1;
    if (calls === 1) { await gate.promise; throw new Error('storage unavailable'); }
    durable = snapshot;
  } });
  const write = createClinicalRecordPinWriter({ current: () => current, generation: () => 0, publish: next => { current = next; }, persist: next => queue.write(JSON.stringify(next)), reduce: appReducer });
  const rejected = assert.rejects(write(ownerId, 'pin-record', true), /storage unavailable/);
  await tick();
  current = appReducer(current, { type: 'DELETE_RECORD', id: 'pin-record' });
  const removed = queue.write(JSON.stringify(current));
  gate.release();
  await rejected;
  await removed;
  await queue.flush();
  assert.equal(parseStoredState(durable).records.some(item => item.id === 'pin-record'), false);
  assert.equal(calls, 2);

  const newer = add(createDemoState(), { ...record(), pinned: false });
  assert.equal(rollbackClinicalRecordPin(newer, { type: 'SET_RECORD_PIN', profileId: newer.profile.id, id: 'pin-record', pinned: true }, undefined), newer);
});

test('reset cancels both a running save and queued pins without writing an old rollback', async () => {
  let current = add(createDemoState());
  const ownerId = current.profile.id;
  let generation = 0;
  const gate = deferred();
  let durable = '';
  let calls = 0;
  const queue = createPersistenceQueue({ async setItem(_key, snapshot) {
    calls += 1;
    if (calls === 1) await gate.promise;
    durable = snapshot;
  } });
  const write = createClinicalRecordPinWriter({ current: () => current, generation: () => generation, publish: next => { current = next; }, persist: next => queue.write(JSON.stringify(next)), reduce: appReducer });
  const first = assert.rejects(write(ownerId, 'pin-record', true), /restablecer/);
  const queued = assert.rejects(write(ownerId, 'pin-record', false), /restablecer/);
  await tick();
  generation += 1;
  current = createDemoState();
  const reset = queue.write(JSON.stringify(current));
  gate.release();
  await first;
  await queued;
  await reset;
  await queue.flush();
  assert.deepEqual(parseStoredState(durable), current);
  assert.equal(calls, 2);
});

test('a failed save can be retried and invalid or missing targets never publish changes', async () => {
  let current = add(createDemoState());
  const ownerId = current.profile.id;
  let calls = 0;
  const queue = createPersistenceQueue({ async setItem() { calls += 1; if (calls === 1) throw new Error('offline storage'); } });
  const write = createClinicalRecordPinWriter({ current: () => current, generation: () => 0, publish: next => { current = next; }, persist: next => queue.write(JSON.stringify(next)), reduce: appReducer });
  await assert.rejects(write(ownerId, 'pin-record', true), /offline storage/);
  assert.equal(current.records.find(item => item.id === 'pin-record')!.pinned, undefined);
  await write(ownerId, 'pin-record', true);
  assert.equal(current.records.find(item => item.id === 'pin-record')!.pinned, true);
  const before = current;
  await assert.rejects(write(ownerId, 'missing-record', true), /No se encontró el registro/);
  await assert.rejects(write('missing-profile', 'pin-record', true), /No se encontró el perfil/);
  await assert.rejects(write(ownerId, 'pin-record', 'yes' as unknown as boolean), /estado de anclaje/);
  assert.equal(current, before);
  assert.equal(calls, 3);
});

test('a queued unpin waits for a failed unpin rollback and persists the final user decision', async () => {
  let current = add(createDemoState(), { ...record(), pinned: true });
  const ownerId = current.profile.id;
  const gate = deferred();
  let calls = 0;
  let durable = '';
  const flags: (boolean | undefined)[] = [];
  const queue = createPersistenceQueue({ async setItem(_key, snapshot) {
    calls += 1;
    flags.push(parseStoredState(snapshot).records.find(item => item.id === 'pin-record')!.pinned);
    if (calls === 1) { await gate.promise; throw new Error('failed unpin'); }
    durable = snapshot;
  } });
  const write = createClinicalRecordPinWriter({ current: () => current, generation: () => 0, publish: next => { current = next; }, persist: next => queue.write(JSON.stringify(next)), reduce: appReducer });
  const first = assert.rejects(write(ownerId, 'pin-record', false), /failed unpin/);
  let secondComplete = false;
  const second = write(ownerId, 'pin-record', false).then(() => { secondComplete = true; });
  await tick();
  assert.equal(calls, 1);
  assert.equal(secondComplete, false);
  gate.release();
  await first;
  await second;
  await queue.flush();
  assert.deepEqual(flags, [false, true, false]);
  assert.equal(parseStoredState(durable).records.find(item => item.id === 'pin-record')!.pinned, false);
  assert.equal(current.records.find(item => item.id === 'pin-record')!.pinned, false);
});
