import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import {
  Button,
  Card,
  Chip,
  colors,
  confirmAction,
  Empty,
  Icon,
  notify,
  Row,
  SectionTitle,
  styles,
  TextField,
} from '../components/ui';
import { dateLabel, parseDate, todayISO } from '../domain/dates';
import { clinicalTypeGroup, clinicalTypeLabel, clinicalTypeOptions as recordTypes } from '../domain/clinicalRecordTypes';
import type { ClinicalRecord, Medication } from '../domain/types';
import { openAttachment, pickAttachment, shareClinicalRecord, shareMedication } from '../services/files';
import { useAppStore } from '../state/store';
import Sheet, { ArchiveAddButton, ArchiveFilterButton } from '../components/ArchivePopup';
import { MenuToolbar } from '../components/MenuHeader';
import SegmentedTabs from '../components/SegmentedTabs';
import HistoryFiltersPopup from '../components/HistoryFiltersPopup';
import RecordRegistrationFlow from '../components/RecordRegistrationFlow';
import RegistrationChoiceSheet from '../components/RegistrationChoiceSheet';
import ClinicalCaptureSheet, { ClinicalCatalog } from '../components/ClinicalCaptureSheet';
import ClinicalTypeLabel from '../components/ClinicalTypeLabel';
import MedicationRegistrationForm from '../components/MedicationRegistrationForm';
import MedicationsScreen from './MedicationsScreen';
import { emptyHistoryFilters, hasHistoryFilters, historyConditionOptions, matchesHistoryFilters, recordConditions, sortHistoryRecords } from '../domain/historyFilters';
import { normalizeSearch } from '../domain/navigation';
import { getClinicalRecordPresentation } from '../domain/clinicalRecordPresentation';

type RecordDraft = Omit<ClinicalRecord, 'id' | 'pinned'>;
type MedicationDraft = Omit<Medication, 'id'>;
type Page = 'history' | 'list' | 'record' | 'registrationKind' | 'recordMode' | 'recordForm' | 'medicationForm';
const historyCategories: { label: string; type: ClinicalRecord['type'] | 'Todos'; icon: string }[] = [
  { label: 'Mi historial', type: 'Todos', icon: 'folder' },
  { label: 'Consultas', type: 'Consulta', icon: 'stethoscope' },
  { label: 'Recetas y\nmedicamentos', type: 'Receta', icon: 'diagnostics' },
  { label: 'Cartilla de\nvacunación', type: 'Vacuna', icon: 'card' },
];
const recordIcons: Record<ClinicalRecord['type'], string> = {
  Medicamento: 'pill',
  Laboratorio: 'activity',
  'Parámetro corporal': 'activity',
  Documento: 'document',
  'Estudio de imagen': 'file',
  'Nota de evolución': 'file',
  Consulta: 'doctor',
  Estudio: 'activity',
  Receta: 'document',
  Vacuna: 'shield',
  Nota: 'file',
  Procedimiento: 'plus',
  Hospitalización: 'hospital',
  Alergia: 'alert',
  Antecedente: 'heart',
};
const newRecord = (): RecordDraft => ({
  type: 'Consulta',
  title: '',
  date: todayISO(),
  doctorName: '',
  description: '',
});
const newMedication = (): MedicationDraft => ({
  name: '',
  dose: '',
  frequency: '',
  startDate: todayISO(),
  endDate: '',
  active: true,
});
function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const d = new Date(year, month - 1, day, 12);
  return (
    year >= 1900 && d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day
  );
}
function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Intenta de nuevo.';
}
function numericRecordDate(date: string) {
  return date.split('-').reverse().join('/');
}
function monthLabel(date: string) {
  const label = parseDate(date).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
  return label.charAt(0).toLocaleUpperCase('es-MX') + label.slice(1);
}
function HistoryRecordIcon({ type, size = 15 }: { type: ClinicalRecord['type']; size?: number }) {
  return type === 'Consulta' ? <FontAwesome name="stethoscope" size={size} color={colors.teal} /> : <Icon name={recordIcons[type]} size={size} color={colors.teal} />;
}

type ArchiveProps = {
  onClose: () => void;
  initialType?: ClinicalRecord['type'];
  initialCreate?: boolean;
  initialHistory?: boolean;
  initialListTitle?: string;
  initialTab?: 'records' | 'medications';
};

export default function ArchiveScreen(props: ArchiveProps) {
  const { state } = useAppStore();
  return <ArchiveContent key={state.profile.id} {...props} />;
}

function ArchiveContent({
  onClose: closeScreen,
  initialType,
  initialCreate = false,
  initialHistory = false,
  initialListTitle,

  initialTab = 'records',
}: ArchiveProps) {
  const {
    state,
    storageError,
    addRecord,
    updateRecord,
    setRecordPinnedPersisted,
    deleteRecord,
    addMedicationPersisted,
    updateMedication,
    deleteMedication,
  } = useAppStore();
  const [tab, setTab] = useState<'records' | 'medications'>(initialTab);
  const [historyMedicationOpen, setHistoryMedicationOpen] = useState(false);
  const [page, setPage] = useState<Page>(initialCreate ? 'registrationKind' : initialHistory && !initialListTitle ? 'history' : 'list');
  const [createReturn, setCreateReturn] = useState<'history' | 'list' | null>(initialCreate ? null : initialHistory && !initialListTitle ? 'history' : 'list');
  const [historyList, setHistoryList] = useState(!!initialListTitle);
  const [query, setQuery] = useState('');
  const [clinicalSearchFocused, setClinicalSearchFocused] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [historyFilters, setHistoryFilters] = useState(emptyHistoryFilters);
  const clinicalTimeline = (initialHistory || initialCreate) && !initialListTitle;
  const filtersActive = hasHistoryFilters(clinicalTimeline ? { ...historyFilters, order: 'recent' } : historyFilters);
  const [recordView, setRecordView] = useState<'all' | 'pinned'>('all');
  const [conditionOpen, setConditionOpen] = useState(false);
  const [savedId, setSavedId] = useState('');
  const listScroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (!savedId) return;
    const timeout = setTimeout(() => setSavedId(''), 4500);
    return () => clearTimeout(timeout);
  }, [savedId]);
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState('');
  const pinPending = useRef(false);
  const [type, setType] = useState<ClinicalRecord['type'] | 'Todos'>(initialType ?? 'Todos');
  const [medicationFilter, setMedicationFilter] = useState<'Todos' | 'Vigentes' | 'Anteriores'>(
    'Vigentes',
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const shownRecord = useRef<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [recordDraft, setRecordDraft] = useState<RecordDraft>(newRecord);
  const [medicationDraft, setMedicationDraft] = useState<MedicationDraft>(newMedication);
  const [medicationReturn, setMedicationReturn] = useState<'registrationKind' | 'list'>('registrationKind');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const sharePending = useRef(false);
  const medicationSaving = useRef(false);
  const medicationSavedAt = useRef(0);
  const [medicationSavedTime, setMedicationSavedTime] = useState(0);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  async function sendRecord(record: ClinicalRecord) {
    if (sharePending.current) return;
    sharePending.current = true; setSharingId(record.id);
    const snapshot = { ...record, ...(record.attachment && { attachment: { ...record.attachment } }) };
    const patientName = state.profile.name;
    try { await shareClinicalRecord(snapshot, patientName); }
    catch (reason) { notify('No se pudo abrir Compartir', errorMessage(reason)); }
    finally { sharePending.current = false; setSharingId(null); }
  }
  async function sendMedication(item: Medication) {
    if (sharePending.current) return;
    sharePending.current = true; setSharingId(item.id);
    const snapshot = { ...item }, patientName = state.profile.name;
    try { await shareMedication(snapshot, patientName); }
    catch (reason) { notify('No se pudo abrir Compartir', errorMessage(reason)); }
    finally { sharePending.current = false; setSharingId(null); }
  }
  const selectedRecord = state.records.find((record) => record.id === selectedId);
  const onClose = closeScreen;
  const filterCandidates = useMemo(() => {
    const text = normalizeSearch(query);
    return state.records
      .filter(
        (record) =>
          (type === 'Todos' || clinicalTypeGroup(record.type) === clinicalTypeGroup(type)) &&
          (!clinicalTimeline || recordView === 'all' || record.pinned === true) &&
          (!text ||
            normalizeSearch(`${record.title} ${clinicalTypeLabel(record.type)} ${record.doctorName} ${record.specialty ?? ''} ${record.institution ?? ''} ${recordConditions(record).join(' ')} ${record.description} ${record.date} ${numericRecordDate(record.date)}`).includes(text)),
      );
  }, [state.records, query, type, clinicalTimeline, recordView]);
  const records = useMemo(() => sortHistoryRecords(
    filterCandidates.filter(record => matchesHistoryFilters(record, historyFilters)), historyFilters.order,
  ), [filterCandidates, historyFilters]);
  const historyRows = useMemo(() => records.map(record => {
    // Older measurements were saved as notes. Use the same validation as the detail screen.
    if (clinicalTimeline && (record.type === 'Nota' || record.type === 'Parámetro corporal')) {
      const presentation = getClinicalRecordPresentation(record);
      if (presentation.bodyParameter) return { record, title: presentation.title, displayType: 'Parámetro corporal' as const };
    }
    return { record, title: record.title, displayType: record.type };
  }), [records, clinicalTimeline]);
  const medications = useMemo(
    () =>
      state.medications
        .filter(
          (item) =>
            medicationFilter === 'Todos' ||
            (medicationFilter === 'Vigentes' ? item.active : !item.active),
        )
        .sort((a, b) => b.startDate.localeCompare(a.startDate)),
    [state.medications, medicationFilter],
  );
  const back = () => {
    setError('');
    setPinError('');
    setPage((initialHistory || initialCreate) && !historyList ? 'history' : 'list');
  };
  function selectRecord(id: string | null) {
    setSavedId('');
    shownRecord.current = id;
    setSelectedId(id);
    setPinError('');
  }
  async function toggleRecordPin(record: ClinicalRecord) {
    if (pinPending.current) return;
    pinPending.current = true; setPinBusy(true); setPinError('');
    try { await setRecordPinnedPersisted(record.id, !record.pinned); }
    catch {
      if (alive.current && shownRecord.current === record.id) setPinError('No se pudo guardar el anclaje. Intenta de nuevo.');
    } finally {
      pinPending.current = false;
      if (alive.current) setPinBusy(false);
    }
  }
  const pinButton = selectedRecord ?
    <Pressable testID="history-pin-toggle" accessibilityRole="button"
      accessibilityLabel={pinBusy ? 'Guardando anclaje' : selectedRecord.pinned ? 'Desanclar registro' : 'Anclar registro'}
      accessibilityState={{ disabled: pinBusy, busy: pinBusy, selected: !!selectedRecord.pinned }} disabled={pinBusy}
      aria-pressed={!!selectedRecord.pinned}
      onPress={() => void toggleRecordPin(selectedRecord)} style={({ pressed }) => [clinicalTimeline ? local.detailPin : local.pinAction, (pressed || pinBusy) && { opacity: .6 }]}>
      <Icon name={selectedRecord.pinned ? 'pin' : 'pin-outline'} size={22} color={colors.tealDark} />
      {!clinicalTimeline && <Text style={local.pinText}>{pinBusy ? 'Guardando…' : selectedRecord.pinned ? 'Desanclar registro' : 'Anclar registro'}</Text>}
    </Pressable> : null;
  const pinControl = selectedRecord ? <View style={local.pinSection}>
    {pinButton}
    {!!pinError && <Text testID="history-pin-error" accessibilityRole="alert" style={styles.error}>{pinError}</Text>}
  </View> : null;
  function startRecord(record?: ClinicalRecord) {
    if (!record) {
      setSavedId('');
      setEditingId(null);
      setRecordDraft(newRecord());
      setCreateReturn(page === 'history' ? 'history' : 'list');
      setError('');
      setMedicationDraft(newMedication());
      setPage('registrationKind');
      return;
    }
    setEditingId(record?.id ?? null);
    setRecordDraft(
      record
        ? {
            type: record.type,
            title: record.title,
            date: record.date,
            doctorName: record.doctorName,
            time: record.time,
            specialty: record.specialty,
            institution: record.institution,
            reason: record.reason,
            condition: record.condition,
            description: record.description,
            attachment: record.attachment,
          }
        : { ...newRecord(), type: type === 'Todos' ? 'Consulta' : type },
    );
    setError('');
    setPage('recordForm');
  }
  function startMedication(item?: Medication) {
    // The list's Add action occupies the former Save button's touch area.
    if (!item && Date.now() - medicationSavedAt.current < 450) return;
    setMedicationReturn('list');
    setEditingId(item?.id ?? null);
    setMedicationDraft(
      item
        ? {
            name: item.name,
            dose: item.dose,
            frequency: item.frequency,
            startDate: item.startDate,
            endDate: item.endDate || '',
            active: item.active,
          }
        : newMedication(),
    );
    setError('');
    setPage('medicationForm');
  }
  async function attach(mode: 'file' | 'photo' = 'file') {
    setBusy(true);
    setError('');
    try {
      const attachment = await pickAttachment(mode);
      if (attachment) setRecordDraft((draft) => ({ ...draft, attachment }));
    } catch (e) {
      setError(`No se pudo adjuntar el archivo. ${errorMessage(e)}`);
    } finally {
      setBusy(false);
    }
  }
  async function openFile(record: Pick<ClinicalRecord, 'attachment'>) {
    if (!record.attachment) return;
    try {
      await openAttachment(record.attachment);
    } catch (e) {
      notify('No se pudo abrir el archivo', errorMessage(e));
    }
  }
  function validateRecord() {
    const message = !recordDraft.title.trim() ? 'Escribe un título para el registro.'
      : recordDraft.type === 'Documento' && !recordDraft.attachment ? 'Adjunta una foto o un PDF para guardar el documento.'
      : recordDraft.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(recordDraft.time) ? 'Usa una hora válida con formato HH:MM.'
      : !isDate(recordDraft.date) || recordDraft.date > todayISO() ? 'Usa una fecha real con formato AAAA-MM-DD, igual o anterior a hoy.'
      : '';
    setError(message);
    return !message;
  }
  function saveRecord() {
    if (busy || !validateRecord()) return;
    const data = {
      ...recordDraft,
      title: recordDraft.title.trim(),
      doctorName: recordDraft.doctorName.trim(),
      description: recordDraft.description.trim(),
      condition: recordDraft.condition?.trim() || undefined,
    };
    try {
      if (editingId) updateRecord(editingId, data);
      else addRecord(data);
      setError('');
      if (editingId) setPage((initialHistory || initialCreate) && !historyList ? 'history' : 'list');
      else {
        setType(initialListTitle ? initialType ?? 'Todos' : 'Todos');
        setHistoryFilters(emptyHistoryFilters);
        setRecordView('all');
        setQuery('');
        setHistoryList(true);
        setPage('list');
      }
      setTab('records');
    } catch (e) {
      setError(`No se pudo guardar el registro. ${errorMessage(e)}`);
    }
  }
  function removeRecord(record: ClinicalRecord) {
    confirmAction(
      'Eliminar registro',
      `Se eliminará “${record.title}” de este dispositivo. Esta acción no se puede deshacer.`,
      () => {
        try {
          deleteRecord(record.id);
          selectRecord(null);
          setPage('list');
        } catch (e) {
          notify('No se pudo eliminar', errorMessage(e));
        }
      },
    );
  }
  async function saveMedication() {
    if (medicationSaving.current) return;
    if (!medicationDraft.name.trim()) return setError('Escribe el nombre del medicamento.');
    if (!medicationDraft.dose.trim())
      return setError('Escribe la dosis tal como aparece en tu receta.');
    if (!medicationDraft.frequency.trim())
      return setError('Escribe la frecuencia indicada en tu receta.');
    if (!isDate(medicationDraft.startDate))
      return setError('Usa una fecha de inicio real con formato AAAA-MM-DD.');
    if (
      medicationDraft.endDate &&
      (!isDate(medicationDraft.endDate) || medicationDraft.endDate < medicationDraft.startDate)
    )
      return setError('La fecha de fin debe ser real e igual o posterior al inicio.');
    const data = {
      ...medicationDraft,
      name: medicationDraft.name.trim(),
      dose: medicationDraft.dose.trim(),
      frequency: medicationDraft.frequency.trim(),
      endDate: medicationDraft.endDate || undefined,
    };
    medicationSaving.current = true;
    setBusy(true);
    setError('');
    try {
      if (editingId) updateMedication(editingId, data);
      else await addMedicationPersisted(data);
      if (!alive.current) return;
      medicationSavedAt.current = Date.now();
      setMedicationSavedTime(medicationSavedAt.current);
      setError('');
      setPage('list');
      setTab('medications');
      setMedicationFilter(data.active ? 'Vigentes' : 'Anteriores');
    } catch (e) {
      if (alive.current) setError(`No se pudo guardar el medicamento. ${errorMessage(e)}`);
    } finally {
      medicationSaving.current = false;
      if (alive.current) setBusy(false);
    }
  }
  function removeMedication(item: Medication) {
    confirmAction(
      'Eliminar medicamento',
      `Se eliminará el registro de “${item.name}”. Esto no modifica ninguna receta médica.`,
      () => {
        try {
          deleteMedication(item.id);
        } catch (e) {
          notify('No se pudo eliminar', errorMessage(e));
        }
      },
    );
  }
  const errorView = error ? (
    <Text accessibilityRole="alert" style={styles.error}>
      {error}
    </Text>
  ) : null;
  const filterLabel = filtersActive ? 'Filtros del expediente, filtros activos' : 'Filtros del expediente';
  const toggleFilters = () => setFiltersOpen(open => !open);
  const filterButton = clinicalTimeline
    ? <ArchiveFilterButton testID="history-filter-button" label={filterLabel} expanded={filtersOpen} onPress={toggleFilters} />
    : <Pressable testID="history-filter-button" accessibilityRole="button" accessibilityLabel={filterLabel}
        accessibilityState={{ expanded: filtersOpen }} onPress={toggleFilters} hitSlop={5} style={local.filterButton}>
        <View style={[local.filterCircle, filtersActive && { backgroundColor: colors.teal }]}><Icon name="filters" size={17} color={filtersActive ? 'white' : colors.teal} /></View>
      </Pressable>;
  const clearFiltersButton = <View style={{ height: 22, alignItems: 'flex-end', justifyContent: 'center' }}>
    {filtersActive && <Pressable testID="history-clear-filters" accessibilityRole="button" accessibilityLabel="Borrar Filtros" onPress={() => setHistoryFilters(emptyHistoryFilters)} hitSlop={4} style={{ paddingVertical: 3, paddingHorizontal: 4 }}>
    <Text style={{ fontSize: 11, color: colors.teal }}>Borrar Filtros</Text>
    </Pressable>}
  </View>;
  const filterPanel = filtersOpen && <HistoryFiltersPopup
    value={historyFilters}
    specialties={[...new Set(state.records.map(record => record.specialty).filter((value): value is string => !!value))].sort()}
    institutions={[...new Set(state.records.map(record => record.institution).filter((value): value is string => !!value))].sort()}
    conditions={historyConditionOptions(state.records)}
    getResultCount={draft => filterCandidates.filter(record => matchesHistoryFilters(record, draft)).length}
    onClose={() => setFiltersOpen(false)}
    onApply={value => {
      setHistoryFilters(value);
      setFiltersOpen(false);
      if (page === 'history') setHistoryList(true);
    }}
  />;
  if (page === 'list' && tab === 'medications') return <MedicationsScreen onClose={historyMedicationOpen ? () => { setHistoryMedicationOpen(false); setTab('records'); setPage('history'); } : onClose} initialTab="treatments" lastSavedAt={medicationSavedTime} />;
  if (page === 'registrationKind' && clinicalTimeline) return <ClinicalCaptureSheet
    initialOrder={historyFilters.order}
    onBack={() => { if (createReturn) setPage(createReturn); else onClose(); }}
    onSaved={(id, order) => {
      setHistoryFilters({ ...emptyHistoryFilters, order });
      setQuery('');
      setType('Todos');
      setRecordView('all');
      setTab('records');
      setHistoryList(true);
      setSavedId(id);
      setPage('list');
    }}
  />;
  if (page === 'registrationKind') return <RegistrationChoiceSheet
    onClose={onClose}
    onBack={() => { if (createReturn) setPage(createReturn); else onClose(); }}
    onDocument={() => { setError(''); setEditingId(null); setPage('recordMode'); }}
    onMedication={() => { setError(''); setEditingId(null); setMedicationReturn('registrationKind'); setPage('medicationForm'); }}
  />;
  if (page === 'recordMode') return <RecordRegistrationFlow
    onClose={onClose}
    onBack={() => setPage('registrationKind')}
    storageError={storageError || undefined}
    onSave={draft => {
      addRecord({ ...draft, condition: draft.condition?.trim() || undefined });
      setType(initialListTitle ? initialType ?? 'Todos' : 'Todos');
      setHistoryFilters(emptyHistoryFilters);
      setRecordView('all');
      setQuery('');
      setHistoryList(true);
      setPage('list');
      setTab('records');
    }}
  />;
  if (page === 'recordForm')
    return (
      <Sheet
        title={editingId ? 'Editar registro' : 'Agregar registro'}
        onClose={onClose}
        onBack={back}
        footer={
          <Button
            title="Guardar registro"
            onPress={saveRecord}
            disabled={busy}
            testID="save-record"
            icon="check"
          />
        }
      >
        <Text style={styles.body}>
          Registra información de tu historial y conserva su archivo original.
        </Text>
        {editingId && <><SectionTitle>Tipo de registro</SectionTitle>
        <View style={styles.wrap}>
          {recordTypes.map((item) => (
            <Chip
              key={item}
              label={clinicalTypeLabel(item)}
              selected={clinicalTypeGroup(recordDraft.type) === item}
              onPress={() => setRecordDraft((draft) => ({ ...draft, type: item }))}
            />
          ))}
        </View></>}
        <TextField
          label="Título *"
          value={recordDraft.title}
          onChangeText={(title) => setRecordDraft((draft) => ({ ...draft, title }))}
          placeholder="Ej. Consulta de medicina general"
          maxLength={120}
          testID="record-title"
        />
        <TextField
          label="Fecha * (AAAA-MM-DD)"
          value={recordDraft.date}
          onChangeText={(date) => setRecordDraft((draft) => ({ ...draft, date }))}
          placeholder="2026-10-20"
          maxLength={10}
          keyboardType="numbers-and-punctuation"
          testID="record-date"
        />
        <TextField
          label="Profesional o laboratorio"
          value={recordDraft.doctorName}
          onChangeText={(doctorName) => setRecordDraft((draft) => ({ ...draft, doctorName }))}
          placeholder="Opcional"
          maxLength={120}
        />
        {recordDraft.type === 'Consulta' && <>
          <TextField label="Hora (opcional, HH:MM)" value={recordDraft.time ?? ''} onChangeText={time => setRecordDraft(draft => ({ ...draft, time }))} placeholder="10:30" maxLength={5} testID="record-time" />
          <TextField label="Especialidad (opcional)" value={recordDraft.specialty ?? ''} onChangeText={specialty => setRecordDraft(draft => ({ ...draft, specialty }))} maxLength={120} testID="record-specialty" />
          <TextField label="Motivo (opcional)" value={recordDraft.reason ?? ''} onChangeText={reason => setRecordDraft(draft => ({ ...draft, reason }))} maxLength={1000} multiline testID="record-reason" />
        </>}
        <TextField label="Institución u hospital (opcional)" value={recordDraft.institution ?? ''} onChangeText={institution => setRecordDraft(draft => ({ ...draft, institution }))} maxLength={160} testID="record-institution" />
        <TextField label="Padecimiento (opcional)" value={recordDraft.condition ?? ''} onChangeText={condition => setRecordDraft(draft => ({ ...draft, condition }))} placeholder="Padecimiento asociado al registro" maxLength={160} testID="record-condition" />
        <TextField
          label={recordDraft.type === 'Consulta' ? 'Resumen' : 'Detalles'}
          value={recordDraft.description}
          onChangeText={(description) => setRecordDraft((draft) => ({ ...draft, description }))}
          placeholder="Notas del registro, fuente o información útil"
          multiline
          maxLength={6000}
        />
        <SectionTitle>Archivo adjunto</SectionTitle>
        <Text style={[styles.small, { marginBottom: 8 }]}>
          PDF, imagen o texto · Hasta 2 MB. También puedes guardar sin un archivo.
        </Text>
        {recordDraft.attachment ? (
          <Card>
            <Row
              title={recordDraft.attachment.name}
              subtitle="Abrir o descargar archivo"
              icon="attachment"
              onPress={() => openFile(recordDraft)}
            />
            <Button
              title="Quitar archivo"
              secondary
              onPress={() => setRecordDraft((draft) => ({ ...draft, attachment: undefined }))}
            />
          </Card>
        ) : null}
        <Button
          title={
            busy
              ? 'Abriendo selector…'
              : recordDraft.attachment
                ? 'Cambiar archivo'
                : 'Adjuntar archivo'
          }
          onPress={() => void attach()}
          secondary
          disabled={busy}
          icon="attachment"
          testID="attach-record-file"
        />
        {errorView}
      </Sheet>
    );

  if (page === 'medicationForm')
    return <MedicationRegistrationForm
      draft={medicationDraft}
      onChange={setMedicationDraft}
      onSave={() => void saveMedication()}
      onClose={() => { if (!medicationSaving.current) onClose(); }}
      onBack={() => {
        if (medicationSaving.current) return;
        setError('');
        setPage(medicationReturn);
        if (medicationReturn === 'list') setTab('medications');
      }}
      editing={!!editingId}
      error={error || storageError || undefined}
      busy={busy}
    />;

  if (clinicalTimeline && page === 'record' && selectedRecord) {
    const presentation = getClinicalRecordPresentation(selectedRecord);
    const reading = presentation.bodyParameter;
    const detailRow = (label: string, value: string, id?: string) => <View style={local.recordDataRow}>
      <Text style={local.recordDataLabel}>{label}</Text><Text testID={id} selectable style={local.recordDataValue}>{value}</Text>
    </View>;
    const conditions = recordConditions(selectedRecord);
    return <Sheet title="Expediente clínico" onClose={onClose} onBack={back} contentKey={`history-detail-${selectedRecord.id}`}
      onOverlayDismiss={() => setConditionOpen(false)} avoidKeyboard={conditionOpen}
      overlay={conditionOpen && <ClinicalCatalog field="condition" records={state.records} initial={conditions}
        onDismiss={() => setConditionOpen(false)} onDone={values => {
          updateRecord(selectedRecord.id, { condition: values[0], conditions: values });
          setConditionOpen(false);
        }} />} footer={
      <Pressable testID="detail-send" accessibilityRole="button" accessibilityLabel={`Compartir registro: ${selectedRecord.title}`}
        disabled={sharingId !== null || pinBusy} accessibilityState={{ disabled: sharingId !== null || pinBusy, busy: sharingId !== null }}
        onPress={() => void sendRecord(selectedRecord)} style={({ pressed }) => [local.detailShare, (pressed || sharingId !== null || pinBusy) && { opacity: .55 }]}>
        <Icon name="share-outline" size={23} color={colors.teal} /><Text style={local.detailShareText}>{sharingId === selectedRecord.id ? 'Abriendo…' : 'Compartir registro'}</Text>
      </Pressable>
    }>
      <View testID="history-record-detail">
        <View style={local.recordDetailHeading}>
          <View style={local.flex}>
            <Text testID="history-detail-title" accessibilityRole="header" style={local.recordDetailTitle}>{presentation.title}</Text>
            <Text style={local.detailMeta}>{parseDate(selectedRecord.date).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}{selectedRecord.time ? ` · ${selectedRecord.time}` : ''}</Text>
          </View>
          {pinButton}
        </View>
        {!!pinError && <Text testID="history-pin-error" accessibilityRole="alert" style={styles.error}>{pinError}</Text>}
        {reading && <View testID="history-detail-reading" accessible accessibilityLabel={`${reading.label}: ${reading.value} ${reading.unit}`} style={local.recordReading}>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Icon name={reading.kind === 'heart-rate' || reading.kind === 'resting-heart-rate' ? 'fitness-outline' : reading.icon} size={42} color={colors.teal} /></View>
          <Text testID="history-detail-value" style={local.recordReadingValue}>{reading.value}</Text>
          <Text testID="history-detail-unit" style={local.recordReadingUnit}>{reading.unit}</Text>
        </View>}
        <View testID="history-detail-data" style={[local.recordData, !reading && local.recordDataWithoutReading]}>
          {detailRow('Tipo', presentation.typeLabel, 'history-detail-type')}
          {detailRow('Origen', selectedRecord.doctorName || (reading ? 'Registro personal' : 'Sin origen registrado'), 'history-detail-origin')}
          {!!reading && detailRow('Fuente', reading.source, 'history-detail-source')}
          {!!selectedRecord.specialty && detailRow('Especialidad', selectedRecord.specialty)}
          {!!selectedRecord.institution && (!reading || (selectedRecord.type === 'Parámetro corporal' && selectedRecord.institution !== 'Captura manual')) && detailRow('Institución', selectedRecord.institution)}
          <Pressable testID="history-detail-condition-edit" accessibilityRole="button" accessibilityLabel={`Editar padecimiento: ${conditions.join(', ') || 'Sin asociar'}`}
            disabled={pinBusy} accessibilityState={{ disabled: pinBusy }} onPress={() => setConditionOpen(true)} style={({ pressed }) => [local.recordDataRow, (pressed || pinBusy) && { opacity: .6 }]}>
            <Text style={local.recordDataLabel}>Padecimiento</Text><Text testID="history-detail-condition" style={local.recordDataValue}>{conditions.join(', ') || 'Sin asociar'}</Text>
            <Icon name="chevronRight" size={19} color="#718198" />
          </Pressable>
        </View>
        {selectedRecord.type === 'Consulta' && !!selectedRecord.reason && <View testID="history-detail-reason" style={local.recordDetailSection}>
          <Text style={local.recordSectionLabel}>Motivo de consulta</Text><Text selectable style={local.detailBody}>{selectedRecord.reason}</Text>
        </View>}
        <View testID="history-detail-summary" style={local.recordDetailSection}>
          {!reading && <Text style={local.recordSectionLabel}>{selectedRecord.type === 'Consulta' ? 'Resumen de la consulta' : 'Detalles del registro'}</Text>}
          <Text testID="history-detail-description" selectable style={local.recordDescription}>{presentation.description || 'Sin detalles registrados.'}</Text>
        </View>
        {!!selectedRecord.attachment && <Pressable testID="consultation-attachment" accessibilityRole="button" accessibilityLabel={`Abrir ${selectedRecord.attachment.name}`} onPress={() => void openFile(selectedRecord)} style={({ pressed }) => [local.detailAttachment, pressed && { opacity: .6 }]}>
          <Icon name="document-text-outline" size={24} color={colors.teal} /><Text style={local.attachmentTitle}>{selectedRecord.attachment.name}</Text>
          <Text style={local.attachmentFormat}>{selectedRecord.attachment.mimeType === 'application/pdf' ? 'PDF' : selectedRecord.attachment.mimeType.startsWith('image/') ? 'Imagen' : 'Archivo'}</Text><Icon name="chevronRight" size={20} color="#52718F" />
        </Pressable>}
        <Pressable testID="edit-record" accessibilityRole="button" accessibilityLabel="Editar registro" disabled={pinBusy} onPress={() => startRecord(selectedRecord)} style={local.detailEdit}>
          <Icon name="edit" size={16} color={colors.teal} /><Text style={{ color: colors.tealDark, fontSize: 12 }}>Editar registro</Text>
        </Pressable>
      </View>
    </Sheet>;
  }

  if ((initialHistory || initialCreate) && page === 'record' && selectedRecord) return <>
    <Sheet title={clinicalTimeline ? 'Expediente clínico' : 'Historial'} onClose={onClose} onBack={back} contentKey={`history-detail-${selectedRecord.id}`} footer={
      <Pressable testID="detail-send" accessibilityRole="button" accessibilityLabel={`Compartir registro: ${selectedRecord.title}`} disabled={sharingId !== null || pinBusy} accessibilityState={{ disabled: sharingId !== null || pinBusy, busy: sharingId !== null }} onPress={() => void sendRecord(selectedRecord)} style={({ pressed }) => [local.detailShare, (pressed || sharingId !== null || pinBusy) && { opacity: .55 }]}><Icon name="share-outline" size={24} color={colors.teal} /><Text style={local.detailShareText}>{sharingId === selectedRecord.id ? 'Abriendo…' : 'Compartir registro'}</Text></Pressable>
    }>
      <View testID="history-record-detail">
        <View style={local.detailTitleRow}>
          <HistoryRecordIcon type={selectedRecord.type} size={38} />
          <View style={local.flex}>
            <Text style={local.detailTitle}>{selectedRecord.title}</Text>
            <Text style={local.detailMeta}>{parseDate(selectedRecord.date).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}{selectedRecord.time ? ` · ${selectedRecord.time}` : ''}</Text>
          </View>
        </View>
        {pinControl}
        <View style={local.detailSection}><Text style={local.detailSectionTitle}>Padecimiento</Text>
          <Text testID="history-detail-condition" style={local.detailBody}>{selectedRecord.condition || 'Sin padecimiento asociado'}</Text></View>
        {(!!selectedRecord.doctorName || !!selectedRecord.specialty || !!selectedRecord.institution) && <View style={local.detailDoctor}>
          {!!selectedRecord.doctorName && <Text style={local.detailProfessional}>{selectedRecord.doctorName}</Text>}
          {(!!selectedRecord.specialty || !!selectedRecord.institution) && <Text style={local.detailMeta}>{[selectedRecord.specialty, selectedRecord.institution].filter(Boolean).join(' · ')}</Text>}
        </View>}
        {selectedRecord.type === 'Consulta' && !!selectedRecord.reason && <View testID="history-detail-reason" style={local.detailSection}>
          <Text style={local.detailSectionTitle}>Motivo de consulta</Text>
          <Text selectable style={local.detailBody}>{selectedRecord.reason}</Text>
        </View>}
        <View testID="history-detail-summary" style={local.detailSection}>
          <Text style={local.detailSectionTitle}>{selectedRecord.type === 'Consulta' ? 'Resumen de la consulta' : 'Detalles del registro'}</Text>
          <Text selectable style={local.detailBody}>{selectedRecord.description || 'Sin detalles registrados.'}</Text>
        </View>
        <View style={local.detailSection}>
          <Text style={local.detailSectionTitle}>Documento adjunto</Text>
          {selectedRecord.attachment ? <Pressable testID="consultation-attachment" accessibilityRole="button" accessibilityLabel={`Abrir ${selectedRecord.attachment.name}`} onPress={() => void openFile(selectedRecord)} style={({ pressed }) => [local.detailAttachment, pressed && { opacity: .6 }]}>
            <Icon name="document-text-outline" size={27} color={colors.teal} />
            <Text style={local.attachmentTitle}>{selectedRecord.attachment.name}</Text>
            <Text style={local.attachmentFormat}>{selectedRecord.attachment.mimeType === 'application/pdf' ? 'PDF' : selectedRecord.attachment.mimeType.startsWith('image/') ? 'Imagen' : 'Archivo'}</Text>
            <Icon name="chevronRight" size={22} color="#52718F" />
          </Pressable> : <Text style={local.detailMeta}>Sin archivo adjunto</Text>}
        </View>
        <Pressable testID="edit-record" accessibilityRole="button" accessibilityLabel="Editar registro" disabled={pinBusy} onPress={() => startRecord(selectedRecord)} style={local.detailEdit}><Icon name="edit" size={16} color={colors.teal} /><Text style={{ color: colors.tealDark, fontSize: 12 }}>Editar registro</Text></Pressable>
      </View>
    </Sheet>
  </>;

  if (page === 'record' && selectedRecord)
    return (
      <Sheet
        title={clinicalTypeLabel(selectedRecord.type)}
        onClose={onClose}
        onBack={back}
        footer={
          <Button
            title="Editar registro"
            onPress={() => startRecord(selectedRecord)}
            icon="edit"
            testID="edit-record"
          />
        }
      >
        <Text style={styles.title}>{selectedRecord.title}</Text>
        {pinControl}
        <Text style={[styles.body, { marginTop: 7 }]}>
          {dateLabel(selectedRecord.date)} · {selectedRecord.date}
        </Text>
        <SectionTitle>Profesional o laboratorio</SectionTitle>
        <Text style={styles.rowTitle}>
          {selectedRecord.doctorName || 'Sin información registrada'}
        </Text>
        <SectionTitle>Detalles del registro</SectionTitle>
        <Card>
          <Text selectable style={styles.body}>
            {selectedRecord.description || 'No hay detalles adicionales.'}
          </Text>
        </Card>
        <SectionTitle>Archivo original</SectionTitle>
        {selectedRecord.attachment ? (
          <Card>
            <Row
              title={selectedRecord.attachment.name}
              subtitle="Abrir o descargar archivo adjunto"
              icon="attachment"
              onPress={() => openFile(selectedRecord)}
            />
          </Card>
        ) : (
          <Empty
            title="Sin archivo adjunto"
            description="Puedes adjuntarlo al editar este registro."
          />
        )}
        <Button
          title="Eliminar registro"
          danger
          onPress={() => removeRecord(selectedRecord)}
          icon="trash"
        />
      </Sheet>
    );

  if ((page === 'history' || ((initialHistory || initialCreate) && (page === 'list' || (page === 'record' && !selectedRecord)))) && tab === 'records') {
    const categoryTitle = initialListTitle ?? (clinicalTimeline ? 'Expediente clínico' : 'Historial');
    const sortControl = <Pressable testID="history-sort" accessibilityRole="button"
      accessibilityLabel={`Ordenar: ${historyFilters.order === 'oldest' ? 'Más antiguos' : 'Más recientes'}`}
      onPress={() => {
        setSavedId('');
        setHistoryFilters(current => ({ ...current, order: current.order === 'oldest' ? 'recent' : 'oldest' }));
      }} style={local.clinicalSort}>
      <Text style={local.clinicalSortText}>{historyFilters.order === 'oldest' ? 'Más antiguos' : 'Más recientes'}</Text>
    </Pressable>;
    const clinicalToolbar = <MenuToolbar right={filterButton}>
      <SegmentedTabs testID="history-record-tabs" labels={['Todo', 'Anclados']} testIDs={['history-tab-all', 'history-tab-pinned']}
        secondSelected={recordView === 'pinned'}
        onChange={pinned => { setSavedId(''); setRecordView(pinned ? 'pinned' : 'all'); }} />
    </MenuToolbar>;
    const clinicalHeader = <View style={local.clinicalHeader}>
      <View style={local.clinicalSearchSlot}>
        <View style={[local.clinicalSearch, clinicalSearchFocused && local.clinicalSearchActive]}>
          <TextInput testID="archive-search" accessibilityLabel="Buscar en mi expediente" placeholder="Buscar en mi expediente"
            onFocus={() => setClinicalSearchFocused(true)} onBlur={() => setClinicalSearchFocused(false)}
            placeholderTextColor="#7A8DA0" value={query} onChangeText={text => { setSavedId(''); setQuery(text); }} style={local.clinicalSearchInput} />
          {!!query && <Pressable testID="history-clear-search" accessibilityRole="button" accessibilityLabel="Borrar búsqueda"
            onPress={() => setQuery('')} style={local.clinicalSearchClear}><Text style={local.clinicalFilterLabel}>Borrar</Text></Pressable>}
        </View>
      </View>
    </View>;
    return <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }} pointerEvents={filtersOpen ? 'none' : 'auto'} aria-hidden={filtersOpen} accessibilityElementsHidden={filtersOpen} importantForAccessibility={filtersOpen ? 'no-hide-descendants' : 'auto'}>
      <Sheet title={categoryTitle} titleTestID={clinicalTimeline ? 'clinical-record-title' : undefined}
        scrollRef={listScroll} toolbar={clinicalTimeline ? clinicalToolbar : undefined}
        fixedHeader={clinicalTimeline ? clinicalHeader : undefined}
        onClose={onClose} onBack={onClose} contentKey="history-timeline" footerAlignment={clinicalTimeline ? 'center' : 'right'} footer={
        clinicalTimeline ? <>
        {!!savedId && <Text testID="clinical-saved" accessibilityRole="alert" style={local.saved}>Registro guardado</Text>}
        <ArchiveAddButton testID="add-archive-item" label="Agregar registro" onPress={() => startRecord()} />
        </> : <Pressable testID="add-archive-item" accessibilityRole="button" accessibilityLabel="Agregar registro" onPress={() => startRecord()} style={({ pressed }) => [local.historyAdd, { opacity: pressed ? .7 : 1 }]}><LinearGradient colors={['#15C9CC', '#00ADB2', '#009DA5']} style={local.historyAddCircle}><Icon name="plus" size={32} color="white" /></LinearGradient></Pressable>
      }>
        {!clinicalTimeline && <><View style={local.historyGrid} testID="history-categories">
          {historyCategories.map(category => <Pressable key={category.type} testID={`history-category-${category.type}`} accessibilityRole="button" accessibilityLabel={category.label.replace('\n', ' ')} accessibilityState={{ selected: type === category.type }} aria-pressed={type === category.type} onPress={() => { setType(category.type); setHistoryList(true); }} style={({ pressed }) => [local.historyCategory, pressed && { opacity: .65 }]}>
            <LinearGradient colors={type === category.type ? ['#D6F7F1', '#C8F0EA'] : ['#F7FDFD', '#E0F3F2']} style={local.historyIcon}>
              {category.type === 'Consulta' ? <FontAwesome name="stethoscope" size={26} color={colors.teal} /> : <Icon name={category.icon} size={28} color={colors.teal} />}
            </LinearGradient>
            <Text style={[local.historyLabel, type === category.type && local.historyLabelSelected]}>{category.label}</Text>
          </Pressable>)}
        </View>
        <View style={local.historySearch}>
          <Icon name="search" size={18} color={colors.tealDark} />
          <TextInput testID="archive-search" accessibilityLabel="Buscar en mi historial" placeholder="Buscar en mi historial" placeholderTextColor="#617B90" value={query} onChangeText={setQuery} style={local.historySearchInput} />
          {filterButton}
        </View>
        {clearFiltersButton}</>}
        {storageError && <Text accessibilityRole="alert" style={styles.error}>{storageError}</Text>}
        {type === 'Receta' && <Pressable testID="history-medications-link" accessibilityRole="button" accessibilityLabel="Ver mis medicamentos" onPress={() => { setHistoryMedicationOpen(true); setTab('medications'); setPage('list'); }} style={local.medicationsLink}><Icon name="pill" size={17} color={colors.teal} /><Text style={local.medicationsLinkText}>Ver medicamentos</Text><Icon name="chevronRight" size={16} color={colors.tealDark} /></Pressable>}
        <View testID="history-records">
          {clinicalTimeline && records.length > 0 && sortControl}
          {historyRows.map(({ record, title, displayType }, index) => <React.Fragment key={record.id}>
            {!clinicalTimeline && (index === 0 || records[index - 1].date.slice(0, 7) !== record.date.slice(0, 7)) &&
              <Text testID={`history-month-${record.date.slice(0, 7)}`} style={local.historyMonth}>{monthLabel(record.date)}</Text>}
            <View testID={`history-row-${record.id}`} style={savedId === record.id && local.freshRecord}
              onLayout={savedId === record.id ? event => {
                const y = Math.max(0, event.nativeEvent.layout.y - 48);
                requestAnimationFrame(() => listScroll.current?.scrollTo({ y, animated: false }));
              } : undefined}>
              <Pressable testID={`history-open-${record.id}`} accessibilityRole="button" accessibilityLabel={`${record.pinned ? 'Anclado. ' : ''}Ver ${title}, ${clinicalTypeLabel(displayType)}, ${clinicalTimeline ? numericRecordDate(record.date) : dateLabel(record.date)}`} onPress={() => { selectRecord(record.id); setPage('record'); }} style={({ pressed }) => [local.historyRecord, clinicalTimeline && local.clinicalRecord, pressed && { opacity: .6 }]}>
                <View style={local.flex}>
                  <Text numberOfLines={2} style={[local.historyRecordTitle, clinicalTimeline && local.clinicalRecordTitle]}>{title}</Text>
                  {clinicalTimeline ? <ClinicalTypeLabel type={displayType} />
                    : <View style={local.historyRecordMeta}><HistoryRecordIcon type={record.type} /><Text numberOfLines={1} style={local.historyProfessional}>{record.specialty || record.institution || clinicalTypeLabel(record.type)}</Text></View>}
                </View>
                <Text testID={`history-date-${record.id}`} style={[local.historyDate, clinicalTimeline && local.clinicalDate]}>
                  {clinicalTimeline ? numericRecordDate(record.date) : parseDate(record.date).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }).replace('.', '')}
                </Text>
                {!clinicalTimeline && <Icon name="chevronRight" size={18} color="#6684A0" />}
              </Pressable>
            </View>
          </React.Fragment>)}
          {records.length === 0 && <Text testID="history-empty" style={local.historyEmpty}>{clinicalTimeline && recordView === 'pinned'
            ? query.trim() || filtersActive ? 'No hay registros anclados que coincidan con tus filtros.' : 'Aún no tienes registros anclados. Abre un registro para anclarlo.'
            : query.trim() || filtersActive ? 'No hay registros que coincidan con tu búsqueda.' : 'Aún no tienes registros en esta categoría.'}</Text>}
        </View>
      </Sheet>
      </View>
      {filterPanel}
      </View>;
  }

  return (
    <Sheet
      title={tab === 'medications' ? 'Medicamentos' : type === 'Receta' ? 'Recetas' : type === 'Consulta' ? 'Historial' : 'Registros'}
      onClose={onClose}
      onBack={initialHistory ? () => { setHistoryList(false); setType('Todos'); setPage('history'); } : undefined}
      footer={
        <Button
          title={tab === 'records' ? 'Agregar registro' : 'Agregar medicamento'}
          onPress={() => (tab === 'records' ? startRecord() : startMedication())}
          icon="plus"
          testID="add-archive-item"
        />
      }
    >
      <Text style={styles.title}>Tu historia, organizada.</Text>
      <Text style={[styles.body, { marginTop: 6, marginBottom: 14 }]}>
        {state.profile.name} · Información local de demostración
      </Text>
      {storageError && (
        <Text accessibilityRole="alert" style={styles.error}>
          {storageError}
        </Text>
      )}
      {!initialHistory && <View style={styles.wrap}>
        <Chip label="Historial" selected={tab === 'records'} onPress={() => setTab('records')} />
        <Chip
          label="Medicamentos"
          selected={tab === 'medications'}
          onPress={() => setTab('medications')}
        />
      </View>}
      {tab === 'records' ? (
        <>
          <TextField
            placeholder="Buscar por título, profesional o detalle"
            value={query}
            onChangeText={setQuery}
            testID="archive-search"
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
            <Chip label="Todos" selected={type === 'Todos'} onPress={() => setType('Todos')} />
            {recordTypes.map((item) => (
              <Chip
                key={item}
                label={clinicalTypeLabel(item)}
                selected={type === item}
                onPress={() => setType(item)}
              />
            ))}
          </ScrollView>
          <Text style={styles.small}>
            {records.length} {records.length === 1 ? 'registro' : 'registros'} · Más recientes
            primero
          </Text>
          {records.length === 0 ? (
            <Empty
              title={state.records.length ? 'Sin coincidencias' : 'Tu historial empieza aquí'}
              description={
                state.records.length
                  ? 'Prueba con otra búsqueda o tipo de registro.'
                  : 'Agrega una consulta, estudio, receta, vacuna o nota.'
              }
              action={state.records.length ? 'Limpiar búsqueda' : 'Agregar registro'}
              onAction={() =>
                state.records.length ? (setQuery(''), setType('Todos')) : startRecord()
              }
            />
          ) : (
            records.map((record) => (
              <Card key={record.id} style={{ marginTop: 10 }}>
                <Text style={styles.badge}>
                  {clinicalTypeLabel(record.type)} · {record.date}
                </Text>
                <Row
                  title={record.title}
                  subtitle={`${record.doctorName || 'Añadido por ti'}${record.attachment ? ' · Archivo adjunto' : ''}`}
                  icon={recordIcons[record.type]}
                  onPress={() => {
                    selectRecord(record.id);
                    setPage('record');
                  }}
                />
              </Card>
            ))
          )}
        </>
      ) : (
        <>
          <View style={[styles.wrap, { marginTop: 6 }]}>
            {(['Vigentes', 'Anteriores', 'Todos'] as const).map((item) => (
              <Chip
                key={item}
                label={item}
                selected={medicationFilter === item}
                onPress={() => setMedicationFilter(item)}
              />
            ))}
          </View>
          <Text style={[styles.small, { marginBottom: 10 }]}>
            Información copiada de tus recetas; no modifica un tratamiento.
          </Text>
          {medications.length === 0 ? (
            <Empty
              title="Sin medicamentos en esta vista"
              description="Agrega un registro o cambia el filtro."
              action="Agregar medicamento"
              onAction={() => startMedication()}
            />
          ) : (
            medications.map((item) => (
              <Card key={item.id}>
                <Row
                  title={item.name}
                  subtitle={item.active ? 'Vigente' : 'Anterior'}
                  icon="pill"
                  onPress={() => startMedication(item)}
                />
                <Text style={styles.body}>Dosis: {item.dose}</Text>
                <Text style={styles.body}>Frecuencia: {item.frequency}</Text>
                <Text style={[styles.small, { marginTop: 5 }]}>
                  Desde {item.startDate}
                  {item.endDate ? ` · Hasta ${item.endDate}` : ''}
                </Text>
                <View style={[local.switchRow, { marginTop: 12 }]}>
                  <Text style={[styles.rowTitle, { flex: 1 }]}>Marcar como vigente</Text>
                  <Switch
                    accessibilityLabel={`Tratamiento vigente: ${item.name}`}
                    value={item.active}
                    onValueChange={(active) => {
                      try {
                        updateMedication(item.id, { active });
                      } catch (e) {
                        notify('No se pudo actualizar', errorMessage(e));
                      }
                    }}
                    trackColor={{ true: colors.teal, false: colors.line }}
                  />
                </View>
                <View style={local.actions}>
                  <View style={{ flex: 1 }}>
                    <Button
                      title="Editar"
                      secondary
                      icon="edit"
                      onPress={() => startMedication(item)}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      title="Eliminar"
                      secondary
                      icon="trash"
                      onPress={() => removeMedication(item)}
                    />
                  </View>
                </View>
                <View style={{ marginTop: 8 }}><Button title="Enviar" secondary icon="send" testID={`medication-send-${item.id}`} disabled={sharingId !== null} onPress={() => void sendMedication(item)} /></View>
              </Card>
            ))
          )}
        </>
      )}
    </Sheet>
  );
}

const local = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  clinicalHeader: { paddingBottom: 8 },
  clinicalFilterLabel: { fontSize: 13, color: colors.tealDark },
  freshRecord: { backgroundColor: '#E1F7F3', paddingHorizontal: 9, borderRadius: 15 },
  saved: { textAlign: 'center', color: colors.tealDark, backgroundColor: '#E1F7F3', overflow: 'hidden', borderRadius: 22, fontSize: 14, padding: 11, marginBottom: 10 },
  // Home has a 36pt menu, a 44pt action and two 8pt gaps inside the same 24pt page insets.
  clinicalSearchSlot: { width: '100%', maxWidth: 540 - 2 * 24, alignSelf: 'center',
    paddingHorizontal: (36 + 44) / 2 + 8, marginTop: 10, marginBottom: 4 },
  clinicalSearch: { height: 38, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 22, backgroundColor: '#EFF2F6',
    borderWidth: 1, borderColor: 'transparent', paddingLeft: 13, paddingRight: 5 },
  clinicalSearchActive: { borderColor: colors.teal },
  clinicalSearchInput: { flex: 1, minWidth: 0, height: 36, color: colors.navy, fontSize: 12, paddingVertical: 0,
    ...Platform.select({ web: { outlineWidth: 0 } }) },
  clinicalSearchClear: { width: 52, height: 44, alignItems: 'center', justifyContent: 'center' },
  clinicalDate: { color: '#283449', fontVariant: ['tabular-nums'], textAlign: 'right', flexShrink: 0 },
  clinicalSort: { alignSelf: 'flex-end', justifyContent: 'center', minHeight: 44, minWidth: 96 },
  clinicalSortText: { textAlign: 'right', color: colors.muted, fontSize: 11, lineHeight: 16 },
  clinicalRecord: { minHeight: 60, paddingVertical: 9, gap: 12 },
  clinicalRecordTitle: { fontSize: 15, lineHeight: 20, fontWeight: '700', letterSpacing: -.2 },
  pinSection: { marginTop: 16, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  pinAction: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', minHeight: 44,
    borderRadius: 22, backgroundColor: '#EAF7F5', paddingHorizontal: 16, paddingVertical: 10 },
  pinText: { color: colors.tealDark, fontSize: 13, lineHeight: 19, fontWeight: '500' },
  filterButton: { width: 34, height: 37, alignItems: 'center', justifyContent: 'center', marginRight: 0 },
  filterCircle: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#E0F6F3', alignItems: 'center', justifyContent: 'center' },
  filterPanel: { marginTop: 10, padding: 14, borderRadius: 15, backgroundColor: '#F6FAFB', borderWidth: 1, borderColor: '#E2EDF1' },
  filterHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: 8 },
  filterTitle: { color: colors.navy, fontSize: 14, fontWeight: '600' },
  filterReset: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  filterDone: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  detailTitleRow: { flexDirection: 'row', alignItems: 'center', marginTop: 20, gap: 18 },
  recordDetailHeading: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 22 },
  recordDetailTitle: { color: colors.navy, fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -.4, marginBottom: 3 },
  detailPin: { width: 44, height: 44, borderRadius: 22, flexShrink: 0, backgroundColor: '#E0F4F3', alignItems: 'center', justifyContent: 'center' },
  recordReading: { minHeight: 110, paddingVertical: 24, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 10, rowGap: 4 },
  recordReadingValue: { color: colors.navy, fontSize: 46, lineHeight: 56, fontWeight: '700', letterSpacing: -1 },
  recordReadingUnit: { color: colors.navy, fontSize: 22, lineHeight: 30, marginTop: 12 },
  recordData: { marginTop: 4 },
  recordDataWithoutReading: { marginTop: 24 },
  recordDataRow: { minHeight: 48, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#DFE6ED' },
  recordDataLabel: { width: '44%', minWidth: 0, color: colors.navy, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  recordDataValue: { flex: 1, minWidth: 0, color: '#31415F', fontSize: 14, lineHeight: 21 },
  recordDetailSection: { marginTop: 24, gap: 7 },
  recordSectionLabel: { color: colors.navy, fontSize: 15, lineHeight: 22, fontWeight: '600' },
  recordDescription: { color: '#63718A', fontSize: 14, lineHeight: 22 },
  detailTitle: { color: colors.navy, fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -.4, marginBottom: 3 },
  detailMeta: { color: '#6E849E', fontSize: 14, lineHeight: 21 },
  detailDoctor: { marginTop: 28, paddingBottom: 20, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#DCE7EF' },
  detailProfessional: { color: colors.navy, fontSize: 17, lineHeight: 23, fontWeight: '700', marginBottom: 2 },
  detailBody: { color: '#28466B', fontSize: 15, lineHeight: 23 },
  detailSection: { marginTop: 23, marginBottom: 5, gap: 6 },
  detailSectionTitle: { color: colors.navy, fontSize: 18, lineHeight: 25, fontWeight: '700' },
  detailAttachment: { flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#DCE7EF', paddingVertical: 13, minHeight: 58 },
  attachmentTitle: { flex: 1, minWidth: 0, fontSize: 15, lineHeight: 21, color: colors.navy },
  attachmentFormat: { color: '#6E849E', fontSize: 12, lineHeight: 18 },
  detailEdit: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 44, marginTop: 18 },
  detailShare: { minHeight: 48, borderRadius: 25, paddingVertical: 10, paddingHorizontal: 24, backgroundColor: '#E0F4F3', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  detailShareText: { color: colors.navy, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  historyRecord: { flexDirection: 'row', alignItems: 'center', gap: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#DFE8F0', paddingVertical: 9, minHeight: 54 },
  historyDate: { color: '#6E849E', fontSize: 12, lineHeight: 18 },
  historyRecordTitle: { color: colors.navy, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  historyRecordMeta: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 2 },
  historyProfessional: { flex: 1, color: '#6E849E', fontSize: 11, lineHeight: 16 },
  historyMonth: { color: '#6E849E', fontSize: 12, lineHeight: 18, marginTop: 14, marginBottom: 2, fontWeight: '500' },
  historyEmpty: { color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: 24, textAlign: 'center' },
  historySearch: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12, paddingRight: 4, minHeight: 40, backgroundColor: '#F0F8F8', borderColor: '#D5EEF0', borderWidth: 1, borderRadius: 22 },
  historySearchInput: { flex: 1, minWidth: 0, fontSize: 12, color: colors.navy, paddingVertical: 0 },
  historyGrid: { flexDirection: 'row', marginHorizontal: -8, marginTop: 18, marginBottom: 19 },
  historyCategory: { width: '25%', alignItems: 'center', gap: 7, paddingHorizontal: 2 },
  historyIcon: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(205,229,232,.55)' },
  historyLabel: { color: '#365B7B', fontSize: 10, lineHeight: 14, textAlign: 'center', minHeight: 28, paddingHorizontal: 1 },
  historyLabelSelected: { color: colors.tealDark, fontWeight: '700' },
  medicationsLink: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', minHeight: 44, gap: 6 },
  medicationsLinkText: { color: colors.tealDark, fontSize: 12, lineHeight: 18 },
  historyAdd: { width: 44, height: 44 },
  historyAddCircle: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: '#55D4D6', boxShadow: '0 3px 5px rgba(8,36,65,.24)', alignItems: 'center', justifyContent: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actions: { flexDirection: 'row', gap: 9, marginTop: 6 },
});
