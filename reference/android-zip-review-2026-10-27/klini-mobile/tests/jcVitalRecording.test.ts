import test from 'node:test';
import assert from 'node:assert/strict';
import { parseJcVitalRecordingSettings, confirmsJcVitalRecordingInterval } from '../src/domain/jcVitalRecording';
import { appReducer, hydrateState, validateAppState } from '../src/domain/reducer';
import { createDemoState } from '../src/domain/seed';
import { isLinkedHealthDevice, isLinkedHealthDevices, type LinkedHealthDevice } from '../src/domain/linkedHealthDevices';

const settings = () => Object.fromEntries(['heartRate', 'oxygen', 'temperature'].map(key => [key, { mode: 2, intervalMinutes: 15, startTime: '00:00', endTime: '23:59', weekMask: 127 }]));
test('only complete numeric device metadata can confirm the requested all-day cadence', () => {
  const confirmed = parseJcVitalRecordingSettings(settings())!;
  assert.equal(confirmsJcVitalRecordingInterval(confirmed, 15), true);
  for (const patch of [{ mode: 0 }, { mode: 1 }, { intervalMinutes: 30 }, { startTime: '08:00' }, { endTime: '22:00' }, { weekMask: 1 }]) {
    const changed = parseJcVitalRecordingSettings({ ...settings(), oxygen: { ...confirmed.oxygen, ...patch } })!;
    assert.equal(confirmsJcVitalRecordingInterval(changed, 15), false);
  }
  assert.equal(confirmsJcVitalRecordingInterval(confirmed, 7 as 15), false);
});
test('missing, malformed and inherited metric values never become a confirmed configuration', () => {
  const good = settings();
  for (const bad of [null, [], {}, Object.create(good), { ...good, temperature: undefined }, ...[{ mode: 3 }, { mode: true }, { intervalMinutes: '15' }, { intervalMinutes: NaN }, { intervalMinutes: 65536 }, { startTime: '24:00' }, { endTime: '9:00' }, { weekMask: 128 }].map(patch => ({ ...good, heartRate: { ...(good.heartRate as object), ...patch } }))]) assert.equal(parseJcVitalRecordingSettings(bad), null);
});

const device = (id: string, autoConnect?: boolean): LinkedHealthDevice => ({ id, name: `Brazalete ficticio ${id}`, provider: 'jc-vital-v8', kind: 'bracelet', linkedAt: '2026-12-01T13:00:00.000Z', ...(autoConnect !== undefined && { autoConnect }) });
test('automatic reconnection is a validated single-device intent, not a connected claim', () => {
  assert.equal(isLinkedHealthDevice(device('qa-one', true)), true);
  assert.equal(isLinkedHealthDevice({ ...device('qa-one'), autoConnect: 'true' }), false);
  assert.equal(isLinkedHealthDevice({ ...device('qa-one', true), provider: 'other' }), false);
  assert.equal(isLinkedHealthDevices([device('qa-one', true), device('qa-two', true)]), false);
  let state = createDemoState();
  const link = (value: LinkedHealthDevice) => { state = appReducer(state, { type: 'LINK_HEALTH_DEVICE', profileId: state.profile.id, device: value }); };
  link(device('qa-one', true)); link(device('qa-two', true));
  assert.deepEqual(state.linkedHealthDevices?.map(value => value.autoConnect), [false, true]);
  link(device('qa-two', false));
  assert.deepEqual(state.linkedHealthDevices?.map(value => value.autoConnect), [false, false]);
  const previous = state;
  link(device('qa-two'));
  assert.equal(state, previous);
  assert.equal(validateAppState(state), true);
  assert.deepEqual(hydrateState(JSON.stringify(state), createDemoState()).state.linkedHealthDevices, state.linkedHealthDevices);
});
