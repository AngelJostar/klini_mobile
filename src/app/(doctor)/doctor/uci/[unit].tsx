import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler } from 'react-native';

import { formatDoctorDate } from '@/features/doctor/doctor-ui';
import { IcuFormScreen } from '@/features/doctor/icu-form-screen';
import { statusLabel } from '@/features/doctor/status-label';
import { Button, Card, DataRow, Heading, MenuRow, Note, Sheet } from '@/features/doctor/uci-ui';
import { apiErrorMessage } from '@/services/api/client';
import { getIcuCatalog, getIcuDrafts, getIcuHospitals, getIcuRequest, getIcuRequests, type IcuDraft, type IcuService } from '@/services/doctor/icu-api';

const services: IcuService[] = ['npt', 'nitric', 'biomed', 'lab'];
type Page = 'hospital' | 'services' | 'information' | 'service' | 'calculator' | 'new' | 'sent' | 'drafts';

export default function IcuHospitalScreen() {
  const params = useLocalSearchParams<{ unit: string; service?: IcuService; patientId?: string; order?: string }>();
  const unit = Number(params.unit);
  const initialService = services.includes(params.service as IcuService) ? params.service! : null;
  const [service, setService] = useState<IcuService | null>(initialService);
  const [page, setPage] = useState<Page>(Number(params.order) ? 'sent' : params.patientId && initialService ? 'new' : initialService ? 'service' : 'hospital');
  const [selectedOrder, setSelectedOrder] = useState(Number(params.order) || 0);
  const [draft, setDraft] = useState<IcuDraft | undefined>();
  const directory = useQuery({ queryKey: ['doctor', 'uci', 'hospitals'], queryFn: getIcuHospitals });
  const hospital = directory.data?.hospitals.find(item => item.id === unit && item.can_read);
  const serviceName = service ? directory.data?.services[service] : undefined;
  const canCapture = Boolean(hospital?.can_request && service && (service !== 'npt' || hospital.npt_linked));
  const blocked = !hospital?.can_request ? 'Solo consulta. Solicita acceso de Operación.'
    : service === 'npt' && !hospital.npt_linked ? 'El hospital debe vincularse con MezclasPro desde Klini Web.' : null;
  const catalog = useQuery({
    queryKey: ['doctor', 'uci', 'catalog', unit], queryFn: () => getIcuCatalog(unit), enabled: canCapture && service === 'npt' && page === 'new',
  });
  const sent = useInfiniteQuery({
    queryKey: ['doctor', 'uci', 'requests', unit, service],
    queryFn: ({ pageParam }) => getIcuRequests(unit, service!, pageParam),
    enabled: Boolean(hospital && service && page === 'sent' && !selectedOrder),
    initialPageParam: 1, getNextPageParam: next => next.next_page ?? undefined, refetchInterval: 15_000,
  });
  const drafts = useQuery({ queryKey: ['doctor', 'uci', 'drafts', unit], queryFn: () => getIcuDrafts(unit), enabled: canCapture && page === 'drafts' });
  const detail = useQuery({
    queryKey: ['doctor', 'uci', 'detail', unit, service, selectedOrder], queryFn: () => getIcuRequest(unit, service!, selectedOrder),
    enabled: Boolean(hospital && service && selectedOrder > 0), refetchInterval: 15_000,
  });

  // The same route also receives the confirmed order after navigation from its form.
  useEffect(() => {
    if (Number(params.order) > 0) {
      setSelectedOrder(Number(params.order));
      setPage('sent');
      setDraft(undefined);
    }
  }, [params.order]);

  const back = useCallback(() => {
    if (selectedOrder) { setSelectedOrder(0); setPage('sent'); }
    else if (page === 'calculator' || page === 'new' || page === 'sent' || page === 'drafts') { setDraft(undefined); setPage('service'); }
    else if (page === 'service') setPage('services');
    else if (page === 'services' || page === 'information') setPage('hospital');
    else router.back();
  }, [page, selectedOrder]);
  useFocusEffect(useCallback(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => subscription.remove();
  }, [back]));
  const close = () => router.dismissTo('/doctor' as never);
  const footer = <Button label="Volver al inicio" kind="soft" onPress={close} />;

  if (!hospital) return <Sheet title="Hospital" onBack={() => router.back()} onClose={close}>
    <Note error={!directory.isPending}>{directory.isPending ? 'Consultando…' : 'Este hospital no está disponible para tu cuenta.'}</Note>
    {directory.isError ? <Button label="Reintentar" kind="soft" onPress={() => void directory.refetch()} /> : null}
  </Sheet>;

  if (page === 'hospital' || page === 'information') return <Sheet title={hospital.name} subtitle={page === 'hospital' ? 'Menú general' : 'Información general'}
    onBack={back} onClose={close} footer={footer}>
    {page === 'hospital' ? <>
      <MenuRow title="Servicios integrales" onPress={() => setPage('services')} />
      <MenuRow title="Información general" onPress={() => setPage('information')} />
    </> : <Card>
      <DataRow label="Hospital" value={hospital.name} /><DataRow label="Institución" value={hospital.institution} />
      <DataRow label="Tu acceso" value={hospital.can_request ? 'Operación' : 'Solo consulta'} />
      <DataRow label="Central de mezclas" value={hospital.npt_linked ? 'Vinculada' : 'Sin vínculo'} />
    </Card>}
  </Sheet>;

  if (page === 'services' || !service || !serviceName) return <Sheet title={hospital.name} subtitle="Servicios integrales" onBack={back} onClose={close} footer={footer}>
    {services.map(key => <MenuRow key={key} title={key === 'npt' ? 'Central de mezclas Nutrición Parenteral' : directory.data!.services[key]}
      onPress={() => { setService(key); setPage('service'); }} />)}
  </Sheet>;

  if (page === 'new' && canCapture) return <IcuFormScreen key={draft?.id ?? 'new'} hospital={hospital} service={service} serviceName={serviceName}
    catalog={catalog.data} catalogError={catalog.isError ? apiErrorMessage(catalog.error, 'No se pudo consultar el catálogo del hospital.') : undefined}
    retryCatalog={() => void catalog.refetch()} saved={draft} preferredPatient={params.patientId} onExit={back} onClose={close} />;

  if (selectedOrder) {
    const order = detail.data?.request;
    return <Sheet title={hospital.name} subtitle={serviceName} onBack={back} onClose={close} refreshing={detail.isRefetching}
      onRefresh={() => void detail.refetch()} footer={<Button label="Volver a solicitudes enviadas" grow onPress={back} />}>
      <Heading>{service === 'npt' ? 'Solicitud de mezcla' : 'Solicitud'}</Heading>
      {detail.isPending ? <Note>Consultando la solicitud…</Note> : detail.isError ? <Note error>No pudimos consultar la solicitud.</Note> : null}
      {order ? <>
        <Card>
          <DataRow label="Folio" value={order.folio} /><DataRow label="Paciente" value={order.patient} /><DataRow label="Estado" value={order.status_label} />
          {order.integration ? <DataRow label="MezclasPro" value={[order.integration.status_label, order.integration.request_id].filter(Boolean).join(' · ')} /> : null}
          <DataRow label="Entrega" value={formatDoctorDate(order.delivery_at)} />
          {order.reason ? <DataRow label="Motivo" value={order.reason} /> : null}
        </Card>
        <Note>Se actualiza automáticamente mientras consultas la solicitud.</Note>
        {order.events?.map((event, index) => <MenuRow key={index} title={statusLabel(event.status)} detail={formatDoctorDate(event.occurred_at)} />)}
      </> : null}
    </Sheet>;
  }

  if (page === 'sent') {
    const entries = sent.data?.pages.flatMap(next => next.requests) ?? [];
    return <Sheet title={hospital.name} subtitle="Solicitudes enviadas" onBack={back} onClose={close} footer={footer}
      refreshing={sent.isRefetching} onRefresh={() => void sent.refetch()}>
      {sent.isPending ? <Note>Consultando solicitudes…</Note> : sent.isError ? <Note error>No pudimos consultar las solicitudes.</Note> :
        !entries.length ? <Note>Aún no hay solicitudes enviadas.</Note> : null}
      {entries.map(order => <MenuRow key={order.id} title={order.patient ?? order.folio} detail={`${formatDoctorDate(order.requested_at)} · ${order.status_label}`}
        right="Ver solicitud" onPress={() => setSelectedOrder(order.id)} />)}
      {sent.hasNextPage ? <Button label="Ver más solicitudes" kind="link" onPress={() => void sent.fetchNextPage()} /> : null}
    </Sheet>;
  }

  if (page === 'drafts') return <Sheet title={hospital.name} subtitle="Borradores" onBack={back} onClose={close} footer={footer}>
    {drafts.isPending ? <Note>Consultando borradores…</Note> : drafts.isError ? <Note error>No pudimos consultar tus borradores.</Note> :
      !drafts.data?.drafts.length ? <Note>Aún no hay borradores.</Note> : null}
    {drafts.data?.drafts.map(entry => <MenuRow key={entry.id}
      title={[entry.capture.patient.first_name, entry.capture.patient.last_name].filter(Boolean).join(' ') || 'Sin paciente'}
      detail={formatDoctorDate(entry.updated_at)} right="Ver/Editar" onPress={() => { setDraft(entry); setPage('new'); }} />)}
  </Sheet>;

  if (page === 'calculator') return <Sheet title={hospital.name} subtitle="Calcular NPT" onBack={back} onClose={close} footer={footer}>
    <Note>El cálculo clínico de NPT aún no está disponible.</Note>
    <MenuRow title="Ver borradores" detail={blocked} onPress={canCapture ? () => setPage('drafts') : undefined} />
  </Sheet>;

  return <Sheet title={hospital.name} subtitle={service === 'npt' ? 'Central de mezclas Nutrición Parenteral' : serviceName} onBack={back} onClose={close} footer={footer}>
    {service === 'npt' ? <MenuRow title="Calcular NPT" onPress={() => setPage('calculator')} /> : null}
    <MenuRow title={service === 'npt' ? 'Nueva solicitud de mezcla' : 'Nueva solicitud'} detail={blocked}
      onPress={canCapture ? () => { setDraft(undefined); setPage('new'); } : undefined} />
    <MenuRow title="Solicitudes enviadas" onPress={() => setPage('sent')} />
    {service === 'npt' ? <MenuRow title="Borradores" detail={blocked} onPress={canCapture ? () => setPage('drafts') : undefined} /> : null}
  </Sheet>;
}
