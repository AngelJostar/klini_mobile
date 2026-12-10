import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeJcVitalHistory, mergeJcVitalReadings, parseJcVitalDevice, parseJcVitalPacket, type JcVitalReading, type JcVitalReadings } from '../src/domain/jcVital';

// Synthetic values with the exact SDK keys/shapes audited in Android ResolveUtil
// and iOS BleSDK_V8.h. No real patient's measurements are used here.
const android = { id: 'AA:BB:CC:DD:EE:FF', name: 'JCVital V8', rssi: -58 };
const ios = { id: 'E2193DE9-7592-4DB5-9271-39F730D12345', name: 'JC Vital de prueba', rssi: -62 };
const receivedAt = '2026-11-30T18:30:00.000Z';
const sourceDate = '2026.11.30 12:20:30';

test('a system-connected iOS candidate preserves unknown signal without inventing RSSI', () => {
  assert.deepEqual(parseJcVitalDevice({ ...ios, rssi: null }), { ...ios, rssi: null });
  assert.equal(parseJcVitalDevice({ id: ios.id, name: ios.name }), null);
  assert.equal(parseJcVitalDevice({ ...ios, rssi: NaN }), null);
  assert.equal(parseJcVitalDevice({ ...ios, rssi: 'unknown' }), null);
});
function packet(kind: string, payload: unknown, device = android, extra: Record<string, unknown> = {}) {
  return { kind, payload, deviceId: device.id, deviceName: 'Untrusted packet name', receivedAt, ...extra };
}
function only(kind: string, payload: unknown, device = android): JcVitalReading {
  const parsed = parseJcVitalPacket(packet(kind, payload, device), device);
  assert.equal(parsed.readings.length, 1);
  return parsed.readings[0];
}

test('scanned devices keep their real identity, remove controls and bound advertised metadata', () => {
  assert.deepEqual(parseJcVitalDevice({ ...android, name: '\u0000JCVital\n V8\u007f', rssi: -250 }), { ...android, name: 'JCVital V8', rssi: -127 });
  assert.equal(parseJcVitalDevice({ ...ios, name: 'a'.repeat(200), rssi: 100 })?.name.length, 80);
  assert.equal(parseJcVitalDevice({ ...ios, rssi: 100 })?.rssi, 20);
  assert.equal(parseJcVitalDevice({ ...android, name: '  ' })?.name, 'Brazalete Bluetooth');
  for (const value of [null, [], {}, { ...android, id: '../other' }, { ...android, id: '' }, { ...android, id: 'x'.repeat(129) }, { ...android, name: 1 }, { ...android, rssi: NaN }, { ...android, rssi: Infinity }]) {
    assert.equal(parseJcVitalDevice(value), null);
  }
});

test('Android SDK string-valued dicData lists map to the documented units and selected device', () => {
  const fixtures = [
    ['heart-rate', { date: sourceDate, onceHeartValue: '72' }, 72, 'lpm'],
    ['steps', { date: '2026.11.30', step: '1234', exerciseMinutes: '20', calories: '30.5', distance: '0.9', goal: '8000' }, 1234, 'pasos'],
    ['oxygen', { date: sourceDate, Blood_oxygen: '98' }, 98, '%'],
    ['temperature', { date: sourceDate, temperature: '36.5' }, 36.5, '°C'],
  ] as const;
  for (const [kind, row, value, unit] of fixtures) {
    const reading = only(kind, [row]);
    assert.equal(reading.kind, kind);
    assert.equal(reading.value, value);
    assert.equal(reading.unit, unit);
    assert.equal(reading.deviceId, android.id);
    assert.equal(reading.deviceName, android.name);
    assert.equal(reading.date, '2026-11-30');
    assert.equal(reading.receivedAt, receivedAt);
    assert.equal(reading.time, kind === 'steps' ? undefined : '12:20');
  }
});

test('iOS SDK nested arrays and NSNumber-shaped values use the same reading contract', () => {
  const fixtures = [
    ['heart-rate', { arraySingleHR: [{ date: sourceDate, singleHR: 75 }] }, 75, 'lpm'],
    ['steps', { arrayTotalActivityData: [{ date: '2026.11.30', step: 2300, calories: 40, distance: 1.1 }] }, 2300, 'pasos'],
    ['oxygen', { arrayAutomaticSpo2Data: [{ date: sourceDate, automaticSpo2Data: 97 }] }, 97, '%'],
    ['temperature', { arrayTemperatureData: [{ date: sourceDate, temperature: 36.7 }] }, 36.7, '°C'],
    ['temperature', { arrayemperatureData: [{ date: sourceDate, temperature: 36.6 }] }, 36.6, '°C'],
  ] as const;
  for (const [kind, payload, value, unit] of fixtures) {
    const reading = only(kind, payload, ios);
    assert.equal(reading.value, value);
    assert.equal(reading.unit, unit);
    assert.equal(reading.date, '2026-11-30');
    assert.equal(reading.deviceId, ios.id);
    assert.equal(reading.deviceName, ios.name);
  }
});

test('battery remains metadata, accepts Android/iOS values and rejects invalid percentages', () => {
  for (const value of ['80', 0, 100]) {
    const parsed = parseJcVitalPacket(packet('battery', { batteryLevel: value, Chargingstate: '0', VoltageValue: '4000' }), android);
    assert.deepEqual(parsed.readings, []);
    assert.equal(parsed.battery, Number(value));
  }
  for (const value of [-1, 101, 50.5, NaN, Infinity, '', true, '80%', '8e1', null]) {
    assert.deepEqual(parseJcVitalPacket(packet('battery', { batteryLevel: value }), android), { readings: [] });
  }
});

test('packets from another device or outside the supported protocol never produce readings', () => {
  const valid = packet('heart-rate', [{ date: sourceDate, onceHeartValue: '72' }]);
  for (const input of [null, [], {}, { ...valid, deviceId: ios.id }, { ...valid, receivedAt: 'not-a-date' }, { ...valid, receivedAt: '2026-11-30T99:00:00Z' }, { ...valid, kind: '__proto__' }, { ...valid, kind: 'blood-pressure' }, { ...valid, kind: 'glucose' }, { ...valid, kind: 'weight' }]) {
    assert.deepEqual(parseJcVitalPacket(input, android), { readings: [] });
  }
  const inherited = Object.create({ onceHeartValue: '72', date: sourceDate });
  assert.deepEqual(parseJcVitalPacket(packet('heart-rate', [inherited]), android), { readings: [] });
});

test('empty histories and unrecognized fields do not invent measurements', () => {
  for (const payload of [null, undefined, '', 42, [], {}, { arraySingleHR: [] }]) {
    assert.deepEqual(parseJcVitalPacket(packet('heart-rate', payload), android), { readings: [] });
  }
  const unrelated = { date: sourceDate, heartRate: 72, systolic: 118, diastolic: 76, Blood_sugar: 92, glucose: 92, weight: 68.6 };
  for (const kind of ['heart-rate', 'steps', 'sleep', 'oxygen', 'temperature']) {
    assert.deepEqual(parseJcVitalPacket(packet(kind, [unrelated]), android), { readings: [] });
  }
  const reading = only('heart-rate', [{ ...unrelated, onceHeartValue: '72' }]);
  assert.deepEqual(Object.keys(mergeJcVitalReadings({}, [reading])), ['heart-rate']);
});

test('numeric validation rejects malformed values and never guesses temperature scaling', () => {
  const cases = [
    ['heart-rate', 'onceHeartValue', [0, -1, 351, 72.5, '7e1', '0x48', '72 bpm']],
    ['steps', 'step', [-1, 10_000_001, 1.5, '1000 pasos']],
    ['oxygen', 'Blood_oxygen', [0, -1, 101, 98.5, '98%']],
    ['temperature', 'temperature', [19.9, 50.1, 365, '3650', '36,5', '36.5 °C']],
  ] as const;
  for (const [kind, key, values] of cases) {
    for (const value of [...values, NaN, Infinity, -Infinity, null, undefined, {}, [], true, '']) {
      assert.deepEqual(parseJcVitalPacket(packet(kind, [{ date: sourceDate, [key]: value }]), android), { readings: [] }, `${kind}: ${String(value)}`);
    }
  }
});

test('accepted boundary values are retained without changing source units', () => {
  for (const [kind, key, values] of [
    ['heart-rate', 'onceHeartValue', [1, 350]],
    ['steps', 'step', [0, 10_000_000]],
    ['oxygen', 'Blood_oxygen', [1, 100]],
    ['temperature', 'temperature', [20, 50]],
  ] as const) {
    for (const value of values) assert.equal(only(kind, [{ date: sourceDate, [key]: value }]).value, value);
  }
});

test('device-local dates are validated and receipt time is never substituted for missing measurement time', () => {
  const dated = only('heart-rate', [{ date: '2024-02-29 08:05:00', onceHeartValue: '72' }]);
  assert.equal(dated.date, '2024-02-29');
  assert.equal(dated.time, '08:05');
  for (const date of [undefined, '2026.02.29 12:00:00', '2026.11.31 12:00:00', '2026.11.30 24:00:00', '2026-11-30T12:00:00Z']) {
    const reading = only('heart-rate', [{ date, onceHeartValue: '72' }]);
    assert.equal(reading.date, undefined);
    assert.equal(reading.time, undefined);
    assert.equal(reading.receivedAt, receivedAt);
  }
});

test('Android one-minute sleep uses the last interval and vendor stage codes, including midnight rollover', () => {
  for (const [last, stage] of [[1, 'Sueño profundo'], [2, 'Sueño ligero'], [3, 'REM'], [0, 'Despierto'], [58, 'Despierto']] as const) {
    const reading = only('sleep', [{ date: '2026-11-30 23:59:30', sleepUnitLength: '1', arraySleepQuality: `2 2 ${last}` }]);
    assert.equal(reading.value, 1);
    assert.equal(reading.unit, 'min');
    assert.equal(reading.stage, stage);
    assert.equal(reading.date, '2026-12-01');
    assert.equal(reading.time, '00:01');
  }
});

test('Android five-minute sleep applies the vendor divided-by-five ranges and shows one interval', () => {
  for (const [last, stage] of [[0, 'Sueño profundo'], [10, 'Sueño profundo'], [11, 'Sueño ligero'], [40, 'Sueño ligero'], [41, 'REM'], [100, 'REM'], [101, 'Despierto'], [255, 'Despierto']] as const) {
    const reading = only('sleep', [{ date: '2026-11-30 22:30:00', sleepUnitLength: '5', arraySleepQuality: `2 ${last}`, totalSleepTime: 420 }]);
    assert.equal(reading.value, 5);
    assert.equal(reading.stage, stage);
    assert.equal(reading.time, '22:35');
  }
});

test('iOS five-minute sleep stage codes are literal and totalSleepTime is never presented as a complete night', () => {
  for (const [last, stage] of [[1, 'Sueño profundo'], [2, 'Sueño ligero'], [3, 'REM'], [0, 'Despierto']] as const) {
    const reading = only('sleep', { arrayDetailSleepData: [{ startTime_SleepData: '2026.11.30 22:30:00', sleepUnitLength: 5, arraySleepQuality: [1, 2, last], totalSleepTime: 420 }] }, ios);
    assert.equal(reading.value, 5);
    assert.equal(reading.stage, stage);
    assert.equal(reading.time, '22:40');
  }
});

test('sleep rejects unsupported units, missing start instants, invalid last codes and oversized segments', () => {
  const base = { date: '2026-11-30 22:30:00', sleepUnitLength: '1', arraySleepQuality: '1 2 3' };
  const invalid = [
    { ...base, sleepUnitLength: '0' }, { ...base, sleepUnitLength: '2' },
    { ...base, date: '2026-11-30' }, { ...base, date: '2026-02-30 22:30:00' },
    { ...base, arraySleepQuality: '' }, { ...base, arraySleepQuality: [1, -1] },
    { ...base, arraySleepQuality: [1, 256] }, { ...base, arraySleepQuality: [1, 2.5] },
    { ...base, arraySleepQuality: [1, NaN] }, { ...base, arraySleepQuality: Array(1441).fill(1) },
  ];
  for (const row of invalid) assert.deepEqual(parseJcVitalPacket(packet('sleep', [row]), android), { readings: [] });
});

test('oversized record arrays are bounded and malformed records do not hide a valid neighbor', () => {
  const valid = { date: sourceDate, onceHeartValue: '72' };
  assert.equal(parseJcVitalPacket(packet('heart-rate', Array(300).fill(valid)), android).readings.length, 256);
  const parsed = parseJcVitalPacket(packet('heart-rate', [null, [], 72, {}, valid]), android);
  assert.equal(parsed.readings.length, 1);
  assert.equal(parsed.readings[0].value, 72);
});

test('merge chooses the newest device date regardless of packet order and never sums repeated daily steps', () => {
  const parsed = parseJcVitalPacket(packet('steps', [
    { date: '2026.11.30', step: '1234' },
    { date: '2026.11.29', step: '9000' },
    { date: '2026.11.30', step: '1234' },
  ]), android);
  const merged = mergeJcVitalReadings({}, parsed.readings);
  assert.equal(merged.steps?.date, '2026-11-30');
  assert.equal(merged.steps?.value, 1234);
  assert.equal(mergeJcVitalReadings(merged, parsed.readings).steps?.value, 1234);
});

test('merge uses source seconds before receipt order within the same minute', () => {
  const newest = only('heart-rate', [{ date: '2026.11.30 12:00:50', onceHeartValue: '80' }]);
  const older = { ...only('heart-rate', [{ date: '2026.11.30 12:00:10', onceHeartValue: '70' }]), receivedAt: '2026-11-30T18:31:00.000Z' };
  assert.equal(mergeJcVitalReadings({}, [newest, older])['heart-rate']?.value, 80);
  assert.equal(mergeJcVitalReadings({}, [older, newest])['heart-rate']?.value, 80);
});

test('merge preserves other reading kinds without mutating inputs and replaces values from an old device', () => {
  const hr = only('heart-rate', [{ date: sourceDate, onceHeartValue: '72' }]);
  const oxygen = only('oxygen', [{ date: sourceDate, Blood_oxygen: '98' }]);
  const current: JcVitalReadings = Object.freeze({ 'heart-rate': hr });
  const merged = mergeJcVitalReadings(current, [oxygen]);
  assert.equal(current.oxygen, undefined);
  assert.equal(merged['heart-rate'], hr);
  assert.equal(merged.oxygen, oxygen);
  const replacement = only('heart-rate', { arraySingleHR: [{ date: '2026.11.29 08:00:00', singleHR: 77 }] }, ios);
  assert.equal(mergeJcVitalReadings(current, [replacement])['heart-rate']?.deviceId, ios.id);
  assert.equal(mergeJcVitalReadings(current, [replacement])['heart-rate']?.value, 77);
});

test('merge does not add sleep segment durations or make an undated packet newer than a dated measurement', () => {
  const first = only('sleep', [{ date: '2026-11-30 22:30:00', sleepUnitLength: '5', arraySleepQuality: '1 40' }]);
  const last = only('sleep', [{ date: '2026-11-30 23:30:00', sleepUnitLength: '5', arraySleepQuality: '1 100' }]);
  const merged = mergeJcVitalReadings({}, [last, first, last]);
  assert.equal(merged.sleep?.value, 5);
  assert.equal(merged.sleep?.time, '23:35');
  assert.equal(merged.sleep?.stage, 'REM');
  const undated = only('heart-rate', [{ onceHeartValue: '90' }]);
  const dated = only('heart-rate', [{ date: sourceDate, onceHeartValue: '72' }]);
  assert.equal(mergeJcVitalReadings({}, [dated, undated])['heart-rate']?.value, 72);
});

test('temporary history keeps equal values measured at different intervals and deduplicates repeated queries', () => {
  const first = only('oxygen', [{ date: '2026.12.01 16:00:00', Blood_oxygen: '98' }]);
  const next = only('oxygen', [{ date: '2026.12.01 16:05:00', Blood_oxygen: '98' }]);
  const laterQuery = { ...first, receivedAt: '2026-12-01T23:00:00.000Z' };
  const current = Object.freeze([first]);
  const history = mergeJcVitalHistory(current, [next, laterQuery, next]);
  assert.equal(history.length, 2);
  assert.deepEqual(history.map(item => item.time), ['16:05', '16:00']);
  assert.equal(history[1].measuredAt, first.measuredAt);
  assert.equal(current[0], first);
  assert.equal(current.length, 1);
});

test('temporary history preserves source identity and updates a daily step total without summing it', () => {
  const steps = only('steps', [{ date: '2026.12.01', step: '1200' }]);
  const updated = { ...steps, value: 1361, receivedAt: '2026-12-01T23:00:00.000Z' };
  const oxygen = only('oxygen', [{ date: '2026.12.01 16:00:00', Blood_oxygen: '98' }]);
  const otherDevice = { ...oxygen, deviceId: ios.id, deviceName: ios.name };
  const history = mergeJcVitalHistory([steps, oxygen], [updated, otherDevice, steps]);
  assert.equal(history.length, 3);
  assert.equal(history.find(item => item.kind === 'steps')?.value, 1361);
  assert.equal(history.filter(item => item.kind === 'oxygen').length, 2);
});

test('temporary history has a fixed bound and never turns receipt time into a measurement date', () => {
  const base = only('oxygen', [{ date: '2026.12.01 16:00:00', Blood_oxygen: '98' }]);
  const records = Array.from({ length: 1200 }, (_, index) => ({ ...base, measuredAt: `2026-12-01 16:${String(Math.floor(index / 60)).padStart(2, '0')}:${String(index % 60).padStart(2, '0')}` }));
  const undated = only('oxygen', [{ Blood_oxygen: '98' }]);
  const history = mergeJcVitalHistory([], [...records, undated]);
  assert.equal(history.length, 1000);
  assert.equal(history[0].measuredAt, '2026-12-01 16:19:59');
  assert.equal(history.at(-1)?.measuredAt, '2026-12-01 16:03:20');
  assert.equal(history.includes(undated), false);
});
