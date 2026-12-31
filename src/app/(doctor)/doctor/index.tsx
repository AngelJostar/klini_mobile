import { orderShortcuts, todayShortcuts } from '@/features/doctor/home-shortcuts';
import { HomeScreen } from '@/features/home/home-screen';
import { useAuth } from '@/providers/auth-provider';
import { useDoctorAppointments } from '@/services/doctor/doctor-queries';

export default function DoctorHomeScreen() {
  const { user } = useAuth();
  const appointments = useDoctorAppointments();
  const next = appointments.data?.items
    .filter(item => item.starts_at && new Date(item.starts_at).getTime() >= appointments.dataUpdatedAt && !['cancelled', 'completed'].includes(item.status))
    .sort((a, b) => a.starts_at!.localeCompare(b.starts_at!))[0];
  return <HomeScreen name={user?.name} pages={[{ title: 'atención', shortcuts: todayShortcuts }, { title: 'Orden', shortcuts: orderShortcuts }]}
    next={next ? { date: next.starts_at!, detail: [next.patient?.full_name, next.modality].filter(Boolean).join(' · '), path: `/doctor/appointments/${next.id}` } : undefined}
    menu="/doctor/section/menu" search="/doctor/patients" create="/doctor/section/create" account="/doctor/section/account" notices="/doctor/section/notices" />;
}
