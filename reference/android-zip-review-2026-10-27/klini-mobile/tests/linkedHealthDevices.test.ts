import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoState } from '../src/domain/seed';
import { switchProfile } from '../src/domain/family';
import { appReducer, createPersistenceQueue, hydrateState, parseStoredState, validateAppState } from '../src/domain/reducer';
import { createLinkedHealthDeviceWriter, getProfileLinkedHealthDevices, isLinkedHealthDevice, isLinkedHealthDevices, MAX_LINKED_HEALTH_DEVICES, type LinkedHealthDevice } from '../src/domain/linkedHealthDevices';
import type { AppState } from '../src/domain/types';

const linkedAt = '2026-11-30T13:00:00.000Z';
const bracelet = (id = 'AA:BB:CC:DD:EE:FF'): LinkedHealthDevice => ({ id, name: 'JC Vital V8 ficticio', provider: 'jc-vital-v8', kind: 'bracelet', linkedAt });
const ring: LinkedHealthDevice = { id: 'qa-ring', name: 'Anillo ficticio QA', provider: 'other', kind: 'ring', linkedAt };
const scale: LinkedHealthDevice = { id: 'qa-scale', name: 'Báscula ficticia QA', provider: 'other', kind: 'scale', linkedAt };
const transtek = (id = 'qa-transtek-scale'): LinkedHealthDevice => ({ id, name: 'Transtek ficticia QA', provider: 'transtek', kind: 'scale', linkedAt });
const child = { id: 'qa-devices-child', name: 'Familiar ficticio QA', kind: 'Niño' as const };
const link = (state: AppState, device: LinkedHealthDevice, profileId = state.profile.id) => appReducer(state, { type: 'LINK_HEALTH_DEVICE', profileId, device });
const unlink = (state: AppState, id: string, profileId = state.profile.id) => appReducer(state, { type: 'UNLINK_HEALTH_DEVICE', profileId, id });
const flush = () => new Promise<void>(resolve => setImmediate(resolve));

test('association metadata validates known kinds and rejects connection or clinical state', () => {
  for (const valid of [bracelet(), ring, scale]) assert.equal(isLinkedHealthDevice(valid), true);
  for (const invalid of [null, [], {}, Object.create(bracelet()), { ...bracelet(), connected: true }, { ...bracelet(), battery: 80 }, { ...bracelet(), readings: [] },
    { ...bracelet(), profileId: 'other' }, { ...bracelet(), id: '../file' }, { ...bracelet(), id: '' }, { ...bracelet(), id: 'a'.repeat(129) },
    { ...bracelet(), name: '   ' }, { ...bracelet(), name: ' name ' }, { ...bracelet(), name: 'a'.repeat(81) }, { ...bracelet(), name: 'a\nb' },
    { ...bracelet(), kind: 'ring' }, { ...bracelet(), provider: 'unknown' }, { ...ring, kind: 'watch' }, { ...bracelet(), linkedAt: '2026-02-30T13:00:00.000Z' },
    { ...bracelet(), linkedAt: '2026-11-30' }, { ...bracelet(), linkedAt: '2026-11-30T13:00:00Z' }]) assert.equal(isLinkedHealthDevice(invalid), false);
  assert.equal(isLinkedHealthDevices([ring, scale]), true);
  assert.equal(isLinkedHealthDevices([ring, { ...ring }]), false);
  assert.equal(isLinkedHealthDevices(Array.from({ length: MAX_LINKED_HEALTH_DEVICES + 1 }, (_, i) => bracelet(`qa-${i}`))), false);
});

test('old schema1 snapshots stay valid; associations survive hydration without connection claims', () => {
  const old = createDemoState();
  assert.equal(validateAppState(old), true);
  assert.equal(parseStoredState(JSON.stringify(old)).linkedHealthDevices, undefined);
  const state = link(link(old, ring), scale);
  const hydrated = hydrateState(JSON.stringify(state), createDemoState());
  assert.equal(hydrated.error, null);
  assert.deepEqual(hydrated.state.linkedHealthDevices, [ring, scale]);
  assert.equal(hydrated.state.linkedHealthDevices!.length, 2);
  assert.equal(hydrated.state.linkedHealthDevices!.some(device => 'connected' in device), false);
  assert.equal(validateAppState({ ...state, linkedHealthDevices: [{ ...ring, connected: true }] }), false);
});

test('Transtek associations accept scale metadata and reject other kinds or native payloads', () => {
  for (const value of [transtek(), { ...transtek(), autoConnect: true }, { ...transtek(), autoConnect: false }]) assert.equal(isLinkedHealthDevice(value), true);
  for (const value of [{ ...transtek(), kind: 'bracelet' }, { ...transtek(), kind: 'ring' }, { ...transtek(), connected: true },
    { ...transtek(), weight: 68.45 }, { ...transtek(), authKey: 'synthetic-private-field' }, { ...transtek(), autoConnect: 1 },
    { ...scale, autoConnect: true }, { ...transtek(), id: '../scale' }]) assert.equal(isLinkedHealthDevice(value), false);
});

test('automatic reconnection is exclusive within each provider and keeps bracelet and scale intents independent', () => {
  const firstBracelet = { ...bracelet('qa-jc-first'), autoConnect: true };
  const firstScale = { ...transtek('qa-scale-first'), autoConnect: true };
  assert.equal(isLinkedHealthDevices([firstBracelet, firstScale]), true);
  assert.equal(isLinkedHealthDevices([firstBracelet, { ...bracelet('qa-jc-second'), autoConnect: true }]), false);
  assert.equal(isLinkedHealthDevices([firstScale, { ...transtek('qa-scale-second'), autoConnect: true }]), false);
  let state = link(link(createDemoState(), firstBracelet), firstScale);
  assert.equal(link(state, { ...firstBracelet }), state);
  assert.equal(link(state, { ...firstScale }), state);
  const originalBracelet = state.linkedHealthDevices![0];
  state = link(state, { ...transtek('qa-scale-second'), autoConnect: true });
  assert.equal(state.linkedHealthDevices!.find(device => device.id === firstBracelet.id), originalBracelet);
  assert.equal(state.linkedHealthDevices!.find(device => device.id === firstScale.id)?.autoConnect, false);
  assert.equal(state.linkedHealthDevices!.find(device => device.id === 'qa-scale-second')?.autoConnect, true);
  state = link(state, { ...bracelet('qa-jc-second'), autoConnect: true });
  assert.equal(state.linkedHealthDevices!.find(device => device.id === firstBracelet.id)?.autoConnect, false);
  assert.equal(state.linkedHealthDevices!.find(device => device.id === 'qa-jc-second')?.autoConnect, true);
  assert.equal(state.linkedHealthDevices!.find(device => device.id === 'qa-scale-second')?.autoConnect, true);
  state = unlink(state, 'qa-scale-second');
  assert.equal(state.linkedHealthDevices!.find(device => device.id === firstScale.id)?.autoConnect, false);
  assert.equal(state.linkedHealthDevices!.find(device => device.id === 'qa-jc-second')?.autoConnect, true);
  assert.equal(validateAppState(state), true);
});

test('schema1 hydration preserves concurrent provider intents and keeps Transtek associations scoped to their patient', () => {
  const owner = link(link(createDemoState(), { ...bracelet(), autoConnect: true }), { ...transtek(), autoConnect: true });
  const ownerId = owner.profile.id;
  let state = switchProfile(owner, child);
  state = link(state, { ...transtek('qa-child-scale'), autoConnect: false });
  const hydrated = hydrateState(JSON.stringify(state), createDemoState());
  assert.equal(hydrated.error, null);
  assert.equal(hydrated.state.schemaVersion, 1);
  assert.deepEqual(getProfileLinkedHealthDevices(hydrated.state, ownerId), owner.linkedHealthDevices);
  assert.deepEqual(hydrated.state.linkedHealthDevices, state.linkedHealthDevices);
  const previousRecords = hydrated.state.records;
  const unlinked = unlink(hydrated.state, 'qa-child-scale');
  assert.equal(unlinked.records, previousRecords);
  assert.deepEqual(getProfileLinkedHealthDevices(unlinked, ownerId), owner.linkedHealthDevices);
  assert.deepEqual(unlinked.linkedHealthDevices, []);
});

test('upsert is idempotent, keeps the first linking date and rejects type mutation and overflow', () => {
  const state = link(createDemoState(), bracelet());
  assert.equal(link(state, { ...bracelet(), linkedAt: '2026-12-01T13:00:00.000Z' }), state);
  const renamed = link(state, { ...bracelet(), name: 'Nuevo nombre del equipo', linkedAt: '2026-12-01T13:00:00.000Z' });
  assert.equal(renamed.linkedHealthDevices!.length, 1);
  assert.equal(renamed.linkedHealthDevices![0].name, 'Nuevo nombre del equipo');
  assert.equal(renamed.linkedHealthDevices![0].linkedAt, linkedAt);
  assert.throws(() => link(state, { ...ring, id: bracelet().id }), /tipo/);
  let full = createDemoState();
  for (let i = 0; i < MAX_LINKED_HEALTH_DEVICES; i++) full = link(full, bracelet(`qa-${i}`));
  assert.throws(() => link(full, bracelet('qa-overflow')), /formato/);
  assert.equal(full.linkedHealthDevices!.length, MAX_LINKED_HEALTH_DEVICES);
  assert.throws(() => link(state, ring, 'absent-profile'), /perfil/);
});

test('profile switching and unlink preserve other patients and clinical records', () => {
  const owner = link(createDemoState(), bracelet('shared-id'));
  const ownerId = owner.profile.id;
  let state = switchProfile(owner, child);
  assert.equal(state.linkedHealthDevices, undefined);
  state = link(state, { ...scale, id: 'shared-id' });
  const childLinks = state.linkedHealthDevices;
  state = switchProfile(state);
  assert.deepEqual(state.linkedHealthDevices, owner.linkedHealthDevices);
  const clinical = { records: state.records, medications: state.medications, care: state.medicationCare, settings: state.settings };
  state = unlink(state, 'shared-id');
  assert.deepEqual(state.linkedHealthDevices, []);
  assert.equal(state.records, clinical.records); assert.equal(state.medications, clinical.medications); assert.equal(state.medicationCare, clinical.care); assert.equal(state.settings, clinical.settings);
  assert.equal(getProfileLinkedHealthDevices(state, child.id), childLinks);
  assert.deepEqual(switchProfile(state, child).linkedHealthDevices, childLinks);
  assert.equal(unlink(state, 'already-gone'), state);
  assert.throws(() => unlink(state, 'invalid/id'), /identificador/);
  assert.throws(() => unlink(state, 'shared-id', 'unknown-profile'), /perfil/);
  const invalidFamily = structuredClone(state);
  invalidFamily.family!.profiles[child.id].linkedHealthDevices = [{ ...scale, name: '' }];
  assert.equal(validateAppState(invalidFamily), false);
  assert.equal(parseStoredState(JSON.stringify(state)).family!.profiles[ownerId].linkedHealthDevices!.length, 0);
});

test('FIFO rollback after failure follows the original patient and retains unrelated changes', async () => {
  let current = createDemoState();
  const ownerId = current.profile.id;
  let rejectFirst!: (reason: Error) => void;
  const first = new Promise<void>((_, reject) => { rejectFirst = reject; });
  const stored: string[] = [];
  let calls = 0;
  const queue = createPersistenceQueue({ setItem: async (_key, json) => { if (++calls === 1) await first; stored.push(json); } });
  const writer = createLinkedHealthDeviceWriter({ current: () => current, generation: () => 0, publish: next => { current = next; }, persist: state => queue.write(JSON.stringify(state)), reduce: appReducer });
  const pending = writer(ownerId, { type: 'LINK_HEALTH_DEVICE', device: bracelet() });
  await flush();
  assert.equal(current.linkedHealthDevices!.length, 1);
  current = switchProfile(current, child);
  current = appReducer(current, { type: 'ADD_RECORD', record: { id: 'qa-new-note', title: 'Nota ficticia posterior', type: 'Nota', date: '2026-11-30', doctorName: '', description: 'Sin datos clínicos reales.' } });
  const concurrentSave = queue.write(JSON.stringify(current));
  const queuedDevice = { ...scale };
  const second = writer(child.id, { type: 'LINK_HEALTH_DEVICE', device: queuedDevice });
  queuedDevice.name = 'Mutado después de solicitar';
  rejectFirst(new Error('Fallo ficticio de almacenamiento'));
  await assert.rejects(pending, /almacenamiento/);
  await concurrentSave; await second;
  assert.equal(current.profile.id, child.id);
  assert.equal(current.records.some(record => record.id === 'qa-new-note'), true);
  assert.deepEqual(current.linkedHealthDevices, [scale]);
  assert.equal(getProfileLinkedHealthDevices(current, ownerId), undefined);
  const disk = parseStoredState(stored.at(-1)!);
  assert.deepEqual(disk.linkedHealthDevices, [scale]);
  assert.equal(getProfileLinkedHealthDevices(disk, ownerId), undefined);
  assert.equal(validateAppState(disk), true);
});

test('explicit original patient target works after switching, and missing targets never fall back', async () => {
  let current = createDemoState();
  const ownerId = current.profile.id;
  current = switchProfile(current, child);
  const writer = createLinkedHealthDeviceWriter({ current: () => current, generation: () => 0, publish: next => { current = next; }, persist: async () => {}, reduce: appReducer });
  await writer(ownerId, { type: 'LINK_HEALTH_DEVICE', device: bracelet() });
  assert.equal(current.profile.id, child.id); assert.equal(current.linkedHealthDevices, undefined);
  assert.deepEqual(getProfileLinkedHealthDevices(current, ownerId), [bracelet()]);
  await assert.rejects(writer('missing-profile', { type: 'LINK_HEALTH_DEVICE', device: scale }), /perfil/);
  assert.equal(current.linkedHealthDevices, undefined);
  await writer(ownerId, { type: 'UNLINK_HEALTH_DEVICE', id: bracelet().id });
  assert.deepEqual(getProfileLinkedHealthDevices(current, ownerId), []);
});

test('reset invalidates in-flight and queued associations without recreating old scopes', async () => {
  let current = createDemoState(), generation = 0;
  const ownerId = current.profile.id;
  let finish!: () => void;
  const gate = new Promise<void>(resolve => { finish = resolve; });
  let writes = 0;
  const writer = createLinkedHealthDeviceWriter({ current: () => current, generation: () => generation, publish: next => { current = next; }, persist: async () => { writes++; await gate; }, reduce: appReducer });
  const first = writer(ownerId, { type: 'LINK_HEALTH_DEVICE', device: ring });
  const second = writer(ownerId, { type: 'LINK_HEALTH_DEVICE', device: scale });
  await flush();
  generation++; current = createDemoState(); finish();
  await assert.rejects(first, /restablecer/); await assert.rejects(second, /restablecer/);
  assert.equal(current.linkedHealthDevices, undefined); assert.equal(current.family, undefined); assert.equal(writes, 1);
});

test('failed unlink restores only its association and a later retry succeeds', async () => {
  let current = link(link(createDemoState(), ring), scale);
  const profileId = current.profile.id;
  const records = current.records, medications = current.medications;
  let fail = true;
  const persisted: AppState[] = [];
  const writer = createLinkedHealthDeviceWriter({ current: () => current, generation: () => 0, publish: next => { current = next; }, persist: async state => {
    if (fail) { fail = false; throw new Error('Sin almacenamiento QA'); }
    persisted.push(parseStoredState(JSON.stringify(state)));
  }, reduce: appReducer });
  await assert.rejects(writer(profileId, { type: 'UNLINK_HEALTH_DEVICE', id: ring.id }), /almacenamiento/);
  assert.deepEqual(current.linkedHealthDevices, [ring, scale]);
  assert.equal(current.records, records); assert.equal(current.medications, medications);
  await writer(profileId, { type: 'UNLINK_HEALTH_DEVICE', id: ring.id });
  assert.deepEqual(current.linkedHealthDevices, [scale]);
  assert.deepEqual(persisted.at(-1)!.linkedHealthDevices, [scale]);
});
