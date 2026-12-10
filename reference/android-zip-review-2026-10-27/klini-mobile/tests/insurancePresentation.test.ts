import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { isInsuranceRenewalDue } from '../src/domain/insurancePresentation';
import { addDays, todayISO } from '../src/domain/dates';
import type { Policy } from '../src/domain/types';

const policy: Policy = {
  id: 'renewal-policy', insurer: 'Aseguradora de ejemplo', number: 'DEMO-1234',
  holder: 'Titular de ejemplo', startDate: '2020-01-01', endDate: '2026-12-02',
  coverage: 'Ejemplo', phone: '', notes: '',
};

test('renewal includes the calendar month boundary and expiry day, without extending expiry', () => {
  assert.equal(isInsuranceRenewalDue(policy, '2026-11-01'), false);
  assert.equal(isInsuranceRenewalDue(policy, '2026-11-02'), true);
  assert.equal(isInsuranceRenewalDue(policy, '2026-12-02'), true);
  assert.equal(isInsuranceRenewalDue(policy, '2026-12-03'), false);
});

test('one month before expiry clamps to the previous month end, including leap years', () => {
  for (const [endDate, firstRenewalDate] of [
    ['2027-03-31', '2027-02-28'],
    ['2028-03-31', '2028-02-29'],
    ['2026-05-31', '2026-04-30'],
    ['2026-12-31', '2026-11-30'],
    ['2026-02-28', '2026-01-28'],
    ['2028-02-29', '2028-01-29'],
    ['2027-01-31', '2026-12-31'],
  ]) {
    const candidate = { ...policy, endDate };
    assert.equal(isInsuranceRenewalDue(candidate, addDays(firstRenewalDate, -1)), false, endDate);
    assert.equal(isInsuranceRenewalDue(candidate, firstRenewalDate), true, endDate);
    assert.equal(isInsuranceRenewalDue(candidate, addDays(firstRenewalDate, 1)), true, endDate);
  }
});

test('a future policy is not renewable before its start even within its expiry window', () => {
  const candidate = { ...policy, startDate: '2026-12-15', endDate: '2026-12-31' };
  assert.equal(isInsuranceRenewalDue(candidate, '2026-12-02'), false);
  assert.equal(isInsuranceRenewalDue(candidate, '2026-12-15'), true);
  assert.equal(isInsuranceRenewalDue(candidate, '2027-01-01'), false);
});

test('the default reference is today locally and checking eligibility never changes the policy', () => {
  const reference = todayISO();
  const candidate = Object.freeze({ ...policy, startDate: addDays(reference, -10), endDate: addDays(reference, 7) });
  const previous = { ...candidate };
  assert.equal(isInsuranceRenewalDue(candidate), true);
  assert.deepEqual(candidate, previous);
  assert.equal(isInsuranceRenewalDue({ ...candidate, endDate: addDays(reference, 45) }), false);
});

test('calendar month boundaries do not drift across daylight saving or device time zones', () => {
  const source = `
    import { isInsuranceRenewalDue } from './src/domain/insurancePresentation.ts';
    const policy = ${JSON.stringify(policy)};
    console.log(JSON.stringify([
      isInsuranceRenewalDue({...policy, endDate:'2026-04-08'}, '2026-03-07'),
      isInsuranceRenewalDue({...policy, endDate:'2026-04-08'}, '2026-03-08'),
      isInsuranceRenewalDue({...policy, endDate:'2026-04-08'}, '2026-03-09'),
      isInsuranceRenewalDue({...policy, endDate:'2026-12-01'}, '2026-10-31'),
      isInsuranceRenewalDue({...policy, endDate:'2026-12-01'}, '2026-11-01'),
    ]));
  `;
  for (const zone of ['America/New_York', 'America/Mexico_City', 'Pacific/Kiritimati']) {
    const output = execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', source], {
      env: { ...process.env, TZ: zone }, encoding: 'utf8',
    });
    assert.deepEqual(JSON.parse(output), [false, true, true, false, true], zone);
  }
});
