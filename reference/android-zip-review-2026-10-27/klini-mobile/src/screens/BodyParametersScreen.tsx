import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Constants from 'expo-constants';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import ArchivePopup from '../components/ArchivePopup';
import BodyParameterOverview from '../components/BodyParameterOverview';
import BodyParameterHistoryPopup from '../components/BodyParameterHistoryPopup';
import HospitalParameterList from '../components/HospitalParameterList';
import HospitalParameterDetail from '../components/HospitalParameterDetail';
import HospitalParameterFiltersPopup from '../components/HospitalParameterFiltersPopup';
import { hospitalParameterDefinition, type HospitalParameterKind, type HospitalEquipmentKind } from '../domain/hospitalParameters';
import { canUseAppleHealthRuntime, emptyAppleHealthPreferences, orderedHealthCategories } from '../domain/appleHealth';
import AppleHealthPanel from '../components/AppleHealthPanel';
import AppleHealthInfoPopup from '../components/AppleHealthInfoPopup';
import AppleHealthOptionsPopup from '../components/AppleHealthOptionsPopup';
import { HEALTH_CATEGORIES, type HealthCategory } from '../services/appleHealthReader';
import BodyParameterFiltersPopup from '../components/BodyParameterFiltersPopup';
import BodyParameterEntryPopup from '../components/BodyParameterEntryPopup';
import JcVitalPopup from '../components/JcVitalPopup';
import TranstekPopup from '../components/TranstekPopup';
import LinkedDevicesPopup, { LinkedDevicesRow } from '../components/LinkedDevicesPopup';
import type { JcVitalDevice } from '../../modules/klini-jc-vital';
import { useJcVital } from '../services/useJcVital';
import { useTranstek } from '../services/useTranstek';
import { getProfileParameterSource, parameterHealthCategory, parameterJcKind, type ParameterSourceSelection } from '../domain/parameterSources';
import { colors, confirmAction, Icon, TextField } from '../components/ui';
import { parseDate } from '../domain/dates';
import { BODY_PARAMETERS, allBodyParameterReadings, bodyParameterDefinition, bodyParameterDraftFromReading, bodyParameterFromDraft, bodyParameterHistory, bodyParameterRecord, emptyBodyParameterFilters, formatBodyParameterValue, listBodyParameters, newBodyParameterDraft, validateBodyParameter, type BodyParameterKind, type BodyParameterReading, type BodyParameterSource, type BodyParameterFilters } from '../domain/bodyParameters';
import { exportText } from '../services/files';
import { useAppStore } from '../state/store';

type Page = 'list' | 'history' | 'detail' | 'form' | 'hospital-detail';
const sourceIcon = (source: BodyParameterSource) => source === 'Manual' ? 'pencil-outline' : source === 'Apple Watch' ? 'watch-outline' : source === 'Abbott' ? 'hardware-chip-outline' : source === 'Báscula inteligente' ? 'scale-outline' : 'pulse-outline';
const shortDate = (date: string) => parseDate(date).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }).replace(/\./g, '');

export default function BodyParametersScreen({ onClose }: { onClose: () => void }) {
  const { state } = useAppStore();
  return <BodyParametersContent key={state.profile.id} onClose={onClose} />;
}

function BodyParametersContent({ onClose }: { onClose: () => void }) {
  const { state, addRecord, updateRecord, storageError, ownerProfile, updateSettings, linkHealthDevicePersisted, unlinkHealthDevicePersisted, setParameterSourcePersisted } = useAppStore();
  const [page, setPage] = useState<Page>('list');
  const [tab, setTab] = useState<'personal' | 'hospital'>('personal');
  const [hospitalKind, setHospitalKind] = useState<HospitalParameterKind>('oxygen');
  const [hospitalEquipment, setHospitalEquipment] = useState<HospitalEquipmentKind | 'all'>('all');
  const [hospitalFiltersOpen, setHospitalFiltersOpen] = useState(false);
  const [selectedKind, setSelectedKind] = useState<BodyParameterKind>('weight');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState(newBodyParameterDraft);
  const [editing, setEditing] = useState<BodyParameterReading | null>(null);
  const [formReturn, setFormReturn] = useState<'list' | 'history' | 'detail'>('list');
  const [filters, setFilters] = useState<BodyParameterFilters>({ ...emptyBodyParameterFilters });
  const [listFilters, setListFilters] = useState<BodyParameterFilters>({ ...emptyBodyParameterFilters });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [healthInfoOpen, setHealthInfoOpen] = useState(false);
  const [healthOptionsOpen, setHealthOptionsOpen] = useState(false);
  const [jcVitalOpen, setJcVitalOpen] = useState(false);
  const [jcTargetName, setJcTargetName] = useState<string>();
  const [transtekOpen, setTranstekOpen] = useState(false);
  const [transtekTargetName, setTranstekTargetName] = useState<string>();
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [savingDevice, setSavingDevice] = useState(false);
  const [deviceError, setDeviceError] = useState('');
  const deviceSaving = useRef(false);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const healthOwner = ownerProfile.id === state.profile.id;
  const jcVital = useJcVital(state.profile.id, healthOwner);
  const transtek = useTranstek(state.profile.id, healthOwner);
  const linkedDevices = useMemo(() => state.linkedHealthDevices ?? [], [state.linkedHealthDevices]);
  const scaleAvailable = transtek.status === 'connected' || transtek.status === 'waiting';
  const displayedDevices = linkedDevices.map(device => ({ ...device,
    connected: device.provider === 'jc-vital-v8' ? jcVital.status === 'connected' && jcVital.device?.id === device.id : device.provider === 'transtek' && transtek.status === 'connected' && transtek.device?.id === device.id,
    reconnecting: device.provider === 'jc-vital-v8' ? !!jcVital.reconnecting && jcVital.desiredDeviceId === device.id : device.provider === 'transtek' && transtek.status === 'connecting' && transtek.device?.id === device.id,
    waiting: device.provider === 'transtek' && transtek.status === 'waiting' && transtek.device?.id === device.id,
  }));
  const { status: jcStatus, stopScan: jcStopScan, disconnect: jcDisconnect, refresh: jcRefresh } = jcVital;
  const { status: transtekStatus, stopScan: transtekStopScan, disconnect: transtekDisconnect } = transtek;
  const jcWasOpen = useRef(false);
  const linkAttempt = useRef<string | null>(null);
  useEffect(() => {
    const opening = jcVitalOpen && !jcWasOpen.current;
    jcWasOpen.current = jcVitalOpen;
    if (opening && jcStatus === 'connected') void jcRefresh();
  }, [jcVitalOpen, jcStatus, jcRefresh]);
  const healthPreferences = state.settings.appleHealth?.ownerId === state.profile.id ? state.settings.appleHealth : emptyAppleHealthPreferences(state.profile.id);
  const [healthCategories, setHealthCategories] = useState<HealthCategory[]>(() => healthPreferences.selected.length ? [...healthPreferences.selected] : HEALTH_CATEGORIES.map(item => item.id));
  const [entryOpen, setEntryOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const readings = useMemo(() => listBodyParameters(state.profile.id, state.records), [state.profile.id, state.records]);
  const allReadings = useMemo(() => allBodyParameterReadings(state.profile.id, state.records), [state.profile.id, state.records]);
  const history = useMemo(() => bodyParameterHistory(state.profile.id, state.records, selectedKind), [state.profile.id, state.records, selectedKind]);
  const healthRuntime = canUseAppleHealthRuntime(Platform.OS, Constants.executionEnvironment);
  const healthActive = healthRuntime && healthOwner && healthPreferences.enabled;
  const parameterSelections = Object.fromEntries(BODY_PARAMETERS.map(({ kind }) => {
    const saved = getProfileParameterSource(state, state.profile.id, kind);
    if (saved) return [kind, saved];
    const category = parameterHealthCategory(kind);
    if (category && healthActive && healthPreferences.selected.includes(category) && healthPreferences.requested.includes(category)) return [kind, { provider: 'apple-health', ...(healthPreferences.sources?.[category] && { source: healthPreferences.sources[category] }) }];
    const jcKind = parameterJcKind(kind);
    if (jcKind && jcStatus === 'connected' && jcVital.device && jcVital.readings[jcKind]?.deviceId === jcVital.device.id) return [kind, { provider: 'jc-vital-v8', deviceId: jcVital.device.id }];
    if (kind === 'weight' && scaleAvailable && transtek.device && transtek.reading?.deviceId === transtek.device.id && linkedDevices.some(device => device.provider === 'transtek' && device.id === transtek.device!.id)) return [kind, { provider: 'transtek', deviceId: transtek.device.id }];
    return [kind, { provider: 'saved', source: readings.find(reading => reading.kind === kind)?.source ?? 'Manual' }];
  })) as Record<BodyParameterKind, ParameterSourceSelection>;
  const selectedSource = parameterSelections[selectedKind];
  const selectedHealthCategory = parameterHealthCategory(selectedKind);
  const selectedHealthActive = !!selectedHealthCategory && healthActive && healthPreferences.selected.includes(selectedHealthCategory) && healthPreferences.requested.includes(selectedHealthCategory);
  const selectedJcKind = parameterJcKind(selectedKind);
  const listFiltersActive = Object.keys(emptyBodyParameterFilters).some(key => listFilters[key as keyof BodyParameterFilters] !== emptyBodyParameterFilters[key as keyof BodyParameterFilters]);
  const latest = history[0];
  const favoriteReading = readings.find(reading => reading.kind === selectedKind);
  const selected = history.find(reading => reading.id === selectedId);
  const definition = bodyParameterDefinition(draft.kind);
  const parameter = bodyParameterDefinition(selectedKind);
  const filtersActive = Object.keys(emptyBodyParameterFilters).some(key => filters[key as keyof BodyParameterFilters] !== emptyBodyParameterFilters[key as keyof BodyParameterFilters]);

  const closeEntry = useCallback(() => { Keyboard.dismiss(); setEntryOpen(false); setError(''); }, [setEntryOpen, setError]);
  const closeHealthInfo = useCallback(() => setHealthInfoOpen(false), [setHealthInfoOpen]);
  const closeHealthOptions = useCallback(() => setHealthOptionsOpen(false), [setHealthOptionsOpen]);
  const closeJcVital = useCallback(() => {
    if (jcStatus === 'connecting' && !jcVital.globallyManaged && !jcVital.reconnecting) void jcDisconnect();
    else if (jcStatus !== 'connected' && jcStatus !== 'connecting') void jcStopScan();
    setJcVitalOpen(false);
  }, [jcStatus, jcVital.globallyManaged, jcVital.reconnecting, jcDisconnect, jcStopScan, setJcVitalOpen]);
  const closeTranstek = useCallback(() => {
    if (transtekStatus === 'scanning') void transtekStopScan();
    else if (transtekStatus === 'pairing') void transtekDisconnect();
    setTranstekOpen(false);
  }, [transtekStatus, transtekStopScan, transtekDisconnect]);
  const back = useCallback(() => {
    if (transtekOpen) { closeTranstek(); return; }
    if (jcVitalOpen) { closeJcVital(); return; }
    if (healthOptionsOpen) { closeHealthOptions(); return; }
    if (healthInfoOpen) { closeHealthInfo(); return; }
    if (devicesOpen) { setDevicesOpen(false); return; }
    if (entryOpen) { closeEntry(); return; }
    if (hospitalFiltersOpen) { setHospitalFiltersOpen(false); return; }
    if (filtersOpen) { setFiltersOpen(false); return; }
    setError(''); setMessage('');
    if (page === 'form') setPage(formReturn);
    else setPage(page === 'detail' ? 'history' : 'list');
  }, [transtekOpen, closeTranstek, jcVitalOpen, closeJcVital, healthOptionsOpen, closeHealthOptions, healthInfoOpen, closeHealthInfo, devicesOpen, entryOpen, closeEntry, hospitalFiltersOpen, filtersOpen, page, formReturn, setDevicesOpen, setFiltersOpen, setError, setMessage, setPage]);
  const saveDeviceLink = useCallback(async (device: JcVitalDevice) => {
    if (deviceSaving.current || !mounted.current) return;
    deviceSaving.current = true; setSavingDevice(true); setDeviceError('');
    const previous = linkedDevices.find(item => item.id === device.id);
    try {
      await linkHealthDevicePersisted({ id: device.id, name: device.name, kind: 'bracelet', provider: 'jc-vital-v8', linkedAt: previous?.linkedAt ?? new Date().toISOString() }, state.profile.id);
    } catch {
      if (mounted.current) setDeviceError('No se pudo conservar el vínculo. Cierra y vuelve a abrir esta ventana para reintentar automáticamente.');
    } finally {
      deviceSaving.current = false;
      if (mounted.current) setSavingDevice(false);
    }
  }, [linkedDevices, linkHealthDevicePersisted, state.profile.id, setSavingDevice, setDeviceError]);
  useEffect(() => {
    if (jcVital.globallyManaged || !jcVitalOpen || jcStatus !== 'connected' || !jcVital.device) { linkAttempt.current = null; return; }
    if (linkAttempt.current === jcVital.device.id) return;
    linkAttempt.current = jcVital.device.id;
    const saved = linkedDevices.some(device => device.id === jcVital.device!.id && device.name === jcVital.device!.name);
    if (!saved) void saveDeviceLink(jcVital.device);
  }, [jcVital.globallyManaged, jcVitalOpen, jcStatus, jcVital.device, linkedDevices, saveDeviceLink]);
  async function connectDevice(id: string) {
    setJcTargetName(jcVital.devices.find(device => device.id === id)?.name);
    return jcVital.connect(id);
  }
  function manageDevice(id: string) {
    const selectedDevice = linkedDevices.find(device => device.id === id);
    if (selectedDevice?.provider === 'transtek') {
      const open = () => { if (mounted.current) { setDeviceError(''); setTranstekTargetName(selectedDevice.name); setTranstekOpen(true); if (transtek.status !== 'connected' || transtek.device?.id !== id) void transtek.resume(selectedDevice); } };
      if (transtek.device && transtek.device.id !== id) confirmAction('Cambiar de báscula', `Se cerrará la conexión con ${transtek.device.name} para conectar ${selectedDevice.name}.`, open);
      else open();
      return;
    }
    if (!selectedDevice || selectedDevice.provider !== 'jc-vital-v8') return;
    const open = () => { if (mounted.current) { setDeviceError(''); setJcTargetName(selectedDevice.name); setJcVitalOpen(true); if (jcVital.status !== 'connected' || jcVital.device?.id !== id) void jcVital.resume(selectedDevice); } };
    const activeDeviceId = jcVital.desiredDeviceId ?? jcVital.device?.id;
    if (activeDeviceId && activeDeviceId !== id) {
      const activeName = jcVital.device?.name ?? linkedDevices.find(device => device.id === activeDeviceId)?.name ?? 'el brazalete actual';
      confirmAction('Cambiar de brazalete', `Se cerrará la conexión con ${activeName} para conectar ${selectedDevice.name}.`, open);
    } else open();
  }
  function unlinkDevice(id: string) {
    confirmAction('Desvincular dispositivo', 'Dejará de aparecer en este perfil. Sus registros guardados se conservarán.', async () => {
      if (deviceSaving.current || !mounted.current) return;
      deviceSaving.current = true; setSavingDevice(true); setDeviceError('');
      let associationRemoved = false;
      try {
        const selectedDevice = linkedDevices.find(device => device.id === id);
        if (selectedDevice?.provider === 'transtek') {
          await unlinkHealthDevicePersisted(id, state.profile.id);
          associationRemoved = true;
          await transtek.forget(id);
        } else {
          if (jcVital.device?.id === id) await jcVital.disconnect();
          await unlinkHealthDevicePersisted(id, state.profile.id);
        }
      } catch {
        if (mounted.current) setDeviceError(associationRemoved ? 'Se quitó el vínculo del perfil, pero no se pudo completar la desvinculación de la báscula.' : 'No se pudo quitar el vínculo. Intenta de nuevo.');
      } finally { deviceSaving.current = false; if (mounted.current) setSavingDevice(false); }
    });
  }
  function openHistory(kind: BodyParameterKind) {
    setSelectedKind(kind); setSelectedId(null); setFilters({ ...emptyBodyParameterFilters });
    setPage('history'); setError(''); setMessage('');
  }
  const selectParameterSource = useCallback(async (selection: ParameterSourceSelection) => {
    await setParameterSourcePersisted(selectedKind, selection, state.profile.id);
    if (selection.provider === 'jc-vital-v8' && jcStatus === 'connected' && jcVital.device?.id === selection.deviceId) void jcRefresh();
  }, [setParameterSourcePersisted, selectedKind, state.profile.id, jcStatus, jcVital.device?.id, jcRefresh]);
  function startRecord() {
    setDraft({ ...newBodyParameterDraft(), kind: selectedKind });
    setEditing(null); setFormReturn('history'); setError(''); setMessage(''); setEntryOpen(true);
  }
  function editRecord() {
    if (!selected) return;
    setDraft(bodyParameterDraftFromReading(selected)); setEditing({ ...selected });
    setFormReturn('detail'); setError(''); setMessage(''); setPage('form');
  }
  function saveRecord() {
    try {
      const currentFavorite = readings.find(reading => reading.kind === draft.kind)?.favorite ?? false;
      const captured = bodyParameterFromDraft(draft, editing?.favorite ?? currentFavorite);
      const input = editing ? validateBodyParameter({ ...captured, source: editing.source, origin: editing.origin, ...(editing.demoKey && { demoKey: editing.demoKey }) }) : captured;
      const record = bodyParameterRecord(input);
      const recordId = editing?.recordId;
      const id = recordId ? (updateRecord(recordId, record), recordId) : addRecord(record);
      setSelectedKind(input.kind); setError(''); setMessage(editing ? 'Registro actualizado.' : 'Registro agregado.');
      if (editing) { setSelectedId(editing.id); setPage('detail'); }
      else { setSelectedId(id); setEntryOpen(false); setPage(formReturn === 'history' ? 'history' : 'list'); setTab('personal'); }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'No se pudo guardar el registro.'); }
  }
  function toggleFavorite() {
    if (!favoriteReading) return;
    try {
      const record = bodyParameterRecord({ ...favoriteReading, favorite: !favoriteReading.favorite });
      if (favoriteReading.recordId) updateRecord(favoriteReading.recordId, { description: record.description });
      else addRecord(record);
      setError('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'No se pudo cambiar el favorito.'); }
  }
  async function shareReading() {
    if (!selected || sharing) return;
    setSharing(true); setError('');
    try {
      await exportText(`klini-${selected.kind}-${selected.date}.txt`, [
        `Klini · ${bodyParameterDefinition(selected.kind).label}`,
        `${formatBodyParameterValue(selected)} ${selected.unit}`,
        `Fecha: ${selected.date} · ${selected.time}`,
        `Fuente: ${selected.source}`,
        `Nota: ${selected.note || 'Sin nota'}`,
        selected.origin === 'demo' ? 'Dato de ejemplo. La fuente es ilustrativa; no hay un dispositivo conectado.' : 'Registro personal guardado localmente.',
      ].join('\n'));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'No se pudo compartir el registro.'); }
    finally { setSharing(false); }
  }

  const currentReading = page === 'detail' ? selected : page === 'history' ? latest : null;
  const footnote = page === 'hospital-detail' || page === 'list' && tab === 'hospital' ? 'Sin lecturas hospitalarias' : page === 'list' && listFiltersActive ? 'Registros guardados · Filtros aplicados' : page === 'list' && (jcStatus === 'connected' || scaleAvailable) ? readings.some(reading => reading.origin === 'demo') ? 'Dispositivos y registros · Incluye datos de ejemplo' : 'Registros recibidos y datos guardados' : page === 'form'
    ? editing?.origin === 'demo' ? 'Edición de ejemplo · no es una medición real' : 'Captura manual · guardado local'
    : currentReading ? currentReading.origin === 'demo' ? 'Datos de ejemplo' : 'Registro personal'
      : readings.some(reading => reading.origin === 'demo') ? (healthActive ? 'Salud: lectura del iPhone · otros registros: ejemplo' : 'Datos de ejemplo') : 'Registros personales';
  const footer = <View style={s.footer}>
    {page === 'history' && <Pressable testID="body-history-add-record" accessibilityRole="button" accessibilityLabel="Agregar registro corporal" onPress={startRecord} style={s.addButton}>
      <Icon name="plus" size={17} color={colors.tealDark} /><Text style={s.addText}>Agregar registro</Text>
    </Pressable>}
    {page === 'detail' && selected && <Pressable testID="body-detail-edit" accessibilityRole="button" accessibilityLabel="Editar registro" onPress={editRecord} style={s.addButton}><Icon name="pencil-outline" size={15} color={colors.tealDark} /><Text style={s.addText}>Editar registro</Text></Pressable>}
    {page === 'form' && <Pressable testID="body-form-save" accessibilityRole="button" accessibilityLabel="Guardar registro corporal" onPress={saveRecord} style={s.addButton}><Icon name="check" size={17} color={colors.tealDark} /><Text style={s.addText}>Guardar registro</Text></Pressable>}
    <Text style={s.footnote}>{footnote}</Text>
  </View>;
  const title = page === 'hospital-detail' ? hospitalParameterDefinition(hospitalKind).title : page === 'form' ? editing ? 'Editar registro' : 'Agregar registro'
    : page === 'detail' ? `Registro de ${parameter.label.toLocaleLowerCase('es')}`
      : page === 'history' ? parameter.label : 'Parámetros corporales';
  const titleTestID = page === 'hospital-detail' ? 'hospital-detail-title' : page === 'list' ? 'body-list-title' : page === 'history' ? 'body-history-title' : page === 'detail' ? 'body-detail-title' : undefined;
  const hospitalList = page === 'list' && tab === 'hospital';
  const visibleListFiltersActive = hospitalList ? hospitalEquipment !== 'all' : listFiltersActive;
  const filterButton = <Pressable testID={page === 'list' ? 'body-list-filters' : 'body-history-filters'} accessibilityRole="button" accessibilityLabel={hospitalList ? 'Filtrar equipos hospitalarios' : page === 'list' ? 'Filtrar parámetros corporales' : 'Filtrar registros'} accessibilityState={{ expanded: hospitalList ? hospitalFiltersOpen : filtersOpen }} onPress={() => hospitalList ? setHospitalFiltersOpen(true) : setFiltersOpen(true)} style={s.iconButton}><Icon name="filters" size={24} color={colors.tealDark} /></Pressable>;
  const clearFiltersButton = (page === 'list' ? visibleListFiltersActive : filtersActive) && <Pressable testID={page === 'list' ? 'body-list-clear-filters' : 'body-history-clear-filters'} accessibilityRole="button" accessibilityLabel="Borrar filtros" onPress={() => hospitalList ? setHospitalEquipment('all') : page === 'list' ? setListFilters({ ...emptyBodyParameterFilters }) : setFilters({ ...emptyBodyParameterFilters })} style={s.clearButton}><Text numberOfLines={1} style={s.clearText}>Borrar filtros</Text></Pressable>;
  const overlay = hospitalFiltersOpen ? <HospitalParameterFiltersPopup value={hospitalEquipment} onApply={equipment => { setHospitalEquipment(equipment); setHospitalFiltersOpen(false); }} onClose={() => setHospitalFiltersOpen(false)} /> : filtersOpen && <BodyParameterFiltersPopup kind={page === 'list' ? undefined : selectedKind} value={page === 'list' ? listFilters : filters} onApply={next => { if (page === 'list') setListFilters(next); else setFilters(next); setFiltersOpen(false); setMessage(''); }} onClose={() => setFiltersOpen(false)} />;
  const popupOpen = entryOpen || healthOptionsOpen || jcVitalOpen || transtekOpen || devicesOpen || healthInfoOpen;
  const listHeader = <>
    <View testID="body-list-toolbar" style={s.listToolbar}>
      <View style={s.listToolbarSpacer} />
      <View style={s.tabSlot}><View style={s.tabs} accessibilityRole="tablist">
        {(['personal', 'hospital'] as const).map(value => <Pressable key={value} testID={`body-tab-${value}`} accessibilityRole="tab" accessibilityLabel={value === 'personal' ? 'Personales' : 'Hospitalarios'} accessibilityState={{ selected: tab === value }} aria-selected={tab === value} hitSlop={{ top: 7, bottom: 7 }} onPress={() => { setTab(value); setMessage(''); setError(''); }} style={[s.tab, tab === value && s.activeTab]}><Text style={[s.tabText, tab === value && s.activeTabText]}>{value === 'personal' ? 'Personales' : 'Hospitalarios'}</Text></Pressable>)}
      </View></View>
      <View style={s.listFilterTools}>{filterButton}{visibleListFiltersActive && <View style={s.listClearSlot}>{clearFiltersButton}</View>}</View>
    </View>
    <LinkedDevicesRow count={linkedDevices.length} onPress={() => { setDeviceError(''); setDevicesOpen(true); }} />
  </>;

  if (page === 'history') return <View style={s.screen}>
    <View style={s.screen} pointerEvents={entryOpen ? 'none' : 'auto'} aria-hidden={entryOpen} accessibilityElementsHidden={entryOpen} importantForAccessibility={entryOpen ? 'no-hide-descendants' : 'auto'}>
      <BodyParameterHistoryPopup key={selectedKind} kind={selectedKind}
        selection={selectedSource} onSelectSource={selectParameterSource}
        savedReadings={history} linkedDevices={linkedDevices}
        jcDevice={jcStatus === 'connected' ? jcVital.device : null} jcReading={selectedJcKind ? jcVital.readings[selectedJcKind] : undefined} jcHistory={jcVital.history}
        transtekDevice={scaleAvailable ? transtek.device : null} transtekReading={transtek.reading} transtekHistory={transtek.history}
        healthActive={selectedHealthActive} defaultHealthSource={selectedHealthCategory ? healthPreferences.sources?.[selectedHealthCategory] : undefined}
        favorite={!!favoriteReading?.favorite} onToggleFavorite={favoriteReading ? toggleFavorite : undefined}
        onAddRecord={startRecord}
        onOpenSavedRecord={id => { setSelectedId(id); setError(''); setMessage(''); setPage('detail'); }}
        onClose={onClose} onBack={() => setPage('list')} error={error || storageError || ''}
      />
    </View>
    {entryOpen && <BodyParameterEntryPopup draft={draft} onChange={setDraft} onClose={closeEntry} onSave={saveRecord} error={error || storageError || ''} />}
  </View>;
  return <View style={s.screen}>
    <View style={s.screen} pointerEvents={popupOpen ? 'none' : 'auto'} aria-hidden={popupOpen} accessibilityElementsHidden={popupOpen} importantForAccessibility={popupOpen ? 'no-hide-descendants' : 'auto'}>
    <ArchivePopup title={title} titleTestID={titleTestID} contentKey={`${page}-${tab}-${hospitalList ? hospitalEquipment : selectedId ?? selectedKind}`} onClose={onClose} onBack={page === 'list' && !healthInfoOpen && !healthOptionsOpen && !filtersOpen && !hospitalFiltersOpen && !jcVitalOpen && !transtekOpen && !devicesOpen ? undefined : back} footer={footer} overlay={overlay} onOverlayDismiss={() => { setHospitalFiltersOpen(false); setFiltersOpen(false); }} fixedHeader={page === 'list' ? listHeader : undefined}>
    <View testID="body-parameters-screen">
      {!entryOpen && !!(error || storageError) && <Text accessibilityRole="alert" style={s.error}>{error || storageError}</Text>}
      {!!message && <Text accessibilityLiveRegion="polite" style={s.message}>{message}</Text>}

      {page === 'list' && <>
        {tab === 'hospital' ? <HospitalParameterList equipment={hospitalEquipment} onSelect={kind => { setHospitalKind(kind); setError(''); setPage('hospital-detail'); }} /> : <BodyParameterOverview selections={parameterSelections} explicitKinds={BODY_PARAMETERS.filter(item=>!!getProfileParameterSource(state,state.profile.id,item.kind)).map(item=>item.kind)} healthPreferences={healthPreferences} healthActive={healthActive} jcDevice={jcStatus==='connected'?jcVital.device:null} jcReadings={jcVital.readings} transtekDevice={scaleAvailable ? transtek.device : null} transtekReading={transtek.reading} linkedDevices={linkedDevices} readings={readings} allReadings={allReadings} tab="all" filters={listFilters} onOpenHistory={openHistory}/>}
      </>}

      {page === 'hospital-detail' && <HospitalParameterDetail kind={hospitalKind} />}

      {page === 'detail' && selected && <View testID="body-parameter-detail">
        <View style={s.detailHero}><View style={s.heroMain}><Text testID="body-detail-value" style={s.largeValue}>{formatBodyParameterValue(selected)}<Text style={s.largeUnit}> {selected.unit}</Text></Text><Text style={s.latestDate}>{shortDate(selected.date)} · {selected.time}</Text></View><Pressable testID="body-detail-share" accessibilityRole="button" accessibilityLabel="Compartir registro" accessibilityState={{ disabled: sharing }} disabled={sharing} onPress={() => void shareReading()} style={[s.iconButton, sharing && { opacity: .4 }]}><Icon name="paper-plane-outline" size={23} color={colors.tealDark} /></Pressable></View>
        <View style={s.detailSource}><Icon name={sourceIcon(selected.source)} size={14} color="#86A0B0" /><Text testID="body-detail-source" style={s.latestSourceText}>{selected.source}</Text></View>
        <View style={s.noteCard}><Text style={s.detailLabel}>Nota</Text><Text testID="body-detail-note" style={s.noteText}>{selected.note || 'Sin nota'}</Text></View>
        <Text style={s.detailHint}>{selected.origin === 'demo' ? 'Dato de ejemplo. La fuente es ilustrativa; no hay un dispositivo conectado.' : 'Medición capturada manualmente y guardada en tu archivo.'}</Text>
      </View>}

      {page === 'form' && <View testID="body-parameter-form">
        <Text style={s.hint}>{editing ? 'Actualiza los datos de este registro.' : 'Ingresa tu medición.'}</Text>
        {!editing && formReturn === 'list' ? <View style={s.kinds}>{BODY_PARAMETERS.map(item => <Pressable key={item.kind} testID={`body-form-kind-${item.kind}`} accessibilityRole="button" accessibilityState={{ selected: draft.kind === item.kind }} onPress={() => { setDraft(current => ({ ...current, kind: item.kind, value: '', secondary: '' })); setError(''); }} style={[s.kind, draft.kind === item.kind && s.selectedKind]}><Icon name={item.icon} size={20} color={colors.teal} /><Text style={s.kindText}>{item.label}</Text></Pressable>)}</View> : <Text style={s.formParameter}>{definition.label}</Text>}
        <Text style={s.formUnit}>Unidad: {definition.unit}</Text>
        <TextField testID="body-form-value" label={draft.kind === 'blood-pressure' ? 'Sistólica' : 'Valor'} placeholder={draft.kind === 'blood-pressure' ? '118' : 'Escribe el valor'} value={draft.value} onChangeText={value => setDraft(current => ({ ...current, value }))} keyboardType="decimal-pad" autoCapitalize="none" />
        {draft.kind === 'blood-pressure' && <TextField testID="body-form-secondary" label="Diastólica" placeholder="76" value={draft.secondary} onChangeText={secondary => setDraft(current => ({ ...current, secondary }))} keyboardType="number-pad" />}
        <TextField testID="body-form-date" label="Fecha · AAAA-MM-DD" value={draft.date} onChangeText={date => setDraft(current => ({ ...current, date }))} autoCapitalize="none" />
        <TextField testID="body-form-time" label="Hora · HH:mm" value={draft.time} onChangeText={time => setDraft(current => ({ ...current, time }))} keyboardType="numbers-and-punctuation" autoCapitalize="none" />
        <TextField testID="body-form-note" label="Nota (opcional)" placeholder="Por ejemplo: En ayunas" value={draft.note || ''} onChangeText={note => setDraft(current => ({ ...current, note }))} multiline maxLength={500} />
        <Text style={s.hint}>{editing?.origin === 'demo' ? `Fuente de ejemplo: ${editing.source}. La edición conserva su identificación como demostración.` : 'Fuente: Manual. Los dispositivos de ejemplo no están conectados.'}</Text>
      </View>}
    </View>
    </ArchivePopup>
    </View>
    {devicesOpen && !jcVitalOpen && !transtekOpen && !healthOptionsOpen && !healthInfoOpen && <LinkedDevicesPopup devices={displayedDevices} onClose={() => setDevicesOpen(false)} onAddJcVital={() => { setDeviceError(''); setJcTargetName(undefined); setJcVitalOpen(true); }} onAddTranstek={() => { setDeviceError(''); setTranstekTargetName(undefined); setTranstekOpen(true); }} onManageDevice={manageDevice} onUnlink={unlinkDevice} busy={savingDevice} error={deviceError} healthContent={<AppleHealthPanel onShowInfo={() => setHealthInfoOpen(true)} optionsOpen={healthOptionsOpen} enabled={healthActive} onDisable={() => updateSettings({ appleHealth: { ...healthPreferences, enabled: false } })} onOptionsChange={open => { if (open) setHealthCategories(healthPreferences.selected.length ? [...healthPreferences.selected] : HEALTH_CATEGORIES.map(item => item.id)); setHealthOptionsOpen(open); }} />} />}
    {healthInfoOpen && <AppleHealthInfoPopup onClose={closeHealthInfo} />}
    {healthOptionsOpen && <AppleHealthOptionsPopup sources={healthPreferences.sources} selected={healthCategories} requested={healthPreferences.requested} permitted={healthOwner} onSave={(categories, sources, activate) => { updateSettings({ appleHealth: { ownerId: state.profile.id, enabled: activate, sources, selected: orderedHealthCategories(categories), requested: activate ? orderedHealthCategories([...healthPreferences.requested, ...categories]) : [...healthPreferences.requested] } }); setHealthOptionsOpen(false); }} onSelectedChange={setHealthCategories} onClose={closeHealthOptions} />}
    {entryOpen && <BodyParameterEntryPopup draft={draft} onChange={setDraft} onClose={closeEntry} onSave={saveRecord} error={error || storageError || ''} />}
    {jcVitalOpen && <JcVitalPopup controller={{ ...jcVital, connect: connectDevice }} onClose={closeJcVital} targetName={jcTargetName} savingLink={savingDevice || jcVital.savingLink} linkError={deviceError || jcVital.linkError} />}
    {transtekOpen && <TranstekPopup controller={transtek} onClose={closeTranstek} targetName={transtekTargetName} />}
  </View>;
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  headingRow: { position: 'absolute', top: 0, right: 0, zIndex: 1, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'flex-end', gap: 8 },
  listToolbar: { flexDirection: 'row', alignItems: 'flex-start' },
  listToolbarSpacer: { width: 44 }, tabSlot: { flex: 1, minWidth: 0, minHeight: 44, alignItems: 'center', justifyContent: 'center' }, listFilterTools: { width: 44 }, listClearSlot: { width: 64, marginLeft: -10 },
  tabs: { width: 210, maxWidth: '100%', alignSelf: 'center', height: 30, backgroundColor: '#E9EFF6', borderRadius: 17, padding: 3, flexDirection: 'row' },
  tab: { flex: 1, minWidth: 0, borderRadius: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' }, activeTab: { backgroundColor: 'white', boxShadow: '0 1px 3px rgba(8,36,65,.08)' }, tabText: { color: '#8A9DB4', fontSize: 11, lineHeight: 15 }, activeTabText: { color: colors.tealDark, fontWeight: '600' },
  row: { flexDirection: 'row', minHeight: 54, alignItems: 'center', gap: 9, borderBottomWidth: 1, borderBottomColor: '#EDF4F8', paddingVertical: 9 }, rowIcon: { width: 29, alignItems: 'center' }, rowMain: { flex: 1, minWidth: 0 }, rowName: { color: colors.navy, fontSize: 13, fontWeight: '700' }, rowSource: { color: '#8AA0B2', fontSize: 9 }, rowSourceLine: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 4 }, rowValue: { maxWidth: '44%', flexShrink: 1, alignItems: 'flex-end' }, value: { fontSize: 14, color: '#8192A8' }, unit: { fontSize: 10, color: '#8192A8' },
  footer: { alignItems: 'center', gap: 15 }, addButton: { minHeight: 40, borderRadius: 24, paddingHorizontal: 19, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: '#EAF7FA' }, addText: { fontSize: 12, color: colors.tealDark }, footnote: { fontSize: 9, color: '#8CA0B8' },
  error: { color: colors.danger, fontSize: 12, lineHeight: 17, marginBottom: 12 }, message: { fontSize: 12, color: colors.tealDark, marginBottom: 8 }, pressed: { opacity: .65 }, empty: { paddingVertical: 32, alignItems: 'center', gap: 12 }, emptyTitle: { fontSize: 16, fontWeight: '600', color: colors.navy }, hint: { color: '#748DA8', fontSize: 12, lineHeight: 18 },
  historyHero: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 26 }, historyValueRow: { paddingRight: 104 }, heroMain: { flex: 1, minWidth: 0 }, largeValue: { color: colors.navy, fontSize: 42, lineHeight: 50, fontWeight: '700', letterSpacing: -.7 }, largeUnit: { color: '#748DA8', fontSize: 20, fontWeight: '400', letterSpacing: 0 }, latestDate: { color: '#748DA8', fontSize: 12, lineHeight: 18, marginTop: 7 }, latestSource: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5 }, latestSourceText: { color: '#86A0B0', fontSize: 11, flexShrink: 1 },
  iconButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }, filterSlot: { width: 44, minHeight: 44 }, filterControls: { position: 'absolute', top: 0, right: 0, zIndex: 2, width: 44, alignItems: 'center' }, clearSlot: { width: 64, minHeight: 24, alignSelf: 'center', justifyContent: 'center' }, clearButton: { minHeight: 24, alignItems: 'center', justifyContent: 'center' }, clearText: { color: colors.tealDark, fontSize: 9 },
  monthTitle: { color: '#879EB3', fontSize: 12, lineHeight: 18, marginTop: 8, marginBottom: 6, textTransform: 'capitalize' }, historyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 15, minHeight: 65, borderBottomWidth: 1, borderBottomColor: '#E9F0F3' }, historyRowMain: { flex: 1, minWidth: 0 }, historyDate: { color: colors.navy, fontSize: 12, lineHeight: 18 }, historySource: { color: '#8AA0B2', fontSize: 10, flexShrink: 1 }, historyValue: { color: colors.navy, fontSize: 16, fontWeight: '600', flexShrink: 1 }, historyUnit: { color: '#748DA8', fontSize: 10, fontWeight: '400' },
  detailHero: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 8 }, detailSource: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 8 }, detailLabel: { color: '#748DA8', fontSize: 12, lineHeight: 18 }, noteCard: { paddingTop: 22, paddingBottom: 12 }, noteText: { color: colors.navy, fontSize: 14, lineHeight: 21, marginTop: 5 }, detailHint: { color: '#8AA0B2', fontSize: 11, lineHeight: 17, marginTop: 14 },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16, marginBottom: 20 }, kind: { width: '48%', minHeight: 52, borderWidth: 1, borderColor: '#DFEBEE', borderRadius: 12, paddingHorizontal: 9, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 7 }, selectedKind: { backgroundColor: '#E6F8F5', borderColor: colors.teal }, kindText: { flex: 1, color: colors.navy, fontSize: 11 }, formUnit: { fontSize: 12, color: colors.tealDark, marginBottom: 13 }, formParameter: { color: colors.navy, fontSize: 16, fontWeight: '600', marginTop: 18, marginBottom: 10 },
});
