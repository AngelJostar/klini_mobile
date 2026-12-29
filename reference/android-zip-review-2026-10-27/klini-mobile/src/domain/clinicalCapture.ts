import { bodyParameterFromDraft, bodyParameterRecord, newBodyParameterDraft, type BodyParameterDraft } from './bodyParameters';
import { parseDate, toISO } from './dates';
import { recordConditions } from './historyFilters';
import type { Attachment, ClinicalRecord } from './types';

export type CaptureDetails = { doctorName: string; note: string; dose: string; frequency: string };
export type ClinicalCapture = {
  type: ClinicalRecord['type'];
  title: string;
  conditions: string[];
  specialty: string;
  institution: string;
  pinned: boolean;
  attachment?: Attachment;
  measurement: BodyParameterDraft;
  details: CaptureDetails;
};

export function newClinicalCapture(now = new Date()): ClinicalCapture {
  return {
    title: '', type: 'Consulta', conditions: [], specialty: '', institution: '', pinned: false,
    measurement: newBodyParameterDraft(now),
    details: { doctorName: '', note: '', dose: '', frequency: '' },
  };
}

export function recordFromCapture(draft: ClinicalCapture, now = new Date()): Omit<ClinicalRecord, 'id'> {
  const { type, attachment, measurement, details, pinned } = draft;
  const date = measurement.date;
  const title = draft.title.trim();
  if (type !== 'Parámetro corporal' && !title) throw new Error('Escribe el nombre del registro.');
  if (type === 'Documento' && !attachment) throw new Error('Adjunta una foto o un PDF para guardar el documento.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < '1900-01-01' || toISO(parseDate(date)) !== date || date > toISO(now))
    throw new Error('Selecciona una fecha válida, igual o anterior a hoy.');
  const conditions = recordConditions(draft);
  const common = {
    pinned,
    ...(conditions.length && { condition: conditions[0], conditions }),
    ...(draft.specialty && { specialty: draft.specialty }),
    ...(draft.institution && { institution: draft.institution }),
    ...(attachment && { attachment }),
  };
  const doctorName = details.doctorName.trim();
  if (type === 'Parámetro corporal') {
    const input = bodyParameterFromDraft({ ...measurement, note: details.note }, false, now);
    return { ...bodyParameterRecord(input, now), ...common, type, ...(doctorName && { doctorName }) };
  }
  const description = [
    type === 'Medicamento' && details.dose.trim() && 'Dosis: ' + details.dose.trim(),
    type === 'Medicamento' && details.frequency.trim() && 'Frecuencia: ' + details.frequency.trim(),
    details.note.trim(),
  ].filter(Boolean).join('\n');
  return { type, title, date, doctorName, description, ...common };
}
