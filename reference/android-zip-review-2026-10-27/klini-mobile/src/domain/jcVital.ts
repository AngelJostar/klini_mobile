import type { JcVitalDevice, JcVitalPacket, JcVitalPacketKind } from '../../modules/klini-jc-vital';

export type JcVitalReadingKind = Exclude<JcVitalPacketKind, 'battery'>;
export interface JcVitalReading {
  kind: JcVitalReadingKind;
  value: number;
  unit: 'lpm' | 'pasos' | 'min' | '%' | '°C';
  deviceId: string;
  deviceName: string;
  receivedAt: string;
  date?: string;
  time?: string;
  /** Device-local timestamp, including seconds, used only to order its records. */
  measuredAt?: string;
  stage?: string;
}
export type JcVitalReadings = Partial<Record<JcVitalReadingKind, JcVitalReading>>;
export interface JcVitalParsedPacket { readings: JcVitalReading[]; battery?: number }
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const get = (value: Record<string, unknown>, key: string) => Object.hasOwn(value, key) ? value[key] : undefined;
function number(value: unknown): number | undefined {
  if (typeof value === 'string' && !/^\d{1,10}(?:\.\d{1,3})?$/.test(value.trim())) return;
  if (typeof value !== 'number' && typeof value !== 'string') return;
  const result = Number(value);
  return Number.isFinite(result) ? result : undefined;
}
export function parseJcVitalDevice(value: unknown): JcVitalDevice | null {
  if (!object(value) || typeof value.id !== 'string' || !/^[a-zA-Z0-9:-]{1,128}$/.test(value.id) || typeof value.name !== 'string' || !(value.rssi === null || typeof value.rssi === 'number' && Number.isFinite(value.rssi))) return null;
  const name = value.name.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 80);
  return { id: value.id, name: name || 'Brazalete Bluetooth', rssi: value.rssi === null ? null : Math.max(-127, Math.min(20, value.rssi)) };
}

/** Vendor dates are device-local, without an offset. Never substitute receipt time. */
function deviceDate(value: unknown): { date?: string; time?: string; measuredAt?: string; instant?: Date } {
  if (typeof value !== 'string') return {};
  const match = /^(20\d{2})[.-](\d{2})[.-](\d{2})(?: (\d{2}):(\d{2}):(\d{2}))?$/.exec(value);
  if (!match) return {};
  const [, year, month, day, hour, minute, second] = match;
  const date = new Date(+year, +month - 1, +day, +(hour ?? 12), +(minute ?? 0), +(second ?? 0));
  if (date.getFullYear() !== +year || date.getMonth() !== +month - 1 || date.getDate() !== +day || (hour !== undefined && (date.getHours() !== +hour || date.getMinutes() !== +minute || date.getSeconds() !== +second))) return {};
  return { date: `${year}-${month}-${day}`, measuredAt: `${year}-${month}-${day}${hour !== undefined ? ` ${hour}:${minute}:${second}` : ''}`, ...(hour !== undefined && { time: `${hour}:${minute}`, instant: date }) };
}
const pad = (value: number) => String(value).padStart(2, '0');
function localDate(date: Date) { return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`; }
const arrayKeys: Record<JcVitalPacketKind, readonly string[]> = {
  battery: [], 'heart-rate': ['arraySingleHR'], steps: ['arrayTotalActivityData'],
  sleep: ['arrayDetailSleepData'], oxygen: ['arrayAutomaticSpo2Data'], temperature: ['arrayemperatureData', 'arrayTemperatureData'],
};
function records(payload: unknown, kind: JcVitalPacketKind): Record<string, unknown>[] {
  const array = Array.isArray(payload) ? payload : object(payload) ? arrayKeys[kind].map(key => get(payload, key)).find(Array.isArray) ?? [payload] : [];
  return array.slice(0, 256).filter(object);
}

/** Only the documented read-only fields are interpreted. No inferred glucose/BP/weight. */
export function parseJcVitalPacket(input: unknown, device: JcVitalDevice): JcVitalParsedPacket {
  const result: JcVitalParsedPacket = { readings: [] };
  if (!object(input) || input.deviceId !== device.id || typeof input.receivedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(input.receivedAt) || !Number.isFinite(Date.parse(input.receivedAt)) || typeof input.kind !== 'string' || !Object.hasOwn(arrayKeys, input.kind)) return result;
  const packet = input as unknown as JcVitalPacket;
  for (const item of records(packet.payload, packet.kind)) {
    if (packet.kind === 'battery') {
      const battery = number(get(item, 'batteryLevel'));
      if (battery !== undefined && Number.isInteger(battery) && battery >= 0 && battery <= 100) result.battery = battery;
      continue;
    }
    const stamp = deviceDate(get(item, 'date') ?? get(item, 'startTime_SleepData'));
    let value: number | undefined, unit: JcVitalReading['unit'], stage: string | undefined;
    switch (packet.kind) {
      case 'heart-rate':
        value = number(get(item, 'onceHeartValue') ?? get(item, 'singleHR')); unit = 'lpm';
        if (value === undefined || !Number.isInteger(value) || value < 1 || value > 350) continue;
        break;
      case 'steps':
        value = number(get(item, 'step')); unit = 'pasos';
        if (value === undefined || !Number.isInteger(value) || value < 0 || value > 10_000_000) continue;
        break;
      case 'oxygen':
        value = number(get(item, 'Blood_oxygen') ?? get(item, 'automaticSpo2Data')); unit = '%';
        if (value === undefined || !Number.isInteger(value) || value <= 0 || value > 100) continue;
        break;
      case 'temperature':
        value = number(get(item, 'temperature')); unit = '°C';
        // The supplied parser emits degrees; do not guess a scaling factor.
        if (value === undefined || value < 20 || value > 50) continue;
        break;
      case 'sleep': {
        const length = number(get(item, 'sleepUnitLength'));
        const raw = get(item, 'arraySleepQuality');
        const quality = Array.isArray(raw) ? raw : typeof raw === 'string' && raw.length <= 8192 ? raw.trim().split(/\s+/) : [];
        if ((length !== 1 && length !== 5) || !quality.length || quality.length > 1440 || !stamp.instant) continue;
        const last = number(quality[quality.length - 1]);
        if (last === undefined || !Number.isInteger(last) || last < 0 || last > 255) continue;
        const iosFormat = get(item, 'startTime_SleepData') !== undefined;
        const code = length === 5 && !iosFormat ? last / 5 : last;
        stage = length === 5 && !iosFormat ? code >= 0 && code <= 2 ? 'Sueño profundo' : code > 2 && code <= 8 ? 'Sueño ligero' : code > 8 && code <= 20 ? 'REM' : 'Despierto'
          : code === 1 ? 'Sueño profundo' : code === 2 ? 'Sueño ligero' : code === 3 ? 'REM' : 'Despierto';
        const lastStart = new Date(stamp.instant.getTime() + (quality.length - 1) * length * 60_000);
        stamp.date = localDate(lastStart); stamp.time = `${pad(lastStart.getHours())}:${pad(lastStart.getMinutes())}`;
        stamp.measuredAt = `${stamp.date} ${stamp.time}:${pad(lastStart.getSeconds())}`;
        value = length; unit = 'min';
        break;
      }
    }
    result.readings.push({ kind: packet.kind, value, unit, deviceId: device.id, deviceName: device.name, receivedAt: packet.receivedAt, ...(stamp.date && { date: stamp.date }), ...(stamp.time && { time: stamp.time }), ...(stamp.measuredAt && { measuredAt: stamp.measuredAt }), ...(stage && { stage }) });
  }
  return result;
}

/** Select the newest received record per kind, never add daily totals or sleep segments. */
export function mergeJcVitalReadings(current: JcVitalReadings, readings: readonly JcVitalReading[]): JcVitalReadings {
  const next = { ...current };
  for (const reading of readings) {
    const previous = next[reading.kind];
    const date = (item: JcVitalReading) => item.measuredAt ?? `${item.date ?? ''} ${item.time ?? ''}`;
    if (!previous || previous.deviceId !== reading.deviceId || date(reading) > date(previous) || (date(reading) === date(previous) && reading.receivedAt >= previous.receivedAt)) next[reading.kind] = reading;
  }
  return next;
}

/** Temporary history uses device measurement identity, never query/receipt time. */
export function mergeJcVitalHistory(current: readonly JcVitalReading[], readings: readonly JcVitalReading[]): JcVitalReading[] {
  const records = new Map<string, JcVitalReading>();
  for (const reading of [...current, ...readings]) {
    if (!reading.date) continue;
    const stamp = reading.kind === 'steps' ? reading.date : reading.measuredAt ?? `${reading.date} ${reading.time ?? ''}`;
    const key = JSON.stringify([reading.deviceId, reading.kind, stamp]);
    const previous = records.get(key);
    if (!previous || reading.receivedAt >= previous.receivedAt) records.set(key, reading);
  }
  return [...records.values()].sort((a, b) => (b.measuredAt ?? `${b.date} ${b.time ?? ''}`).localeCompare(a.measuredAt ?? `${a.date} ${a.time ?? ''}`)).slice(0, 1000);
}
