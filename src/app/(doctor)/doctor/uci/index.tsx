import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { goDoctor } from '@/features/doctor/doctor-ui';
import { Button, MenuRow, Note, Sheet, Tabs } from '@/features/doctor/uci-ui';
import { getIcuHospitals } from '@/services/doctor/icu-api';

export default function HospitalsScreen() {
  const { patientId, service } = useLocalSearchParams<{ patientId?: string; service?: string }>();
  const hospitals = useQuery({ queryKey: ['doctor', 'uci', 'hospitals'], queryFn: getIcuHospitals });
  const home = () => router.dismissTo('/doctor' as never);
  const [tab, setTab] = useState('affiliated');
  return <Sheet title="Mis hospitales" onBack={() => router.back()} onClose={home} refreshing={hospitals.isRefetching}
    header={<Tabs values={[['affiliated', 'Adscritos'], ['requests', 'Solicitudes']]} value={tab} change={setTab} />}
    onRefresh={() => void hospitals.refetch()} footer={<Button label="Volver al inicio" kind="soft" onPress={home} />}>
    {tab === 'requests' ? <>
      <Note>Las invitaciones de hospitales aún no están disponibles.</Note>
    </> : <>
    {hospitals.isPending ? <Note>Consultando tus hospitales…</Note> : null}
    {hospitals.isError ? <><Note error>No pudimos consultar tus hospitales.</Note><Button label="Reintentar" kind="soft" onPress={() => void hospitals.refetch()} /></> : null}
    {hospitals.data?.hospitals.length === 0 ? <Note>Tu cuenta no tiene hospitales adscritos.</Note> : null}
    {hospitals.data?.hospitals.map(hospital => <MenuRow key={hospital.id} title={hospital.name}
      detail={[hospital.institution, hospital.can_request ? null : hospital.can_read ? 'Solo consulta' : 'Solicita acceso a UCI Pediátrica'].filter(Boolean).join(' · ')}
      onPress={hospital.can_read ? () => {
        const query = new URLSearchParams();
        if (patientId && /^\d+$/.test(patientId)) query.set('patientId', patientId);
        if (service === 'npt') query.set('service', service);
        goDoctor(`/doctor/uci/${hospital.id}?${query.toString()}`);
      } : undefined} />)}
    </>}
  </Sheet>;
}
