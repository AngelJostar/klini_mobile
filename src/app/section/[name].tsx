import { router, useLocalSearchParams } from 'expo-router';

import { PushSettingsCard } from '@/components/push-settings-card';
import { goDoctor as open } from '@/features/doctor/doctor-ui';
import { Button, MenuRow, Note, Sheet } from '@/features/doctor/uci-ui';
import { useAuth } from '@/providers/auth-provider';

type Entry = [title: string, path: string];
const unavailable: Record<string, string> = {
  directory: 'Directorio médico', teleconsult: 'Teleconsulta', search: 'Buscar',
};
const account: Entry[] = [['Mi perfil', '/patient/profile'], ['Mis citas', '/patient/appointments'], ['Expediente clínico', '/patient/clinical-records'],
  ['Recetas', '/patient/prescriptions'], ['Seguro médico', '/patient/insurance'], ['Parámetros corporales', '/parameters'], ['Documentos', '/patient/documents'], ['Avisos', '/patient/notifications']];

export default function PatientSectionScreen() {
  const name = String(useLocalSearchParams<{ name: string }>().name);
  const { user, signOut } = useAuth();
  const close = () => router.dismissTo('/' as never);
  const listing = name === 'menu' || name === 'account';
  const title = name === 'menu' ? 'Menú' : name === 'account' ? 'Mi cuenta' : unavailable[name] ?? 'Klini';
  return <Sheet title={title} subtitle={listing ? user?.name : null} onBack={() => router.back()} onClose={close}
    footer={<Button label="Volver al inicio" kind="soft" onPress={close} />}>
    {listing && user ? <>
      {account.map(([label, path]) => <MenuRow key={label} title={label} onPress={() => open(path)} />)}
      <PushSettingsCard />
      <MenuRow title="Cambiar contraseña" onPress={() => open('/patient/change-password')} />
      <MenuRow title="Cerrar sesión" onPress={() => void signOut().then(close)} />
    </> : null}
    {listing && !user ? <MenuRow title="Iniciar sesión" detail="Pacientes y médicos" onPress={() => open('/sign-in')} /> : null}
    {!listing ? <Note>Aún no disponible.</Note> : null}
  </Sheet>;
}
