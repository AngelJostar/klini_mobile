import type { DoctorRequest } from '@/services/doctor/doctor-api';

/** Screen that opens a request from the doctor's general list, or null when it has no detail. */
export function requestRoute(item: Pick<DoctorRequest, 'id' | 'type' | 'source' | 'hospital_id'>): string | null {
  if (item.source === 'pediatric_icu' && item.hospital_id) return `/doctor/uci/${item.hospital_id}?service=${item.type}&order=${item.id}`;
  // Historical and oncology mixtures keep their original detail.
  return ['npt', 'chemo'].includes(item.type) ? `/doctor/mixtures/${item.id}` : null;
}
