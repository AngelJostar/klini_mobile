import { clinicalRecordTypes, type ClinicalRecord } from './types';

type RecordType = ClinicalRecord['type'];

// Group previously stored studies without rewriting their original type.
export function clinicalTypeGroup(type: RecordType) {
  return type === 'Laboratorio' || type === 'Estudio de imagen' ? 'Estudio' : type;
}

export const clinicalTypeOptions = [...new Set(clinicalRecordTypes.map(clinicalTypeGroup))];

export function clinicalTypeLabel(type: RecordType): string {
  const group = clinicalTypeGroup(type);
  if (group === 'Estudio') return 'Laboratorio o estudio de imagen';
  if (group === 'Procedimiento') return 'Procedimiento médico';
  return group;
}
