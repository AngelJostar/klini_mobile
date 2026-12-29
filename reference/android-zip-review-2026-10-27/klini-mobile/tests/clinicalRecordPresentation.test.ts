import test from 'node:test';
import assert from 'node:assert/strict';
import type { ClinicalRecord } from '../src/domain/types';
import { bodyParameterRecord, type BodyParameterInput } from '../src/domain/bodyParameters';
import { getClinicalRecordPresentation } from '../src/domain/clinicalRecordPresentation';

const now = new Date(2026, 11, 27, 12);
const marker = '\n[KLINI_BODY_PARAMETER_V1]\n';
const input = (patch: Partial<BodyParameterInput> = {}): BodyParameterInput => ({
  kind: 'heart-rate', value: 72, unit: 'lpm', date: '2026-12-02', time: '09:00',
  source: 'Apple Watch', origin: 'demo', favorite: false, ...patch,
});
const parameterRecord = (patch: Partial<BodyParameterInput> = {}): ClinicalRecord => ({
  id: 'record-heart', ...bodyParameterRecord(input(patch), now),
});
const normalRecord = (patch: Partial<ClinicalRecord> = {}): ClinicalRecord => ({
  id: 'record-normal', type: 'Consulta', title: 'Consulta de seguimiento', date: '2026-12-02',
  doctorName: 'Dra. de ejemplo', description: 'Observaciones del registro.\nSegunda línea.', ...patch,
});

test('validated heart-rate metadata presents one measurement and source without its internal payload', () => {
  const record = parameterRecord({ note: 'Después de caminar.' });
  const original = structuredClone(record);
  const result = getClinicalRecordPresentation(record, now);
  assert.equal(result.title, 'Frecuencia cardiaca');
  assert.equal(result.typeLabel, 'Parámetro corporal');
  assert.deepEqual(result.bodyParameter, {
    kind: 'heart-rate', label: 'Frecuencia cardiaca', value: '72', unit: 'lpm', icon: 'heart-outline',
    source: 'Apple Watch', origin: 'demo',
  });
  assert.equal(result.source, 'Apple Watch');
  assert.equal(result.origin, 'demo');
  assert.equal(result.description, 'Dato de ejemplo. No proviene de un dispositivo conectado.\nNota: Después de caminar.');
  assert.doesNotMatch(JSON.stringify(result), /KLINI_BODY_PARAMETER|"version"|"favorite"|demoKey/);
  assert.deepEqual(record, original);
});

test('manual and paired readings use the existing typed formatter without interpreting prose', () => {
  const pressure = getClinicalRecordPresentation(parameterRecord({
    kind: 'blood-pressure', value: 118, secondary: 76, unit: 'mmHg', source: 'Manual', origin: 'manual',
    note: 'Sin cambios en la nota.',
  }), now);
  assert.equal(pressure.title, 'Presión arterial');
  assert.equal(pressure.bodyParameter?.value, '118/76');
  assert.equal(pressure.bodyParameter?.unit, 'mmHg');
  assert.equal(pressure.source, 'Manual');
  assert.equal(pressure.origin, 'manual');
  assert.equal(pressure.description, 'Registro corporal capturado manualmente en este dispositivo.\nNota: Sin cambios en la nota.');
  const temperature = getClinicalRecordPresentation(parameterRecord({ kind: 'temperature', value: 36.5, unit: '°C' }), now);
  assert.equal(temperature.bodyParameter?.value, '36.5');
  assert.equal(temperature.bodyParameter?.unit, '°C');
});

test('normal records preserve exact text, legacy-looking titles and manual metadata without inferring a measurement', () => {
  for (const record of [
    normalRecord({ condition: 'Etiqueta manual', specialty: 'Medicina general', institution: 'Centro de ejemplo', pinned: true }),
    normalRecord({ type: 'Nota', title: 'Parámetro corporal · Frecuencia cardiaca', description: 'Frecuencia cardiaca: 72 lpm.\nFuente: Apple Watch.' }),
    normalRecord({ description: 'JSON escrito por la persona: {"value":72,"source":"Manual"}' }),
  ]) {
    const original = structuredClone(record);
    assert.deepEqual(getClinicalRecordPresentation(record, now), {
      title: record.title, typeLabel: record.type, description: record.description,
    });
    assert.deepEqual(record, original);
  }
});

test('only exact generated whole lines are removed while other observations stay literal', () => {
  const record = parameterRecord();
  const payload = record.description.slice(record.description.lastIndexOf(marker));
  const human = [
    'Observaciones personales.',
    'Frecuencia cardiaca: 72 lpm.',
    'Fuente: Apple Watch.',
    'Nota: Frecuencia cardiaca: 72 lpm. después de caminar.',
    'Fuente: Apple Watch. confirmado por la persona.',
    'Frecuencia cardiaca: 73 lpm.',
    ' Fuente: Apple Watch.',
  ].join('\r\n');
  const result = getClinicalRecordPresentation({ ...record, description: human + payload }, now);
  assert.equal(result.description, [
    'Observaciones personales.',
    'Nota: Frecuencia cardiaca: 72 lpm. después de caminar.',
    'Fuente: Apple Watch. confirmado por la persona.',
    'Frecuencia cardiaca: 73 lpm.',
    ' Fuente: Apple Watch.',
  ].join('\r\n'));
});

test('corrupt, unsupported and invalid metadata never creates a measurement or reveals the payload', () => {
  const record = parameterRecord();
  const valid = JSON.parse(record.description.slice(record.description.lastIndexOf(marker) + marker.length));
  const invalidPayloads: unknown[] = [
    { ...valid, value: -1 }, { ...valid, value: '72' }, { ...valid, value: 72.5 },
    { ...valid, kind: 'unknown-kind' }, { ...valid, unit: 'kg' }, { ...valid, secondary: 1 },
    { ...valid, source: 'Connected private device' }, { ...valid, origin: 'connected' },
    { ...valid, source: 'Apple Watch', origin: 'manual' }, { ...valid, favorite: 'true' },
    { ...valid, version: 2 }, { ...valid, note: {} }, null, [],
  ];
  for (const payload of [...invalidPayloads.map(value => JSON.stringify(value)), '{bad-json', '']) {
    const source = { ...record, description: 'Observación humana.\nFrecuencia cardiaca: 999 lpm.' + marker + payload };
    const original = structuredClone(source);
    const result = getClinicalRecordPresentation(source, now);
    assert.deepEqual(result, {
      title: record.title, typeLabel: 'Nota', description: 'Observación humana.\nFrecuencia cardiaca: 999 lpm.',
    });
    assert.doesNotMatch(JSON.stringify(result), /KLINI_BODY_PARAMETER|Connected private device|unknown-kind/);
    assert.deepEqual(source, original);
  }
});

test('future dates, invalid time and metadata on a non-Nota record are not presented as a parameter', () => {
  const record = parameterRecord();
  for (const patch of [
    { date: '2027-01-01' }, { date: '2026-02-30' }, { time: '27:00' }, { time: undefined }, { type: 'Consulta' as const },
  ]) {
    const result = getClinicalRecordPresentation({ ...record, ...patch }, now);
    assert.equal(result.bodyParameter, undefined);
    assert.equal(result.source, undefined);
    assert.equal(result.origin, undefined);
    assert.equal(result.title, record.title);
    assert.doesNotMatch(result.description, /KLINI_BODY_PARAMETER|"version"|"favorite"/);
  }
});

test('reserved future or malformed marker variants hide all following internal data without altering the human prefix', () => {
  for (const suffix of [
    '\n[KLINI_BODY_PARAMETER_V2]\n{"privateProfile":"other-person","value":72}',
    '\n[KLINI_BODY_PARAMETER_V999]\n{"secret":"do-not-display"}',
    '\n[KLINI_BODY_PARAMETER_V1\n{"secret":"do-not-display"}',
    '\n[KLINI_BODY_PARAMETER]\n{"secret":"do-not-display"}',
    '\r\n[KLINI_BODY_PARAMETER_V1]\r\n{"secret":"do-not-display"}',
  ]) {
    const record = normalRecord({ description: 'Texto humano intacto.' + suffix });
    assert.deepEqual(getClinicalRecordPresentation(record, now), {
      title: record.title, typeLabel: record.type, description: 'Texto humano intacto.',
    });
  }
});

test('a valid payload cannot leak earlier metadata blocks or its own unrelated private fields', () => {
  const record = parameterRecord();
  const payload = JSON.parse(record.description.slice(record.description.lastIndexOf(marker) + marker.length));
  const description = 'Texto humano.' + '\n[KLINI_BODY_PARAMETER_V999]\nprivate-old-payload' + marker +
    JSON.stringify({ ...payload, privateProfile: 'unrelated-person', accessToken: 'never-visible' });
  const result = getClinicalRecordPresentation({ ...record, description }, now);
  assert.equal(result.bodyParameter?.value, '72');
  assert.equal(result.description, 'Texto humano.');
  assert.doesNotMatch(JSON.stringify(result), /private-old-payload|unrelated-person|never-visible|accessToken|KLINI_BODY_PARAMETER/);
});
