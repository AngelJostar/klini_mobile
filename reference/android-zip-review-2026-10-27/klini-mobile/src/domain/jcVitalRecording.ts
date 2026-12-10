import type { JcVitalRecordingInterval, JcVitalRecordingSettings } from '../../modules/klini-jc-vital';

const metrics = ['heartRate', 'oxygen', 'temperature'] as const;
const time = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Configuration metadata only. Missing/invalid metrics can never confirm a write. */
export function parseJcVitalRecordingSettings(value: unknown): JcVitalRecordingSettings | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const result = {} as JcVitalRecordingSettings;
  for (const metric of metrics) {
    if (!Object.hasOwn(input, metric)) return null;
    const item = input[metric];
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const row = item as Record<string, unknown>;
    if (![0, 1, 2].includes(row.mode as number) || !Number.isInteger(row.intervalMinutes) || (row.intervalMinutes as number) < 0 || (row.intervalMinutes as number) > 65535 || typeof row.startTime !== 'string' || !time.test(row.startTime) || typeof row.endTime !== 'string' || !time.test(row.endTime) || !Number.isInteger(row.weekMask) || (row.weekMask as number) < 0 || (row.weekMask as number) > 127) return null;
    result[metric] = { mode: row.mode as 0 | 1 | 2, intervalMinutes: row.intervalMinutes as number, startTime: row.startTime, endTime: row.endTime, weekMask: row.weekMask as number };
  }
  return result;
}

export function confirmsJcVitalRecordingInterval(settings: JcVitalRecordingSettings, minutes: JcVitalRecordingInterval): boolean {
  return [5, 15, 30, 60].includes(minutes) && metrics.every(metric => {
    const item = settings[metric];
    return item.mode === 2 && item.intervalMinutes === minutes && item.startTime === '00:00' && item.endTime === '23:59' && item.weekMask === 127;
  });
}
