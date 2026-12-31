import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { DateField } from '@/components/ui/date-field';
import { captureUnit, capturePatient, componentStage, deliveryTimestamp, emptyPatient, fromCapture, initialNpt, isoDate, newPatientProblem, nptPayload, nptSteps, patientFromCapture,
  toCapture, type CapturePatient, type NptDraft } from '@/features/doctor/icu-form';
import { requestKey } from '@/features/doctor/mixture-form';
import { Button, Card, Choice, DataRow, Field, Heading, MenuRow, Note, Sheet, StepBar, uci } from '@/features/doctor/uci-ui';
import { ApiError, apiErrorMessage } from '@/services/api/client';
import { createIcuPatient, deleteIcuDraft, getIcuPatients, saveIcuDraft, submitIcuRequest, type IcuDraft, type IcuHospital, type IcuReview,
  type IcuService, type IcuSubmission, type NptCatalog, type NptMode } from '@/services/doctor/icu-api';

type Props = {
  hospital: IcuHospital; service: IcuService; serviceName: string; catalog?: NptCatalog; catalogError?: string; retryCatalog?: () => void;
  saved?: IcuDraft; preferredPatient?: string; onExit: () => void; onClose: () => void;
};
const sexLabels: Record<string, string> = { female: 'Femenino', male: 'Masculino', other: 'Otro' };

export function IcuFormScreen({ hospital, service, serviceName, catalog, catalogError, retryCatalog, saved, preferredPatient, onExit, onClose }: Props) {
  const client = useQueryClient();
  const [patient, setPatient] = useState<CapturePatient>(() => saved ? patientFromCapture(saved.capture) : emptyPatient);
  const [draft, setDraft] = useState<NptDraft>(() => saved ? fromCapture(saved.capture) : initialNpt({ id: 0, full_name: '', platform_number: null, birth_date: '', sex: null }));
  const [step, setStep] = useState(saved?.capture.step ?? 0);
  const [picking, setPicking] = useState(Boolean(preferredPatient));
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [review, setReview] = useState<IcuReview | null>(null);
  const [testimony, setTestimony] = useState('');
  const [duplicate, setDuplicate] = useState(false);
  const attempt = useRef<{ signature: string; key: string } | null>(null);
  const inFlight = useRef(false);
  const draftId = useRef(saved?.id);
  const isNpt = service === 'npt';
  const npt = isNpt && catalog;
  const locked = Boolean(attempt.current && message && !review && !duplicate);
  const finalStep = isNpt ? nptSteps.length : 1;
  const patients = useInfiniteQuery({
    queryKey: ['doctor', 'uci', 'patients', hospital.id, service, search],
    queryFn: ({ pageParam }) => getIcuPatients(hospital.id, service, search, pageParam),
    enabled: picking, initialPageParam: 1, getNextPageParam: page => page.next_page ?? undefined,
  });

  function setField(key: keyof Omit<NptDraft, 'components' | 'mode'>, value: string) {
    setDraft(current => ({ ...current, [key]: value }));
  }
  function changeMode(mode: NptMode) {
    setDraft(current => current.mode === mode ? current : { ...current, mode, components: {} });
  }
  function changeComponent(key: string, quantity: string, unit: string) {
    if (!/^\d*(?:[.,]\d{0,4})?$/.test(quantity)) return;
    setDraft(current => ({ ...current, components: { ...current.components, [key]: { quantity, unit } } }));
  }

  async function saveDraft() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    try {
      const saved = await saveIcuDraft(hospital.id, toCapture(draft, patient, step), draftId.current);
      draftId.current = saved.draft.id;
      await client.invalidateQueries({ queryKey: ['doctor', 'uci', 'drafts', hospital.id] });
      setMessage('Borrador guardado. Lo encuentras en Borradores.');
    } catch (error) {
      setMessage(apiErrorMessage(error, 'No fue posible guardar el borrador.'));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function next() {
    setMessage('');
    const problem = step === 0 ? newPatientProblem(patient) : '';
    if (problem) { setMessage(problem); return; }
    if (npt && step === 0 && (!draft.clinical_service.trim() || !(Number(draft.weight.replace(',', '.')) > 0))) {
      setMessage('Captura el servicio y el peso del paciente.'); return;
    }
    if (npt && step === 1 && ((Boolean(draft.infusion_hours) === Boolean(draft.infusion_rate)) || !(Number(draft.total_volume.replace(',', '.')) > 0))) {
      setMessage('Indica el tiempo o la velocidad de infusión (solo uno) y el volumen total.'); return;
    }
    if (!npt && (!reason.trim() || !deliveryTimestamp(draft.delivery_at))) {
      setMessage('Captura el motivo y elige la fecha y hora de entrega.'); return;
    }
    setStep(current => Math.min(finalStep, current + 1));
  }

  async function submit(confirmAdvisory = false, confirmDuplicate = false) {
    if (inFlight.current) return;
    if (!deliveryTimestamp(draft.delivery_at)) { setMessage('Elige la fecha y hora de entrega.'); return; }
    if (service === 'npt' && !npt) { setMessage('El catálogo del hospital aún no está disponible.'); return; }
    const problem = newPatientProblem(patient);
    if (problem) { setMessage(problem); return; }
    if (npt && !(nptPayload(draft, npt, 0).products as unknown[]).length) { setMessage('Agrega al menos un componente con cantidad y unidad válidas.'); return; }
    let patientId = patient.id;
    if (!patientId) {
      // Registered once, right before the first send; the server returns the same record on a retry.
      inFlight.current = true;
      setBusy(true);
      try {
        const created = await createIcuPatient(hospital.id, service, { first_name: patient.first_name.trim(), last_name: patient.last_name.trim(),
          birth_date: isoDate(patient.birth_date), sex: patient.sex || null, registration: draft.registration.trim() || null });
        patientId = created.patient.id;
        setPatient(capturePatient(created.patient));
      } catch (error) {
        setMessage(apiErrorMessage(error, 'No fue posible registrar al paciente.'));
        return;
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
    }
    let body: IcuSubmission = npt
      ? nptPayload(draft, npt, patientId)
      : { patient_id: patientId, reason: reason.trim(), delivery_at: deliveryTimestamp(draft.delivery_at) };
    const outstanding = attempt.current;
    if (confirmAdvisory || (confirmDuplicate && review?.receipt)) {
      if (!review?.receipt || !testimony.trim()) { setMessage('Escribe el testimonio antes de confirmar.'); return; }
      body = { ...body, review_receipt: review.receipt, review_acknowledged: true, review_testimony: testimony.trim() };
    }
    if (confirmDuplicate) body = { ...body, confirm_duplicate: true };
    if (outstanding && !confirmAdvisory && !confirmDuplicate) body = JSON.parse(outstanding.signature) as IcuSubmission;
    const signature = JSON.stringify(body);
    const key = outstanding?.signature === signature ? outstanding.key : requestKey();
    attempt.current = { signature, key };
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    try {
      const result = await submitIcuRequest(hospital.id, service, body, key);
      if (result.review) {
        attempt.current = null;
        setDuplicate(false);
        setReview(result.review);
        setTestimony('');
        return;
      }
      if (draftId.current) await deleteIcuDraft(hospital.id, draftId.current).catch(() => undefined);
      void client.invalidateQueries({ queryKey: ['doctor', 'uci', 'drafts', hospital.id] });
      await client.invalidateQueries({ queryKey: ['doctor', 'uci', 'requests', hospital.id, service] });
      void client.invalidateQueries({ queryKey: ['doctor', 'requests'] });
      router.replace(`/doctor/uci/${hospital.id}?service=${service}&order=${result.request.id}` as never);
    } catch (error) {
      if (error instanceof ApiError && [401, 403, 404, 422].includes(error.status)) attempt.current = null;
      const fields = error instanceof ApiError ? error.details?.fields as Record<string, string[]> | undefined : undefined;
      setDuplicate(Boolean(fields?.duplicate));
      setMessage(apiErrorMessage(error, 'No fue posible confirmar el envío.'));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (picking) {
    const entries = [...(patients.data?.pages.flatMap(page => page.patients) ?? [])];
    if (preferredPatient) entries.sort((a, b) => Number(String(b.id) === preferredPatient) - Number(String(a.id) === preferredPatient));
    return <Sheet title={hospital.name} subtitle="Pacientes del hospital" onBack={() => setPicking(false)} onClose={onClose}>
      <Card><Field label="Buscar" placeholder="Nombre o ID Klini" value={searchInput} onChangeText={setSearchInput} returnKeyType="search"
        onSubmitEditing={() => setSearch(searchInput.trim())} /></Card>
      <Button label="Buscar paciente" kind="soft" onPress={() => setSearch(searchInput.trim())} />
      {patients.isPending ? <Note>Consultando pacientes…</Note> : patients.isError ? <Note error>No se pudo consultar el catálogo de pacientes.</Note> :
        !entries.length ? <Note>No hay pacientes con esa búsqueda.</Note> : null}
      {entries.map(entry => <MenuRow key={entry.id} title={entry.full_name} detail={entry.platform_number}
        onPress={() => { setPatient(capturePatient(entry)); if (!draft.registration) setField('registration', entry.platform_number ?? ''); setPicking(false); setMessage(''); }} />)}
      {patients.hasNextPage ? <Button label="Ver más pacientes" kind="link" onPress={() => void patients.fetchNextPage()} /> : null}
    </Sheet>;
  }

  const details = npt ? nptPayload(draft, npt, patient.id ?? 0) : null;
  const review_ = step === finalStep;
  const registered = Boolean(patient.id);
  const patientName = `${patient.first_name} ${patient.last_name}`.trim();
  const field = (label: string, key: keyof Omit<NptDraft, 'components' | 'mode'>, unit?: string) =>
    <Field label={label} unit={unit} value={draft[key]} onChangeText={value => setField(key, value)} editable={!busy && !locked}
      keyboardType={unit ? 'decimal-pad' : 'default'} />;
  const delivery = <DateField label="Entrega*" variant="row" format="datetime" futureOnly value={draft.delivery_at} disabled={busy || locked}
    onChange={value => setField('delivery_at', value)} />;
  const person = (label: string, key: 'first_name' | 'last_name') =>
    <Field label={label} value={patient[key]} editable={!registered && !busy && !locked}
      onChangeText={value => setPatient(current => ({ ...current, [key]: value }))} />;
  const heading = review_ ? 'Revisar solicitud' : isNpt ? nptSteps[step] : 'Solicitud';
  const goBack = () => { if (busy || locked) return; setMessage(''); setReview(null); setDuplicate(false); if (step > 0) setStep(step - 1); else onExit(); };
  const send = duplicate ? { label: 'Confirmar otra solicitud', press: () => void submit(false, true), disabled: false }
    : locked ? { label: 'Reintentar el mismo envío', press: () => void submit(), disabled: false }
      : review?.completed && review.receipt ? { label: 'Enviar de todos modos', press: () => void submit(true), disabled: !testimony.trim() }
        : { label: 'Enviar', press: () => void submit(), disabled: Boolean(review) || (isNpt && (!npt || !npt.doctor.professional_license)) };
  const sections = isNpt ? nptSteps : [];

  return <Sheet title={hospital.name} subtitle={serviceName} onClose={onClose} scrollKey={String(step)}
    action={isNpt && !review_ ? <Button label="Guardar borrador" kind="link" disabled={busy || locked} onPress={() => void saveDraft()} /> : undefined}
    header={isNpt ? <StepBar labels={nptSteps} current={step} onStep={index => { if (!busy && !locked) { setMessage(''); setReview(null); setStep(index); } }} /> : undefined}
    footer={<>
      <Button label={step > 0 ? 'Atrás' : 'Salir'} kind="link" disabled={busy || locked} onPress={goBack} />
      {review_ && isNpt ? <Button label="Guardar borrador" kind="soft" disabled={busy || locked} onPress={() => void saveDraft()} /> : null}
      {review_ ? <Button label={busy ? 'Enviando…' : send.label} grow disabled={busy || send.disabled} onPress={send.press} /> :
        <Button label={step === finalStep - 1 ? 'Revisar solicitud' : 'Continuar'} grow disabled={busy} onPress={next} />}
    </>}>
    <Heading>{heading}</Heading>
    {step > 0 ? <Note>{patientName}{draft.bed ? ` · Cama ${draft.bed}` : ''}</Note> : <Note>* Campos obligatorios</Note>}

    {step === 0 ? <>
      <Card>
        {registered ? <Field label="Paciente" value={patient.first_name} editable={false} /> : <>{person('Nombre*', 'first_name')}{person('Apellidos*', 'last_name')}</>}
        <DateField label="Fecha de nacimiento*" variant="row" format="dmy" pastOnly value={patient.birth_date} disabled={registered || busy || locked}
          onChange={birth_date => setPatient(current => ({ ...current, birth_date }))} />
        {registered ? <Field label="Sexo" value={sexLabels[patient.sex] ?? 'No registrado'} editable={false} /> :
          <Choice label="Sexo" values={Object.entries(sexLabels)} value={patient.sex} change={sex => setPatient(current => ({ ...current, sex }))} />}
      </Card>
      <Button label={registered ? 'Cambiar o capturar otro paciente' : 'Elegir paciente del hospital'} kind="soft" disabled={busy || locked}
        onPress={() => { if (registered) setPatient(emptyPatient); else setPicking(true); }} />
      {isNpt ? <>
        <Card>{field('Servicio*', 'clinical_service')}{field('Cama', 'bed')}{field('Piso', 'floor')}{field('Registro', 'registration')}</Card>
        <Card>{field('Diagnóstico', 'diagnosis')}{field('Peso*', 'weight', 'kg')}</Card>
      </> : <Card>
        <Field label="Motivo*" multiline maxLength={1000} value={reason} onChangeText={setReason} />
        {delivery}
      </Card>}
    </> : null}

    {isNpt && step > 0 && !review_ && !npt ? <>
      <Note error={Boolean(catalogError)}>{catalogError ?? 'Consultando el catálogo del hospital…'}</Note>
      {catalogError && retryCatalog ? <Button label="Reintentar catálogo" kind="soft" onPress={retryCatalog} /> : null}
    </> : null}

    {npt && step === 1 ? <>
      <Card>
        <Choice label="Vía de administración" values={[['Central', 'Central'], ['Periferica', 'Periférica']]} value={draft.route} change={value => setField('route', value)} />
        <Choice label="Tipo de NPT*" values={Object.entries(npt.modes)} value={draft.mode} change={mode => changeMode(mode as NptMode)} />
        <Choice label="Equipo de infusión" values={[['No', 'No'], ['Si', 'Sí']]} value={draft.infusion_set} change={value => setField('infusion_set', value)} />
      </Card>
      <Card>{field('Tiempo de infusión', 'infusion_hours', 'h')}{field('Velocidad de infusión', 'infusion_rate', 'mL/h')}
        {field('Sobrellenado', 'overfill', 'mL')}{field('Volumen total*', 'total_volume', 'mL')}</Card>
      <Note>Al cambiar el tipo de NPT se limpian las cantidades de los componentes. Indica tiempo o velocidad, solo uno.</Note>
    </> : null}

    {npt && step > 1 && !review_ ? (() => {
      const items = npt.items.filter(item => componentStage(item) === step && item.capture_units[draft.mode]?.length);
      return items.length ? <Card>{items.map(item => {
        const line = draft.components[item.key];
        const unit = captureUnit(item, draft.mode, line?.unit);
        return <View key={item.key}>
          <Field label={item.name} unit={unit === 'ml' ? 'mL' : unit} value={line?.quantity ?? ''} keyboardType="decimal-pad" editable={!busy && !locked}
            onChangeText={value => changeComponent(item.key, value, unit)} />
          {item.capture_units[draft.mode].length > 1 ? <Choice label="Unidad" values={item.capture_units[draft.mode].map(value => [value, value === 'ml' ? 'mL' : value])}
            value={unit} change={value => changeComponent(item.key, '', value)} /> : null}
        </View>;
      })}</Card> : <Note>No hay componentes de este grupo habilitados para el tipo de NPT seleccionado.</Note>;
    })() : null}

    {npt && step === finalStep - 1 ? <>
      <Text style={{ color: uci.navy, fontWeight: '800', fontSize: 17 }}>Resumen de la solicitud</Text>
      <Card>{sections.map((title, index) => <MenuRow key={title} title={title} onPress={() => { setMessage(''); setStep(index); }} />)}</Card>
    </> : null}

    {review_ ? <>
      <Card>
        <MenuRow title="Paciente" onPress={() => { if (!busy && !locked) { setReview(null); setStep(0); } }} />
        <DataRow label="Nombre" value={patientName} /><DataRow label="Fecha de nacimiento" value={patient.birth_date} />
        <DataRow label="Sexo" value={sexLabels[patient.sex]} />
        {isNpt ? <><DataRow label="Servicio" value={draft.clinical_service} /><DataRow label="Cama" value={draft.bed} /><DataRow label="Piso" value={draft.floor} />
          <DataRow label="Registro" value={draft.registration} /><DataRow label="Diagnóstico" value={draft.diagnosis} /><DataRow label="Peso" value={`${draft.weight} kg`} /></> :
          <><DataRow label="Motivo" value={reason} /><DataRow label="Entrega" value={draft.delivery_at} /></>}
      </Card>
      {npt && details ? <>
        <Card>
          <MenuRow title="Infusión" onPress={() => { if (!busy && !locked) { setReview(null); setStep(1); } }} />
          <DataRow label="Vía de administración" value={draft.route === 'Periferica' ? 'Periférica' : 'Central'} />
          <DataRow label="Tipo de NPT" value={npt.modes[draft.mode]} />
          <DataRow label="Infusión" value={draft.infusion_hours ? `${draft.infusion_hours} h` : `${draft.infusion_rate} mL/h`} />
          <DataRow label="Equipo de infusión" value={draft.infusion_set === 'Si' ? 'Sí' : 'No'} />
          <DataRow label="Sobrellenado" value={draft.overfill && `${draft.overfill} mL`} /><DataRow label="Volumen total" value={`${draft.total_volume} mL`} />
        </Card>
        <Card>
          <MenuRow title="Componentes" onPress={() => { if (!busy && !locked) { setReview(null); setStep(2); } }} />
          {details.products.length ? details.products.map(line => <DataRow key={line.key} label={npt.items.find(item => item.key === line.key)?.name ?? ''}
            value={`${line.quantity} ${line.unit === 'ml' ? 'mL' : line.unit}`} />) : <Note>Sin componentes agregados</Note>}
        </Card>
        <Card>{delivery}{field('Observaciones', 'notes')}</Card>
        <Note>Responsable: {npt.doctor.name}. Se envía a MezclasPro y queda en UCI Pediátrica de este hospital.</Note>
        {!npt.doctor.professional_license ? <Note error>La cuenta médica necesita una cédula profesional para enviar.</Note> : null}
      </> : isNpt ? <Note error={Boolean(catalogError)}>{catalogError ?? 'Consultando el catálogo del hospital…'}</Note> :
        <Note>Se registra en la pestaña {serviceName} de UCI Pediátrica. No se envía a MezclasPro.</Note>}
    </> : null}

    {review ? <Card>
      <Text style={{ color: uci.navy, fontWeight: '800', paddingVertical: 8 }}>{review.completed && review.receipt ? 'Advertencias no bloqueantes' : 'MezclasPro no autorizó el envío con esta revisión'}</Text>
      {review.findings.map((finding, index) => <View key={index}>
        {finding.message ? <Note>{finding.message}</Note> : null}
        {finding.suggestion ? <Note>Recomendación: {finding.suggestion}</Note> : null}
      </View>)}
      {review.completed && review.receipt ? <Field label="Testimonio del médico" multiline maxLength={500} value={testimony} onChangeText={setTestimony} editable={!busy && !locked} /> : null}
    </Card> : null}
    {message ? <Note error={!message.startsWith('Borrador guardado')}>{message}</Note> : null}
    {busy ? <Note>{isNpt ? 'Procesando con MezclasPro…' : 'Registrando…'}</Note> : null}
  </Sheet>;
}
