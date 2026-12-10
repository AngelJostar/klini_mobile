import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import AgendaPopup from '../components/AgendaPopup';
import AgendaFilterPopup, { type AgendaFilter } from '../components/AgendaFilterPopup';
import BookingFooterButton from '../components/BookingFooterButton';
import DoctorDemoDetails from '../components/DoctorDemoDetails';
import { colors, Icon, TextField } from '../components/ui';
import { addDays, dateLabel, parseDate, todayISO, toISO } from '../domain/dates';
import { createDoctorDemoModules, type DoctorDemoAppointment, type DoctorDemoItem } from '../domain/doctorDemo';

type Entry = DoctorDemoItem & { appointment: DoctorDemoAppointment };
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const startTime = (entry: Entry) => {
  const date = parseDate(entry.appointment.date);
  const [hour, minute] = entry.appointment.time.split(':').map(Number);
  date.setHours(hour, minute, 0, 0);
  return date.getTime();
};
const firstOfMonth = (date: string) => { const d = parseDate(date); return new Date(d.getFullYear(), d.getMonth(), 1, 12); };
const validDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && toISO(parseDate(date)) === date;
const hasAppointment = (item: DoctorDemoItem): item is Entry => !!item.appointment;

/** The physician's design agenda stays in memory and never books a real appointment. */
export default function DoctorAgendaScreen({ onClose }: { onClose: () => void }) {
  const [entries, setEntries] = useState<Entry[]>(() => createDoctorDemoModules()['professional-agenda'].items.filter(hasAppointment));
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [filter, setFilter] = useState<AgendaFilter>('all');
  const [month, setMonth] = useState(() => firstOfMonth(todayISO()));
  const [showOptions, setShowOptions] = useState(false);
  const [selected, setSelected] = useState<Entry | null>(null);
  const [booking, setBooking] = useState(false);
  const [patientPicker, setPatientPicker] = useState(false);
  const [patientId, setPatientId] = useState('');
  const [dateDraft, setDateDraft] = useState(() => addDays(todayISO(), 1));
  const [timeDraft, setTimeDraft] = useState('09:00');
  const [modeDraft, setModeDraft] = useState<'Presencial' | 'Teleconsulta'>('Presencial');
  const [reasonDraft, setReasonDraft] = useState('Consulta de ejemplo');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const saved = useRef(false);
  const localId = useRef(0);
  const today = todayISO();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const patients = useMemo(() => Array.from(new Map(entries.map(entry => [entry.title, entry])).values()), [entries]);
  const patient = patients.find(entry => entry.id === patientId);
  const hasFilters = selectedDate !== null || filter !== 'all';
  const closeOptions = useCallback(() => setShowOptions(false), []);
  const back = () => { Keyboard.dismiss(); setSelected(null); setBooking(false); setPatientPicker(false); setError(''); };
  const openBooking = () => {
    Keyboard.dismiss(); saved.current = false; setSelected(null); setPatientPicker(false); setPatientId('');
    setDateDraft(selectedDate && selectedDate >= today ? selectedDate : addDays(today, 1));
    setTimeDraft('09:00'); setModeDraft('Presencial'); setReasonDraft('Consulta de ejemplo'); setError(''); setMessage(''); setBooking(true);
  };
  const clearFilters = () => { setSelectedDate(null); setFilter('all'); };
  const groups = useMemo(() => {
    const visible = entries.filter(entry => {
      const appointment = entry.appointment;
      if (selectedDate && appointment.date !== selectedDate) return false;
      if (filter === 'cancelled') return appointment.status === 'cancelled';
      if (filter === 'history') return appointment.status === 'completed' || appointment.status === 'scheduled' && startTime(entry) < now;
      if (filter === 'upcoming') return appointment.status === 'scheduled' && startTime(entry) >= now;
      return true;
    }).sort((a, b) => (filter === 'history' || filter === 'cancelled' ? -1 : 1) * (startTime(a) - startTime(b)));
    const result = new Map<string, Entry[]>();
    visible.forEach(entry => result.set(entry.appointment.date, [...(result.get(entry.appointment.date) ?? []), entry]));
    return Array.from(result, ([date, items]) => ({ date, items }));
  }, [entries, filter, selectedDate, now]);
  const counts = useMemo(() => {
    const result = new Map<string, number>();
    entries.filter(entry => entry.appointment.status !== 'cancelled').forEach(entry => result.set(entry.appointment.date, (result.get(entry.appointment.date) ?? 0) + 1));
    return result;
  }, [entries]);
  const firstWeekday = (new Date(month.getFullYear(), month.getMonth(), 1).getDay() + 6) % 7;
  const cells = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(month.getFullYear(), month.getMonth(), index - firstWeekday + 1, 12);
    return { date: toISO(date), day: date.getDate(), outside: date.getMonth() !== month.getMonth() };
  });
  const saveBooking = () => {
    if (saved.current) return;
    const date = dateDraft.trim(), time = timeDraft.trim(), reason = reasonDraft.trim();
    if (!patient) { setError('Selecciona un paciente de ejemplo.'); return; }
    if (!validDate(date) || date < today) { setError('Escribe una fecha válida, de hoy en adelante, con formato AAAA-MM-DD.'); return; }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) { setError('Escribe una hora válida con formato HH:MM.'); return; }
    if (!reason || reason.length > 120) { setError('Escribe el motivo de la cita, de hasta 120 caracteres.'); return; }
    const durationMinutes = modeDraft === 'Teleconsulta' ? 30 : 45, begin = minutes(time);
    if (begin + durationMinutes > 24 * 60) { setError('La consulta debe terminar antes de medianoche.'); return; }
    const appointment: DoctorDemoAppointment = { date, time, durationMinutes, mode: modeDraft, status: 'scheduled', confirmed: true };
    const candidate: Entry = { ...patient, appointment };
    if (startTime(candidate) < Date.now()) { setError('Elige una fecha y hora futuras.'); return; }
    if (entries.some(entry => entry.appointment.status !== 'cancelled' && entry.appointment.date === date
      && begin < minutes(entry.appointment.time) + entry.appointment.durationMinutes && minutes(entry.appointment.time) < begin + durationMinutes)) {
      setError('Ya hay una cita de ejemplo en ese horario. Elige otro.'); return;
    }
    saved.current = true;
    const next: Entry = {
      ...patient, id: `demo-agenda-local-${++localId.current}`, subtitle: reason, appointment,
      meta: `${dateLabel(date)} · ${time} · ${modeDraft}`, icon: modeDraft === 'Teleconsulta' ? 'videocam-outline' : 'calendar-outline',
      category: modeDraft, status: 'Confirmada', statusTone: 'teal',
      details: [
        { label: 'Paciente', value: patient.title }, { label: 'Fecha', value: dateLabel(date) },
        { label: 'Hora', value: `${time} · ${durationMinutes} min` }, { label: 'Modalidad', value: modeDraft },
        { label: 'Motivo', value: reason }, { label: 'Registro', value: 'Cita de ejemplo guardada solo mientras este menú permanezca abierto.' },
      ],
    };
    setEntries(previous => [...previous, next]); setSelectedDate(date); setMonth(firstOfMonth(date)); setFilter('all');
    setBooking(false); setCalendarOpen(false); setError(''); setMessage('Cita de ejemplo agregada.'); Keyboard.dismiss();
  };

  if (selected) return <AgendaPopup title="Detalle de cita" onClose={onClose} onBack={back} footer={<BookingFooterButton title="Volver a agenda" onPress={back} testID="doctor-agenda-detail-return" />}>
    <View testID="doctor-module-professional-agenda"><DoctorDemoDetails item={selected} /></View>
  </AgendaPopup>;

  if (booking) return <AgendaPopup title="Agendar cita" onClose={onClose} onBack={back} footer={<BookingFooterButton title="Guardar cita de ejemplo" onPress={saveBooking} testID="doctor-agenda-save" />}>
    <View testID="doctor-agenda-form">
      <Text style={s.formNote}>Elige los datos de esta cita de demostración.</Text>
      <Text style={s.label}>Paciente</Text>
      <Pressable testID="doctor-agenda-patient-picker" accessibilityRole="button" accessibilityLabel="Seleccionar paciente de ejemplo" accessibilityState={{ expanded: patientPicker }} onPress={() => setPatientPicker(open => !open)} style={s.patientPicker}>
        <Text style={s.patientSelection}>{patient?.title ?? 'Seleccionar paciente'}</Text><Icon name={patientPicker ? 'chevronUp' : 'chevronDown'} size={18} color={colors.tealDark} />
      </Pressable>
      {patientPicker && <View style={s.patientOptions}>{patients.map(entry => <Pressable key={entry.id} testID={`doctor-agenda-patient-${entry.id}`} accessibilityRole="button" onPress={() => { setPatientId(entry.id); setPatientPicker(false); setError(''); }} style={s.patientOption}><Text style={s.patientSelection}>{entry.title}</Text>{entry.id === patientId && <Icon name="check" size={17} color={colors.tealDark} />}</Pressable>)}</View>}
      <View style={s.formRow}>
        <View style={s.flex}><TextField label="Fecha" placeholder="AAAA-MM-DD" testID="doctor-agenda-date" value={dateDraft} maxLength={10} onChangeText={value => { setDateDraft(value); setError(''); }} /></View>
        <View style={s.flex}><TextField label="Hora" placeholder="HH:MM" testID="doctor-agenda-time" value={timeDraft} maxLength={5} onChangeText={value => { setTimeDraft(value); setError(''); }} /></View>
      </View>
      <Text style={s.label}>Modalidad</Text>
      <View style={s.modeOptions}>{(['Presencial', 'Teleconsulta'] as const).map(mode => <Pressable key={mode} testID={`doctor-agenda-mode-${mode}`} accessibilityRole="button" accessibilityState={{ selected: modeDraft === mode }} aria-pressed={modeDraft === mode} onPress={() => setModeDraft(mode)} style={[s.modeButton, modeDraft === mode && s.modeSelected]}><Text style={[s.modeText, modeDraft === mode && s.modeTextSelected]}>{mode}</Text></Pressable>)}</View>
      <TextField label="Motivo" testID="doctor-agenda-reason" value={reasonDraft} maxLength={120} onChangeText={value => { setReasonDraft(value); setError(''); }} />
      {!!error && <Text accessibilityRole="alert" testID="doctor-agenda-form-error" style={s.error}>{error}</Text>}
    </View>
  </AgendaPopup>;

  return <View style={s.root} testID="doctor-module-professional-agenda">
    <View style={s.root} pointerEvents={showOptions ? 'none' : 'auto'} accessibilityElementsHidden={showOptions} importantForAccessibility={showOptions ? 'no-hide-descendants' : 'auto'}>
      <AgendaPopup title="Tu agenda" onClose={onClose} footer={<BookingFooterButton title="Agendar cita" icon="plus" onPress={openBooking} testID="doctor-agenda-book" />}>
        <View style={[s.calendarToolbar, calendarOpen && s.calendarToolbarExpanded]}>
          <Pressable testID="doctor-agenda-calendar-toggle" accessibilityRole="button" accessibilityLabel={calendarOpen ? 'Ocultar calendario' : 'Mostrar calendario'} accessibilityState={{ expanded: calendarOpen }} hitSlop={5} onPress={() => setCalendarOpen(open => !open)} style={({ pressed }) => [s.calendarToggle, pressed && s.pressed]}>
            <Icon name="calendar" size={15} color={colors.tealDark} /><Text style={s.calendarToggleText}>{calendarOpen ? 'Ocultar calendario' : 'Mostrar calendario'}</Text><Icon name={calendarOpen ? 'chevronUp' : 'chevronDown'} size={14} color={colors.tealDark} />
          </Pressable>
          <View style={s.filterControls}><Pressable testID="doctor-agenda-options" accessibilityRole="button" accessibilityLabel={hasFilters ? 'Filtros de agenda activos' : 'Filtros de agenda'} accessibilityState={{ expanded: showOptions }} onPress={() => setShowOptions(true)} style={s.arrowButton}><Icon name="filter" size={19} color={colors.tealDark} /></Pressable>
            {hasFilters && <Pressable testID="doctor-agenda-clear-filters" accessibilityRole="button" accessibilityLabel="Borrar filtros de agenda" onPress={clearFilters} style={s.clearFilters}><Text style={s.clearFiltersText}>Borrar filtros</Text></Pressable>}
          </View>
        </View>
        {calendarOpen && <View testID="doctor-agenda-calendar">
          <View style={s.monthHeader}><Pressable testID="doctor-agenda-prev-month" accessibilityRole="button" accessibilityLabel="Mes anterior" style={s.arrowButton} onPress={() => setMonth(value => new Date(value.getFullYear(), value.getMonth() - 1, 1, 12))}><Icon name="chevronLeft" size={25} /></Pressable><Text style={s.monthLabel}>{month.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' }).replace(/^./, value => value.toUpperCase()).replace(' de ', ' ')}</Text><Pressable testID="doctor-agenda-next-month" accessibilityRole="button" accessibilityLabel="Mes siguiente" style={s.arrowButton} onPress={() => setMonth(value => new Date(value.getFullYear(), value.getMonth() + 1, 1, 12))}><Icon name="chevronRight" size={25} /></Pressable></View>
          <View style={s.weekRow}>{['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((day, index) => <Text key={index} style={s.weekday}>{day}</Text>)}</View>
          <View style={s.daysGrid}>{cells.map(cell => <Pressable key={cell.date} testID={`doctor-agenda-day-${cell.date}`} accessibilityRole="button" accessibilityLabel={`${dateLabel(cell.date)}, ${counts.get(cell.date) ?? 0} citas`} accessibilityState={{ selected: selectedDate === cell.date }} onPress={() => { setSelectedDate(cell.date); setFilter('all'); if (cell.outside) setMonth(firstOfMonth(cell.date)); }} style={s.dayCell}><View style={[s.dayCircle, !!counts.get(cell.date) && s.reservedCircle, cell.date === today && s.todayCircle, cell.date === selectedDate && s.selectedCircle]}><Text style={[s.dayText, cell.outside && s.outsideDay, !!counts.get(cell.date) && s.reservedDayText, cell.date === selectedDate && s.selectedDayText, cell.date === today && s.todayText]}>{cell.day}</Text></View></Pressable>)}</View>
        </View>}
        {!!message && <Text testID="doctor-agenda-message" accessibilityLiveRegion="polite" style={s.message}>{message}</Text>}
        <View testID="doctor-agenda-appointments">
          {!groups.length && <Text testID="doctor-agenda-empty" style={s.emptyDay}>{selectedDate ? `Sin citas para el ${dateLabel(selectedDate)}` : 'No tienes citas en esta vista.'}</Text>}
          {groups.map(group => {
            const date = parseDate(group.date), day = date.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric' });
            const monthName = date.toLocaleDateString('es-MX', { month: 'long' });
            const monthLabel = `de ${monthName.charAt(0).toUpperCase() + monthName.slice(1)}${date.getFullYear() === parseDate(today).getFullYear() ? '' : ` de ${date.getFullYear()}`}`;
            return <View key={group.date} testID={`doctor-agenda-group-${group.date}`} style={s.appointmentGroup}>
              <Text accessibilityRole="header" style={s.dayHeading}><Text style={s.dayTitle}>{day.charAt(0).toUpperCase() + day.slice(1)}</Text><Text style={s.dayMonth}> {monthLabel}</Text></Text>
              {group.items.map(entry => <Pressable key={entry.id} testID={`doctor-agenda-open-${entry.id}`} accessibilityRole="button" accessibilityLabel={`Ver cita de ${entry.title}, ${entry.appointment.time}, ${entry.status ?? ''}`} onPress={() => setSelected(entry)} style={s.simpleRow}>
                <View style={s.timeColumn}><Text style={s.largeTime}>{entry.appointment.time}</Text></View>
                <View style={s.flex}><Text style={s.appointmentPatient}>{entry.title}</Text><Text style={s.secondary}>{entry.subtitle} · {entry.appointment.mode}</Text>{(entry.appointment.status !== 'scheduled' || !entry.appointment.confirmed) && <Text style={[s.statusText, entry.appointment.status === 'cancelled' && s.cancelled]}>{entry.status}</Text>}</View>
                <Icon name={entry.appointment.mode === 'Teleconsulta' ? 'video' : 'location'} size={21} color={colors.teal} /><Icon name="chevronRight" size={22} color={colors.teal} />
              </Pressable>)}
            </View>;
          })}
        </View>
      </AgendaPopup>
    </View>
    {showOptions && <AgendaFilterPopup date={selectedDate} status={filter} today={today} onClose={closeOptions} onApply={(date, status) => { setSelectedDate(date); setFilter(status); if (date) setMonth(firstOfMonth(date)); setShowOptions(false); }} />}
  </View>;
}

const s = StyleSheet.create({
  root: { flex: 1 }, flex: { flex: 1, minWidth: 0 }, pressed: { opacity: .75 },
  calendarToggle: { minHeight: 30, marginTop: 7, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: '#DDF5F2', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  calendarToggleText: { color: colors.tealDark, fontSize: 11, fontWeight: '500' },
  calendarToolbar: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: -8 },
  calendarToolbarExpanded: { marginBottom: 12 },
  filterControls: { width: 70, minHeight: 64, marginRight: -13, alignItems: 'center' },
  clearFilters: { minHeight: 20, width: '100%', alignItems: 'center', justifyContent: 'center' },
  clearFiltersText: { color: colors.tealDark, fontSize: 9, lineHeight: 13 },
  appointmentGroup: { marginTop: 20 }, dayHeading: { marginBottom: 4, color: colors.navy },
  dayTitle: { color: colors.navy, fontWeight: '700', fontSize: 21 }, dayMonth: { color: '#8AA0B7', fontSize: 13, fontWeight: '400' },
  emptyDay: { color: colors.muted, paddingVertical: 12, fontSize: 12, textAlign: 'center' },
  simpleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14 },
  timeColumn: { borderRightWidth: 1, borderRightColor: colors.line, paddingRight: 12, maxWidth: 80 },
  largeTime: { color: colors.navy, fontSize: 21, fontWeight: '700' },
  appointmentPatient: { color: colors.navy, fontSize: 14, lineHeight: 20, fontWeight: '700' },
  secondary: { fontSize: 13, lineHeight: 19, color: colors.muted }, statusText: { color: colors.tealDark, fontSize: 11, lineHeight: 16, fontWeight: '500' }, cancelled: { color: colors.danger },
  monthHeader: { flexDirection: 'row', alignItems: 'center', gap: 2, marginBottom: 8 },
  arrowButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  monthLabel: { flex: 1, textAlign: 'center', fontSize: 17, lineHeight: 23, fontWeight: '700', color: colors.navy },
  weekRow: { flexDirection: 'row', marginBottom: 4 }, weekday: { width: '14.285714%', color: colors.muted, fontSize: 11, fontWeight: '600', textAlign: 'center', lineHeight: 24 },
  daysGrid: { flexDirection: 'row', flexWrap: 'wrap' }, dayCell: { width: '14.285714%', minHeight: 49, alignItems: 'center', justifyContent: 'center' },
  dayCircle: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20, borderWidth: 1, borderColor: 'transparent' },
  todayCircle: { borderColor: colors.teal, backgroundColor: colors.teal }, selectedCircle: { borderColor: '#2456C4', borderWidth: 2 }, reservedCircle: { backgroundColor: '#DDF2FA', borderColor: '#DDF2FA' },
  reservedDayText: { color: colors.navy, fontWeight: '700' }, dayText: { fontSize: 15, color: colors.navy, fontWeight: '500', marginTop: -2 }, outsideDay: { color: '#A0ADBF' }, todayText: { color: colors.white, fontWeight: '700' }, selectedDayText: { color: colors.navy, fontWeight: '700' },
  formNote: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 19 }, label: { color: colors.navy, fontSize: 12, fontWeight: '500', marginBottom: 6 },
  patientPicker: { minHeight: 44, paddingHorizontal: 13, paddingVertical: 11, borderRadius: 14, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 15 },
  patientSelection: { color: colors.navy, fontSize: 13, lineHeight: 19, flex: 1 }, patientOptions: { marginBottom: 15, borderRadius: 14, backgroundColor: '#F3F9F9', paddingHorizontal: 11 },
  patientOption: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingVertical: 10 }, formRow: { flexDirection: 'row', gap: 12 },
  modeOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginBottom: 15 }, modeButton: { minHeight: 44, paddingHorizontal: 15, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line }, modeSelected: { backgroundColor: '#DDF5F2', borderColor: '#DDF5F2' },
  modeText: { fontSize: 12, color: colors.muted }, modeTextSelected: { color: colors.tealDark, fontWeight: '600' }, error: { color: colors.danger, fontSize: 12, lineHeight: 18, marginTop: 5 }, message: { color: colors.tealDark, fontSize: 12, lineHeight: 18, marginTop: 12 },
});
