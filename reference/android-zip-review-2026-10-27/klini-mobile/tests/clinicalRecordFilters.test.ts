import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import type { ClinicalRecord } from '../src/domain/types';
import {
  effectiveSelectedRecordTypes, emptyHistoryFilters, hasHistoryFilters, historyConditionOptions,
  historyDatePresetLabel, matchesHistoryFilters, resolveHistoryDateRange, sortHistoryRecords,
} from '../src/domain/historyFilters';
import type { HistoryDatePreset, HistoryFilters } from '../src/domain/historyFilters';

const record = (id: string, patch: Partial<ClinicalRecord> = {}): ClinicalRecord => ({
  id, type: 'Nota', title: 'Registro de ejemplo', date: '2026-12-01', doctorName: '', description: '', ...patch,
});

test('legacy filter objects and recent defaults do not filter the collection', () => {
  const legacy = { from: '', to: '', specialty: '', institution: '' };
  assert.equal(hasHistoryFilters(legacy), false);
  assert.equal(hasHistoryFilters(emptyHistoryFilters), false);
  assert.equal(matchesHistoryFilters(record('a'), legacy), true);
  assert.equal(matchesHistoryFilters(record('a'), emptyHistoryFilters), true);
  assert.equal(hasHistoryFilters({ ...emptyHistoryFilters, condition: '   ' }), false);
  assert.equal(hasHistoryFilters({ ...emptyHistoryFilters, order: 'oldest' }), true);
});

test('manual condition and record type intersect with the existing inclusive filters', () => {
  const source = record('a', {
    type: 'Consulta', condition: 'Condición de ejemplo', date: '2026-12-10', specialty: 'Medicina general', institution: 'Centro A',
  });
  const filters = {
    ...emptyHistoryFilters, from: '2026-12-10', to: '2026-12-10', specialty: 'Medicina general', institution: 'Centro A',
    recordType: 'Consulta' as const, condition: '  CONDICION   DE EJEMPLO  ',
  };
  assert.equal(matchesHistoryFilters(source, filters), true);
  assert.equal(matchesHistoryFilters(source, { ...filters, recordType: 'Nota' }), false);
  assert.equal(matchesHistoryFilters(source, { ...filters, condition: 'Condición' }), false);
  assert.equal(matchesHistoryFilters(source, { ...filters, from: '2026-12-11' }), false);
  assert.equal(matchesHistoryFilters(source, { ...filters, specialty: 'Otra especialidad' }), false);
  assert.equal(matchesHistoryFilters(source, { ...filters, institution: 'Centro B' }), false);
  assert.equal(matchesHistoryFilters(record('b', { type: 'Consulta', title: 'Condición de ejemplo' }), {
    ...emptyHistoryFilters, condition: 'Condición de ejemplo',
  }), false, 'A title alone does not associate a condition');
});

test('condition options deduplicate manual labels without classifying record text', () => {
  const options = historyConditionOptions([
    record('a', { condition: ' Padecimiento Á ' }),
    record('b', { condition: 'padecimiento   a' }),
    record('c', { condition: 'Condición B' }),
    record('d', { condition: '   ', title: 'Padecimiento C', description: 'Padecimiento D' }),
    record('e', { title: 'Padecimiento E' }),
  ]);
  assert.deepEqual(options, ['Condición B', 'Padecimiento Á']);
});

test('chronological order uses local date and time with stable ties and no mutation', () => {
  const source = [
    record('b', { date: '2026-12-02', time: '09:00' }),
    record('earlier', { date: '2026-12-01', time: '23:59' }),
    record('later', { date: '2026-12-02', time: '10:00' }),
    record('a', { date: '2026-12-02', time: '09:00' }),
    record('midnight', { date: '2026-12-02' }),
  ];
  const original = structuredClone(source);
  assert.deepEqual(sortHistoryRecords(source).map(item => item.id), ['later', 'a', 'b', 'midnight', 'earlier']);
  assert.deepEqual(sortHistoryRecords(source, 'oldest').map(item => item.id), ['earlier', 'midnight', 'a', 'b', 'later']);
  assert.deepEqual(source, original);
  assert.notEqual(sortHistoryRecords(source), source);
});

test('multiple selected types use OR while date, manual condition, specialty and institution still use AND', () => {
  const filters: HistoryFilters = {
    ...emptyHistoryFilters, recordType: 'Nota', recordTypes: ['Consulta', 'Receta'], datePreset: 'last7',
    condition: '  CONDICION   Á  ', specialty: 'Medicina general', institution: 'Centro A',
  };
  const base = { date: '2026-12-22', condition: 'Condición A', specialty: 'Medicina general', institution: 'Centro A' };
  const source = [
    record('consulta', { ...base, type: 'Consulta' }),
    record('receta', { ...base, type: 'Receta' }),
    record('otro-tipo', { ...base, type: 'Nota' }),
    record('otra-fecha', { ...base, type: 'Receta', date: '2026-12-20' }),
    record('otra-condicion', { ...base, type: 'Consulta', condition: 'Condición B' }),
    record('otra-especialidad', { ...base, type: 'Consulta', specialty: 'Cardiología' }),
    record('otra-institucion', { ...base, type: 'Receta', institution: 'Centro B' }),
  ];
  const before = structuredClone({ filters, source });
  assert.deepEqual(source.filter(item => matchesHistoryFilters(item, filters, '2026-12-27')).map(item => item.id), ['consulta', 'receta']);
  assert.deepEqual({ filters, source }, before);
});

test('an explicit empty type selection clears the legacy type and optional fields preserve legacy objects', () => {
  const legacy: HistoryFilters = { from: '', to: '', specialty: '', institution: '', recordType: 'Consulta' };
  assert.deepEqual(effectiveSelectedRecordTypes(legacy), ['Consulta']);
  assert.equal(matchesHistoryFilters(record('a', { type: 'Receta' }), legacy), false);
  assert.deepEqual(effectiveSelectedRecordTypes({ ...legacy, recordTypes: [] }), []);
  assert.equal(matchesHistoryFilters(record('a', { type: 'Receta' }), { ...legacy, recordTypes: [] }), true);
  assert.equal(hasHistoryFilters({ ...legacy, recordTypes: [] }), false);
  const types: ClinicalRecord['type'][] = ['Receta', 'Consulta', 'Receta'];
  const selected = effectiveSelectedRecordTypes({ ...legacy, recordTypes: types });
  assert.deepEqual(selected, ['Receta', 'Consulta']);
  selected.push('Estudio');
  assert.deepEqual(types, ['Receta', 'Consulta', 'Receta']);
  const studies: HistoryFilters = { ...emptyHistoryFilters, recordTypes: ['Estudio'] };
  for (const title of ['Laboratorio', 'Imagenología']) {
    assert.equal(matchesHistoryFilters(record(title, { type: 'Estudio', title }), studies), true);
  }
});

test('date presets are inclusive calendar ranges over leap day and exclude future records', () => {
  const anchor = '2024-03-01';
  const cases: [HistoryDatePreset, string, string][] = [
    ['today', '2024-03-01', '2024-03-01'],
    ['last7', '2024-02-24', '2024-03-01'],
    ['last30', '2024-02-01', '2024-03-01'],
    ['year', '2024-01-01', '2024-03-01'],
  ];
  for (const [datePreset, from, to] of cases) {
    const filters: HistoryFilters = { ...emptyHistoryFilters, datePreset };
    assert.deepEqual(resolveHistoryDateRange(filters, anchor), { from, to }, datePreset);
    assert.equal(matchesHistoryFilters(record('from', { date: from }), filters, anchor), true, datePreset);
    assert.equal(matchesHistoryFilters(record('to', { date: to }), filters, anchor), true, datePreset);
    assert.equal(matchesHistoryFilters(record('future', { date: '2024-03-02' }), filters, anchor), false, datePreset);
    assert.equal(matchesHistoryFilters(record('previous-year', { date: '2023-12-31' }), filters, anchor), false, datePreset);
  }
  assert.equal(matchesHistoryFilters(record('leap', { date: '2024-02-29' }), { ...emptyHistoryFilters, datePreset: 'last7' }, anchor), true);
  assert.equal(matchesHistoryFilters(record('outside7', { date: '2024-02-23' }), { ...emptyHistoryFilters, datePreset: 'last7' }, anchor), false);
  assert.equal(matchesHistoryFilters(record('outside30', { date: '2024-01-31' }), { ...emptyHistoryFilters, datePreset: 'last30' }, anchor), false);
});

test('relative date presets cross year boundaries without extending this year into the future', () => {
  assert.deepEqual(resolveHistoryDateRange({ ...emptyHistoryFilters, datePreset: 'last7' }, '2027-01-03'), { from: '2026-12-28', to: '2027-01-03' });
  assert.deepEqual(resolveHistoryDateRange({ ...emptyHistoryFilters, datePreset: 'last30' }, '2027-01-03'), { from: '2026-12-05', to: '2027-01-03' });
  const filters: HistoryFilters = { ...emptyHistoryFilters, datePreset: 'year' };
  assert.deepEqual(resolveHistoryDateRange(filters, '2027-01-01'), { from: '2027-01-01', to: '2027-01-01' });
  assert.equal(matchesHistoryFilters(record('previous', { date: '2026-12-31' }), filters, '2027-01-01'), false);
  assert.equal(matchesHistoryFilters(record('future', { date: '2027-12-31' }), filters, '2027-01-01'), false);
});

test('custom and legacy intervals keep inclusive or open ends while any ignores retained custom dates', () => {
  const legacy: HistoryFilters = { ...emptyHistoryFilters, from: '2026-12-01', to: '2026-12-10' };
  const custom: HistoryFilters = { ...legacy, datePreset: 'custom' };
  assert.deepEqual(resolveHistoryDateRange(custom, '2026-12-27'), { from: legacy.from, to: legacy.to });
  for (const filters of [legacy, custom]) {
    assert.equal(matchesHistoryFilters(record('start', { date: '2026-12-01' }), filters), true);
    assert.equal(matchesHistoryFilters(record('end', { date: '2026-12-10' }), filters), true);
    assert.equal(matchesHistoryFilters(record('past', { date: '2026-11-30' }), filters), false);
    assert.equal(matchesHistoryFilters(record('future', { date: '2026-12-11' }), filters), false);
  }
  assert.equal(matchesHistoryFilters(record('future', { date: '2027-01-01' }), { ...custom, to: '' }), true);
  assert.equal(matchesHistoryFilters(record('past', { date: '2025-01-01' }), { ...custom, from: '' }), true);
  assert.equal(matchesHistoryFilters(record('a'), { ...custom, from: '2026-12-11', to: '2026-12-01' }), false);
  const any: HistoryFilters = { ...custom, datePreset: 'any' };
  assert.deepEqual(resolveHistoryDateRange(any), { from: '', to: '' });
  assert.equal(matchesHistoryFilters(record('future', { date: '2027-01-01' }), any), true);
  assert.equal(hasHistoryFilters(any), false);
  assert.equal(hasHistoryFilters({ ...emptyHistoryFilters, datePreset: 'custom' }), false);
  assert.equal(hasHistoryFilters({ ...emptyHistoryFilters, datePreset: 'today' }), true);
});

test('preset labels match the visible date choices', () => {
  assert.deepEqual(
    ([undefined, 'any', 'today', 'last7', 'last30', 'year', 'custom'] as const).map(historyDatePresetLabel),
    ['Cualquier fecha', 'Cualquier fecha', 'Hoy', 'Últimos 7 días', 'Últimos 30 días', 'Este año', 'Elegir intervalo'],
  );
});

test('default anchor follows the device-local day and explicit ranges do not drift across DST or UTC offsets', () => {
  const code = `
    import { emptyHistoryFilters, resolveHistoryDateRange } from './src/domain/historyFilters.ts';
    const NativeDate = Date;
    globalThis.Date = class extends NativeDate {
      constructor(...args) {
        if (args.length) super(...args);
        else super('2027-01-01T00:30:00.000Z');
      }
    };
    console.log(JSON.stringify({
      today: resolveHistoryDateRange({...emptyHistoryFilters,datePreset:'today'}),
      year: resolveHistoryDateRange({...emptyHistoryFilters,datePreset:'year'}),
      spring: resolveHistoryDateRange({...emptyHistoryFilters,datePreset:'last7'},'2026-03-09'),
      fall: resolveHistoryDateRange({...emptyHistoryFilters,datePreset:'last7'},'2026-11-02'),
    }));
  `;
  for (const [zone, today, year] of [
    ['America/Los_Angeles', '2026-12-31', '2026-01-01'],
    ['Pacific/Auckland', '2027-01-01', '2027-01-01'],
  ]) {
    const result = JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code], {
      env: { ...process.env, TZ: zone }, encoding: 'utf8', windowsHide: true,
    }));
    assert.deepEqual(result.today, { from: today, to: today }, zone);
    assert.deepEqual(result.year, { from: year, to: today }, zone);
    assert.deepEqual(result.spring, { from: '2026-03-03', to: '2026-03-09' }, zone);
    assert.deepEqual(result.fall, { from: '2026-10-27', to: '2026-11-02' }, zone);
  }
});
