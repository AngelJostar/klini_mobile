import assert from 'node:assert/strict';
import test from 'node:test';
import { createDemoState } from '../src/domain/seed';
import { hydrateState, validateAppState } from '../src/domain/reducer';
import { isInsuranceRenewalDue } from '../src/domain/insurancePresentation';

test('the demo policy expires on 12 December 2026 and can renew on the demo date', () => {
  const now = new Date(2026, 11, 2, 12);
  const state = createDemoState(now);
  const policy = state.policies.find(item => item.id === 'policy-demo')!;
  assert.equal(policy.endDate, '2026-12-12');
  assert.equal(isInsuranceRenewalDue(policy, '2026-12-02'), true);
  assert.equal(validateAppState(state, now.getTime()), true);
});

test('fixed demo expiry remains valid before and after its year without moving other demo dates', () => {
  for (const now of [new Date(2026, 9, 28, 12), new Date(2026, 11, 12, 12), new Date(2027, 0, 15, 12), new Date(2030, 0, 15, 12)]) {
    const originalNow = now.getTime();
    const state = createDemoState(now);
    const policy = state.policies[0];
    const claim = state.claims.find(item => item.policyId === policy.id)!;
    assert.equal(policy.endDate, '2026-12-12');
    assert.ok(policy.startDate <= policy.endDate);
    assert.ok(claim.date >= policy.startDate && claim.date <= policy.endDate);
    assert.equal(validateAppState(state, now.getTime()), true);
    assert.equal(now.getTime(), originalNow);
    const future = state.appointments.find(item => item.id === 'appointment-demo-tele')!;
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12);
    assert.equal(future.date, `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`);
  }
});

test('new demo defaults do not overwrite a saved or renewed policy during hydration', () => {
  const now = new Date(2026, 11, 2, 12);
  const state = createDemoState(now);
  state.policies[0] = { ...state.policies[0], endDate: '2028-05-01', number: 'USER-RENEWED-42' };
  const result = hydrateState(JSON.stringify(state), createDemoState(now));
  assert.equal(result.error, null);
  assert.equal(result.state.policies[0].endDate, '2028-05-01');
  assert.equal(result.state.policies[0].number, 'USER-RENEWED-42');
});
