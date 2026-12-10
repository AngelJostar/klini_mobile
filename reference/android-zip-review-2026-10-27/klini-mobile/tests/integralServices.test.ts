import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoState } from '../src/domain/seed';
import { switchProfile } from '../src/domain/family';
import { appReducer, createPersistenceQueue, hydrateState, parseStoredState, validateAppState } from '../src/domain/reducer';
import {
  assertIntegralServiceRequestInput, createIntegralServiceRequest, createIntegralServiceRequestWriter,
  getProfileIntegralServiceRequests, INTEGRAL_SERVICE_HOSPITALS, INTEGRAL_SERVICE_PATIENTS,
  isIntegralServiceRequest, isIntegralServiceRequests, MAX_INTEGRAL_SERVICE_REQUESTS,
  type IntegralServiceRequestInput,
} from '../src/domain/integralServices';
import type { AppState } from '../src/domain/types';

const now = new Date(2026, 11, 2, 10, 0).getTime();
const professional = { id: 'qa-service-professional', name: 'Sofía Martínez', kind: 'Profesional de la salud' as const, professionalType: 'doctor' as const, licenseNumber: '111111', specialty: 'Oncología Médica' };
const otherProfessional = { ...professional, id: 'qa-service-other' };
const child = { id: 'qa-service-child', name: 'Paciente familiar ficticio', kind: 'Niño' as const };
const professionalState = () => switchProfile(createDemoState(new Date(now)), professional);
const common = () => ({ hospitalId: INTEGRAL_SERVICE_HOSPITALS[0].id, patientId: INTEGRAL_SERVICE_PATIENTS[0].id,
  deliveryDate: '2026-12-03', deliveryTime: '10:00', prescribedText: 'Texto sintético según prescripción adjunta.',
  prescription: { uri: 'file:///synthetic/prescription.pdf', name: 'Prescripción de ejemplo.pdf', mimeType: 'application/pdf' } });
const input = (): IntegralServiceRequestInput => ({ ...common(), kind: 'parenteral', bagCount: 2 });
const request = (id = 'mix_qa_1') => createIntegralServiceRequest(input(), id, now);
const add = (state: AppState, entry = request(), profileId = state.profile.id) => appReducer(state, { type: 'ADD_INTEGRAL_SERVICE_REQUEST', profileId, request: entry }, now);
const flush = () => new Promise<void>(resolve => setImmediate(resolve));

test('three independent request types preserve prescribed text and canonical demo identities', () => {
  const entries: IntegralServiceRequestInput[] = [input(), { ...common(), kind: 'oncology', cycle: 2, cycleDay: 1 },
    { ...common(), kind: 'antibiotics', treatmentPeriod: 'Periodo de ejemplo según receta.' }];
  entries.forEach((entry, index) => {
    assert.doesNotThrow(() => assertIntegralServiceRequestInput(entry, now));
    const saved = createIntegralServiceRequest(entry, `mix_qa_${index}`, now);
    assert.equal(isIntegralServiceRequest(saved), true);
    assert.equal(saved.hospitalName, INTEGRAL_SERVICE_HOSPITALS[0].name);
    assert.equal(saved.patientName, INTEGRAL_SERVICE_PATIENTS[0].name);
    assert.equal(saved.recordNumber, 'EXP-1042');
    assert.equal(saved.prescribedText, entry.prescribedText);
    assert.deepEqual(saved.prescription, entry.prescription);
    assert.notEqual(saved.prescription, entry.prescription);
    assert.equal(saved.status, 'local-demo');
    assert.ok(saved.folio.length <= 13);
    assert.equal(saved.id, `mix_qa_${index}`);
    assert.equal('dose' in saved, false);
  });
});

test('review rejects missing fields, impossible calendar dates, past delivery and cross-kind fields', () => {
  const invalid = [
    { ...input(), hospitalId: 'real-unlisted-hospital' }, { ...input(), patientId: 'owner-profile' }, { ...input(), kind: 'unknown' },
    { ...input(), deliveryDate: '2026-02-30' }, { ...input(), deliveryDate: '2026-12-2' }, { ...input(), deliveryTime: '24:00' },
    { ...input(), prescribedText: '' }, { ...input(), prescribedText: 'x'.repeat(4001) }, { ...input(), bagCount: 0 }, { ...input(), bagCount: 1.5 },
    { ...input(), bagCount: 1000 }, { ...input(), cycle: 1 }, { ...input(), prescription: undefined },
    { ...common(), kind: 'oncology', cycle: 1, cycleDay: 0 }, { ...common(), kind: 'antibiotics', treatmentPeriod: '' },
    { ...common(), kind: 'antibiotics', treatmentPeriod: 'x'.repeat(121) },
    { ...input(), prescription: { ...input().prescription, uri: 'https://example.com/prescription.pdf' } },
    { ...input(), prescription: { ...input().prescription, mimeType: 'text/html' } },
  ];
  for (const entry of invalid) assert.throws(() => assertIntegralServiceRequestInput(entry as IntegralServiceRequestInput, now));
  assert.throws(() => assertIntegralServiceRequestInput({ ...input(), deliveryDate: '2026-12-02', deliveryTime: '10:00' }, now), /posterior/);
  assert.throws(() => assertIntegralServiceRequestInput({ ...input(), deliveryDate: '2026-12-01' }, now), /posterior/);
  assert.throws(() => assertIntegralServiceRequestInput(input(), Number.NaN), /posterior/);
});

test('stored historical requests hydrate without inventing a send or resetting the optional legacy schema', () => {
  const old = createDemoState();
  assert.equal(parseStoredState(JSON.stringify(old)).integralServiceRequests, undefined);
  const saved = add(professionalState());
  const hydrated = hydrateState(JSON.stringify(saved), createDemoState());
  assert.equal(hydrated.error, null);
  assert.deepEqual(hydrated.state.integralServiceRequests, [request()]);
  assert.equal(hydrated.state.schemaVersion, 1);
  assert.equal(validateAppState(saved, new Date(2030, 0, 1).getTime()), true);
  for (const invalid of [{ ...request(), status: 'sent' }, { ...request(), hospitalName: 'Otro hospital' }, { ...request(), patientName: 'Otro paciente' },
    { ...request(), recordNumber: 'EXP-OTHER' }, { ...request(), createdAt: '2026-02-30T10:00:00.000Z' }, { ...request(), createdAt: '2026-12-05T10:00:00.000Z' },
    { ...request(), trackingUrl: 'https://example.com' }]) assert.equal(isIntegralServiceRequest(invalid), false);
  assert.equal(isIntegralServiceRequests([request(), request()]), false);
  assert.equal(isIntegralServiceRequests(Array.from({ length: MAX_INTEGRAL_SERVICE_REQUESTS + 1 }, (_, index) => request(`mix_qa_${index}`))), false);
  const corrupt = structuredClone(saved);
  corrupt.family!.profiles[professional.id].integralServiceRequests![0].prescription.uri = 'https://example.com/private.pdf';
  assert.equal(hydrateState(JSON.stringify(corrupt), old).error !== null, true);
});

test('requests are isolated to professional contexts, preserve clinical records and survive switching', () => {
  const owner = createDemoState();
  assert.throws(() => add(owner), /profesional/);
  assert.throws(() => add(switchProfile(owner, child)), /profesional/);
  assert.equal(validateAppState({ ...owner, integralServiceRequests: [request()] }), false);
  let state = professionalState();
  const records = state.records, medications = state.medications, appointments = state.appointments;
  state = add(state);
  assert.equal(state.records, records); assert.equal(state.medications, medications); assert.equal(state.appointments, appointments);
  const originalRequests = state.integralServiceRequests;
  state = switchProfile(state, otherProfessional);
  assert.equal(state.integralServiceRequests, undefined);
  state = add(state, request('mix_other'));
  state = switchProfile(state);
  assert.equal(state.integralServiceRequests, undefined);
  assert.equal(state.records.length, owner.records.length);
  state = switchProfile(parseStoredState(JSON.stringify(state)), professional);
  assert.deepEqual(state.integralServiceRequests, originalRequests);
  assert.equal(getProfileIntegralServiceRequests(state, otherProfessional.id)!.length, 1);
  assert.equal(validateAppState(state), true);
});

test('repeated same ID is idempotent and changed payload or duplicate folio is rejected atomically', () => {
  const state = add(professionalState());
  assert.equal(add(state, request()), state);
  assert.throws(() => add(state, { ...request(), prescribedText: 'Texto cambiado.' }), /identificador/);
  assert.throws(() => add(state, { ...request('mix_another'), folio: request().folio }), /formato/);
  assert.equal(state.integralServiceRequests!.length, 1);
});

test('FIFO failure rolls back only its insertion in original professional profile and permits retry', async () => {
  let current = professionalState();
  let rejectFirst!: (error: Error) => void;
  const gate = new Promise<void>((_, reject) => { rejectFirst = reject; });
  let calls = 0;
  const writes: string[] = [];
  const queue = createPersistenceQueue({ setItem: async (_key, value) => { if (++calls === 1) await gate; writes.push(value); } });
  const writer = createIntegralServiceRequestWriter({ current: () => current, generation: () => 0, publish: next => { current = next; }, persist: state => queue.write(JSON.stringify(state)), reduce: appReducer });
  const first = writer(professional.id, request());
  await flush();
  current = switchProfile(current, otherProfessional);
  current = appReducer(current, { type: 'ADD_RECORD', record: { id: 'qa-after-request', type: 'Nota', title: 'Nota ficticia concurrente', date: '2026-12-02', doctorName: '', description: 'Ejemplo' } });
  const concurrent = queue.write(JSON.stringify(current));
  const mutable = request('mix_second');
  const second = writer(otherProfessional.id, mutable);
  mutable.prescription.name = 'Cambio posterior'; mutable.prescribedText = 'Cambio posterior';
  rejectFirst(new Error('Fallo de almacenamiento ficticio'));
  await assert.rejects(first, /almacenamiento/);
  await concurrent;
  const saved = await second;
  assert.equal(saved.prescribedText, input().prescribedText);
  assert.equal(saved.prescription.name, input().prescription.name);
  assert.equal(current.profile.id, otherProfessional.id);
  assert.equal(getProfileIntegralServiceRequests(current, professional.id), undefined);
  assert.equal(current.records.some(item => item.id === 'qa-after-request'), true);
  await writer(professional.id, request());
  assert.equal(getProfileIntegralServiceRequests(current, professional.id)!.length, 1);
  const disk = parseStoredState(writes.at(-1)!);
  assert.equal(getProfileIntegralServiceRequests(disk, professional.id)!.length, 1);
  assert.equal(disk.integralServiceRequests!.length, 1);
  assert.equal(disk.records.some(item => item.id === 'qa-after-request'), true);
});

test('rollback preserves a later independent request in same professional context', async () => {
  let current = professionalState(), rejectSave!: (error: Error) => void;
  const gate = new Promise<void>((_, reject) => { rejectSave = reject; });
  let calls = 0;
  const writer = createIntegralServiceRequestWriter({ current: () => current, generation: () => 0, publish: state => { current = state; }, persist: async () => { if (++calls === 1) await gate; }, reduce: appReducer });
  const pending = writer(professional.id, request());
  await flush();
  current = add(current, request('mix_concurrent'));
  rejectSave(new Error('Fallo ficticio'));
  await assert.rejects(pending, /Fallo/);
  assert.deepEqual(current.integralServiceRequests?.map(item => item.id), ['mix_concurrent']);
});

test('reset invalidates both in-flight and queued requests without recreating old professional scopes', async () => {
  let current = professionalState(), generation = 0, finish!: () => void;
  const gate = new Promise<void>(resolve => { finish = resolve; });
  let writes = 0;
  const writer = createIntegralServiceRequestWriter({ current: () => current, generation: () => generation, publish: state => { current = state; }, persist: async () => { writes++; await gate; }, reduce: appReducer });
  const first = writer(professional.id, request()), second = writer(professional.id, request('mix_second'));
  await flush(); generation++; current = createDemoState(); finish();
  await assert.rejects(first, /restablecer/); await assert.rejects(second, /restablecer/);
  assert.equal(current.integralServiceRequests, undefined); assert.equal(current.family, undefined); assert.equal(writes, 1);
});
