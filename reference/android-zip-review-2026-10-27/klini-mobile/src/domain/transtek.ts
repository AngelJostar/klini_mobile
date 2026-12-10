import type { TranstekDevice, TranstekPairResult } from '../../modules/klini-transtek';
import { toISO } from './dates';
import { isLinkedHealthDeviceId } from './linkedHealthDevices';

export interface TranstekWeightReading {
  id: string; deviceId: string; deviceName: string; weightKg: number; userNumber: number;
  measuredAt?: string; date?: string; time?: string; receivedAt: string;
}
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const own = (value: Record<string, unknown>, key: string) => Object.hasOwn(value, key) ? value[key] : undefined;
const validId = isLinkedHealthDeviceId;
const validSlot = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 255;
function name(value: unknown) { return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80) || 'Báscula Transtek' : 'Báscula Transtek'; }

export function parseTranstekDevice(value: unknown, ownerId: string): TranstekDevice | null {
  if (!object(value) || own(value, 'ownerId') !== ownerId || !validId(own(value, 'id'))) return null;
  const rssi = own(value, 'rssi');
  if (rssi !== null && (typeof rssi !== 'number' || !Number.isFinite(rssi))) return null;
  return { id: value.id as string, name: name(own(value, 'name')), rssi: rssi === null ? null : Math.max(-127, Math.min(20, rssi as number)) };
}

export function parseTranstekPairResult(value: unknown, requestedId: string): TranstekPairResult | null {
  if (!validId(requestedId) || !object(value) || own(value, 'id') !== requestedId || !validSlot(own(value, 'userNumber'))) return null;
  return { id: requestedId, name: name(own(value, 'name')), userNumber: value.userNumber as number };
}

/** The vendor SDK has already converted the weight to kg; its display unit is not a conversion instruction. */
export function parseTranstekWeight(value: unknown, approved: { ownerId: string; deviceId: string; userNumber: number }): { previewKg?: number; reading?: TranstekWeightReading } {
  if (!object(value) || own(value, 'ownerId') !== approved.ownerId || own(value, 'deviceId') !== approved.deviceId || own(value, 'userNumber') !== approved.userNumber) return {};
  const kg = own(value, 'weightKg'), stable = own(value, 'stable'), receivedAt = own(value, 'receivedAt');
  if (typeof kg !== 'number' || !Number.isFinite(kg) || kg < 0 || kg > 1000 || typeof stable !== 'boolean' || typeof receivedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(receivedAt) || !Number.isFinite(Date.parse(receivedAt))) return {};
  if (!stable) return { previewKg: kg };
  if (kg === 0) return {};
  const utc = own(value, 'measurementUtc');
  // Actual SDK/demo timestamps are Unix seconds. Zero/uninitialized dates stay
  // unknown; receipt time must never become the measurement's date.
  const measurement = typeof utc === 'number' && Number.isInteger(utc) && utc >= 946684800 && utc < 4102444800 ? new Date(utc * 1000) : undefined;
  const stamp = measurement?.toISOString();
  const time = measurement?.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
  const reading: TranstekWeightReading = {
    id: JSON.stringify([approved.deviceId, approved.userNumber, stamp ?? 'unknown', stamp ? null : kg]),
    deviceId: approved.deviceId, deviceName: name(own(value, 'deviceName')), weightKg: kg, userNumber: approved.userNumber, receivedAt,
    ...(measurement && { measuredAt: stamp, date: toISO(measurement), time }),
  };
  return { reading };
}

export function mergeTranstekHistory(current: readonly TranstekWeightReading[], incoming: readonly TranstekWeightReading[]): TranstekWeightReading[] {
  const records = new Map<string, TranstekWeightReading>();
  for (const reading of [...current, ...incoming]) {
    if (!reading.measuredAt) continue;
    const previous = records.get(reading.id);
    if (!previous || reading.receivedAt >= previous.receivedAt) records.set(reading.id, reading);
  }
  return [...records.values()].sort((a, b) => b.measuredAt!.localeCompare(a.measuredAt!)).slice(0, 1000);
}

export function newestTranstekWeight(current: TranstekWeightReading | undefined, incoming: TranstekWeightReading): TranstekWeightReading {
  if (!current || current.deviceId !== incoming.deviceId || current.userNumber !== incoming.userNumber) return incoming;
  const before = current.measuredAt ?? '', next = incoming.measuredAt ?? '';
  return next > before || next === before && incoming.receivedAt >= current.receivedAt ? incoming : current;
}
