import { parseDate, todayISO, toISO } from './dates';
import { nptCatalog, nptTypes, type NptGroup } from './nptDemoCatalog';

export const nptSteps = ['Paciente', 'Infusión', 'Macronutrientes', 'Electrolitos', 'Aditivos', 'Diluyentes'] as const;
export type NptStep = 1 | 2 | 3 | 4 | 5 | 6;
export const groupByStep = { 3: 'macros', 4: 'electrolytes', 5: 'additives', 6: 'diluents' } as const;
export const patientFields = [
  ['firstName', 'Nombre'], ['lastName', 'Apellidos'], ['birth', 'Fecha de nacimiento'], ['sex', 'Sexo'],
  ['service', 'Servicio'], ['bed', 'Cama'], ['floor', 'Piso'], ['record', 'Registro'],
  ['diagnosis', 'Diagnóstico'], ['weight', 'Peso'],
] as const;
export const infusionFields = [
  ['route', 'Vía de administración'], ['type', 'Tipo de NPT'],
  ['duration', 'Tiempo de infusión'], ['rate', 'Velocidad de infusión'],
  ['extra', 'Sobrellenado'], ['volume', 'Volumen total'],
] as const;
export type NptField = (typeof patientFields | typeof infusionFields)[number][0];
export const units: Partial<Record<NptField, string>> = { weight: 'kg', duration: 'h', rate: 'mL/h', extra: 'mL', volume: 'mL' };
export const requiredFields = new Set<NptField>(['firstName', 'lastName', 'birth', 'service', 'weight', 'type']);
export const nptChoices = {
  sex: ['Femenino', 'Masculino', 'Sin especificar'],
  route: ['Central', 'Periférica'],
  type: nptTypes,
};
export type NptDraft = {
  fields: Record<NptField, string>;
  amounts: Record<string, string>;
  infusionSet: boolean;
};
export type NptEntry = {
  id: string;
  hospitalId: string;
  draft: NptDraft;
  status: 'draft' | 'demo-sent';
  savedAt: number;
};

export function newNptDemo(): NptDraft {
  return {
    fields: {
      firstName: 'Ana', lastName: 'Torres', birth: '1986-08-14', sex: 'Femenino',
      service: 'Medicina interna', bed: '302-A', floor: '3', record: 'SG-0248', diagnosis: '', weight: '',
      route: 'Central', type: '', duration: '', rate: '', extra: '', volume: '',
    },
    amounts: {},
    infusionSet: false,
  };
}

export const patientName = ({ fields }: NptDraft) => [fields.firstName.trim(), fields.lastName.trim()].filter(Boolean).join(' ') || 'Sin nombre';
export const displayBirthDate = (value: string) => value.split('-').reverse().join('/');

function enteredIngredients(group: NptGroup, draft: NptDraft) {
  return nptCatalog[group].filter(item => draft.amounts[item.id]?.trim());
}

export function nptReviewLines(draft: NptDraft, step: NptStep): [string, string][] {
  if (step === 1 || step === 2) {
    const rows: [string, string][] = [];
    for (const [field, label] of step === 1 ? patientFields : infusionFields) {
      const raw = draft.fields[field].trim();
      if (!raw) continue;
      const value = field === 'birth' ? displayBirthDate(raw) : raw;
      rows.push([label, units[field] ? value + ' ' + units[field] : value]);
    }
    return rows;
  }
  const rows: [string, string][] = enteredIngredients(groupByStep[step], draft).map(item => [
    [item.name, item.detail].filter(Boolean).join(' · '), draft.amounts[item.id].trim() + ' ' + item.unit,
  ]);
  if (step === 5) rows.push(['Set de infusión', draft.infusionSet ? 'Sí' : 'No']);
  return rows;
}

// Only validate input syntax. This demo never recommends or calculates a dose.
const decimal = /^(?:\d+|\d*[.,]\d+)$/;
export function nptProblem(draft: NptDraft, step: NptStep) {
  if (step === 1 || step === 2) {
    for (const [field, label] of step === 1 ? patientFields : infusionFields) {
      const value = draft.fields[field].trim();
      if (!value && requiredFields.has(field)) return { field, message: 'Completa el campo «' + label + '».' };
      if (field === 'birth' && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || toISO(parseDate(value)) !== value)) {
        return { field, message: 'Revisa la fecha de nacimiento.' };
      }
      if (field === 'birth' && value > todayISO()) return { field, message: 'La fecha de nacimiento no puede ser futura.' };
      if (units[field] && value && (!decimal.test(value) || (field === 'weight' && Number(value.replace(',', '.')) <= 0))) {
        return { field, message: 'Revisa el valor de «' + label + '».' };
      }
    }
  } else {
    const item = enteredIngredients(groupByStep[step], draft).find(option => !decimal.test(draft.amounts[option.id].trim()));
    if (item) return { field: item.id, message: 'Revisa la cantidad de ' + [item.name, item.detail].filter(Boolean).join(' ') + '.' };
  }
  return null;
}

export function saveNptEntry(entries: readonly NptEntry[], entry: NptEntry) {
  return [entry, ...entries.filter(item => item.id !== entry.id || item.hospitalId !== entry.hospitalId)];
}
