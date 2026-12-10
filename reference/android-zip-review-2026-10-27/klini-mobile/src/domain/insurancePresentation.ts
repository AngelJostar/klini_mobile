import type { Policy } from './types';
import { todayISO, parseDate, toISO } from './dates';

export function insurancePlanName(policy: Policy): string {
  return policy.id === 'policy-demo' ? 'GMM Corporativo Plus' : policy.insurer;
}
export function maskedPolicyNumber(policy: Policy): string {
  const number = policy.number.replace(/[^a-zA-Z0-9]/g, '');
  return `••••${number.slice(-4)}`;
}
export function insuranceStatus(policy: Policy): string {
  const today = todayISO();
  return policy.startDate > today ? 'Por comenzar' : policy.endDate < today ? 'Vencida' : 'Vigente';
}
export function insuranceExpiryLabel(policy: Policy): string {
  return parseDate(policy.endDate).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
}
export function insuranceExpiryBadge(policy: Policy): { label: string; date: string } {
  const status = insuranceStatus(policy);
  const end = parseDate(policy.endDate);
  const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  return {
    label: status === 'Vigente' ? 'Vigente hasta:' : status === 'Vencida' ? 'Venció el:' : 'Termina el:',
    date: `${end.getDate()} ${months[end.getMonth()]} ${end.getFullYear()}`,
  };
}

/** Inclusive window from one calendar month before expiry, clamped to month end. */
export function isInsuranceRenewalDue(policy: Policy, referenceDate = todayISO()): boolean {
  if (referenceDate < policy.startDate || referenceDate > policy.endDate) return false;
  const end = parseDate(policy.endDate);
  const firstOfPreviousMonth = new Date(end.getFullYear(), end.getMonth() - 1, 1, 12);
  const lastDay = new Date(end.getFullYear(), end.getMonth(), 0, 12).getDate();
  firstOfPreviousMonth.setDate(Math.min(end.getDate(), lastDay));
  return referenceDate >= toISO(firstOfPreviousMonth);
}
