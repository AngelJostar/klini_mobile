import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoState } from '../src/domain/seed';
import { switchProfile } from '../src/domain/family';
import { appReducer, createPersistenceQueue, hydrateState, parseStoredState, validateAppState } from '../src/domain/reducer';
import { applyParameterSourceAction, createParameterSourceWriter, getProfileParameterSource, isParameterKind, isParameterSourceSelection, isParameterSourceSelections, parameterHealthCategory, parameterJcKind, type ParameterSourceSelection } from '../src/domain/parameterSources';
import { BODY_PARAMETERS, bodyParameterDefinition, bodyParameterFromDraft, bodyParameterHistory, bodyParameterRecord, emptyBodyParameterFilters, filterBodyParameterReadings, validateBodyParameterFilters, type BodyParameterKind } from '../src/domain/bodyParameters';
import type { AppState } from '../src/domain/types';

const now = new Date('2026-12-01T12:00:00-06:00');
const apple: ParameterSourceSelection = { provider: 'apple-health', source: { bundleIdentifier: 'qa.synthetic.watch', name: 'Reloj ficticio QA' } };
const jc: ParameterSourceSelection = { provider: 'jc-vital-v8', deviceId: 'qa-bracelet' };
const transtek: ParameterSourceSelection = { provider: 'transtek', deviceId: 'qa-transtek-scale' };
const manual: ParameterSourceSelection = { provider: 'saved', source: 'Manual' };
const child = { id: 'qa-parameter-child', name: 'Familiar ficticio QA', kind: 'Niño' as const };
const choose = (state: AppState, kind: BodyParameterKind, selection: ParameterSourceSelection, profileId = state.profile.id) => appReducer(state, { type: 'SET_PARAMETER_SOURCE', profileId, kind, selection });
const flush = () => new Promise<void>(resolve => setImmediate(resolve));

test('native capabilities cover only implemented readers and preserve the ten parameter identities', () => {
  assert.equal(BODY_PARAMETERS.length, 10);
  const appleKinds = ['heart-rate', 'resting-heart-rate', 'steps', 'sleep', 'activity'];
  const jcKinds = ['heart-rate', 'steps', 'sleep', 'oxygen', 'temperature'];
  for (const { kind } of BODY_PARAMETERS) {
    assert.equal(isParameterSourceSelection(kind, apple), appleKinds.includes(kind));
    assert.equal(isParameterSourceSelection(kind, jc), jcKinds.includes(kind));
    assert.equal(!!parameterHealthCategory(kind), appleKinds.includes(kind));
    assert.equal(!!parameterJcKind(kind), jcKinds.includes(kind));
    assert.equal(isParameterSourceSelection(kind, manual), true);
  }
  assert.equal(parameterHealthCategory('steps'), 'HKQuantityTypeIdentifierStepCount');
  assert.equal(parameterJcKind('oxygen'), 'oxygen');
  for (const kind of ['unknown', '__proto__', 'constructor']) {
    assert.equal(isParameterKind(kind), false);
    assert.equal(isParameterSourceSelection(kind as BodyParameterKind, manual), false);
    assert.equal(parameterHealthCategory(kind as BodyParameterKind), undefined);
  }
});

test('source metadata is strict and a recorded source never claims a live integration', () => {
  for (const value of [null, [], {}, Object.create(manual), { ...manual, value: 68 }, { ...manual, connected: true },
    { ...manual, source: 'Dispositivo inventado' }, { provider: 'jc-vital-v8' }, { ...jc, deviceId: '../invalid' },
    { ...jc, source: 'Manual' }, { provider: 'apple-health', source: null }, { provider: 'apple-health', source: { bundleIdentifier: 'qa', name: '' } },
    { provider: 'apple-health', source: { bundleIdentifier: 'qa', name: 'QA', readings: [] } }]) assert.equal(isParameterSourceSelection('heart-rate', value), false);
  assert.equal(isParameterSourceSelections({}), true);
  assert.equal(isParameterSourceSelections({ weight: manual, oxygen: jc, steps: apple }), true);
  for (const value of [null, [], { weight: jc }, { glucose: apple }, { futureParameter: manual }, { weight: undefined }, { oxygen: { ...jc, battery: 86 } }]) assert.equal(isParameterSourceSelections(value), false);
  assert.equal(isParameterSourceSelection('oxygen', { provider: 'saved', source: 'Oxímetro' }), true);
});

test('Transtek is an exact-device weight source and rejects unrelated parameters or native state', () => {
  for (const { kind } of BODY_PARAMETERS) assert.equal(isParameterSourceSelection(kind, transtek), kind === 'weight');
  for (const value of [{ provider: 'transtek' }, { ...transtek, deviceId: '' }, { ...transtek, deviceId: '../scale' },
    { ...transtek, source: 'Báscula inteligente' }, { ...transtek, connected: true }, { ...transtek, weight: 68.45 },
    { ...transtek, authKey: 'synthetic-private-field' }, Object.create(transtek)]) assert.equal(isParameterSourceSelection('weight', value), false);
  assert.equal(isParameterSourceSelections({ weight: transtek, oxygen: jc }), true);
  assert.equal(isParameterSourceSelections({ weight: transtek, glucose: transtek }), false);
});

test('Transtek weight preference hydrates by exact identity, stays patient-scoped and survives unlink without changing records', () => {
  const old = createDemoState(now), ownerId = old.profile.id;
  old.heartRateSource = jc;
  const linked = appReducer(old, { type: 'LINK_HEALTH_DEVICE', profileId: ownerId, device: { id: transtek.deviceId, provider: 'transtek', kind: 'scale', name: 'Transtek ficticia QA', linkedAt: now.toISOString() } });
  let state = choose(linked, 'weight', transtek);
  assert.equal(choose(state, 'weight', { ...transtek }), state);
  const other = { provider: 'transtek' as const, deviceId: 'qa-other-transtek' };
  state = choose(state, 'weight', other);
  assert.deepEqual(getProfileParameterSource(state, ownerId, 'weight'), other);
  assert.deepEqual(getProfileParameterSource(state, ownerId, 'heart-rate'), jc);
  state = switchProfile(state, child);
  state = choose(state, 'weight', manual);
  const hydrated = hydrateState(JSON.stringify(state), createDemoState(now));
  assert.equal(hydrated.error, null);
  assert.equal(hydrated.state.schemaVersion, 1);
  assert.deepEqual(getProfileParameterSource(hydrated.state, ownerId, 'weight'), other);
  assert.deepEqual(getProfileParameterSource(hydrated.state, child.id, 'weight'), manual);
  const records = hydrated.state.records;
  const unlinked = appReducer(hydrated.state, { type: 'UNLINK_HEALTH_DEVICE', profileId: ownerId, id: transtek.deviceId });
  assert.deepEqual(getProfileParameterSource(unlinked, ownerId, 'weight'), other);
  assert.equal(unlinked.records, records);
  assert.deepEqual(getProfileParameterSource(unlinked, child.id, 'weight'), manual);
});

test('Transtek source FIFO snapshots its identity and rolls back only its captured preference on failure', async () => {
  let current = createDemoState(now), writes = 0;
  const ownerId = current.profile.id;
  let reject!: (reason: Error) => void;
  const gate = new Promise<void>((_, fail) => { reject = fail; });
  const writer = createParameterSourceWriter({ current: () => current, generation: () => 0, publish: next => { current = next; }, persist: async () => { if (++writes === 1) await gate; }, reduce: applyParameterSourceAction });
  const selected = { ...transtek };
  const first = writer(ownerId, 'weight', selected);
  selected.deviceId = 'mutated-after-request';
  await flush();
  assert.deepEqual(getProfileParameterSource(current, ownerId, 'weight'), transtek);
  current = choose(current, 'oxygen', jc);
  reject(new Error('Fallo sintético Transtek'));
  await assert.rejects(first, /Transtek/);
  assert.equal(getProfileParameterSource(current, ownerId, 'weight'), undefined);
  assert.deepEqual(getProfileParameterSource(current, ownerId, 'oxygen'), jc);
  await writer(ownerId, 'weight', transtek);
  assert.deepEqual(getProfileParameterSource(current, ownerId, 'weight'), transtek);
});

test('schema1 and the previous HR preference hydrate without conversion or lost identity', () => {
  const old = createDemoState(now);
  old.heartRateSource = jc;
  const hydrated = hydrateState(JSON.stringify(old), createDemoState(now));
  assert.equal(hydrated.error, null);
  assert.deepEqual(getProfileParameterSource(hydrated.state, old.profile.id, 'heart-rate'), jc);
  assert.equal(getProfileParameterSource(hydrated.state, old.profile.id, 'weight'), undefined);
  const next = choose(hydrated.state, 'heart-rate', manual);
  assert.deepEqual(getProfileParameterSource(next, old.profile.id, 'heart-rate'), manual);
  assert.equal(next.heartRateSource, hydrated.state.heartRateSource);
  assert.equal(next.records, hydrated.state.records);
  assert.equal(next.settings, hydrated.state.settings);
  assert.equal(choose(next, 'heart-rate', { ...manual }), next);
  assert.equal(validateAppState(parseStoredState(JSON.stringify(next)), now.getTime()), true);
});

test('choices are independent per parameter and profile, including inactive-scope hydration', () => {
  let state = choose(createDemoState(now), 'oxygen', jc), ownerId = state.profile.id;
  state = choose(state, 'weight', { provider: 'saved', source: 'Báscula inteligente' });
  state = switchProfile(state, child);
  assert.equal(state.parameterSources, undefined);
  state = choose(state, 'sleep', manual);
  state = choose(state, 'temperature', jc, ownerId);
  assert.deepEqual(state.parameterSources, { sleep: manual });
  const owner = switchProfile(state);
  assert.deepEqual(owner.parameterSources, { oxygen: jc, weight: { provider: 'saved', source: 'Báscula inteligente' }, temperature: jc });
  const malformed = structuredClone(state);
  malformed.family!.profiles[ownerId].parameterSources!.weight = jc;
  assert.equal(validateAppState(malformed, now.getTime()), false);
  assert.throws(() => choose(state, 'weight', manual, 'absent-profile'), /perfil/);
  assert.throws(() => choose(state, 'blood-pressure', jc), /compatible/);
});

test('unlinking leaves the concrete chosen device unavailable without replacing historical readings', () => {
  const base = createDemoState(now), profileId = base.profile.id;
  const linked = appReducer(base, { type: 'LINK_HEALTH_DEVICE', profileId, device: { id: jc.deviceId, name: 'Brazalete ficticio QA', kind: 'bracelet', provider: 'jc-vital-v8', linkedAt: now.toISOString() } });
  const selected = choose(choose(linked, 'sleep', jc), 'oxygen', jc);
  const unlinked = appReducer(selected, { type: 'UNLINK_HEALTH_DEVICE', profileId, id: jc.deviceId });
  assert.equal(unlinked.parameterSources, selected.parameterSources);
  assert.equal(unlinked.records, selected.records);
  assert.deepEqual(unlinked.linkedHealthDevices, []);
  assert.equal(validateAppState(unlinked, now.getTime()), true);
});

test('failed FIFO writes roll back only the captured slot and retain other parameters and family records', async () => {
  let current = createDemoState(now), calls = 0;
  const ownerId = current.profile.id;
  let rejectFirst!: (reason: Error) => void;
  const gate = new Promise<void>((_, reject) => { rejectFirst = reject; });
  const stored: string[] = [];
  const queue = createPersistenceQueue({ setItem: async (_key, json) => { if (++calls === 1) await gate; stored.push(json); } });
  const writer = createParameterSourceWriter({ current: () => current, generation: () => 0, publish: next => { current = next; }, persist: next => queue.write(JSON.stringify(next)), reduce: appReducer });
  const first = writer(ownerId, 'oxygen', jc);
  await flush();
  current = choose(current, 'temperature', manual);
  current = switchProfile(current, child);
  current = appReducer(current, { type: 'ADD_RECORD', record: { id: 'qa-parameter-note', type: 'Nota', title: 'Nota ficticia QA', date: '2026-11-30', doctorName: '', description: 'Sin datos clínicos reales.' } });
  const unrelated = queue.write(JSON.stringify(current));
  const queued: ParameterSourceSelection = { provider: 'apple-health', source: { bundleIdentifier: 'qa.original', name: 'Fuente original QA' } };
  const second = writer(child.id, 'sleep', queued);
  queued.source!.name = 'Mutación posterior';
  rejectFirst(new Error('Fallo sintético de almacenamiento'));
  await assert.rejects(first, /almacenamiento/); await unrelated; await second;
  assert.equal(current.profile.id, child.id);
  assert.equal(getProfileParameterSource(current, ownerId, 'oxygen'), undefined);
  assert.deepEqual(getProfileParameterSource(current, ownerId, 'temperature'), manual);
  assert.deepEqual(getProfileParameterSource(current, child.id, 'sleep'), { provider: 'apple-health', source: { bundleIdentifier: 'qa.original', name: 'Fuente original QA' } });
  assert.equal(current.records.some(record => record.id === 'qa-parameter-note'), true);
  assert.equal(validateAppState(parseStoredState(stored.at(-1)!), now.getTime()), true);
});

test('rollback preserves preference absence, newer same-slot choices and reset generations', async () => {
  let current = createDemoState(now), generation = 0;
  const ownerId = current.profile.id;
  let reject!: (reason: Error) => void;
  let gate = new Promise<void>((_, fail) => { reject = fail; });
  const writer = createParameterSourceWriter({ current: () => current, generation: () => generation, publish: next => { current = next; }, persist: () => gate, reduce: applyParameterSourceAction });
  const absent = writer(ownerId, 'weight', manual);
  await flush(); reject(new Error('Fallo QA'));
  await assert.rejects(absent); assert.equal(current.parameterSources, undefined);
  gate = new Promise<void>((_, fail) => { reject = fail; });
  const changed = writer(ownerId, 'weight', manual);
  await flush(); current = choose(current, 'weight', { provider: 'saved', source: 'Báscula inteligente' }); reject(new Error('Fallo QA'));
  await assert.rejects(changed); assert.deepEqual(current.parameterSources?.weight, { provider: 'saved', source: 'Báscula inteligente' });
  let finish!: () => void;
  gate = new Promise<void>(resolve => { finish = resolve; });
  const pending = writer(ownerId, 'oxygen', jc), queued = writer(ownerId, 'sleep', jc);
  await flush(); generation++; current = createDemoState(now); finish();
  await assert.rejects(pending, /restablecer/); await assert.rejects(queued, /restablecer/);
  assert.equal(current.parameterSources, undefined);
});

test('the four additional parameters support the same validated Manual record roundtrip without new examples', () => {
  const samples: [BodyParameterKind, string][] = [['steps', '13610'], ['sleep', '68.7'], ['resting-heart-rate', '64'], ['activity', '123.4']];
  for (const [kind, value] of samples) {
    const input = bodyParameterFromDraft({ kind, value, secondary: '', date: '2026-11-30', time: '08:30', note: 'Captura ficticia QA' }, false, now);
    assert.equal(input.source, 'Manual'); assert.equal(input.origin, 'manual');
    assert.equal(input.unit, bodyParameterDefinition(kind).unit);
    const record = { id: `qa-${kind}`, ...bodyParameterRecord(input, now) };
    const history = bodyParameterHistory('qa-profile', [record], kind, now);
    assert.equal(history.length, 1); assert.equal(history[0].value, Number(value));
    const filters = validateBodyParameterFilters({ ...emptyBodyParameterFilters, min: value, max: value }, kind);
    assert.equal(filterBodyParameterReadings(history, filters).length, 1);
    assert.equal(bodyParameterHistory('patient-sofia', [], kind, now).length, 0);
  }
  assert.throws(() => bodyParameterFromDraft({ kind: 'steps', value: '1.5', secondary: '', date: '2026-11-30', time: '08:30' }, false, now), /sin decimales/);
  assert.throws(() => bodyParameterFromDraft({ kind: 'sleep', value: '-1', secondary: '', date: '2026-11-30', time: '08:30' }, false, now));
});
