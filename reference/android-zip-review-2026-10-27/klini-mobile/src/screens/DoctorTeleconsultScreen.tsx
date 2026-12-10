import React, { useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import TeleconsultPopup from '../components/TeleconsultPopup';
import DoctorDemoDetails from '../components/DoctorDemoDetails';
import { colors, Icon } from '../components/ui';
import { createDoctorDemoModules, type DoctorDemoAppointment, type DoctorDemoItem } from '../domain/doctorDemo';
import { addDays, localDateTime, parseDate, toISO, todayISO } from '../domain/dates';

type AppointmentItem = DoctorDemoItem & { appointment: DoctorDemoAppointment };
type Page = 'list' | 'detail' | 'prepare' | 'room' | 'book';
type Tab = 'scheduled' | 'history';
const isTeleconsult = (item: DoctorDemoItem): item is AppointmentItem => item.appointment?.mode === 'Teleconsulta';
const dateText = (date: string) => parseDate(date).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const inputDate = (iso: string) => iso.split('-').reverse().join('/');

function initials(item: DoctorDemoItem) {
  return item.initials || item.title.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('');
}

function PatientAvatar({ item, large = false }: { item: DoctorDemoItem; large?: boolean }) {
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[s.avatar, large && s.avatarLarge]}>
    <Text style={[s.initials, large && s.initialsLarge]}>{initials(item)}</Text>
  </View>;
}

/** Read-only design appointments and an in-memory sample room; no calls or patient records. */
export default function DoctorTeleconsultScreen({ onClose }: { onClose: () => void }) {
  const catalogue = useMemo(() => createDoctorDemoModules(), []);
  const [items, setItems] = useState<AppointmentItem[]>(() => catalogue['professional-teleconsult'].items.filter(isTeleconsult));
  const [tab, setTab] = useState<Tab>('scheduled');
  const [page, setPage] = useState<Page>('list');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [patientId, setPatientId] = useState(catalogue['professional-patients'].items[0]?.id ?? '');
  const [dateDraft, setDateDraft] = useState(() => inputDate(addDays(todayISO(), 1)));
  const [timeDraft, setTimeDraft] = useState('10:00');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const sequence = useRef(0);
  const bookingOpen = useRef(false);
  const selected = items.find(item => item.id === selectedId);
  const visible = items.filter(item => tab === 'scheduled' ? item.appointment.status === 'scheduled' : item.appointment.status !== 'scheduled')
    .sort((a, b) => (tab === 'scheduled' ? 1 : -1) * `${a.appointment.date} ${a.appointment.time}`.localeCompare(`${b.appointment.date} ${b.appointment.time}`));
  const back = () => {
    Keyboard.dismiss();
    if (page === 'room') setPage('prepare');
    else if (page !== 'list') { bookingOpen.current = false; setPage('list'); setError(''); }
    else onClose();
  };
  const openBooking = () => {
    Keyboard.dismiss(); bookingOpen.current = true; setError(''); setNotice('');
    setDateDraft(inputDate(addDays(todayISO(), 1))); setTimeDraft('10:00'); setPage('book');
  };
  const openAppointment = (item: AppointmentItem, next: 'detail' | 'prepare') => { setSelectedId(item.id); setPage(next); setNotice(''); };

  function saveBooking() {
    if (!bookingOpen.current) return;
    const patient = catalogue['professional-patients'].items.find(item => item.id === patientId);
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dateDraft.trim());
    const date = match ? `${match[3]}-${match[2]}-${match[1]}` : '';
    if (!patient) { setError('Selecciona un paciente de ejemplo.'); return; }
    if (!match || toISO(parseDate(date)) !== date) { setError('Escribe una fecha válida con el formato DD/MM/AAAA.'); return; }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(timeDraft.trim())) { setError('Escribe la hora con el formato HH:mm.'); return; }
    const time = timeDraft.trim();
    const start = localDateTime(date, time).getTime();
    if (start <= Date.now()) { setError('Elige una fecha y hora futuras.'); return; }
    if ([...catalogue['professional-agenda'].items, ...items].some(item => {
      const appointment = item.appointment;
      if (!appointment || appointment.status !== 'scheduled') return false;
      const existing = localDateTime(appointment.date, appointment.time).getTime();
      return start < existing + appointment.durationMinutes * 60_000 && start + 30 * 60_000 > existing;
    })) { setError('Ese horario coincide con otra cita de ejemplo. Elige otro.'); return; }
    bookingOpen.current = false;
    sequence.current += 1;
    const entry: AppointmentItem = {
      id: `demo-teleconsult-local-${sequence.current}`, title: patient.title, subtitle: 'Consulta por videollamada',
      meta: `${dateText(date)} · ${time}`, icon: 'videocam-outline', initials: initials(patient), category: 'Próximas',
      status: 'Confirmada', statusTone: 'teal',
      appointment: { date, time, durationMinutes: 30, mode: 'Teleconsulta', status: 'scheduled', confirmed: true },
      details: [{ label: 'Paciente', value: patient.title }, { label: 'Fecha', value: dateText(date) }, { label: 'Hora', value: `${time} · 30 min` }, { label: 'Modalidad', value: 'Teleconsulta' }, { label: 'Sala', value: 'Sala de ejemplo' }],
    };
    setItems(current => [...current, entry]); setTab('scheduled'); setPage('list'); setError('');
    setNotice('Cita de ejemplo agregada.'); Keyboard.dismiss();
  }

  const title = page === 'book' ? 'Agendar cita' : page === 'prepare' ? 'Preparar teleconsulta' : page === 'room' ? 'Sala de ejemplo' : 'Teleconsulta';
  const footer = <View style={s.footer}>
    {page === 'list' && <Pressable testID="doctor-teleconsult-book" accessibilityRole="button" onPress={openBooking} style={s.bookAnother}>
      <Icon name="plus" size={20} color={colors.teal} /><Text style={s.bookAnotherText}>Agendar cita</Text>
    </Pressable>}
    {page === 'book' && <Pressable testID="doctor-teleconsult-book-save" accessibilityRole="button" onPress={saveBooking} style={s.primary}><Text style={s.primaryText}>Guardar cita de ejemplo</Text></Pressable>}
    {page === 'prepare' && selected && <Pressable testID="doctor-teleconsult-enter-room" accessibilityRole="button" onPress={() => setPage('room')} style={s.primary}><Text style={s.primaryText}>Entrar a la sala de ejemplo</Text></Pressable>}
    {page === 'room' && <Pressable testID="doctor-teleconsult-leave-room" accessibilityRole="button" onPress={() => setPage('list')} style={s.primary}><Text style={s.primaryText}>Salir de la sala</Text></Pressable>}
    <Text testID="doctor-teleconsult-disclaimer" style={s.disclaimer}>Datos de ejemplo</Text>
  </View>;

  return <TeleconsultPopup title={title} titleTestID="doctor-module-title" onClose={onClose} onBack={back}
    contentKey={`${page}-${tab}-${selectedId ?? ''}`} footer={footer} avoidKeyboard={page === 'book'}>
    <View testID="doctor-module-professional-teleconsult">
      {page === 'list' && <View testID="doctor-teleconsult-list">
        <View style={s.segment} accessibilityRole="tablist">{([{ value: 'scheduled', label: 'Próximas' }, { value: 'history', label: 'Anteriores' }] as const).map(option => <Pressable
          key={option.value} testID={`doctor-teleconsult-tab-${option.value}`} accessibilityRole="tab" accessibilityState={{ selected: tab === option.value }} aria-selected={tab === option.value}
          onPress={() => { setTab(option.value); setNotice(''); }} style={[s.segmentTab, tab === option.value && s.segmentActive]}>
          <Text style={[s.segmentText, tab === option.value && s.segmentTextActive]}>{option.label}</Text>
        </Pressable>)}</View>
        {!!notice && <Text testID="doctor-teleconsult-notice" accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>}
        {!visible.length && <View style={s.empty}><Text style={s.patientName}>{tab === 'scheduled' ? 'No hay próximas teleconsultas' : 'No hay teleconsultas anteriores'}</Text></View>}
        {visible.map((item, index) => {
          const appointment = item.appointment;
          const status = appointment.status === 'cancelled' ? 'Cancelada' : appointment.status === 'completed' ? 'Completada' : appointment.confirmed ? 'Confirmada' : 'Por confirmar';
          return <View key={item.id} testID={`doctor-teleconsult-card-${item.id}`} style={s.appointment}>
            <Text style={s.nextLabel}>{tab === 'scheduled' ? index === 0 ? 'Próxima cita' : 'Cita programada' : 'Cita anterior'}</Text>
            <View style={s.dateRow}><Text style={s.dateText}>{dateText(appointment.date)}</Text><Text style={s.time}>{appointment.time} h</Text></View>
            <View style={s.patientRow}>
              <Pressable testID={`doctor-teleconsult-appointment-${item.id}`} accessibilityRole="button" accessibilityLabel={`Ver teleconsulta con ${item.title}`}
                onPress={() => openAppointment(item, 'detail')} style={s.patientDetails}>
                <PatientAvatar item={item} /><View style={s.flex}><Text style={s.patientName}>{item.title}</Text><Text style={s.patientSubtitle}>Paciente · {appointment.durationMinutes} min</Text></View>
              </Pressable>
              {appointment.status === 'scheduled' && <Pressable testID={`doctor-teleconsult-join-${item.id}`} accessibilityRole="button" accessibilityLabel={`Unirse a la teleconsulta de ejemplo con ${item.title}`}
                onPress={() => openAppointment(item, 'prepare')} style={({ pressed }) => [s.joinTarget, pressed && s.pressed]}><View style={s.joinButton}><Text style={s.joinText}>Unirse</Text></View></Pressable>}
            </View>
            <View style={s.statusRow}><Text style={s.reference}>{item.details.find(field => field.label === 'Expediente')?.value ?? 'Consulta de ejemplo'}</Text>
              <View style={s.statusLine}><View style={[s.statusDot, appointment.status === 'cancelled' && s.cancelledDot, !appointment.confirmed && appointment.status === 'scheduled' && s.pendingDot]} />
                <Text style={[s.statusText, appointment.status === 'cancelled' && s.cancelled, !appointment.confirmed && appointment.status === 'scheduled' && s.pending]}>{status}</Text>
              </View>
            </View>
          </View>;
        })}
      </View>}
      {page === 'detail' && selected && <DoctorDemoDetails item={selected} />}
      {page === 'prepare' && selected && <View testID="doctor-teleconsult-prepare" style={s.preparation}>
        <PatientAvatar item={selected} large /><Text accessibilityRole="header" style={s.largeTitle}>{selected.title}</Text>
        <Text style={s.body}>{dateText(selected.appointment.date)} · {selected.appointment.time} h</Text>
        <View style={s.demoNote}><Icon name="videocam-outline" color={colors.tealDark} size={24} /><Text style={[s.body, s.flex]}>Explora la sala de demostración para revisar su diseño.</Text></View>
      </View>}
      {page === 'room' && selected && <View testID="doctor-teleconsult-room" style={s.room}>
        <View style={s.roomIdentity}><PatientAvatar item={selected} large /><Text accessibilityRole="header" style={s.roomName}>{selected.title}</Text><Text style={s.roomCaption}>Teleconsulta de ejemplo</Text></View>
        <View style={s.roomStatus}><Icon name="videocam-off-outline" color={colors.tealDark} size={22} /><Text style={s.body}>Vista de demostración</Text></View>
      </View>}
      {page === 'book' && <View testID="doctor-teleconsult-book-form" style={s.form}>
        <Text style={s.body}>Elige un paciente y un horario para esta demostración.</Text>
        <Text style={s.fieldLabel}>Paciente</Text>
        <View style={s.patients}>{catalogue['professional-patients'].items.map(patient => <Pressable key={patient.id}
          testID={`doctor-teleconsult-book-patient-${patient.id}`} accessibilityRole="button" accessibilityState={{ selected: patientId === patient.id }} aria-pressed={patientId === patient.id}
          onPress={() => { setPatientId(patient.id); setError(''); }} style={[s.patientOption, patientId === patient.id && s.patientOptionActive]}>
          <Text style={[s.patientOptionText, patientId === patient.id && s.patientOptionTextActive]}>{patient.title}</Text>
        </Pressable>)}</View>
        <Text style={s.fieldLabel}>Fecha</Text><TextInput testID="doctor-teleconsult-book-date" accessibilityLabel="Fecha de la cita, DD/MM/AAAA" value={dateDraft} onChangeText={value => { setDateDraft(value); setError(''); }} placeholder="DD/MM/AAAA" keyboardType="numbers-and-punctuation" maxLength={10} style={s.input} />
        <Text style={s.fieldLabel}>Hora</Text><TextInput testID="doctor-teleconsult-book-time" accessibilityLabel="Hora de la cita, HH:mm" value={timeDraft} onChangeText={value => { setTimeDraft(value); setError(''); }} placeholder="HH:mm" keyboardType="numbers-and-punctuation" maxLength={5} style={s.input} />
        <Text style={s.body}>Duración · 30 minutos</Text>
        {!!error && <Text testID="doctor-teleconsult-book-error" accessibilityRole="alert" style={s.error}>{error}</Text>}
      </View>}
    </View>
  </TeleconsultPopup>;
}

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  segment: { flexDirection: 'row', alignSelf: 'center', backgroundColor: '#EAF0F5', borderRadius: 22, padding: 3, marginTop: 6, marginBottom: 24 },
  segmentTab: { minHeight: 32, minWidth: 98, alignItems: 'center', justifyContent: 'center', borderRadius: 19 },
  segmentActive: { backgroundColor: colors.white, boxShadow: '0 1px 3px rgba(8,36,65,.12)' },
  segmentText: { fontSize: 12, color: '#52749A' },
  segmentTextActive: { color: colors.navy, fontWeight: '600' },
  appointment: { marginBottom: 22 },
  nextLabel: { fontSize: 12, color: '#6E8DB4', marginBottom: 10 },
  dateRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingBottom: 18 },
  dateText: { fontSize: 17, color: colors.navy, flex: 1 },
  time: { fontSize: 18, fontWeight: '700', color: colors.navy },
  patientRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 16 },
  patientDetails: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50 },
  avatar: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#E6F6F3', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  avatarLarge: { width: 86, height: 86, borderRadius: 43 },
  initials: { fontSize: 16, fontWeight: '600', color: colors.tealDark },
  initialsLarge: { fontSize: 25 },
  patientName: { fontSize: 15, fontWeight: '700', color: colors.navy, lineHeight: 21 },
  patientSubtitle: { fontSize: 13, color: '#6E8DB4', marginTop: 4, lineHeight: 19 },
  joinTarget: { minHeight: 44, justifyContent: 'center', flexShrink: 0 },
  joinButton: { backgroundColor: colors.tealDark, borderRadius: 18, minWidth: 65, paddingHorizontal: 15, paddingVertical: 7, alignItems: 'center' },
  joinText: { color: colors.white, fontSize: 12, fontWeight: '600' },
  statusRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingVertical: 18, borderBottomWidth: 1, borderColor: '#E5EDF3' },
  reference: { fontSize: 14, color: colors.navy, flex: 1 },
  statusLine: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '48%' },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.teal },
  statusText: { fontSize: 11, color: colors.tealDark, flexShrink: 1 },
  cancelled: { color: colors.danger },
  cancelledDot: { backgroundColor: colors.danger },
  pending: { color: '#946927' },
  pendingDot: { backgroundColor: '#946927' },
  bookAnother: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  bookAnotherText: { fontSize: 13, color: colors.teal },
  footer: { gap: 6, alignItems: 'center' },
  disclaimer: { fontSize: 10, lineHeight: 15, color: colors.muted },
  empty: { paddingVertical: 35, alignItems: 'center' },
  notice: { color: colors.tealDark, fontSize: 12, lineHeight: 19, marginBottom: 18 },
  body: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  preparation: { alignItems: 'center', gap: 15, paddingVertical: 25 },
  largeTitle: { fontSize: 22, lineHeight: 29, fontWeight: '700', color: colors.navy, textAlign: 'center' },
  demoNote: { marginTop: 15, padding: 18, borderRadius: 18, backgroundColor: '#EFF8F7', flexDirection: 'row', alignItems: 'center', gap: 12, width: '100%' },
  room: { gap: 18, paddingVertical: 12 },
  roomIdentity: { minHeight: 230, borderRadius: 22, backgroundColor: '#082441', alignItems: 'center', justifyContent: 'center', padding: 25, gap: 15 },
  roomName: { fontSize: 22, lineHeight: 29, fontWeight: '600', color: colors.white, textAlign: 'center' },
  roomCaption: { fontSize: 12, lineHeight: 19, color: '#C4E5E2' },
  roomStatus: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'center', padding: 13 },
  primary: { minHeight: 44, maxWidth: '100%', backgroundColor: colors.tealDark, borderRadius: 24, paddingHorizontal: 22, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: colors.white, fontSize: 12, fontWeight: '600', textAlign: 'center' },
  pressed: { opacity: .7 },
  form: { gap: 12, paddingVertical: 8 },
  fieldLabel: { fontSize: 13, color: colors.navy, fontWeight: '600', marginTop: 5 },
  patients: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  patientOption: { minHeight: 44, justifyContent: 'center', borderRadius: 22, paddingHorizontal: 12, backgroundColor: '#F2F6F7', maxWidth: '100%' },
  patientOptionActive: { backgroundColor: colors.mint },
  patientOptionText: { fontSize: 11, lineHeight: 17, color: colors.muted },
  patientOptionTextActive: { color: colors.tealDark, fontWeight: '600' },
  input: { minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 13, color: colors.navy, fontSize: 14 },
  error: { color: colors.danger, fontSize: 12, lineHeight: 19 },
});
