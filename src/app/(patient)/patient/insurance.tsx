import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, Text } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { PatientPage, QueryState, patientStyles } from '@/features/patient/patient-ui';
import { openInsuranceDocument } from '@/services/patient/document-service';
import { getInsurancePlans, type InsurancePlan } from '@/services/patient/patient-api';

const categories = { gmm: 'Gastos médicos mayores', life: 'Seguro de vida' };
const labels: Record<string, string> = {
  teleconsultations: 'Teleconsultas', ambulance: 'Ambulancia', term: 'Plazo', main_coverage: 'Cobertura principal', beneficiaries: 'Beneficiarios',
  coverages: 'Coberturas', conditions: 'Condiciones', exclusions: 'Exclusiones', waiting_periods: 'Periodos de espera', cancellation: 'Cancelación y privacidad',
};
const money = (value: number) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(value);

export default function InsuranceScreen() {
  const query = useQuery({ queryKey: ['patient', 'insurance-plans'], queryFn: getInsurancePlans });
  // Plans flagged as demonstration in Klini are not shown.
  const plans = query.data?.plans.filter(plan => !plan.is_demo) ?? [];
  return <PatientPage title="Seguro médico" subtitle="Planes publicados en Klini. No indican que tengas una póliza." refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
    <QueryState pending={query.isPending} error={query.isError} empty={!query.isPending && plans.length === 0} retry={() => void query.refetch()}>
      {plans.map(plan => <Plan key={plan.id} plan={plan} />)}
    </QueryState>
  </PatientPage>;
}

function Plan({ plan }: { plan: InsurancePlan }) {
  const [open, setOpen] = useState(false);
  const show = async (id: number, name: string) => {
    try { await openInsuranceDocument(id, name); }
    catch (error) { Alert.alert('No pudimos abrir el documento', error instanceof Error ? error.message : 'Intenta nuevamente.'); }
  };
  const rows: [string, string | number | null | undefined][] = [
    ['Prima mensual', plan.price === null ? null : money(plan.price)], ['Suma asegurada', plan.insured_amount], ['Deducible', plan.deductible], ['Coaseguro', plan.coinsurance],
    ...(open ? Object.entries(labels).map(([key, label]): [string, string | null | undefined] => [label, plan.details[key]]) : []),
  ];
  return <AppCard>
    <Text style={patientStyles.sectionTitle}>{plan.name}</Text>
    <Text style={patientStyles.label}>{plan.carrier} · {categories[plan.category]}</Text>
    {rows.filter(([, value]) => value !== null && value !== undefined && value !== '').map(([label, value]) =>
      <Text key={label} style={patientStyles.value}>{label}: {value}</Text>)}
    {open ? plan.documents.map(document => <AppButton key={document.id} label={document.name} variant="outline" onPress={() => void show(document.id, document.name)} />) : null}
    <AppButton label={open ? 'Ver menos' : 'Ver detalle'} variant="outline" onPress={() => setOpen(current => !current)} />
  </AppCard>;
}
