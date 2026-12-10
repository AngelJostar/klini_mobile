import type { HealthCategory, HealthReading } from './appleHealthReader';
import type { HealthSourceSelection, HealthSourceSelections } from '../domain/appleHealth';

export const appleHealthUnavailable = 'Apple Salud está disponible en un iPhone con una compilación de Klini que incluya HealthKit. No funciona en Android, web ni Expo Go.';
export async function connectAppleHealth(_categories: readonly HealthCategory[], _sources?: HealthSourceSelections): Promise<HealthReading[]> {
  throw new Error(appleHealthUnavailable);
}

export async function requestAppleHealthAccess(_categories: readonly HealthCategory[]): Promise<void> { throw new Error(appleHealthUnavailable); }
export async function queryAppleHealth(_categories: readonly HealthCategory[], _sources?: HealthSourceSelections): Promise<HealthReading[]> { throw new Error(appleHealthUnavailable); }
export async function listAppleHealthSources(_category: HealthCategory): Promise<HealthSourceSelection[]> { throw new Error(appleHealthUnavailable); }
export async function observeAppleHealth(_categories: readonly HealthCategory[], _changed: () => void): Promise<() => void> { return () => {}; }

export async function queryAppleHealthHistory(_id: HealthCategory, _from: string, _to: string, _excluded: readonly string[], _snapshot: Date, _source?: HealthSourceSelection): Promise<import('./appleHealthHistoryReader').HealthHistoryPage> { throw new Error(appleHealthUnavailable); }
