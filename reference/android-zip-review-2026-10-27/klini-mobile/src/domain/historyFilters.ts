import type { ClinicalRecord } from './types';
import { clinicalTypeGroup } from './clinicalRecordTypes';
import { parseBodyParameterRecord } from './bodyParameters';
import { addDays, todayISO } from './dates';

export type HistoryDatePreset = 'any' | 'today' | 'last7' | 'last30' | 'year' | 'custom';

export type HistoryFilters = {
  from: string;
  to: string;
  specialty: string;
  institution: string;
  recordType?: ClinicalRecord['type'] | '';
  /** An explicit empty selection means all types and overrides the legacy single type. */
  recordTypes?: ClinicalRecord['type'][];
  /** Absent in legacy filters, where from/to continue to define the interval. */
  datePreset?: HistoryDatePreset;
  condition?: string;
  order?: 'recent' | 'oldest';
};
export const emptyHistoryFilters: HistoryFilters = {
  from: '', to: '', specialty: '', institution: '', recordType: '', condition: '', order: 'recent',
};
const conditionKey = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');

export function effectiveSelectedRecordTypes(filters: HistoryFilters): ClinicalRecord['type'][] {
  const selected = filters.recordTypes ?? (filters.recordType ? [filters.recordType] : []);
  return [...new Set(selected.map(clinicalTypeGroup))];
}

/** Inclusive device-local calendar dates. anchorISO is a YYYY-MM-DD calendar date, never a UTC instant. */
export function resolveHistoryDateRange(
  filters: HistoryFilters,
  anchorISO = todayISO(),
): { from: string; to: string } {
  switch (filters.datePreset) {
    case 'any': return { from: '', to: '' };
    case 'today': return { from: anchorISO, to: anchorISO };
    case 'last7': return { from: addDays(anchorISO, -6), to: anchorISO };
    case 'last30': return { from: addDays(anchorISO, -29), to: anchorISO };
    case 'year': return { from: `${anchorISO.slice(0, 4)}-01-01`, to: anchorISO };
    case 'custom':
    default: return { from: filters.from, to: filters.to };
  }
}

export function historyDatePresetLabel(preset: HistoryDatePreset = 'any'): string {
  switch (preset) {
    case 'today': return 'Hoy';
    case 'last7': return 'Últimos 7 días';
    case 'last30': return 'Últimos 30 días';
    case 'year': return 'Este año';
    case 'custom': return 'Elegir intervalo';
    default: return 'Cualquier fecha';
  }
}

type RecordAssociations = Pick<ClinicalRecord, 'condition' | 'conditions'>;

/** Only manual labels, keeping the first spelling of each association. */
function conditionLabels(records: readonly RecordAssociations[]): Map<string, string> {
  const options = new Map<string, string>();
  for (const record of records) {
    for (const value of [record.condition, ...(record.conditions ?? [])]) {
      const label = value?.trim().replace(/\s+/g, ' ');
      if (!label) continue;
      const key = conditionKey(label);
      if (!options.has(key)) options.set(key, label);
    }
  }
  return options;
}

export function recordConditions(record: RecordAssociations): string[] {
  return [...conditionLabels([record]).values()];
}

export function historyConditionOptions(records: readonly ClinicalRecord[]): string[] {
  return [...conditionLabels(records).values()].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
}

export function hasHistoryFilters(filters: HistoryFilters): boolean {
  const { from, to } = resolveHistoryDateRange(filters);
  return !!(from || to || filters.specialty || filters.institution || effectiveSelectedRecordTypes(filters).length ||
    filters.condition?.trim() || filters.order === 'oldest');
}

export function sortHistoryRecords(records: readonly ClinicalRecord[], order: HistoryFilters['order'] = 'recent'): ClinicalRecord[] {
  const direction = order === 'oldest' ? 1 : -1;
  return [...records].sort((a, b) => {
    const date = `${a.date}T${a.time || '00:00'}`.localeCompare(`${b.date}T${b.time || '00:00'}`);
    return date ? direction * date : a.id.localeCompare(b.id);
  });
}
export function filterDateToISO(value: string): string | null {
  if (!value) return '';
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!match) return null;
  const [, day, month, year] = match;
  const date = new Date(+year, +month - 1, +day, 12);
  return +year >= 1900 && date.getFullYear() === +year && date.getMonth() === +month - 1 && date.getDate() === +day ? `${year}-${month}-${day}` : null;
}
export function matchesHistoryFilters(record: ClinicalRecord, filters: HistoryFilters, anchorISO?: string): boolean {
  const { from, to } = resolveHistoryDateRange(filters, anchorISO);
  const types = effectiveSelectedRecordTypes(filters);
  return (!from || record.date >= from) && (!to || record.date <= to) &&
    (!filters.specialty || record.specialty === filters.specialty) && (!filters.institution || record.institution === filters.institution) &&
    (!types.length || types.includes(clinicalTypeGroup(record.type)) ||
      (record.type === 'Nota' && types.includes('Parámetro corporal') && parseBodyParameterRecord(record) !== null)) &&
    (!filters.condition?.trim() || conditionLabels([record]).has(conditionKey(filters.condition)));
}
