import assert from 'node:assert/strict';
import test from 'node:test';
import { newClinicalCapture, recordFromCapture } from '../src/domain/clinicalCapture';
import { parseBodyParameterRecord } from '../src/domain/bodyParameters';

const now = new Date(2026, 11, 27, 9, 30);
const attachment = { name: 'Informe.pdf', mimeType: 'application/pdf', uri: 'file:///demo/informe.pdf' };

test('clinical capture requires the title, a valid local date and a file only for documents', () => {
  const draft = newClinicalCapture(now);
  assert.throws(() => recordFromCapture(draft, now), /nombre/);
  draft.title = '  Registro de prueba  ';
  assert.equal(recordFromCapture(draft, now).title, 'Registro de prueba');
  draft.type = 'Documento';
  assert.throws(() => recordFromCapture(draft, now), /PDF/);
  draft.attachment = attachment;
  assert.equal(recordFromCapture(draft, now).attachment, attachment);
  for (const date of ['2026-02-29', '2026-12-28', '27 dic 2026']) {
    draft.measurement.date = date;
    assert.throws(() => recordFromCapture(draft, now), /fecha/);
  }
});

test('changing the type keeps shared fields, omits medication-only information and preserves the pin', () => {
  const draft = newClinicalCapture(now);
  draft.type = 'Medicamento';
  draft.title = 'Ejemplo';
  draft.details = { note: 'Mi nota', doctorName: '  Profesional  ', dose: 'Dosis de ejemplo', frequency: 'Frecuencia de ejemplo' };
  draft.conditions = [' Ejemplo ', 'EJEMPLO', 'Otro'];
  draft.pinned = true;
  draft.attachment = attachment;
  draft.specialty = 'Cardiología';
  draft.institution = 'Centro de ejemplo';
  assert.match(recordFromCapture(draft, now).description, /Dosis de ejemplo/);
  draft.type = 'Laboratorio';
  assert.deepEqual(recordFromCapture(draft, now), {
    type: 'Laboratorio', title: 'Ejemplo', date: '2026-12-27', doctorName: 'Profesional', description: 'Mi nota',
    condition: 'Ejemplo', conditions: ['Ejemplo', 'Otro'], pinned: true, attachment,
    specialty: 'Cardiología', institution: 'Centro de ejemplo',
  });
});

test('a manual measurement uses the same parser as the body parameter history', () => {
  const draft = newClinicalCapture(now);
  draft.type = 'Parámetro corporal';
  draft.measurement.kind = 'blood-pressure';
  draft.measurement.value = '118';
  assert.throws(() => recordFromCapture(draft, now), /presión/);
  draft.measurement.secondary = '76';
  draft.details.note = 'Ejemplo';
  draft.pinned = true;
  const record = recordFromCapture(draft, now);
  assert.equal(record.type, 'Parámetro corporal');
  assert.equal(record.pinned, true);
  const reading = parseBodyParameterRecord({ id: 'manual', ...record }, now);
  assert.equal(reading?.value, 118);
  assert.equal(reading?.secondary, 76);
  assert.equal(reading?.note, 'Ejemplo');
  assert.equal(reading?.time, '09:30');
});
