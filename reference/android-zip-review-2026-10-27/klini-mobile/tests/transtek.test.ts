import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeTranstekHistory, newestTranstekWeight, parseTranstekDevice, parseTranstekPairResult, parseTranstekWeight } from '../src/domain/transtek';

const ownerId = 'scale-owner';
const device = { id: 'AA:BB:CC:DD:EE:FF', name: 'Transtek de prueba', rssi: -45 };
const approved = { ownerId, deviceId: device.id, userNumber: 2 };
const packet = (extra: Record<string, unknown> = {}) => ({ ...approved, deviceName: device.name, weightKg: 68.45, stable: true, measurementUtc: Date.parse('2026-12-01T18:00:00Z') / 1000, receivedAt: '2026-12-01T18:00:02.000Z', ...extra });

test('scale discovery rejects another owner and pairing cannot silently change device or user slot', () => {
  assert.deepEqual(parseTranstekDevice({ ...device, ownerId }, ownerId), device);
  assert.equal(parseTranstekDevice({ ...device, ownerId: 'other' }, ownerId), null);
  assert.equal(parseTranstekDevice({ ...device, id: '../outside', ownerId }, ownerId), null);
  assert.equal(parseTranstekDevice({ ...device, rssi: Infinity, ownerId }, ownerId), null);
  assert.deepEqual(parseTranstekPairResult({ id: device.id, name: device.name, userNumber: 2, password: 'ignored-private-field' }, device.id), { id: device.id, name: device.name, userNumber: 2 });
  assert.equal(parseTranstekPairResult({ id: 'another', name: device.name, userNumber: 2 }, device.id), null);
  assert.equal(parseTranstekPairResult({ id: device.id, userNumber: -1 }, device.id), null);
});

test('weight identity includes owner, exact device and selected scale user', () => {
  for (const extra of [{ ownerId: 'family' }, { deviceId: '11:22:33:44:55:66' }, { userNumber: 1 }, { userNumber: '2' }]) assert.deepEqual(parseTranstekWeight(packet(extra), approved), {});
  assert.equal(parseTranstekWeight(packet(), approved).reading?.weightKg, 68.45);
});

test('moving weight is a preview and cannot become a stable history record', () => {
  assert.deepEqual(parseTranstekWeight(packet({ stable: false }), approved), { previewKg: 68.45 });
  assert.deepEqual(parseTranstekWeight(packet({ stable: false, weightKg: 0 }), approved), { previewKg: 0 });
  for (const weightKg of [0, -1, NaN, Infinity, 1001, '68.45']) assert.equal(parseTranstekWeight(packet({ weightKg }), approved).reading, undefined);
  assert.deepEqual(parseTranstekWeight(packet({ stable: 'true' }), approved), {});
});

test('SDK weight stays kilograms even when display-unit metadata says pounds', () => {
  const reading = parseTranstekWeight(packet({ unit: 1, lbWeightValue: 150.9064, password: 'not-exported', deviceKey: 'not-exported' }), approved).reading!;
  assert.equal(reading.weightKg, 68.45);
  assert.equal(reading.measuredAt, '2026-12-01T18:00:00.000Z');
  assert.equal('password' in reading, false);
  assert.equal('deviceKey' in reading, false);
  assert.equal('lbWeightValue' in reading, false);
});

test('missing SDK time remains unknown and receipt date is never substituted', () => {
  for (const measurementUtc of [0, -1, undefined, '1796148000', NaN, 4102444800]) {
    const reading = parseTranstekWeight(packet({ measurementUtc }), approved).reading!;
    assert.equal(reading.measuredAt, undefined);
    assert.equal(reading.date, undefined);
    assert.equal(reading.time, undefined);
    assert.equal(mergeTranstekHistory([], [reading]).length, 0);
  }
  assert.deepEqual(parseTranstekWeight(packet({ receivedAt: 'invalid' }), approved), {});
});

test('repeated stable packets deduplicate actual timestamp and slot, while equal later weights stay separate', () => {
  const first = parseTranstekWeight(packet(), approved).reading!;
  const duplicate = { ...first, receivedAt: '2026-12-01T18:10:00.000Z' };
  const later = parseTranstekWeight(packet({ measurementUtc: Number(packet().measurementUtc) + 300 }), approved).reading!;
  const anotherUser = parseTranstekWeight(packet({ userNumber: 3 }), { ...approved, userNumber: 3 }).reading!;
  const current = Object.freeze([first]);
  const history = mergeTranstekHistory(current, [duplicate, later, anotherUser]);
  assert.equal(history.length, 3);
  assert.equal(history[0].id, later.id);
  assert.equal(current.length, 1);
  assert.equal(history.find(item => item.id === first.id)?.receivedAt, duplicate.receivedAt);
});

test('scale history is bounded and the hero cannot regress to an older or undated record', () => {
  const first = parseTranstekWeight(packet(), approved).reading!;
  const records = Array.from({ length: 1100 }, (_, index) => parseTranstekWeight(packet({ measurementUtc: Number(packet().measurementUtc) + index }), approved).reading!);
  const history = mergeTranstekHistory([], records);
  assert.equal(history.length, 1000);
  assert.equal(history[0].id, records.at(-1)?.id);
  assert.equal(newestTranstekWeight(records.at(-1), first).id, records.at(-1)?.id);
  const undated = parseTranstekWeight(packet({ measurementUtc: 0 }), approved).reading!;
  assert.equal(newestTranstekWeight(first, undated).id, first.id);
});
