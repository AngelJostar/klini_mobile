import React, { useEffect, useRef, useState } from 'react';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BODY_PARAMETERS, bodyParameterDefinition, type BodyParameterKind } from '../domain/bodyParameters';
import { newClinicalCapture, recordFromCapture, type ClinicalCapture, type CaptureDetails } from '../domain/clinicalCapture';
import { clinicalTypeLabel } from '../domain/clinicalRecordTypes';
import { parseDate, todayISO } from '../domain/dates';
import { historyConditionOptions, type HistoryFilters } from '../domain/historyFilters';
import { specialtyOptions, specialtySearchKey } from '../domain/medicalSpecialties';
import type { Attachment, ClinicalRecord } from '../domain/types';
import { discardClinicalAttachment, openAttachment, pickClinicalAttachment, retainClinicalAttachment, sampleClinicalAttachment } from '../services/files';
import { useAppStore } from '../state/store';
import ArchivePopup, { ArchiveAddButton } from './ArchivePopup';
import ClinicalTypeLabel from './ClinicalTypeLabel';
import HistoryFilterDateWheel from './HistoryFilterDateWheel';
import { colors } from './ui';

type Category = ClinicalRecord['type'];
// Keep capture choices independent of types supported for existing records.
const captureTypes: Category[] = [
  'Consulta', 'Receta', 'Medicamento', 'Estudio', 'Parámetro corporal', 'Vacuna', 'Procedimiento', 'Hospitalización',
];
type Order = NonNullable<HistoryFilters['order']>;
type Catalog = 'condition' | 'specialty' | 'institution';
type Panel = Catalog | 'date' | 'order' | 'attachment' | 'details' | 'discard';
type Page = 'types' | 'form' | 'parameters';
type Props = { onBack: () => void; onSaved: (id: string, order: Order) => void; initialOrder?: Order };
const names: Partial<Record<Category, [string, string]>> = {
  Consulta: ['Motivo de consulta', 'Consulta de seguimiento'],
  Receta: ['Nombre de la receta', 'Receta de control'],
  Medicamento: ['Nombre del medicamento', 'Nombre del medicamento'],
  Estudio: ['Nombre del estudio', 'Perfil de lípidos'],
  Vacuna: ['Nombre de la vacuna', 'Influenza'],
  Procedimiento: ['Nombre del procedimiento', 'Curación'],
  Hospitalización: ['Motivo de ingreso', 'Ingreso programado'],
};
const labels = { condition: 'Padecimiento', type: 'Tipo de registro', date: 'Fecha', specialty: 'Especialidad',
  institution: 'Institución u hospital', order: 'Orden', details: 'Más detalles', attachment: 'Adjuntar al registro', discard: '¿Descartar cambios?' };
const orders = { recent: 'Más recientes', oldest: 'Más antiguos' };
const message = (error: unknown) => error instanceof Error ? error.message : 'No se pudo completar la operación. Intenta de nuevo.';

function Action({ title, onPress, secondary }: {
  title: string; onPress: () => void; secondary?: boolean;
}) {
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => [s.button, secondary && s.soft, pressed && s.pressed]}>
    <Text style={[s.primaryLabel, secondary && s.navy]}>{title}</Text>
  </Pressable>;
}

function Option({ title, onPress, id, value, selected, accent }: {
  title: string; onPress: () => void; id?: string; value?: string; selected?: boolean; accent?: boolean;
}) {
  return <Pressable testID={id} accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
    style={({ pressed }) => [s.item, pressed && s.pressed]}>
    <Text style={[s.itemTitle, (accent || selected) && s.link]}>{title}</Text>
    {(value || selected) && <Text style={s.selection}>{value || 'Elegido'}</Text>}
  </Pressable>;
}

function BottomPanel({ title, onDismiss, children, footer, fixed }: React.PropsWithChildren<{
  title: string; onDismiss: () => void; footer: React.ReactNode; fixed?: React.ReactNode;
}>) {
  const insets = useSafeAreaInsets();
  return <View style={s.overlay} accessibilityViewIsModal>
    <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Cancelar selección" onPress={onDismiss} />
    <View style={[s.panel, { paddingBottom: Math.max(insets.bottom, 16) }]}>
      <View style={s.grip} />
      <View style={s.panelHeading}>
        <Text accessibilityRole="header" style={s.heading}>{title}</Text>
        <Pressable accessibilityRole="button" style={s.smallAction} onPress={onDismiss}><Text style={s.textLink}>Cerrar</Text></Pressable>
      </View>
      {fixed}
      <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" nestedScrollEnabled>{children}</ScrollView>
      <View style={s.panelFooter}>{footer}</View>
    </View>
  </View>;
}

export function ClinicalCatalog({ field, records, initial, onDismiss, onDone }: {
  field: Catalog; records: ClinicalRecord[]; initial: string[]; onDismiss: () => void; onDone: (values: string[]) => void;
}) {
  const [selection, setSelection] = useState(initial);
  const [query, setQuery] = useState('');
  const [options] = useState(() => {
    if (field === 'condition') return historyConditionOptions(records);
    const saved = [...new Set(records.map(record => record[field]).filter((item): item is string => !!item))];
    return field === 'specialty' ? specialtyOptions(saved) : saved.sort((a, b) => a.localeCompare(b, 'es'));
  });
  const input = query.trim().replace(/\s+/g, ' ');
  const key = specialtySearchKey(input);
  const list = [...new Set([...selection, ...options])].filter(item => specialtySearchKey(item).includes(key));
  const choose = (item: string) => {
    if (field !== 'condition') setSelection([item]);
    else setSelection(selection.includes(item) ? selection.filter(v => v !== item) : [...selection, item]);
    setQuery('');
    Keyboard.dismiss();
  };
  const add = () => {
    if (!key) return;
    const match = list.find(item => specialtySearchKey(item) === key) || input;
    if (!selection.includes(match)) choose(match);
    else setQuery('');
  };
  const search = <View style={s.inputRow}>
    <TextInput testID="clinical-new-option" value={query} onChangeText={setQuery} placeholder="Buscar o agregar"
      accessibilityLabel={'Buscar o agregar ' + labels[field].toLocaleLowerCase('es')} placeholderTextColor={colors.muted}
      style={[s.input, s.flex]} autoCorrect={false} onSubmitEditing={add} maxLength={160} returnKeyType="done" />
    <Pressable testID="clinical-add-option" onPress={add} accessibilityRole="button" disabled={!key}
      accessibilityState={{ disabled: !key }} style={[s.smallAction, !key && s.pressed]}><Text style={s.textLink}>Agregar</Text></Pressable>
  </View>;
  return <BottomPanel title={labels[field]} onDismiss={onDismiss} fixed={search}
    footer={<ArchiveAddButton testID="clinical-option-done" label="Listo" onPress={() => onDone(selection)} />}>
    {!key && <Option title={field === 'condition' ? 'Sin asociar' : 'Sin especificar'} selected={!selection.length} onPress={() => setSelection([])} />}
    {list.map(item => <Option key={item} title={item} selected={selection.includes(item)} onPress={() => choose(item)} />)}
    {!list.length && !!key && <Text style={s.hint}>Toca «Agregar» para incluir esta opción.</Text>}
  </BottomPanel>;
}

function ExtraDetails({ initial, medication, onDismiss, onDone }: {
  initial: CaptureDetails; medication: boolean; onDismiss: () => void; onDone: (values: CaptureDetails) => void;
}) {
  const [data, setData] = useState(initial);
  const field = (key: keyof CaptureDetails, label: string) => <View key={key}>
    <Text style={s.label}>{label}</Text>
    <TextInput accessibilityLabel={label} testID={'clinical-' + key} style={[s.input, key === 'note' && s.multiline]}
      placeholder="Opcional" placeholderTextColor={colors.muted} value={data[key]} maxLength={key === 'note' ? 500 : 120}
      multiline={key === 'note'} onChangeText={text => setData({ ...data, [key]: text })} />
  </View>;
  return <BottomPanel title={labels.details} onDismiss={onDismiss}
    footer={<ArchiveAddButton testID="clinical-details-done" label="Listo" onPress={() => onDone(data)} />}>
    {field('doctorName', 'Nombre del médico')}
    {medication && field('dose', 'Dosis')}
    {medication && field('frequency', 'Frecuencia')}
    {field('note', 'Nota')}
  </BottomPanel>;
}

function CaptureDate({ initial, onDismiss, onDone }: { initial: string; onDismiss: () => void; onDone: (iso: string) => void }) {
  const [date, setDate] = useState(initial);
  const [moving, setMoving] = useState(false);
  const future = date > todayISO();
  return <BottomPanel title={labels.date} onDismiss={onDismiss}
    footer={<ArchiveAddButton testID="clinical-date-done" label="Listo" disabled={moving || future} onPress={() => onDone(date)} />}>
    <HistoryFilterDateWheel value={date} onChange={setDate} onBusyChange={setMoving} />
    {future && <Text accessibilityRole="alert" style={s.error}>Elige hoy o una fecha anterior.</Text>}
  </BottomPanel>;
}

function Measurement({ measurement, onChange }: {
  measurement: ClinicalCapture['measurement']; onChange: (patch: Partial<ClinicalCapture['measurement']>) => void;
}) {
  const pressure = measurement.kind === 'blood-pressure';
  function number(key: 'value' | 'secondary' | 'time', label: string) {
    return <View style={s.flex}>
      <Text style={s.label}>{label}</Text>
      <TextInput testID={'clinical-' + key} accessibilityLabel={label} style={s.input} value={measurement[key]}
        keyboardType={key === 'time' ? 'number-pad' : 'decimal-pad'} maxLength={key === 'time' ? 5 : 10}
        placeholder={key === 'time' ? 'HH:mm' : '0'} placeholderTextColor={colors.muted}
        onChangeText={text => {
          if (key !== 'time') { onChange({ [key]: text }); return; }
          const digits = text.replace(/\D/g, '').slice(0, 4);
          onChange({ time: digits.length > 2 ? digits.slice(0, 2) + ':' + digits.slice(2) : digits });
        }} />
    </View>;
  }
  return <View style={s.inputRow}>
    {number('value', pressure ? 'Sistólica' : 'Valor en ' + bodyParameterDefinition(measurement.kind).unit)}
    {pressure && number('secondary', 'Diastólica')}
    {number('time', 'Hora')}
  </View>;
}

export default function ClinicalCaptureSheet({ onBack, onSaved, initialOrder = 'recent' }: Props) {
  const { state, addRecordPersisted } = useAppStore();
  const [draft, setDraft] = useState(() => newClinicalCapture());
  const [order, setOrder] = useState(initialOrder);
  const [page, setPage] = useState<Page>('types');
  const [panel, setPanel] = useState<Panel>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const saving = useRef(false);
  const alive = useRef(true);
  const changed = useRef(false);
  const attached = useRef<Attachment | undefined>(undefined);
  const fromForm = useRef(false);
  const titleInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (!saving.current && attached.current) discardClinicalAttachment(attached.current);
    };
  }, []);

  function patch(change: Partial<ClinicalCapture>) {
    changed.current = true;
    setDraft(current => ({ ...current, ...change }));
    setError('');
    setPanel(undefined);
  }
  function show(next: Panel) {
    Keyboard.dismiss();
    setError('');
    setPanel(next);
  }
  function dismiss() { if (!pending.current) setPanel(undefined); }
  function canLeave() {
    if (pending.current) return false;
    if (!changed.current) return true;
    show('discard');
    return false;
  }
  function back() {
    if (pending.current) return;
    Keyboard.dismiss();
    if (page !== 'form' && fromForm.current) { setPage('form'); return; }
    if (page === 'parameters') { setPage('types'); return; }
    if (page === 'form') { fromForm.current = false; setPage('types'); return; }
    if (canLeave()) onBack();
  }
  function selectType(type: Category) {
    if (type === 'Parámetro corporal') { setPage('parameters'); return; }
    if (fromForm.current && draft.type !== type) changed.current = true;
    setDraft({ ...draft, type });
    setPage('form');
    setError('');
  }
  function chooseMeasurement(kind: BodyParameterKind) {
    const same = kind === draft.measurement.kind;
    patch({ type: 'Parámetro corporal', measurement: { ...draft.measurement, kind, ...(!same && { value: '', secondary: '' }) } });
    setPage('form');
  }
  function setFile(file?: Attachment) {
    if (attached.current) discardClinicalAttachment(attached.current);
    attached.current = file;
    patch({ attachment: file });
  }
  async function chooseFile(mode: 'camera' | 'photo' | 'pdf' | 'sample') {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const file = await (mode === 'sample' ? sampleClinicalAttachment() : pickClinicalAttachment(mode));
      if (file && !alive.current) discardClinicalAttachment(file);
      else if (file) setFile(file);
    } catch (e) {
      if (alive.current) { setPanel(undefined); setError(message(e)); }
    } finally {
      pending.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function save() {
    if (pending.current) return;
    Keyboard.dismiss();
    pending.current = true;
    setError('');
    try {
      const entry = recordFromCapture(draft);
      setBusy(true);
      saving.current = true;
      const id = await addRecordPersisted(entry);
      if (attached.current) retainClinicalAttachment(attached.current);
      attached.current = undefined;
      if (alive.current) onSaved(id, order);
    } catch (e) {
      if (!alive.current && attached.current) discardClinicalAttachment(attached.current);
      if (alive.current) {
        setError(saving.current ? 'No se pudo guardar. Tu ficha sigue aquí para volver a intentarlo.' : message(e));
        if (!draft.title.trim() && draft.type !== 'Parámetro corporal') titleInput.current?.focus();
      }
    } finally {
      saving.current = pending.current = false;
      if (alive.current) setBusy(false);
    }
  }

  const controls = { onBack: back, onClose: onBack, beforeClose: canLeave };
  const cancel = <Action title="Cancelar" secondary onPress={dismiss} />;
  function overlay() {
    switch (panel) {
      case 'discard': return <BottomPanel title={labels.discard} onDismiss={dismiss}
        footer={<Action title="Seguir editando" onPress={dismiss} />}>
        <Text style={s.hint}>Este registro todavía no se ha guardado.</Text>
        <Option title="Descartar cambios" id="clinical-discard" onPress={onBack} />
      </BottomPanel>;
      case 'condition':
      case 'specialty':
      case 'institution': {
        const initial = panel === 'condition' ? draft.conditions : [draft[panel]].filter(Boolean);
        return <ClinicalCatalog field={panel} records={state.records} initial={initial} onDismiss={dismiss}
          onDone={values => patch(panel === 'condition' ? { conditions: values } : { [panel]: values[0] ?? '' })} />;
      }
      case 'date': return <CaptureDate initial={draft.measurement.date} onDismiss={dismiss}
        onDone={date => patch({ measurement: { ...draft.measurement, date } })} />;
      case 'order': return <BottomPanel title={labels.order} onDismiss={dismiss} footer={cancel}>
        {(['recent', 'oldest'] as const).map(key => <Option key={key} id={'clinical-order-' + key} title={orders[key]}
          selected={key === order} onPress={() => { setOrder(key); dismiss(); }} />)}
        <Text style={s.hint}>Solo cambia el orden de los registros en tu expediente.</Text>
      </BottomPanel>;
      case 'attachment': return <BottomPanel title={labels.attachment} onDismiss={dismiss} footer={cancel}>
        <Option title="Tomar foto" id="clinical-camera" onPress={() => void chooseFile('camera')} />
        <Option title="Elegir de Fotos" id="clinical-photo" onPress={() => void chooseFile('photo')} />
        <Option title="Seleccionar PDF" id="clinical-pdf" onPress={() => void chooseFile('pdf')} />
        <Option title="Usar PDF de ejemplo" id="clinical-sample" accent onPress={() => void chooseFile('sample')} />
        <Text style={s.hint}>{busy ? 'Abriendo…' : 'Hasta 2 MB por archivo.'}</Text>
      </BottomPanel>;
      case 'details': return <ExtraDetails initial={draft.details} medication={draft.type === 'Medicamento'} onDismiss={dismiss}
        onDone={details => patch({ details })} />;
    }
  }
  const sheetProps = { ...controls, overlay: overlay(), onOverlayDismiss: dismiss, dismissible: !busy, avoidKeyboard: true };
  if (page === 'types') return <ArchivePopup {...sheetProps} title="Agregar registro" contentKey="clinical-types">
    <View testID="registration-choice">
      <Text accessibilityRole="header" style={s.question}>¿Qué quieres agregar?</Text>
      {captureTypes.map(type => (
        <Pressable key={type} testID={'clinical-type-' + type} accessibilityRole="button"
          accessibilityLabel={clinicalTypeLabel(type)} onPress={() => selectType(type)}
          style={({ pressed }) => [s.item, s.compactItem, pressed && s.pressed]}>
          <ClinicalTypeLabel type={type} selector />
        </Pressable>
      ))}
    </View>
  </ArchivePopup>;
  if (page === 'parameters') return <ArchivePopup {...sheetProps} title="Parámetro corporal" contentKey="clinical-params">
    {BODY_PARAMETERS.map(entry => <Option key={entry.kind} title={entry.label} value={entry.unit}
      id={'clinical-measure-' + entry.kind} onPress={() => chooseMeasurement(entry.kind)} />)}
  </ArchivePopup>;

  const metric = draft.type === 'Parámetro corporal';
  const [caption, placeholder] = names[draft.type] ?? ['Nombre del registro', 'Escribe un nombre'];
  const field = (key: Catalog | 'date' | 'order' | 'type', value: string, empty = 'Seleccionar') =>
    <Pressable accessibilityRole="button" testID={'clinical-field-' + key} onPress={() => {
      if (key === 'type') { Keyboard.dismiss(); fromForm.current = true; setPage('types'); }
      else show(key);
    }} style={({ pressed }) => [s.field, pressed && s.pressed]}>
      <Text style={s.key}>{labels[key]}</Text>
      <Text numberOfLines={2} style={[s.value, !value && s.muted]}>{value || empty}</Text>
    </Pressable>;
  const footer = <>
    {!!error && <Text testID="clinical-error" accessibilityRole="alert" style={s.error}>{error}</Text>}
    <ArchiveAddButton testID="clinical-save" label={busy ? 'Espera…' : 'Guardar registro'} onPress={() => void save()} disabled={busy} />
  </>;
  return <ArchivePopup {...sheetProps} title="Agregar registro" contentKey="clinical-capture" footerAlignment="wide" footer={footer}>
    <View pointerEvents={busy ? 'none' : 'auto'}>
      {field('type', clinicalTypeLabel(draft.type))}
      <Text style={s.label}>{metric ? 'Parámetro corporal' : caption}</Text>
      <View style={s.nameRow}>
        <View pointerEvents="none" style={s.nameBackground} />
        {metric ? <Pressable accessibilityRole="button" style={[s.flex, s.nameTarget]} onPress={() => { fromForm.current = true; setPage('parameters'); }}>
          <Text style={s.name}>{bodyParameterDefinition(draft.measurement.kind).label}</Text>
        </Pressable> : <TextInput ref={titleInput} testID="clinical-name" accessibilityLabel={caption} value={draft.title}
          onChangeText={title => patch({ title })} style={[s.name, s.flex, s.nameTarget]} placeholder={placeholder} placeholderTextColor={colors.muted}
          returnKeyType="done" maxLength={120} />}
        <Pressable testID="clinical-pin" accessibilityRole="button" accessibilityState={{ selected: draft.pinned }}
          accessibilityLabel={draft.pinned ? 'Desanclar registro' : 'Anclar registro'}
          style={({ pressed }) => [s.pinTarget, pressed && s.pressed]} onPress={() => patch({ pinned: !draft.pinned })}>
          <View style={[s.pin, draft.pinned && s.pinned]}>
            <FontAwesome name="anchor" size={16} color={draft.pinned ? 'white' : colors.tealDark} />
          </View>
        </Pressable>
      </View>
      {metric && <Measurement measurement={draft.measurement} onChange={change => patch({ measurement: { ...draft.measurement, ...change } })} />}
      {field('condition', draft.conditions.length > 1 ? draft.conditions.length + ' seleccionados' : draft.conditions[0], 'Sin asociar')}
      {field('date', parseDate(draft.measurement.date).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).replaceAll(' de ', ' ').replace('.', ''))}
      {field('specialty', draft.specialty)}
      {field('institution', draft.institution)}
      {field('order', orders[order])}
      {draft.attachment ? <View style={s.field}>
        <Pressable accessibilityRole="button" style={s.flex} testID="clinical-preview"
          onPress={() => { if (draft.attachment) void openAttachment(draft.attachment).catch(e => setError(message(e))); }}>
          <Text numberOfLines={2} style={s.itemTitle}>{draft.attachment.name}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" testID="clinical-remove" style={s.smallAction} onPress={() => setFile()}>
          <Text style={s.textLink}>Quitar</Text>
        </Pressable>
      </View> : <Option id="clinical-attach" accent title="Adjuntar foto o PDF" onPress={() => show('attachment')} />}
      <Option id="clinical-details" accent title="Más detalles" onPress={() => show('details')} />
    </View>
  </ArchivePopup>;
}

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  navy: { color: colors.navy },
  muted: { color: colors.muted },
  pressed: { opacity: 0.5 },
  question: { color: colors.navy, fontSize: 21, fontWeight: '700', letterSpacing: -.55, marginTop: 14, marginBottom: 10 },
  compactItem: { minHeight: 48 },
  item: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10,
    borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth },
  itemTitle: { flexShrink: 1, color: colors.navy, fontSize: 16, lineHeight: 22 },
  link: { color: colors.tealDark, fontWeight: '600', fontSize: 15 },
  selection: { marginLeft: 'auto', fontSize: 13, color: colors.tealDark, fontWeight: '500' },
  label: { color: '#536B82', marginTop: 10, marginBottom: 6, fontSize: 14, lineHeight: 19 },
  nameRow: { flexDirection: 'row', alignItems: 'center', marginTop: -4, marginBottom: 3 },
  // Keep both touch targets at 44 pt around a 36 pt field.
  nameBackground: { position: 'absolute', top: 4, bottom: 4, left: 0, right: 0, borderRadius: 14, backgroundColor: '#EFF3F6' },
  nameTarget: { position: 'relative', zIndex: 1, minHeight: 44, justifyContent: 'center' },
  name: { color: colors.navy, fontWeight: '400', paddingLeft: 12, paddingVertical: 6, fontSize: 14 },
  pinTarget: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  pin: { width: 28, height: 28, backgroundColor: '#D9F2EF', borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  pinned: { backgroundColor: colors.tealDark },
  field: { flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'space-between', minHeight: 48,
    paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  key: { color: colors.navy, fontSize: 15, fontWeight: '600', maxWidth: '55%', lineHeight: 20, letterSpacing: -.18 },
  value: { textAlign: 'right', color: colors.tealDark, flexShrink: 1, fontSize: 14, lineHeight: 20 },
  button: { minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 28, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: colors.navy },
  soft: { backgroundColor: '#EFF3F6' },
  primaryLabel: { color: 'white', fontWeight: '600', fontSize: 16, textAlign: 'center' },
  smallAction: { justifyContent: 'center', minHeight: 44, paddingHorizontal: 4 },
  textLink: { fontSize: 14, color: colors.tealDark },
  error: { color: '#A13236', fontSize: 14, lineHeight: 19, marginBottom: 8 },
  overlay: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end', backgroundColor: 'rgba(8,36,65,.3)' },
  panel: { backgroundColor: 'white', borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '97%', paddingHorizontal: 22 },
  panelHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 6 },
  heading: { flex: 1, color: colors.navy, fontWeight: '700', fontSize: 20, letterSpacing: -.5 },
  grip: { height: 4, width: 40, borderRadius: 4, backgroundColor: '#AFBECA', alignSelf: 'center', marginTop: 9 },
  panelFooter: { marginTop: 12, marginBottom: 6 },
  input: { fontSize: 15, minHeight: 44, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 15, backgroundColor: '#EFF3F6', color: colors.navy },
  multiline: { minHeight: 90, textAlignVertical: 'top' },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  hint: { color: '#536B82', fontSize: 14, marginVertical: 14, lineHeight: 20 },
});
