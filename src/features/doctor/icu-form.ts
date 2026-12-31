import { classifyNptCatalogItem } from '@/features/doctor/mixture-form';
import type { IcuPatient, NptCatalog, NptCatalogItem, NptMode } from '@/services/doctor/icu-api';

export const nptSteps = ['Paciente', 'Infusión', 'Macronutrientes', 'Electrolitos', 'Aditivos', 'Diluyentes', 'Revisar solicitud'] as const;
export type NptDraft = {
  mode: NptMode; clinical_service: string; bed: string; floor: string; registration: string; diagnosis: string; weight: string;
  route: string; infusion_set: string; infusion_hours: string; infusion_rate: string; overfill: string; total_volume: string;
  delivery_at: string; notes: string; components: Record<string, { quantity: string; unit: string }>;
};

export function initialNpt(patient: IcuPatient): NptDraft {
  return { mode: 'INF', clinical_service: '', bed: '', floor: '', registration: patient.platform_number ?? '', diagnosis: '', weight: '',
    route: 'Central', infusion_set: 'No', infusion_hours: '', infusion_rate: '', overfill: '', total_volume: '', delivery_at: '', notes: '', components: {} };
}

export function componentStage(item: NptCatalogItem) {
  const label = `${item.group} ${item.name}`.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  if (/(diluyente|agua inyectable)/.test(label) || /(?:cloruro de sodio|solucion salina).*0[.,]9\s*%/.test(label)) return 5;
  if (classifyNptCatalogItem({ product_code: item.key, presentation_code: '', category: item.group, generic_name: item.name }) === 'electrolytes') return 3;
  if (/(amino|lipid|glucos|dextros|carbo|macronutriente)/.test(label)) return 2;
  return 4;
}

export function captureUnit(item: NptCatalogItem, mode: NptMode, current?: string) {
  const units = item.capture_units[mode] ?? [];
  return current && units.includes(current) ? current : units[0] ?? '';
}

export function deliveryTimestamp(value: string) {
  const normalized = value.trim().replace(' ', 'T');
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(normalized) ? normalized : '';
}

export function nptProducts(draft: NptDraft, catalog: NptCatalog) {
  return catalog.items.flatMap(item => {
    const line = draft.components[item.key];
    const quantity = line?.quantity.trim().replace(',', '.');
    return quantity && /^\d+(?:\.\d{1,4})?$/.test(quantity) && Number(quantity) > 0 && item.capture_units[draft.mode]?.includes(line.unit)
      ? [{ key: item.key, quantity, unit: line.unit }] : [];
  });
}

export function nptPayload(draft: NptDraft, catalog: NptCatalog, patientId: number) {
  const { mode, clinical_service, bed, floor, registration, diagnosis, route, infusion_set, notes } = draft;
  const numeric = ['weight', 'infusion_hours', 'infusion_rate', 'overfill', 'total_volume'] as const;
  return { clinical_service, bed, floor, registration, diagnosis, route, infusion_set, notes,
    ...Object.fromEntries(numeric.map(key => [key, draft[key].trim().replace(',', '.') || null])),
    npt_mode: mode, patient_id: patientId, delivery_at: deliveryTimestamp(draft.delivery_at), catalog_version: catalog.version,
    products: nptProducts(draft, catalog) };
}

export type CapturePatient = { id: number | null; first_name: string; last_name: string; birth_date: string; sex: string };
/** What a partial draft keeps. Component units and the step are restored as captured. */
export type IcuCapture = { patient: CapturePatient; fields: Record<string, string>; components: NptDraft['components']; mode: NptMode; step: number };

export const emptyPatient: CapturePatient = { id: null, first_name: '', last_name: '', birth_date: '', sex: '' };
export const capturePatient = (patient: IcuPatient): CapturePatient =>
  ({ id: patient.id, first_name: patient.full_name, last_name: '', birth_date: displayDate(patient.birth_date), sex: patient.sex ?? '' });

export function displayDate(value: string | null) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
}

/** DD/MM/AAAA to AAAA-MM-DD; empty when the date does not exist. */
export function isoDate(value: string) {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim());
  if (!match) return '';
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return '';
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Why a new patient cannot be registered yet; the server applies the same rules. */
export function newPatientProblem(patient: CapturePatient, today = new Date()) {
  if (patient.id) return '';
  if (!patient.first_name.trim() || !patient.last_name.trim()) return 'Captura nombre y apellidos del paciente.';
  const iso = isoDate(patient.birth_date);
  if (!iso) return 'Elige la fecha de nacimiento.';
  const born = new Date(`${iso}T00:00:00`);
  const adult = new Date(today.getFullYear() - 18, today.getMonth(), today.getDate());
  if (born > today) return 'La fecha de nacimiento no puede ser futura.';
  if (born <= adult) return 'Aquí solo se registran menores de 18 años. Un adulto debe elegirse del catálogo del hospital.';
  return '';
}

export function patientFromCapture(capture: IcuCapture): CapturePatient {
  const saved = capture.patient;
  return { id: saved.id ?? null, first_name: saved.first_name ?? '', last_name: saved.last_name ?? '', birth_date: saved.birth_date ?? '', sex: saved.sex ?? '' };
}

export function toCapture(draft: NptDraft, patient: CapturePatient, step: number): IcuCapture {
  const { mode, components, ...fields } = draft;
  return { patient, fields, components, mode, step };
}

export function fromCapture(capture: IcuCapture): NptDraft {
  const blank = initialNpt({ id: 0, full_name: '', platform_number: null, birth_date: '', sex: null });
  const fields = Object.fromEntries(Object.entries(capture.fields ?? {}).map(([key, value]) => [key, value ?? '']));
  const components = Object.fromEntries(Object.entries(Array.isArray(capture.components) ? {} : capture.components ?? {})
    .map(([key, line]) => [key, { quantity: line.quantity ?? '', unit: line.unit ?? '' }]));
  return { ...blank, ...fields, mode: capture.mode, components };
}
