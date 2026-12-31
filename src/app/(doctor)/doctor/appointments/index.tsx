import { useState } from 'react';

import { AppButton } from '@/components/ui/app-button';
import { DateField } from '@/components/ui/date-field';
import { DoctorListCard, DoctorPage, DoctorQueryState, formatDoctorDate, goDoctor } from '@/features/doctor/doctor-ui';
import { useDoctorAppointments } from '@/services/doctor/doctor-queries';

export default function DoctorAppointmentsScreen() {
  const [date, setDate] = useState<string>();
  const query = useDoctorAppointments(date);
  const items = query.data?.items ?? [];
  return <DoctorPage title="Agenda médica" subtitle="Filtra por fecha." refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
    <DateField label="Fecha" format="iso" value={date ?? ''} onChange={value => setDate(value || undefined)} />
    <AppButton label="Mostrar todas" variant="outline" onPress={() => setDate(undefined)} />
    <DoctorQueryState pending={query.isPending} error={query.isError} empty={!query.isPending && items.length === 0} retry={() => void query.refetch()}>
      {items.map((item) => <DoctorListCard key={item.id} title={item.patient?.full_name ?? 'Paciente'} caption={formatDoctorDate(item.starts_at)} detail={`${item.specialty ?? 'Consulta'} · ${item.status}`} onPress={() => goDoctor(`/doctor/appointments/${item.id}`)} />)}
    </DoctorQueryState>
  </DoctorPage>;
}
