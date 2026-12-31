import type { IcuCapture } from '@/features/doctor/icu-form';
import { apiRequest } from '@/services/api/client';

export type IcuService = 'npt' | 'nitric' | 'biomed' | 'lab';
export type NptMode = 'INF' | 'ADULT';
export type IcuHospital = { id: number; name: string; institution: string | null; npt_linked: boolean; can_read: boolean; can_request: boolean };
export type IcuPatient = { id: number; full_name: string; platform_number: string | null; birth_date: string; sex: string | null };
export type NptCatalogItem = { key: string; name: string; group: string; capture_units: Record<NptMode, string[]> };
export type NptCatalog = { hospital: { id: number; name: string }; doctor: { name: string; professional_license: string | null }; version: string; modes: Record<NptMode, string>; items: NptCatalogItem[] };

export type IcuRequest = {
  id: number; folio: string; service: IcuService; status_label: string; hospital: { id: number; name: string };
  patient: string | null; requested_at: string | null; delivery_at: string | null; reason?: string | null;
  integration: { status_label: string; request_id: string | null; remote_status: string | null } | null;
  events?: { status: string; occurred_at: string | null }[];
};
export type IcuReview = { status: string; completed: boolean; receipt: string | null; findings: { message: string | null; suggestion: string | null }[] };
export type IcuSubmitResult = { request: IcuRequest; review?: never } | { request?: never; review: IcuReview };
export type IcuSubmission = { patient_id: number; delivery_at: string; [field: string]: unknown };

const path = (unit: number, service: IcuService) => `doctor/uci/hospitals/${unit}/${service}`;
export const getIcuHospitals = () => apiRequest<{ hospitals: IcuHospital[]; services: Record<IcuService, string> }>('doctor/uci/hospitals');
export const getIcuPatients = (unit: number, service: IcuService, q: string, page: number) =>
  apiRequest<{ patients: IcuPatient[]; next_page: number | null }>(`${path(unit, service)}/patients?q=${encodeURIComponent(q)}&page=${page}`);
export const getIcuCatalog = (unit: number) => apiRequest<NptCatalog>(`${path(unit, 'npt')}/catalog`);
export const getIcuRequests = (unit: number, service: IcuService, page: number) =>
  apiRequest<{ requests: IcuRequest[]; next_page: number | null }>(`${path(unit, service)}/requests?page=${page}`);
export const getIcuRequest = (unit: number, service: IcuService, id: number) =>
  apiRequest<{ request: IcuRequest }>(`${path(unit, service)}/requests/${id}`);
export const submitIcuRequest = (unit: number, service: IcuService, body: IcuSubmission, key: string) =>
  apiRequest<IcuSubmitResult>(`${path(unit, service)}/requests`, {
    method: 'POST', body: JSON.stringify(body), headers: { 'Idempotency-Key': key },
  }, 50_000);

export type IcuDraft = { id: number; capture: IcuCapture; updated_at: string | null };
export const createIcuPatient = (unit: number, service: IcuService, body: { first_name: string; last_name: string; birth_date: string; sex: string | null; registration: string | null }) =>
  apiRequest<{ patient: IcuPatient }>(`${path(unit, service)}/patients`, { method: 'POST', body: JSON.stringify(body) });
export const getIcuDrafts = (unit: number) => apiRequest<{ drafts: IcuDraft[] }>(`${path(unit, 'npt')}/drafts`);
export const saveIcuDraft = (unit: number, capture: IcuCapture, id?: number) =>
  apiRequest<{ draft: IcuDraft }>(`${path(unit, 'npt')}/drafts${id ? `/${id}` : ''}`, { method: id ? 'PUT' : 'POST', body: JSON.stringify({ capture }) });
export const deleteIcuDraft = (unit: number, id: number) =>
  apiRequest<{ deleted: boolean }>(`${path(unit, 'npt')}/drafts/${id}`, { method: 'DELETE' });
