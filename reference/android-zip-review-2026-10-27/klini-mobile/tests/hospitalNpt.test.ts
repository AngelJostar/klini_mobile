import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, todayISO } from '../src/domain/dates';
import {
  newNptDemo, nptProblem, nptReviewLines, patientName, saveNptEntry,
  type NptEntry,
} from '../src/domain/hospitalNpt';

function filledDraft() {
  const draft = newNptDemo();
  draft.fields.weight = '60,5';
  draft.fields.type = 'Adulto';
  return draft;
}

test('the first two steps require only the marked fields and report the missing field', () => {
  const draft = newNptDemo();
  assert.equal(nptProblem(draft, 1)?.field, 'weight');
  assert.equal(nptProblem(draft, 2)?.field, 'type');
  for (const field of ['firstName', 'lastName', 'birth', 'service', 'weight'] as const) {
    const incomplete = filledDraft();
    incomplete.fields[field] = '  ';
    assert.equal(nptProblem(incomplete, 1)?.field, field);
  }
  const requiredOnly = filledDraft();
  for (const field of ['sex', 'bed', 'floor', 'record', 'diagnosis'] as const) requiredOnly.fields[field] = '';
  for (const step of [1, 2, 3, 4, 5, 6] as const) assert.equal(nptProblem(requiredOnly, step), null);
});

test('birth dates follow the local day and the review uses day/month/year', () => {
  const draft = filledDraft();
  draft.fields.birth = addDays(todayISO(), 1);
  assert.equal(nptProblem(draft, 1)?.field, 'birth');
  for (const invalid of ['2025-02-29', '2024-04-31', '2000-00-01', '01/08/1986']) {
    draft.fields.birth = invalid;
    assert.equal(nptProblem(draft, 1)?.field, 'birth');
  }
  draft.fields.birth = todayISO();
  assert.equal(nptProblem(draft, 1), null);
  draft.fields.birth = '2000-02-29';
  assert.equal(nptProblem(draft, 1), null);
  assert.equal(Object.fromEntries(nptReviewLines(draft, 1))['Fecha de nacimiento'], '29/02/2000');
});

test('comma and period decimals survive the capture and review without rounding or conversion', () => {
  const draft = filledDraft();
  Object.assign(draft.fields, { duration: '8.00', rate: '1,25', extra: '0', volume: '11.5' });
  draft.amounts = {
    amino_acids_crystalline_8_5: '0,30', amino_acids_crystalline_10: '0.1',
    sodium_acetate_4: '1,2', injectable_water: '2.5',
  };
  const previous = structuredClone(draft);
  for (const step of [1, 2, 3, 4, 5, 6] as const) assert.equal(nptProblem(draft, step), null);
  const patient = Object.fromEntries(nptReviewLines(draft, 1));
  assert.equal(patient.Peso, '60,5 kg');
  assert.ok(!('Diagnóstico' in patient));
  const infusion = Object.fromEntries(nptReviewLines(draft, 2));
  assert.equal(infusion['Tiempo de infusión'], '8.00 h');
  assert.equal(infusion['Velocidad de infusión'], '1,25 mL/h');
  assert.equal(infusion.Sobrellenado, '0 mL');
  assert.equal(infusion['Volumen total'], '11.5 mL');
  assert.deepEqual(nptReviewLines(draft, 3), [
    ['Aminoácidos cristalinos · 8.5%', '0,30 g/kg'],
    ['Aminoácidos cristalinos · 10%', '0.1 g/kg'],
  ]);
  assert.deepEqual(nptReviewLines(draft, 4), [['Acetato de sodio · 4 mEq/mL', '1,2 mEq/kg']]);
  assert.deepEqual(nptReviewLines(draft, 6), [['Agua inyectable', '2.5 mL']]);
  assert.deepEqual(draft, previous);
});

test('malformed quantities point to their own step and a zero weight cannot advance', () => {
  const draft = filledDraft();
  draft.amounts.albumin_20 = ' 1.5 ';
  assert.equal(nptProblem(draft, 5), null);
  for (const invalid of ['-1', '1,2.3', '1e2', '0.5 mL', '.', '3,']) {
    draft.fields.weight = draft.fields.duration = draft.amounts.albumin_20 = invalid;
    assert.equal(nptProblem(draft, 1)?.field, 'weight');
    assert.equal(nptProblem(draft, 2)?.field, 'duration');
    assert.equal(nptProblem(draft, 5)?.field, 'albumin_20');
    assert.equal(nptProblem(draft, 4), null);
  }
  draft.fields.weight = '0,0';
  assert.equal(nptProblem(draft, 1)?.field, 'weight');
});

test('the review shows only filled additive amounts in catalog order and keeps the infusion set', () => {
  const draft = filledDraft();
  draft.amounts = { copper_0_4: '0,5', albumin_25: '1.5', albumin_20: ' ' };
  assert.deepEqual(nptReviewLines(draft, 5), [
    ['Albúmina 25% · 0.25 g/mL', '1.5 g'],
    ['Cobre · 0.4 mg/mL · 10 mL', '0,5 mg'],
    ['Set de infusión', 'No'],
  ]);
  draft.infusionSet = true;
  draft.amounts.albumin_25 = '';
  assert.deepEqual(nptReviewLines(draft, 5), [
    ['Cobre · 0.4 mg/mL · 10 mL', '0,5 mg'],
    ['Set de infusión', 'Sí'],
  ]);
});

test('editing a saved entry preserves other requests, even the same ID in another hospital', () => {
  const first: NptEntry = {
    id: 'request-1', hospitalId: 'hospital-a', draft: filledDraft(), status: 'draft', savedAt: 1,
  };
  const other: NptEntry = { ...first, hospitalId: 'hospital-b', draft: newNptDemo(), savedAt: 2 };
  const second: NptEntry = { ...first, id: 'request-2', draft: newNptDemo(), savedAt: 3 };
  first.draft.fields.firstName = '  Eva ';
  first.draft.amounts.glucose_50 = '1.1';
  first.draft.infusionSet = true;
  assert.equal(patientName(first.draft), 'Eva Torres');
  assert.equal(patientName(other.draft), 'Ana Torres');
  assert.deepEqual(other.draft.amounts, {});
  assert.equal(other.draft.infusionSet, false);
  const entries = saveNptEntry(saveNptEntry(saveNptEntry([], first), other), second);
  const before = structuredClone(entries);
  const revised: NptEntry = { ...first, draft: structuredClone(first.draft), status: 'demo-sent', savedAt: 4 };
  revised.draft.amounts.glucose_50 = '1,2';
  const result = saveNptEntry(entries, revised);
  assert.deepEqual(entries, before);
  assert.deepEqual(result, [revised, second, other]);
  assert.deepEqual(nptReviewLines(result[0].draft, 3), [['Solución glucosada · 50%', '1,2 g/kg']]);
});
