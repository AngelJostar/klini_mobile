import { Redirect } from 'expo-router';

import { HomeScreen } from '@/features/home/home-screen';
import { patientPages } from '@/features/patient/home-shortcuts';
import { useAuth } from '@/providers/auth-provider';
import { usePatientDashboard } from '@/services/patient/patient-queries';

export default function IndexScreen() {
  const { user } = useAuth();
  // A signed-in doctor belongs in the doctor module.
  if (user?.role === 'doctor') return <Redirect href="/doctor" />;
  return user ? <SignedPatientHome name={user.name} /> :
    <HomeScreen pages={patientPages(false)} menu="/section/menu" search="/section/search" account="/sign-in" notices="/sign-in" />;
}

function SignedPatientHome({ name }: { name: string }) {
  const next = usePatientDashboard().data?.next_appointment;
  return <HomeScreen name={name} pages={patientPages(true)} menu="/section/menu" search="/section/search" account="/section/account" notices="/patient/notifications"
    next={next?.starts_at ? { date: next.starts_at, detail: [next.doctor?.name, next.modality].filter(Boolean).join(' · '), path: `/patient/appointments/${next.id}` } : undefined} />;
}
