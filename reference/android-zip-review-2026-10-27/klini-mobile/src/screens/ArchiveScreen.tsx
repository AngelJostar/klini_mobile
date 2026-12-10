import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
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
import type { ClinicalRecord, Medication } from '../domain/types';
import { openAttachment, pickAttachment, shareClinicalRecord, shareMedication } from '../services/files';
import { useAppStore } from '../state/store';
import Sheet from '../components/ArchivePopup';
import HistoryFiltersPopup from '../components/HistoryFiltersPopup';
import RecordRegistrationFlow from '../components/RecordRegistrationFlow';
import RegistrationChoiceSheet from '../components/RegistrationChoiceSheet';
import MedicationRegistrationForm from '../components/MedicationRegistrationForm';
import MedicationsScreen from './MedicationsScreen';
import { emptyHistoryFilters, matchesHistoryFilters } from '../domain/historyFilters';

type RecordDraft = Omit<ClinicalRecord, 'id'>;
type MedicationDraft = Omit<Medication, 'id'>;
type Page = 'history' | 'list' | 'record' | 'registrationKind' | 'recordMode' | 'recordForm' | 'medicationForm';
const recordTypes: ClinicalRecord['type'][] = ['Consulta', 'Estudio', 'Receta', 'Vacuna', 'Nota', 'Procedimiento', 'Hospitalización', 'Alergia', 'Antecedente'];
const historyCategories: { label: string; type: ClinicalRecord['type'] | 'Todos'; icon: string }[] = [
  { label: 'Mi historial', type: 'Todos', icon: 'folder' },
  { label: 'Consultas', type: 'Consulta', icon: 'stethoscope' },
  { label: 'Recetas y\nmedicamentos', type: 'Receta', icon: 'diagnostics' },
  { label: 'Cartilla de\nvacunación', type: 'Vacuna', icon: 'card' },
];
const recordIcons: Record<ClinicalRecord['type'], string> = {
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
function monthLabel(date: string) {
  const label = parseDate(date).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
  return label.charAt(0).toLocaleUpperCase('es-MX') + label.slice(1);
}
function HistoryRecordIcon({ type, size = 15 }: { type: ClinicalRecord['type']; size?: number }) {
  return type === 'Consulta' ? <FontAwesome name="stethoscope" size={size} color={colors.teal} /> : <Icon name={recordIcons[type]} size={size} color={colors.teal} />;
}

export default function ArchiveScreen({
  onClose: closeScreen,
  initialType,
  initialCreate = false,
  initialHistory = false,
  initialListTitle,

  initialTab = 'records',
}: {
  onClose: () => void;
  initialType?: ClinicalRecord['type'];
  initialCreate?: boolean;
  initialHistory?: boolean;
  initialListTitle?: string;
  initialTab?: 'records' | 'medications';
}) {
  const {
    state,
    storageError,
    addRecord,
    updateRecord,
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
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [historyFilters, setHistoryFilters] = useState(emptyHistoryFilters);
  const filtersActive = Object.values(historyFilters).some(Boolean);
  const [type, setType] = useState<ClinicalRecord['type'] | 'Todos'>(initialType ?? 'Todos');
  const [medicationFilter, setMedicationFilter] = useState<'Todos' | 'Vigentes' | 'Anteriores'>(
    'Vigentes',
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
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
  const records = useMemo(() => {
    const text = query.trim().toLocaleLowerCase('es');
    return state.records
      .filter(
        (record) =>
          (type === 'Todos' || record.type === type) &&
          matchesHistoryFilters(record, historyFilters) &&
          (!text ||
            `${record.title} ${record.type} ${record.doctorName} ${record.specialty ?? ''} ${record.institution ?? ''} ${record.description} ${record.date}`
              .toLocaleLowerCase('es')
              .includes(text)),
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state.records, query, type, historyFilters]);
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
    setPage((initialHistory || initialCreate) && !historyList ? 'history' : 'list');
  };
  function startRecord(record?: ClinicalRecord) {
    if (!record) {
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
    };
    try {
      if (editingId) updateRecord(editingId, data);
      else addRecord(data);
      setError('');
      if (editingId) setPage((initialHistory || initialCreate) && !historyList ? 'history' : 'list');
      else {
        setType(initialListTitle ? initialType ?? 'Todos' : 'Todos');
        setHistoryFilters(emptyHistoryFilters);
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
          setSelectedId(null);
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
  const filterButton = <Pressable testID="history-filter-button" accessibilityRole="button" accessibilityLabel={filtersActive ? 'Filtros del historial, filtros activos' : 'Filtros del historial'} accessibilityState={{ expanded: filtersOpen }} onPress={() => setFiltersOpen(open => !open)} hitSlop={5} style={local.filterButton}>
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
    onClose={() => setFiltersOpen(false)}
    onApply={value => {
      setHistoryFilters(value);
      setFiltersOpen(false);
      if (page === 'history') setHistoryList(true);
    }}
  />;
  if (page === 'list' && tab === 'medications') return <MedicationsScreen onClose={historyMedicationOpen ? () => { setHistoryMedicationOpen(false); setTab('records'); setPage('history'); } : onClose} initialTab="treatments" lastSavedAt={medicationSavedTime} />;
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
      addRecord(draft);
      setType(initialListTitle ? initialType ?? 'Todos' : 'Todos');
      setHistoryFilters(emptyHistoryFilters);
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
              label={item}
              selected={recordDraft.type === item}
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

  if ((initialHistory || initialCreate) && page === 'record' && selectedRecord) return <>
    <Sheet title="Historial" onClose={onClose} onBack={back} contentKey={`history-detail-${selectedRecord.id}`} footer={
      <Pressable testID="detail-send" accessibilityRole="button" accessibilityLabel={`Compartir registro: ${selectedRecord.title}`} disabled={sharingId !== null} accessibilityState={{ disabled: sharingId !== null, busy: sharingId !== null }} onPress={() => void sendRecord(selectedRecord)} style={({ pressed }) => [local.detailShare, (pressed || sharingId !== null) && { opacity: .55 }]}><Icon name="share-outline" size={24} color={colors.teal} /><Text style={local.detailShareText}>{sharingId === selectedRecord.id ? 'Abriendo…' : 'Compartir registro'}</Text></Pressable>
    }>
      <View testID="history-record-detail">
        <View style={local.detailTitleRow}>
          <HistoryRecordIcon type={selectedRecord.type} size={38} />
          <View style={local.flex}>
            <Text style={local.detailTitle}>{selectedRecord.title}</Text>
            <Text style={local.detailMeta}>{parseDate(selectedRecord.date).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}{selectedRecord.time ? ` · ${selectedRecord.time}` : ''}</Text>
          </View>
        </View>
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
        <Pressable testID="edit-record" accessibilityRole="button" accessibilityLabel="Editar registro" onPress={() => startRecord(selectedRecord)} style={local.detailEdit}><Icon name="edit" size={16} color={colors.teal} /><Text style={{ color: colors.tealDark, fontSize: 12 }}>Editar registro</Text></Pressable>
      </View>
    </Sheet>
  </>;

  if (page === 'record' && selectedRecord)
    return (
      <Sheet
        title={selectedRecord.type}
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

  if ((page === 'history' || ((initialHistory || initialCreate) && page === 'list')) && tab === 'records') {
    const categoryTitle = initialListTitle ?? 'Historial';
    return <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }} pointerEvents={filtersOpen ? 'none' : 'auto'} aria-hidden={filtersOpen} accessibilityElementsHidden={filtersOpen} importantForAccessibility={filtersOpen ? 'no-hide-descendants' : 'auto'}>
      <Sheet title={categoryTitle} onClose={onClose} onBack={onClose} contentKey="history-timeline" footerAlignment="right" footer={
        <Pressable testID="add-archive-item" accessibilityRole="button" accessibilityLabel="Agregar registro" onPress={() => startRecord()} style={({ pressed }) => [local.historyAdd, { opacity: pressed ? .7 : 1 }]}><LinearGradient colors={['#15C9CC', '#00ADB2', '#009DA5']} style={local.historyAddCircle}><Icon name="plus" size={32} color="white" /></LinearGradient></Pressable>
      }>
        <View style={local.historyGrid} testID="history-categories">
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
        {clearFiltersButton}
        {storageError && <Text accessibilityRole="alert" style={styles.error}>{storageError}</Text>}
        {type === 'Receta' && <Pressable testID="history-medications-link" accessibilityRole="button" accessibilityLabel="Ver mis medicamentos" onPress={() => { setHistoryMedicationOpen(true); setTab('medications'); setPage('list'); }} style={local.medicationsLink}><Icon name="pill" size={17} color={colors.teal} /><Text style={local.medicationsLinkText}>Ver medicamentos</Text><Icon name="chevronRight" size={16} color={colors.tealDark} /></Pressable>}
        <View testID="history-records">
          {records.map((record, index) => <React.Fragment key={record.id}>
            {(index === 0 || records[index - 1].date.slice(0, 7) !== record.date.slice(0, 7)) && <Text testID={`history-month-${record.date.slice(0, 7)}`} style={local.historyMonth}>{monthLabel(record.date)}</Text>}
            <View testID={`history-row-${record.id}`}>
              <Pressable testID={`history-open-${record.id}`} accessibilityRole="button" accessibilityLabel={`Ver ${record.title}, ${record.type}, ${dateLabel(record.date)}`} onPress={() => { setSelectedId(record.id); setPage('record'); }} style={({ pressed }) => [local.historyRecord, pressed && { opacity: .6 }]}>
                <View style={local.flex}>
                  <Text numberOfLines={2} style={local.historyRecordTitle}>{record.title}</Text>
                  <View style={local.historyRecordMeta}><HistoryRecordIcon type={record.type} /><Text numberOfLines={1} style={local.historyProfessional}>{record.specialty || record.institution || record.type}</Text></View>
                </View>
                <Text style={local.historyDate}>{parseDate(record.date).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }).replace('.', '')}</Text>
                <Icon name="chevronRight" size={18} color="#6684A0" />
              </Pressable>
            </View>
          </React.Fragment>)}
          {records.length === 0 && <Text style={local.historyEmpty}>{query.trim() || filtersActive ? 'No hay registros que coincidan con tu búsqueda.' : 'Aún no tienes registros en esta categoría.'}</Text>}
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
                label={item}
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
                  {record.type} · {record.date}
                </Text>
                <Row
                  title={record.title}
                  subtitle={`${record.doctorName || 'Añadido por ti'}${record.attachment ? ' · Archivo adjunto' : ''}`}
                  icon={recordIcons[record.type]}
                  onPress={() => {
                    setSelectedId(record.id);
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
  filterButton: { width: 34, height: 37, alignItems: 'center', justifyContent: 'center', marginRight: 0 },
  filterCircle: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#E0F6F3', alignItems: 'center', justifyContent: 'center' },
  filterPanel: { marginTop: 10, padding: 14, borderRadius: 15, backgroundColor: '#F6FAFB', borderWidth: 1, borderColor: '#E2EDF1' },
  filterHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: 8 },
  filterTitle: { color: colors.navy, fontSize: 14, fontWeight: '600' },
  filterReset: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  filterDone: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  detailTitleRow: { flexDirection: 'row', alignItems: 'center', marginTop: 20, gap: 18 },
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
