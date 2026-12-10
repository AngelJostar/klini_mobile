import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoState } from '../src/domain/seed';
import { switchProfile } from '../src/domain/family';
import { appReducer, createPersistenceQueue, hydrateState, parseStoredState, validateAppState } from '../src/domain/reducer';
import { applyHeartRateSourceAction, createHeartRateSourceWriter, getProfileHeartRateSource, isHeartRateSourceSelection, type HeartRateSourceSelection } from '../src/domain/heartRateSource';
import type { AppState } from '../src/domain/types';

const apple: HeartRateSourceSelection = { provider: 'apple-health', source: { bundleIdentifier: 'qa.synthetic.watch', name: 'Reloj ficticio QA' } };
const bracelet: HeartRateSourceSelection = { provider: 'jc-vital-v8', deviceId: 'qa-bracelet' };
const saved: HeartRateSourceSelection = { provider: 'saved' };
const child = { id: 'qa-heart-source-child', name: 'Familiar ficticio QA', kind: 'Niño' as const };
const choose = (state: AppState, selection: HeartRateSourceSelection, profileId = state.profile.id) => appReducer(state, { type: 'SET_HEART_RATE_SOURCE', profileId, selection });
const flush = () => new Promise<void>(resolve => setImmediate(resolve));

test('heart-rate preference accepts only source identity metadata', () => {
  for (const value of [apple, bracelet, saved, { provider: 'apple-health' }, { provider: 'apple-health', source: undefined }]) assert.equal(isHeartRateSourceSelection(value), true);
  for (const value of [null, [], {}, Object.create(saved), { provider: 'unknown' }, { ...saved, deviceId: 'qa' }, { ...saved, value: 72 },
    { ...bracelet, connected: true }, { provider: 'jc-vital-v8' }, { ...bracelet, deviceId: '' }, { ...bracelet, deviceId: '../invalid' },
    { ...bracelet, deviceId: 'a'.repeat(129) }, { provider: 'apple-health', deviceId: 'qa' }, { provider: 'apple-health', source: null },
    { provider: 'apple-health', source: {} }, { provider: 'apple-health', source: { bundleIdentifier: 'qa', name: ' ' } },
    { provider: 'apple-health', source: { bundleIdentifier: 'qa', name: 'Reloj', value: 72 } },
    { provider: 'apple-health', source: Object.create({ bundleIdentifier: 'qa', name: 'Reloj' }) }]) assert.equal(isHeartRateSourceSelection(value), false);
});

test('schema1 hydration remains compatible and retains unavailable choices without readings', () => {
  const old = createDemoState();
  assert.equal(validateAppState(old), true);
  assert.equal(parseStoredState(JSON.stringify(old)).heartRateSource, undefined);
  const selected = choose(old, bracelet);
  const result = hydrateState(JSON.stringify(selected), createDemoState());
  assert.equal(result.error, null);
  assert.deepEqual(result.state.heartRateSource, bracelet);
  assert.equal(result.state.linkedHealthDevices, undefined);
  assert.equal(selected.records, old.records);
  assert.equal(selected.settings, old.settings);
  assert.equal(choose(selected, { ...bracelet }), selected);
  assert.equal(validateAppState({ ...selected, heartRateSource: { ...bracelet, readings: [] } }), false);
  assert.throws(() => choose(selected, { provider: 'unknown' } as unknown as HeartRateSourceSelection), /formato/);
});

test('switching profiles isolates preferences and malformed inactive scopes fail validation', () => {
  const owner = choose(createDemoState(), apple), ownerId = owner.profile.id;
  let state = switchProfile(owner, child);
  assert.equal(state.heartRateSource, undefined);
  state = choose(state, bracelet);
  assert.deepEqual(getProfileHeartRateSource(state, ownerId), apple);
  assert.deepEqual(switchProfile(state).heartRateSource, apple);
  state = choose(state, saved, ownerId);
  assert.deepEqual(state.heartRateSource, bracelet);
  assert.deepEqual(switchProfile(state).heartRateSource, saved);
  const malformed = structuredClone(state);
  (malformed.family!.profiles[ownerId] as unknown as { heartRateSource: unknown }).heartRateSource = { provider: 'saved', value: 72 };
  assert.equal(validateAppState(malformed), false);
  assert.throws(() => choose(state, saved, 'absent-profile'), /perfil/);
  assert.equal(validateAppState(parseStoredState(JSON.stringify(state))), true);
});

test('unlink preserves selection and clinical records instead of choosing another source', () => {
  const base = createDemoState();
  const linked = appReducer(base, { type: 'LINK_HEALTH_DEVICE', profileId: base.profile.id, device: { id: 'qa-bracelet', name: 'Brazalete ficticio QA', kind: 'bracelet', provider: 'jc-vital-v8', linkedAt: '2026-12-01T13:00:00.000Z' } });
  const selected = choose(linked, bracelet);
  const unlinked = appReducer(selected, { type: 'UNLINK_HEALTH_DEVICE', profileId: selected.profile.id, id: 'qa-bracelet' });
  assert.deepEqual(unlinked.heartRateSource, bracelet);
  assert.deepEqual(unlinked.linkedHealthDevices, []);
  assert.equal(unlinked.records, base.records);
  assert.equal(unlinked.settings, base.settings);
});

test('FIFO failed persistence restores only the captured profile preference and permits next selection', async () => {
  let current = choose(createDemoState(), saved);
  const ownerId = current.profile.id;
  let rejectFirst!: (reason: Error) => void;
  const gate = new Promise<void>((_, reject) => { rejectFirst = reject; });
  let calls = 0;
  const stored: string[] = [];
  const queue = createPersistenceQueue({ setItem: async (_key, json) => { if (++calls === 1) await gate; stored.push(json); } });
  const writer = createHeartRateSourceWriter({ current: () => current, generation: () => 0, publish: next => { current = next; }, persist: next => queue.write(JSON.stringify(next)), reduce: appReducer });
  const first = writer(ownerId, apple);
  await flush();
  current = switchProfile(current, child);
  current = appReducer(current, { type: 'ADD_RECORD', record: { id: 'qa-source-note', type: 'Nota', title: 'Nota ficticia QA', date: '2026-11-30', doctorName: '', description: 'Sin datos clínicos reales.' } });
  const unrelated = queue.write(JSON.stringify(current));
  const queued: HeartRateSourceSelection = { provider: 'apple-health', source: { bundleIdentifier: 'qa.original', name: 'Fuente original' } };
  const second = writer(child.id, queued);
  queued.source!.name = 'Mutación posterior';
  rejectFirst(new Error('Fallo sintético de almacenamiento'));
  await assert.rejects(first, /almacenamiento/);
  await unrelated; await second;
  assert.equal(current.profile.id, child.id);
  assert.deepEqual(getProfileHeartRateSource(current, ownerId), saved);
  assert.deepEqual(current.heartRateSource, { provider: 'apple-health', source: { bundleIdentifier: 'qa.original', name: 'Fuente original' } });
  assert.equal(current.records.some(record => record.id === 'qa-source-note'), true);
  const disk = parseStoredState(stored.at(-1)!);
  assert.deepEqual(disk.heartRateSource, current.heartRateSource);
  assert.deepEqual(getProfileHeartRateSource(disk, ownerId), saved);
});

test('explicit targets never fall back and reset invalidates active and queued selections', async () => {
  let current = createDemoState(), generation = 0;
  const ownerId = current.profile.id;
  current = switchProfile(current, child);
  let finish!: () => void;
  const gate = new Promise<void>(resolve => { finish = resolve; });
  let writes = 0;
  const writer = createHeartRateSourceWriter({ current: () => current, generation: () => generation, publish: next => { current = next; }, persist: async () => { writes++; await gate; }, reduce: applyHeartRateSourceAction });
  await assert.rejects(writer('absent-profile', saved), /perfil/);
  const first = writer(ownerId, apple), second = writer(child.id, bracelet);
  await flush();
  assert.equal(current.heartRateSource, undefined);
  assert.deepEqual(getProfileHeartRateSource(current, ownerId), apple);
  generation++; current = createDemoState(); finish();
  await assert.rejects(first, /restablecer/); await assert.rejects(second, /restablecer/);
  assert.equal(writes, 1); assert.equal(current.family, undefined); assert.equal(current.heartRateSource, undefined);
});

test('rollback does not overwrite a newer independently applied selection', async () => {
  let current = choose(createDemoState(), saved);
  const ownerId = current.profile.id;
  let reject!: (reason: Error) => void;
  const gate = new Promise<void>((_, fail) => { reject = fail; });
  const writer = createHeartRateSourceWriter({ current: () => current, generation: () => 0, publish: next => { current = next; }, persist: async () => gate, reduce: appReducer });
  const pending = writer(ownerId, apple);
  await flush(); current = choose(current, bracelet); reject(new Error('Fallo QA'));
  await assert.rejects(pending, /Fallo QA/);
  assert.deepEqual(current.heartRateSource, bracelet);
});
