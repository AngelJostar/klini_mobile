import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { addDays, parseDate, todayISO, toISO } from '../domain/dates';
import { assertIntegralServiceRequestInput, INTEGRAL_SERVICE_PATIENTS, INTEGRAL_SERVICE_TYPES, type IntegralServiceKind, type IntegralServiceRequestInput } from '../domain/integralServices';
import type { Attachment } from '../domain/types';
import { pickAttachment } from '../services/files';
import HistoryFilterDateWheel from './HistoryFilterDateWheel';
import IntegralServicePopup from './IntegralServicePopup';
import { colors, Icon } from './ui';

export type IntegralServiceDraft = {
  kind: IntegralServiceKind;
  patientId: string;
  deliveryDate: string;
  deliveryTime: string;
  prescribedText: string;
  prescription?: Attachment;
  bagCount: string;
  cycle: string;
  cycleDay: string;
  treatmentPeriod: string;
};

export function createIntegralServiceDraft(kind: IntegralServiceKind): IntegralServiceDraft {
  return { kind, patientId: '', deliveryDate: addDays(todayISO(), 1), deliveryTime: '10:00', prescribedText: '', bagCount: '', cycle: '', cycleDay: '', treatmentPeriod: '' };
}

/** Convert raw text only after review is requested; domain validation remains authoritative. */
export function integralServiceInputFromDraft(draft: IntegralServiceDraft, hospitalId: string): IntegralServiceRequestInput {
  if (!draft.prescription) throw new Error('Adjunta la prescripción para continuar.');
  const positiveInteger = (text: string, label: string) => {
    if (!/^[1-9]\d{0,2}$/.test(text.trim())) throw new Error(`${label}: escribe un número entero entre 1 y 999.`);
    return Number(text);
  };
  const common = { hospitalId, patientId: draft.patientId, deliveryDate: draft.deliveryDate.trim(), deliveryTime: draft.deliveryTime.trim(), prescribedText: draft.prescribedText.trim(), prescription: draft.prescription };
  const input: IntegralServiceRequestInput = draft.kind === 'parenteral'
    ? { ...common, kind: draft.kind, bagCount: positiveInteger(draft.bagCount, 'Número de bolsas') }
    : draft.kind === 'oncology'
      ? { ...common, kind: draft.kind, cycle: positiveInteger(draft.cycle, 'Ciclo'), cycleDay: positiveInteger(draft.cycleDay, 'Día del ciclo') }
      : { ...common, kind: draft.kind, treatmentPeriod: draft.treatmentPeriod.trim() };
  assertIntegralServiceRequestInput(input);
  return input;
}

const searchKey = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();
const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && toISO(parseDate(value)) === value;
const readableDate = (value: string) => validDate(value) ? parseDate(value).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/\./g, '') : 'Elegir fecha';

export default function IntegralServiceFormPopup({ draft, onChange, onReview, onClose, hospitalName, hospitalId }: {
  draft: IntegralServiceDraft;
  onChange: (draft: IntegralServiceDraft) => void;
  onReview: (input: IntegralServiceRequestInput) => void;
  onClose: () => void;
  hospitalName: string;
  hospitalId: string;
}) {
  const [step, setStep] = useState<'form' | 'patient' | 'date'>('form');
  const [query, setQuery] = useState('');
  const [date, setDate] = useState(draft.deliveryDate);
  const [dateMoving, setDateMoving] = useState(false);
  const [error, setError] = useState('');
  const [picking, setPicking] = useState(false);
  const pickingRef = useRef(false);
  const mounted = useRef(true);
  const current = useRef({ draft, onChange });
  useEffect(() => { current.current = { draft, onChange }; }, [draft, onChange]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const definition = INTEGRAL_SERVICE_TYPES.find(item => item.kind === draft.kind)!;
  const patient = INTEGRAL_SERVICE_PATIENTS.find(item => item.id === draft.patientId);
  const patients = INTEGRAL_SERVICE_PATIENTS.filter(item => searchKey(`${item.name} ${item.recordNumber}`).includes(searchKey(query)));
  const update = (patch: Partial<IntegralServiceDraft>) => { setError(''); onChange({ ...draft, ...patch }); };
  const toForm = () => { Keyboard.dismiss(); setDateMoving(false); setError(''); setStep('form'); };
  const field = (id: string, label: string, value: string, onChangeText: (value: string) => void, props: TextInputProps = {}) => <View style={s.field}>
    <Text style={s.label}>{label}</Text>
    <TextInput testID={id} accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholderTextColor="#8B9CAB" underlineColorAndroid="transparent" style={[s.input, props.multiline && s.multiline, Platform.OS === 'web' && s.webInput]} {...props} />
  </View>;
  async function attach() {
    if (pickingRef.current) return;
    pickingRef.current = true; setPicking(true); setError(''); Keyboard.dismiss();
    try {
      const prescription = await pickAttachment();
      if (prescription && mounted.current) current.current.onChange({ ...current.current.draft, prescription });
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : 'No se pudo adjuntar la prescripción. Inténtalo de nuevo.');
    } finally {
      pickingRef.current = false;
      if (mounted.current) setPicking(false);
    }
  }
  function review() {
    Keyboard.dismiss();
    try { const input = integralServiceInputFromDraft(draft, hospitalId); setError(''); onReview(input); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Revisa los datos de la solicitud.'); }
  }
  function finishDate() {
    if (dateMoving) return;
    if (!validDate(date) || date < todayISO()) { setError('Elige una fecha de hoy en adelante.'); return; }
    update({ deliveryDate: date }); toForm();
  }
  const title = step === 'patient' ? 'Paciente' : step === 'date' ? 'Entrega solicitada' : definition.requestTitle;
  const footer = step === 'patient' ? undefined : <Pressable testID={step === 'date' ? 'integral-date-done' : 'integral-form-review'} accessibilityRole="button" accessibilityLabel={step === 'date' ? 'Confirmar fecha de entrega' : 'Revisar solicitud'} accessibilityState={{ disabled: picking || dateMoving }} disabled={picking || dateMoving} onPress={step === 'date' ? finishDate : review} style={({ pressed }) => [s.action, (pressed || picking || dateMoving) && s.dim]}><Text style={s.actionText}>{step === 'date' ? 'Listo' : 'Revisar solicitud'}</Text></Pressable>;
  return <IntegralServicePopup title={title} subtitle={step === 'form' ? undefined : hospitalName} onClose={onClose} onBack={step === 'form' ? undefined : toForm} busy={picking} footer={footer} testID="integral-form-popup">
    {step === 'patient' ? <>
      <View style={s.search}><Icon name="search" size={17} color={colors.tealDark} /><TextInput testID="integral-patient-search" accessibilityLabel="Buscar paciente" placeholder="Buscar paciente" placeholderTextColor="#8B9CAB" value={query} onChangeText={setQuery} autoCapitalize="none" autoCorrect={false} underlineColorAndroid="transparent" style={[s.searchInput, Platform.OS === 'web' && s.webInput]} /></View>
      {patients.map(item => <Pressable key={item.id} testID={`integral-patient-${item.id}`} accessibilityRole="button" accessibilityLabel={`${item.name}, ${item.recordNumber}`} accessibilityState={{ selected: item.id === draft.patientId }} onPress={() => { update({ patientId: item.id }); toForm(); }} style={({ pressed }) => [s.patientRow, pressed && s.pressed]}><View style={s.patientText}><Text style={s.patientName}>{item.name}</Text><Text style={s.patientNumber}>{item.recordNumber}</Text></View>{item.id === draft.patientId && <Icon name="check" size={21} color={colors.tealDark} />}</Pressable>)}
      {!patients.length && <Text style={s.empty}>No se encontraron pacientes.</Text>}
      <Text style={s.demo}>Pacientes de demostración</Text>
    </> : step === 'date' ? <>
      {field('integral-date-input', 'Fecha (AAAA-MM-DD)', date, value => { setDate(value); setError(''); }, { placeholder: 'AAAA-MM-DD', maxLength: 10, keyboardType: 'numbers-and-punctuation' })}
      <HistoryFilterDateWheel value={validDate(date) ? date : draft.deliveryDate} onChange={value => { setDate(value); setError(''); }} onBusyChange={setDateMoving} />
    </> : <>
      <View style={s.hospital}><Icon name="business-outline" size={19} color={colors.tealDark} /><Text numberOfLines={2} style={s.hospitalName}>{hospitalName}</Text></View>
      <View style={s.field}><Text style={s.label}>Paciente</Text><Pressable testID="integral-form-patient" accessibilityRole="button" accessibilityLabel={patient ? `Paciente: ${patient.name}` : 'Seleccionar paciente'} onPress={() => { Keyboard.dismiss(); setError(''); setQuery(''); setStep('patient'); }} style={({ pressed }) => [s.selection, pressed && s.pressed]}><Text numberOfLines={1} style={[s.selectionText, !patient && s.placeholder]}>{patient?.name ?? 'Seleccionar paciente'}</Text><Icon name="chevronRight" size={17} color={colors.muted} /></Pressable></View>
      <Text style={s.label}>Entrega solicitada</Text>
      <View style={s.pair}>
        <Pressable testID="integral-form-date" accessibilityRole="button" accessibilityLabel={`Fecha de entrega: ${readableDate(draft.deliveryDate)}`} onPress={() => { Keyboard.dismiss(); setDate(draft.deliveryDate); setDateMoving(false); setError(''); setStep('date'); }} style={({ pressed }) => [s.date, pressed && s.pressed]}><Icon name="calendar" size={17} color={colors.tealDark} /><Text numberOfLines={1} style={s.dateText}>{readableDate(draft.deliveryDate)}</Text></Pressable>
        <View style={s.time}><Icon name="clock" size={17} color={colors.tealDark} /><TextInput testID="integral-form-time" accessibilityLabel="Hora de entrega (HH:mm)" value={draft.deliveryTime} onChangeText={deliveryTime => update({ deliveryTime })} placeholder="HH:mm" placeholderTextColor="#8B9CAB" maxLength={5} keyboardType="numbers-and-punctuation" underlineColorAndroid="transparent" style={[s.timeInput, Platform.OS === 'web' && s.webInput]} /></View>
      </View>
      {field('integral-form-prescribed', definition.prescribedLabel, draft.prescribedText, prescribedText => update({ prescribedText }), { placeholder: draft.kind === 'antibiotics' ? 'Nombre genérico' : 'Según la prescripción', multiline: draft.kind !== 'antibiotics', maxLength: 4000, textAlignVertical: 'top' })}
      {draft.kind === 'parenteral' && field('integral-form-bags', 'Número de bolsas', draft.bagCount, bagCount => update({ bagCount }), { placeholder: 'Cantidad', keyboardType: 'number-pad', maxLength: 3 })}
      {draft.kind === 'oncology' && <View style={s.pair}>{field('integral-form-cycle', 'Ciclo', draft.cycle, cycle => update({ cycle }), { placeholder: 'Número', keyboardType: 'number-pad', maxLength: 3 })}{field('integral-form-cycle-day', 'Día del ciclo', draft.cycleDay, cycleDay => update({ cycleDay }), { placeholder: 'Día', keyboardType: 'number-pad', maxLength: 3 })}</View>}
      {draft.kind === 'antibiotics' && field('integral-form-treatment-period', 'Periodo de tratamiento', draft.treatmentPeriod, treatmentPeriod => update({ treatmentPeriod }), { placeholder: 'Según la prescripción', maxLength: 120 })}
      <View style={s.attachmentRow}><Pressable testID="integral-form-attachment" accessibilityRole="button" accessibilityLabel={draft.prescription ? `Cambiar prescripción: ${draft.prescription.name}` : 'Adjuntar prescripción'} disabled={picking} onPress={() => void attach()} style={({ pressed }) => [s.attachment, (pressed || picking) && s.dim]}><Icon name={draft.prescription ? 'file' : 'attach'} size={20} color={colors.tealDark} /><Text numberOfLines={1} style={s.attachmentText}>{picking ? 'Abriendo…' : draft.prescription?.name ?? 'Adjuntar prescripción'}</Text>{draft.prescription && <Icon name="check" size={17} color={colors.tealDark} />}</Pressable>{draft.prescription && <Pressable testID="integral-form-remove-attachment" accessibilityRole="button" accessibilityLabel="Quitar prescripción adjunta" disabled={picking} onPress={() => update({ prescription: undefined })} style={s.remove}><Icon name="close" size={19} color={colors.muted} /></Pressable>}</View>
    </>}
    {!!error && <Text testID="integral-form-error" accessibilityRole="alert" style={s.error}>{error}</Text>}
  </IntegralServicePopup>;
}

const s = StyleSheet.create({
  hospital: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingBottom: 13, marginBottom: 15, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  hospitalName: { flex: 1, fontSize: 13, lineHeight: 18, color: colors.navy, fontWeight: '500' },
  field: { flex: 1, minWidth: 0, marginBottom: 12 },
  label: { fontSize: 12, lineHeight: 18, color: colors.navy, fontWeight: '600', marginBottom: 5 },
  input: { minHeight: 44, borderRadius: 12, backgroundColor: '#F1F7F8', paddingHorizontal: 12, paddingVertical: 10, color: colors.navy, fontSize: 13, lineHeight: 19 },
  multiline: { minHeight: 65, maxHeight: 130 },
  selection: { minHeight: 44, borderRadius: 12, backgroundColor: '#F1F7F8', paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 5 },
  selectionText: { flex: 1, minWidth: 0, color: colors.navy, fontSize: 13, lineHeight: 19 },
  placeholder: { color: '#8B9CAB' },
  pair: { flexDirection: 'row', gap: 10, marginBottom: 0 },
  date: { flex: 1.5, minWidth: 0, minHeight: 44, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 12, backgroundColor: '#F1F7F8', marginBottom: 12 },
  dateText: { flex: 1, minWidth: 0, fontSize: 12, lineHeight: 18, color: colors.navy },
  time: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, borderRadius: 12, backgroundColor: '#F1F7F8', marginBottom: 12 },
  timeInput: { flex: 1, minWidth: 0, height: 44, paddingVertical: 0, fontSize: 13, color: colors.navy },
  attachmentRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  attachment: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 12, backgroundColor: '#E7F6F4', paddingHorizontal: 12 },
  attachmentText: { flexShrink: 1, minWidth: 0, color: colors.tealDark, fontSize: 12, lineHeight: 18, fontWeight: '500' },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  action: { minHeight: 44, paddingHorizontal: 26, paddingVertical: 12, backgroundColor: colors.tealDark, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  actionText: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: 'white' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 12, borderRadius: 14, backgroundColor: '#F1F7F8', marginBottom: 10 },
  searchInput: { flex: 1, minWidth: 0, height: 44, paddingVertical: 0, color: colors.navy, fontSize: 13 },
  patientRow: { minHeight: 65, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, paddingVertical: 12, paddingHorizontal: 4 },
  patientText: { flex: 1, minWidth: 0 },
  patientName: { color: colors.navy, fontSize: 14, lineHeight: 20, fontWeight: '500' },
  patientNumber: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 3 },
  empty: { color: colors.muted, textAlign: 'center', paddingVertical: 24, fontSize: 13 },
  demo: { color: colors.muted, fontSize: 10, textAlign: 'center', lineHeight: 15, marginTop: 15 },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18, marginTop: 10 },
  pressed: { backgroundColor: '#E6F3F3' },
  dim: { opacity: .5 },
  webInput: { outlineWidth: 0, outlineStyle: 'solid' },
});
