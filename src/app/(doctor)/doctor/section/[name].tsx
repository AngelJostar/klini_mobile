import { router, useLocalSearchParams } from 'expo-router';

import { PushSettingsCard } from '@/components/push-settings-card';
import { goDoctor } from '@/features/doctor/doctor-ui';
import { Button, MenuRow, Note, Sheet } from '@/features/doctor/uci-ui';
import { useAuth } from '@/providers/auth-provider';

type Entry = [title: string, path: string, detail?: string];
const menus: Record<string, { title: string; entries: Entry[] }> = {
  patients: { title: 'Pacientes y recetas', entries: [['Pacientes autorizados', '/doctor/patients'], ['Recetas', '/doctor/prescriptions'], ['Nueva receta', '/doctor/patients', 'Elige primero al paciente']] },
  menu: { title: 'Menú', entries: [['Agenda', '/doctor/appointments'], ['Mis hospitales', '/doctor/uci'], ['Pacientes', '/doctor/patients'], ['Recetas', '/doctor/prescriptions'],
    ['Solicitudes', '/doctor/requests'], ['Central de mezclas', '/doctor/mixtures'], ['Mi perfil', '/doctor/section/account']] },
  create: { title: 'Crear', entries: [['Receta', '/doctor/patients', 'Elige primero al paciente'], ['Nota clínica', '/doctor/patients', 'Elige primero al paciente'],
    ['Solicitud de mezcla', '/doctor/uci', 'Elige el hospital'], ['Mezcla oncológica', '/doctor/mixtures/oncology']] },
};

const unavailable: Record<string, string> = { teleconsult: 'Teleconsulta', office: 'Mi consultorio', insurers: 'Aseguradoras', fees: 'Honorarios médicos', notices: 'Avisos' };

export default function DoctorSectionScreen() {
  const name = String(useLocalSearchParams<{ name: string }>().name);
  const { user, signOut } = useAuth();
  const close = () => router.dismissTo('/doctor' as never);
  const menu = menus[name];
  const account = name === 'account';
  return <Sheet title={account ? 'Mi perfil' : menu?.title ?? unavailable[name] ?? 'Klini'} subtitle={account ? user?.name : null} onBack={() => router.back()} onClose={close}
    footer={<Button label="Volver al inicio" kind="soft" onPress={close} />}>
    {menu?.entries.map(([title, path, detail]) => <MenuRow key={title} title={title} detail={detail} onPress={() => goDoctor(path)} />)}
    {account ? <>
      <PushSettingsCard />
      <MenuRow title="Cambiar contraseña" onPress={() => goDoctor('/doctor/change-password')} />
      <MenuRow title="Cerrar sesión" onPress={() => void signOut()} />
    </> : null}
    {!menu && !account ? <Note>Aún no disponible.</Note> : null}
  </Sheet>;
}
