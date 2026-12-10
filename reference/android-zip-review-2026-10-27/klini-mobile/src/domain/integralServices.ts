import type { AppState, Attachment } from './types';

export type IntegralServiceKind = 'parenteral' | 'oncology' | 'antibiotics';
/** Fictitious destinations and patients for a local demonstration, not a provider directory. */
export const INTEGRAL_SERVICE_HOSPITALS = [
  { id: 'demo-hospital-valle', name: 'Hospital del Valle', demo: true },
  { id: 'demo-hospital-parque', name: 'Hospital del Parque', demo: true },
  { id: 'demo-hospital-centro', name: 'Hospital del Centro', demo: true },
] as const;
export const INTEGRAL_SERVICE_PATIENTS = [
  { id: 'demo-patient-1042', name: 'Paciente de ejemplo', recordNumber: 'EXP-1042', demo: true },
  { id: 'demo-patient-1043', name: 'Paciente de ejemplo 2', recordNumber: 'EXP-1043', demo: true },
  { id: 'demo-patient-1044', name: 'Paciente de ejemplo 3', recordNumber: 'EXP-1044', demo: true },
] as const;
export const INTEGRAL_SERVICE_TYPES: readonly { kind: IntegralServiceKind; title: string; requestTitle: string; prescribedLabel: string }[] = [
  { kind: 'parenteral', title: 'Nutrición parenteral', requestTitle: 'Solicitud parenteral', prescribedLabel: 'Fórmula prescrita' },
  { kind: 'oncology', title: 'Quimioterapia', requestTitle: 'Solicitud oncológica', prescribedLabel: 'Esquema prescrito' },
  { kind: 'antibiotics', title: 'Antibióticos', requestTitle: 'Solicitud de antibióticos', prescribedLabel: 'Antibiótico prescrito' },
];

type RequestFields = {
  hospitalId: string;
  patientId: string;
  deliveryDate: string;
  deliveryTime: string;
  prescribedText: string;
  prescription: Attachment;
};
export type IntegralServiceRequestInput = RequestFields & (
  | { kind: 'parenteral'; bagCount: number }
  | { kind: 'oncology'; cycle: number; cycleDay: number }
  | { kind: 'antibiotics'; treatmentPeriod: string }
);
export type IntegralServiceRequest = IntegralServiceRequestInput & {
  id: string;
  folio: string;
  createdAt: string;
  hospitalName: string;
  patientName: string;
  recordNumber: string;
  status: 'local-demo';
};
export const MAX_INTEGRAL_SERVICE_REQUESTS = 200;
const professionalKind = 'Profesional de la salud';
const fields = ['hospitalId', 'patientId', 'deliveryDate', 'deliveryTime', 'prescribedText', 'prescription', 'kind'];
const metadata = ['id', 'folio', 'createdAt', 'hospitalName', 'patientName', 'recordNumber', 'status'];
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown, max: number): value is string => typeof value === 'string' && !!value.trim() && value.trim() === value && value.length <= max && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value);
const integer = (value: unknown) => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 999;

function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(year, month - 1, day, 12);
  return year >= 1900 && year <= 2200 && parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day;
}
const isTime = (value: unknown): value is string => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const timestamp = (date: string, time: string) => {
  const [year, month, day] = date.split('-').map(Number), [hour, minute] = time.split(':').map(Number);
  const parsed = new Date(year, month - 1, day, hour, minute);
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day && parsed.getHours() === hour && parsed.getMinutes() === minute ? parsed.getTime() : Number.NaN;
};
const validPrescription = (value: unknown): value is Attachment => object(value) && Object.keys(value).length === 3 && ['uri', 'name', 'mimeType'].every(key => Object.hasOwn(value, key)) &&
  text(value.uri, 3_000_000) && /^(file:|content:|data:|blob:)/i.test(value.uri) && text(value.name, 180) &&
  typeof value.mimeType === 'string' && /^(application\/pdf|text\/plain|image\/[a-z0-9.+-]+)$/i.test(value.mimeType);

function inputProblem(value: unknown): string | null {
  if (!object(value)) return 'Revisa los datos de la solicitud.';
  if (!INTEGRAL_SERVICE_HOSPITALS.some(item => item.id === value.hospitalId)) return 'Selecciona un hospital de destino.';
  if (!INTEGRAL_SERVICE_PATIENTS.some(item => item.id === value.patientId)) return 'Selecciona un paciente.';
  if (!INTEGRAL_SERVICE_TYPES.some(item => item.kind === value.kind)) return 'Selecciona el tipo de mezcla.';
  if (!isDate(value.deliveryDate) || !isTime(value.deliveryTime)) return 'Elige una fecha y una hora de entrega válidas.';
  if (!text(value.prescribedText, 4000)) return 'Escribe lo indicado en la prescripción (hasta 4,000 caracteres).';
  if (value.kind === 'parenteral' && !integer(value.bagCount)) return 'Indica un número de bolsas entre 1 y 999.';
  if (value.kind === 'oncology' && (!integer(value.cycle) || !integer(value.cycleDay))) return 'Indica el ciclo y el día del ciclo entre 1 y 999.';
  if (value.kind === 'antibiotics' && !text(value.treatmentPeriod, 120)) return 'Indica el periodo de tratamiento (hasta 120 caracteres).';
  if (!validPrescription(value.prescription)) return 'Adjunta la prescripción en PDF, imagen o texto.';
  const kindFields = value.kind === 'parenteral' ? ['bagCount'] : value.kind === 'oncology' ? ['cycle', 'cycleDay'] : ['treatmentPeriod'];
  const allowed = new Set([...fields, ...kindFields]);
  if (Object.keys(value).some(key => !allowed.has(key)) || [...allowed].some(key => !Object.hasOwn(value, key))) return 'Revisa los campos del tipo de mezcla seleccionado.';
  return null;
}

/** Form and commit both validate; no formula, dosage or treatment is generated here. */
export function assertIntegralServiceRequestInput(input: IntegralServiceRequestInput, now: number = Date.now()): void {
  const problem = inputProblem(input);
  if (problem) throw new Error(problem);
  const delivery = timestamp(input.deliveryDate, input.deliveryTime);
  if (!Number.isFinite(delivery)) throw new Error('Elige una fecha y una hora de entrega válidas.');
  if (!Number.isFinite(now) || delivery <= now) throw new Error('La entrega solicitada debe ser posterior a la fecha y hora actuales.');
}

function inputOf(request: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(request).filter(([key]) => !metadata.includes(key)));
}

export function isIntegralServiceRequest(value: unknown): value is IntegralServiceRequest {
  if (!object(value) || inputProblem(inputOf(value)) || metadata.some(key => !Object.hasOwn(value, key)) ||
    !text(value.id, 128) || !/^[a-zA-Z0-9_-]+$/.test(value.id) || !text(value.folio, 60) || !/^CM-[A-Z0-9-]+$/.test(value.folio) ||
    value.status !== 'local-demo' || typeof value.createdAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.createdAt)) return false;
  const created = new Date(value.createdAt);
  const delivery = timestamp(value.deliveryDate as string, value.deliveryTime as string);
  if (!Number.isFinite(created.getTime()) || created.toISOString() !== value.createdAt || !Number.isFinite(delivery) || delivery <= created.getTime()) return false;
  const hospital = INTEGRAL_SERVICE_HOSPITALS.find(item => item.id === value.hospitalId), patient = INTEGRAL_SERVICE_PATIENTS.find(item => item.id === value.patientId);
  return value.hospitalName === hospital?.name && value.patientName === patient?.name && value.recordNumber === patient?.recordNumber;
}

export function isIntegralServiceRequests(value: unknown): value is IntegralServiceRequest[] {
  return Array.isArray(value) && value.length <= MAX_INTEGRAL_SERVICE_REQUESTS && value.every(isIntegralServiceRequest) &&
    new Set(value.map(item => item.id)).size === value.length && new Set(value.map(item => item.folio)).size === value.length;
}

export function createIntegralServiceRequest(input: IntegralServiceRequestInput, id: string, now: number = Date.now()): IntegralServiceRequest {
  assertIntegralServiceRequestInput(input, now);
  const hospital = INTEGRAL_SERVICE_HOSPITALS.find(item => item.id === input.hospitalId)!, patient = INTEGRAL_SERVICE_PATIENTS.find(item => item.id === input.patientId)!;
  const request: IntegralServiceRequest = { ...input, prescription: { ...input.prescription }, id,
    folio: `CM-${id.replace(/[^a-z0-9]/gi, '').slice(-10).toUpperCase()}`, createdAt: new Date(now).toISOString(), status: 'local-demo',
    hospitalName: hospital.name, patientName: patient.name, recordNumber: patient.recordNumber };
  if (!isIntegralServiceRequest(request)) throw new Error('No se pudo identificar la solicitud. Intenta nuevamente.');
  return request;
}

export function getProfileIntegralServiceRequests(state: AppState, profileId: string): IntegralServiceRequest[] | undefined {
  return state.profile.id === profileId ? state.integralServiceRequests : state.family?.profiles[profileId]?.integralServiceRequests;
}

function setProfileRequests(state: AppState, profileId: string, requests: IntegralServiceRequest[] | undefined): AppState {
  const scope = state.family?.profiles[profileId];
  if (!scope || scope.kind !== professionalKind || !scope.professional) throw new Error('Selecciona un perfil profesional para registrar la solicitud.');
  if (requests !== undefined && !isIntegralServiceRequests(requests)) throw new Error('Las solicitudes de mezclas no tienen un formato válido o se alcanzó el límite de 200.');
  const next = state.profile.id === profileId ? { ...state, integralServiceRequests: requests } : { ...state };
  next.family = { ...state.family!, profiles: { ...state.family!.profiles, [profileId]: { ...scope, integralServiceRequests: requests } } };
  return next;
}

export type IntegralServiceRequestAction = { type: 'ADD_INTEGRAL_SERVICE_REQUEST'; profileId: string; request: IntegralServiceRequest };
export function applyIntegralServiceRequestAction(state: AppState, action: IntegralServiceRequestAction): AppState {
  if (!isIntegralServiceRequest(action.request)) throw new Error('Revisa los datos de la solicitud de mezcla.');
  const previous = getProfileIntegralServiceRequests(state, action.profileId) ?? [];
  const existing = previous.find(item => item.id === action.request.id);
  if (existing) {
    if (JSON.stringify(existing) !== JSON.stringify(action.request)) throw new Error('El identificador de solicitud ya está en uso.');
    return state;
  }
  return setProfileRequests(state, action.profileId, [...previous, action.request]);
}

/** Serializes only this feature; all snapshots still pass through the central FIFO. */
export function createIntegralServiceRequestWriter(options: {
  current: () => AppState;
  generation: () => number;
  publish: (state: AppState) => void;
  persist: (state: AppState) => Promise<void>;
  reduce: (state: AppState, action: IntegralServiceRequestAction) => AppState;
}) {
  let tail: Promise<void> = Promise.resolve();
  return (profileId: string, source: IntegralServiceRequest): Promise<IntegralServiceRequest> => {
    const generation = options.generation();
    const request = { ...source, prescription: { ...source.prescription } };
    const cancelled = () => generation !== options.generation();
    const operation = tail.then(async () => {
      if (cancelled()) throw new Error('La solicitud se canceló al restablecer la demostración.');
      const current = options.current();
      const previous = getProfileIntegralServiceRequests(current, profileId);
      const next = options.reduce(current, { type: 'ADD_INTEGRAL_SERVICE_REQUEST', profileId, request });
      if (next === current) return request;
      options.publish(next);
      try {
        await options.persist(next);
        if (cancelled()) throw new Error('La solicitud se canceló al restablecer la demostración.');
      } catch (cause) {
        if (!cancelled()) {
          const latest = options.current(), entries = getProfileIntegralServiceRequests(latest, profileId);
          if (entries?.some(item => item.id === request.id)) {
            const remaining = entries.filter(item => item.id !== request.id);
            const rollback = setProfileRequests(latest, profileId, !remaining.length && previous === undefined ? undefined : remaining);
            options.publish(rollback);
            await options.persist(rollback).catch(() => undefined);
          }
        }
        throw cause;
      }
      return request;
    });
    tail = operation.then(() => undefined, () => undefined);
    return operation;
  };
}
