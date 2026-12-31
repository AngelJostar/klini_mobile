import { DoctorListCard, DoctorPage, DoctorQueryState, formatDoctorDate, goDoctor } from '@/features/doctor/doctor-ui';
import { requestRoute } from '@/features/doctor/request-route';
import { useDoctorRequests } from '@/services/doctor/doctor-queries';

export default function DoctorRequestsScreen() {
  const query = useDoctorRequests(); const items = query.data?.items ?? [];
  return <DoctorPage title="Seguimiento de solicitudes" subtitle="Los estados son los mismos que en Klini Web." refreshing={query.isRefetching} onRefresh={() => void query.refetch()}><DoctorQueryState pending={query.isPending} error={query.isError} empty={!query.isPending && items.length === 0} retry={() => void query.refetch()}>{items.map((item) => { const route = requestRoute(item); return <DoctorListCard key={item.id} title={item.service ?? item.type} caption={`${item.external_id ?? 'Sin folio'} · ${item.status_label ?? item.status}`} detail={`${item.patient?.full_name ?? 'Paciente'} · ${formatDoctorDate(item.requested_at)}${item.priority ? ` · ${item.priority === 'urgent' ? 'Urgente' : 'Rutina'}` : ''}`} onPress={route ? () => goDoctor(route) : undefined} />; })}</DoctorQueryState></DoctorPage>;
}
