import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, Keyboard, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import DirectoryPopup from './DirectoryPopup';
import DirectoryMapCanvas from './DirectoryMapCanvas';
import MapContactPopup, { useMapCallout, useMapSize } from './MapContactPopup';
import type { DirectoryMapMarker, DirectoryMapViewport } from './DirectoryMapCanvas.types';
import { useDirectoryOptions } from './DirectoryOptionsProvider';
import DoctorPortrait from './DoctorPortrait';
import HospitalPortrait from './HospitalPortrait';
import { colors, Icon } from './ui';
import { DIRECTORY_MAP_CITIES, getDirectoryDoctorLocation, getDoctorMapContact } from '../domain/directoryMap';
import { getInsuranceHospitalContact } from '../domain/insuranceHospitalContacts';
import { filterInsuranceDoctors, filterInsuranceHospitals, getInsuranceHospitalLocation, insuranceDoctorSpecialties, insuranceNetworkInitialViewport, INSURANCE_HOSPITAL_SERVICES, INSURANCE_NETWORK_DEMO_NOTE, INSURANCE_NETWORK_HOSPITALS, type InsuranceHospitalService, type InsuranceNetworkHospital, type InsuranceNetworkTab } from '../domain/insuranceNetwork';
import { money } from '../domain/dates';
import type { Doctor } from '../domain/types';
import { loadDoctorMapPhotos } from '../services/doctorMapPhotos';
import { loadHospitalMapPhotos } from '../services/hospitalMapPhotos';
import { useAppStore } from '../state/store';

type Entry = { kind: 'doctors'; value: Doctor } | { kind: 'hospitals'; value: InsuranceNetworkHospital };
type Camera = { scope: string; viewport: DirectoryMapViewport };
const captions: Record<string, string> = { 'hospital-angeles-pedregal': 'Ángeles Pedregal', 'hospital-medica-sur': 'Médica Sur', 'hospital-abc-observatorio': 'ABC · Observatorio', 'hospital-espanol': 'Hospital Español' };

function NetworkHeader({ tab, onTab, query, onQuery, filter, onFilter, specialties, view, onView }: {
  tab: InsuranceNetworkTab; onTab: (tab: InsuranceNetworkTab) => void; query: string; onQuery: (value: string) => void;
  filter: string; onFilter: (value: string) => void; specialties: string[]; view: 'list' | 'map'; onView: () => void;
}) {
  const picker = useDirectoryOptions();
  const control = useRef<React.ComponentRef<typeof View>>(null);
  const label = tab === 'doctors' ? 'Especialidad' : 'Servicio';
  return <>
    <View style={s.tabs} accessibilityRole="tablist">
      {(['doctors', 'hospitals'] as const).map(value => <Pressable key={value} testID={`insurance-network-${value}`} accessibilityRole="tab" accessibilityState={{ selected: tab === value }} aria-selected={tab === value} hitSlop={{ top: 7, bottom: 7 }} onPress={() => onTab(value)} style={[s.tab, tab === value && s.activeTab]}><Text style={[s.tabText, tab === value && s.activeTabText]}>{value === 'doctors' ? 'Médicos' : 'Hospitales'}</Text></Pressable>)}
    </View>
    <View style={s.toolbar}>
      <View style={s.search}><Icon name="search" size={15} color={colors.muted} /><TextInput testID="insurance-network-search" accessibilityLabel={tab === 'doctors' ? 'Buscar médico' : 'Buscar hospital'} placeholder={tab === 'doctors' ? 'Buscar médico' : 'Buscar hospital'} placeholderTextColor="#819BB6" value={query} onChangeText={onQuery} autoCorrect={false} maxLength={120} style={s.input} /></View>
      <Pressable ref={control} testID="insurance-network-filters" accessibilityRole="button" accessibilityLabel={`Filtros, ${label.toLowerCase()}: ${filter || (tab === 'doctors' ? 'Todas' : 'Todos')}`} onPress={() => picker.open({ kind: 'options', field: tab === 'doctors' ? 'specialty' : 'service', label, value: filter, options: tab === 'doctors' ? specialties : [...INSURANCE_HOSPITAL_SERVICES], allLabel: tab === 'doctors' ? 'Todas las especialidades' : 'Todos los servicios', onSelect: onFilter, restoreNativeFocus: () => { if (control.current && Platform.OS !== 'web') AccessibilityInfo.sendAccessibilityEvent(control.current, 'focus'); } })} style={s.filterTouch}><View style={[s.filterPill, !!filter && s.filterActive]}><Icon name="filter" size={13} color={colors.tealDark} /><Text style={s.filterText}>Filtros{!!filter ? ' · 1' : ''}</Text></View></Pressable>
      <Pressable testID="insurance-network-view-toggle" accessibilityRole="button" accessibilityLabel={view === 'list' ? 'Mostrar mapa' : 'Mostrar lista'} aria-pressed={view === 'map'} onPress={onView} style={s.toggle}><View style={s.toggleCircle}><Icon name={view === 'list' ? 'map-outline' : 'list-outline'} size={18} color={colors.tealDark} /></View></Pressable>
    </View>
  </>;
}

export default function InsuranceNetworkPopup({ doctors, onClose }: { doctors: Doctor[]; onClose: () => void }) {
  const { state, toggleFavorite } = useAppStore();
  const [tab, setTab] = useState<InsuranceNetworkTab>('doctors');
  const [queries, setQueries] = useState({ doctors: '', hospitals: '' });
  const [specialty, setSpecialty] = useState('');
  const [service, setService] = useState<InsuranceHospitalService | ''>('');
  const [view, setView] = useState<'list' | 'map'>('map');
  const [detail, setDetail] = useState<Entry | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const { size, onLayout } = useMapSize();
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [hospitalPhotos, setHospitalPhotos] = useState<Record<string, string>>({});
  const [cameras, setCameras] = useState<Record<InsuranceNetworkTab, Camera>>(() => ({ doctors: { scope: '', viewport: insuranceNetworkInitialViewport('doctors', doctors) }, hospitals: { scope: '', viewport: insuranceNetworkInitialViewport('hospitals') } }));
  const [mapError, setMapError] = useState('');
  const [retry, setRetry] = useState(0);
  const [cityMenu, setCityMenu] = useState(false);
  const visibleDoctors = useMemo(() => filterInsuranceDoctors(doctors, { query: queries.doctors, specialty }), [doctors, queries.doctors, specialty]);
  const hospitals = useMemo(() => filterInsuranceHospitals(INSURANCE_NETWORK_HOSPITALS, { query: queries.hospitals, service: service || undefined }), [queries.hospitals, service]);
  const specialties = useMemo(() => insuranceDoctorSpecialties(doctors), [doctors]);
  const entries: Entry[] = useMemo(() => tab === 'doctors' ? visibleDoctors.map(value => ({ kind: 'doctors', value })) : hospitals.map(value => ({ kind: 'hospitals', value })), [tab, visibleDoctors, hospitals]);
  const scope = entries.map(item => item.value.id).join('|');
  const initial = insuranceNetworkInitialViewport(tab, visibleDoctors, hospitals);
  const viewport = cameras[tab].scope === scope ? cameras[tab].viewport : initial;
  const updateViewport = (value: DirectoryMapViewport) => setCameras(previous => ({ ...previous, [tab]: { scope, viewport: value } }));
  const preview = entries.find(entry => entry.value.id === previewId);
  const openEntry = (entry: Entry) => { setCityMenu(false); setPreviewId(null); setDetail(entry); };
  const back = useCallback(() => {
    if (cityMenu) setCityMenu(false);
    else if (preview) setPreviewId(null);
    else if (detail) setDetail(null);
    else onClose();
  }, [cityMenu, preview, detail, onClose]);

  useEffect(() => {
    let active = true;
    void loadDoctorMapPhotos(doctors).then(value => { if (active) setPhotos(value); }).catch(() => undefined);
    return () => { active = false; };
  }, [doctors, retry]);
  useEffect(() => {
    let active = true;
    void loadHospitalMapPhotos(INSURANCE_NETWORK_HOSPITALS).then(value => { if (active) setHospitalPhotos(value); }).catch(() => undefined);
    return () => { active = false; };
  }, [retry]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); back(); } };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [back]);
  useEffect(() => {
    if (!cityMenu) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { setCityMenu(false); return true; });
    return () => subscription.remove();
  }, [cityMenu]);

  const markers: DirectoryMapMarker[] = entries.flatMap(entry => {
    const point = entry.kind === 'doctors' ? getDirectoryDoctorLocation(entry.value) : getInsuranceHospitalLocation(entry.value);
    if (!point) return [];
    return [{ id: entry.value.id, name: entry.value.name, kind: entry.kind === 'doctors' ? 'doctor' : 'hospital', latitude: point.latitude, longitude: point.longitude,
      initials: entry.kind === 'doctors' ? entry.value.initials : '', avatarColor: entry.kind === 'doctors' ? entry.value.avatarColor : '#E3F6F1',
      photoUri: entry.kind === 'doctors' ? photos[entry.value.id] : hospitalPhotos[entry.value.id], caption: entry.kind === 'hospitals' ? captions[entry.value.id] : undefined,
      selected: previewId === entry.value.id,
      favorite: entry.kind === 'doctors' && state.favorites.includes(entry.value.id) }];
  });
  const cities = DIRECTORY_MAP_CITIES.filter(city => entries.some(entry => (entry.kind === 'doctors' ? getDirectoryDoctorLocation(entry.value) : getInsuranceHospitalLocation(entry.value))?.cityId === city.id));
  const nearest = [...cities].sort((a, b) => Math.hypot(a.latitude - viewport.latitude, a.longitude - viewport.longitude) - Math.hypot(b.latitude - viewport.latitude, b.longitude - viewport.longitude))[0];
  const changeTab = (next: InsuranceNetworkTab) => { setCityMenu(false); setPreviewId(null); setMapError(''); setTab(next); };
  const point = markers.find(marker => marker.id === previewId);
  const callout = useMapCallout(viewport, size, point);
  const contact = preview && (preview.kind === 'doctors'
    ? getDoctorMapContact(preview.value)
    : getInsuranceHospitalContact(preview.value));

  return <View testID="insurance-network-popup" style={StyleSheet.absoluteFill}>
    <DirectoryPopup title="Red médica" eyebrow="MI SEGURO" closeLabel="Cerrar red médica" onClose={onClose} onBack={back} step={2} scrollKey={detail ? `detail-${detail.kind}-${detail.value.id}` : tab}
      fixedHeader={detail ? <View /> : <NetworkHeader tab={tab} onTab={changeTab} query={queries[tab]}
        onQuery={value => { setPreviewId(null); setQueries(previous => ({ ...previous, [tab]: value })); }}
        filter={tab === 'doctors' ? specialty : service} onFilter={value => {
          setPreviewId(null);
          if (tab === 'doctors') setSpecialty(value);
          else if (!value || INSURANCE_HOSPITAL_SERVICES.includes(value as InsuranceHospitalService)) setService(value as InsuranceHospitalService | '');
        }} specialties={specialties} view={view}
        onView={() => { setCityMenu(false); setPreviewId(null); setView(previous => previous === 'list' ? 'map' : 'list'); }} />}
      fillContent={!detail && view === 'map' && entries.length > 0}>
      {detail ? <View testID="insurance-network-detail" style={s.detail}>
        <View style={s.detailHeading}>
          {detail.kind === 'doctors' ? <DoctorPortrait doctor={detail.value} size={64} /> : <HospitalPortrait hospital={detail.value} size={64} />}
          <View style={s.flex}><Text style={s.detailTitle}>{detail.value.name}</Text><Text style={s.detailSubtitle}>{detail.kind === 'doctors' ? detail.value.specialty : detail.value.location}</Text></View>
        </View>
        <View style={s.detailField}><Text style={s.fieldLabel}>{detail.kind === 'doctors' ? 'Consultorio' : 'Ubicación'}</Text><Text style={s.fieldValue}>{detail.kind === 'doctors' ? detail.value.address.replace('Consultorio de ejemplo · ', '') : detail.value.description}</Text></View>
        {detail.kind === 'doctors' ? <>
          <View style={s.detailField}><Text style={s.fieldLabel}>Consulta particular</Text><Text style={s.detailPrice}>{money(detail.value.price)}</Text></View>
          <View style={s.detailField}><Text style={s.fieldLabel}>Modalidades</Text><Text style={s.fieldValue}>{detail.value.modalities.join(' · ')}</Text></View>
          <Pressable testID="insurance-network-detail-favorite" accessibilityRole="button" accessibilityLabel={`${state.favorites.includes(detail.value.id) ? 'Quitar de' : 'Agregar a'} favoritos a ${detail.value.name}`} onPress={() => toggleFavorite(detail.value.id)} style={s.detailFavorite}><Icon name={state.favorites.includes(detail.value.id) ? 'heartFilled' : 'heart'} size={20} color={colors.tealDark} /><Text style={s.filterText}>{state.favorites.includes(detail.value.id) ? 'Guardado en favoritos' : 'Guardar en favoritos'}</Text></Pressable>
        </> : <View style={s.detailField}><Text style={s.fieldLabel}>Servicios de ejemplo</Text><Text style={s.fieldValue}>{detail.value.services.join(' · ')}</Text></View>}
        <Text style={s.demoDetail}>{detail.kind === 'doctors' ? 'Perfil ficticio de demostración. Confirma la participación del profesional y la cobertura con tu aseguradora.' : INSURANCE_NETWORK_DEMO_NOTE}</Text>
      </View> : view === 'map' && entries.length > 0 ? <View testID="insurance-network-map" style={s.map} onLayout={onLayout}>
        {!!markers.length && <DirectoryMapCanvas key={retry} markers={markers} viewport={callout.viewport}
          onMarkerPress={id => { Keyboard.dismiss(); setCityMenu(false); setPreviewId(id); }}
          onViewportChange={value => { if (!preview) updateViewport(value); }}
          onReady={() => setMapError('')} onError={setMapError} onEscape={back} />}
        {!markers.length && <View style={s.mapEmpty}><Icon name="map-outline" size={30} color={colors.tealDark} /><Text style={s.empty}>No hay ubicaciones de ejemplo para estos resultados.</Text></View>}
        {cityMenu && <Pressable accessibilityRole="button" accessibilityLabel="Cerrar selector de ciudad" onPress={() => setCityMenu(false)} style={[StyleSheet.absoluteFill, s.cityDismiss]} />}
        {!!markers.length && !preview && <>
          <View style={[s.cityControls, cityMenu && s.cityExpanded]}>
            <Pressable testID="insurance-network-map-city-toggle" accessibilityRole="button" accessibilityLabel={`${nearest?.label ?? 'Ciudad'}, cambiar ciudad`} accessibilityState={{ expanded: cityMenu }} aria-expanded={cityMenu} disabled={cities.length < 2} onPress={() => setCityMenu(previous => !previous)} style={s.cityTouch}><View style={s.cityPill}><Icon name="location-outline" size={10} color={colors.tealDark} /><Text style={s.cityText}>{nearest?.label ?? 'Ciudad'}</Text>{cities.length > 1 && <Icon name="chevronDown" size={10} color={colors.muted} />}</View></Pressable>
            {cityMenu && <View style={s.cityMenu}>{cities.map(city => <Pressable key={city.id} testID={`insurance-network-map-city-${city.id}`} accessibilityRole="button" onPress={() => { setCityMenu(false); updateViewport(tab === 'hospitals' ? initial : { latitude: city.latitude, longitude: city.longitude, zoom: city.zoom }); }} style={s.cityOption}><Text style={s.filterText}>{city.label}</Text>{nearest?.id === city.id && <Icon name="checkmark" size={14} color={colors.tealDark} />}</Pressable>)}</View>}
          </View>
          <View style={s.zoom}>{[1, -1].map(delta => <Pressable key={delta} testID={`insurance-network-zoom-${delta > 0 ? 'in' : 'out'}`} accessibilityRole="button" accessibilityLabel={delta > 0 ? 'Acercar mapa' : 'Alejar mapa'} disabled={delta > 0 ? viewport.zoom >= 18 : viewport.zoom <= 5} hitSlop={6} onPress={() => { setCityMenu(false); updateViewport({ ...viewport, zoom: Math.max(5, Math.min(18, viewport.zoom + delta)) }); }} style={s.zoomButton}><Icon name={delta > 0 ? 'add' : 'remove'} size={18} /></Pressable>)}</View>
          <Pressable testID="insurance-network-recenter" accessibilityRole="button" accessibilityLabel="Centrar red médica" hitSlop={6} onPress={() => { setCityMenu(false); const city = cities.find(value => value.id === nearest?.id); updateViewport(tab === 'doctors' && city ? { latitude: city.latitude, longitude: city.longitude, zoom: city.zoom } : initial); }} style={s.recenter}><Icon name="locate-outline" size={18} /></Pressable>
        </>}
        {!!mapError && <View style={s.error}><Text accessibilityRole="alert" style={s.errorText}>{mapError}</Text><Pressable testID="insurance-network-map-retry" accessibilityRole="button" onPress={() => { setMapError(''); setRetry(value => value + 1); }} style={s.retry}><Text style={s.filterText}>Reintentar</Text></Pressable></View>}
        <Text style={s.mapNote}>Ubicaciones de ejemplo</Text>
        {preview && contact && point && <MapContactPopup key={preview.value.id} prefix="insurance-network"
          layout={callout} name={preview.value.name} contact={contact}
          destination={preview.kind === 'hospitals' ? contact.address : point}
          doctor={preview.kind === 'doctors' ? {
            specialty: preview.value.specialty, price: preview.value.price,
            favorite: state.favorites.includes(preview.value.id), onFavorite: () => toggleFavorite(preview.value.id),
          } : undefined}
          onClose={back} onProfile={() => openEntry(preview)} />}
      </View> : <View>
        {entries.map(entry => <View key={entry.value.id} style={s.row}>
          <Pressable testID={`insurance-network-item-${entry.value.id}`} accessibilityRole="button" accessibilityLabel={`Ver ${entry.value.name}`} onPress={() => openEntry(entry)} style={s.rowButton}>
            {entry.kind === 'doctors' ? <DoctorPortrait doctor={entry.value} size={46} /> : <HospitalPortrait hospital={entry.value} size={46} />}
            <View style={s.flex}><Text numberOfLines={2} style={s.rowTitle}>{entry.value.name}</Text><Text numberOfLines={1} style={s.rowSubtitle}>{entry.kind === 'doctors' ? entry.value.specialty : entry.value.location}</Text><Text numberOfLines={1} style={s.rowLocation}>{entry.kind === 'doctors' ? `${entry.value.address.replace('Consultorio de ejemplo · ', '').replace(/^Colonia /, '')} · ${money(entry.value.price)}` : entry.value.services.join(' · ')}</Text>{entry.kind === 'doctors' && <Text numberOfLines={1} style={s.rowModes}>{entry.value.modalities.join(' · ')}</Text>}</View>
            {entry.kind === 'hospitals' && <Icon name="chevronRight" size={18} color={colors.muted} />}
          </Pressable>
          {entry.kind === 'doctors' && <Pressable testID={`insurance-network-favorite-${entry.value.id}`} accessibilityRole="button" accessibilityLabel={`${state.favorites.includes(entry.value.id) ? 'Quitar de' : 'Agregar a'} favoritos a ${entry.value.name}`} accessibilityState={{ selected: state.favorites.includes(entry.value.id) }} aria-pressed={state.favorites.includes(entry.value.id)} onPress={() => toggleFavorite(entry.value.id)} style={s.favorite}><Icon name={state.favorites.includes(entry.value.id) ? 'heartFilled' : 'heart'} size={17} color={state.favorites.includes(entry.value.id) ? colors.tealDark : colors.muted} /></Pressable>}
        </View>)}
        {!entries.length && <View style={s.mapEmpty}><Icon name="search" size={25} color={colors.tealDark} /><Text style={s.empty}>No se encontraron {tab === 'doctors' ? 'médicos' : 'hospitales'}.</Text><Text style={s.emptyHint}>Prueba otra búsqueda o cambia el filtro.</Text></View>}
      </View>}
    </DirectoryPopup>
  </View>;
}

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 }, tabs: { flexDirection: 'row', alignSelf: 'center', width: 234, maxWidth: '100%', padding: 3, borderRadius: 18, backgroundColor: '#EDF1F7', marginTop: 8, marginBottom: 4 }, tab: { flex: 1, minHeight: 24, alignItems: 'center', justifyContent: 'center', borderRadius: 15 }, activeTab: { backgroundColor: 'white' }, tabText: { fontSize: 11, color: colors.muted }, activeTabText: { color: colors.tealDark, fontWeight: '600' },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44 }, search: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 30, borderRadius: 18, backgroundColor: '#EFEEF4' }, input: { flex: 1, minWidth: 0, height: 30, paddingVertical: 0, fontSize: 11, color: colors.navy }, filterTouch: { minHeight: 44, justifyContent: 'center' }, filterPill: { minHeight: 30, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 20, backgroundColor: '#EFFAFA' }, filterActive: { backgroundColor: '#DDF3EC' }, filterText: { color: colors.tealDark, fontSize: 11 }, toggle: { width: 44, height: 44, marginRight: -7, alignItems: 'center', justifyContent: 'center' }, toggleCircle: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#E3F6F1', alignItems: 'center', justifyContent: 'center' },
  row: { borderBottomWidth: 1, borderBottomColor: '#E2EBF0', position: 'relative' }, rowButton: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 76, paddingVertical: 8, paddingRight: 33 }, rowTitle: { color: colors.navy, fontSize: 13, lineHeight: 16, fontWeight: '700' }, rowSubtitle: { color: colors.muted, fontSize: 11, lineHeight: 13 }, rowLocation: { color: colors.muted, fontSize: 10, lineHeight: 13 }, rowModes: { color: colors.tealDark, fontSize: 10.5, lineHeight: 13 }, favorite: { position: 'absolute', right: -8, top: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  detail: { paddingTop: 18, gap: 16 }, detailHeading: { flexDirection: 'row', alignItems: 'center', gap: 14 }, detailTitle: { color: colors.navy, fontSize: 21, fontWeight: '700', lineHeight: 27 }, detailSubtitle: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 3 }, detailField: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E2EBF0', paddingBottom: 14, gap: 6 }, fieldLabel: { color: colors.muted, fontSize: 11, lineHeight: 16 }, fieldValue: { color: colors.navy, fontSize: 13, lineHeight: 20 }, detailPrice: { color: colors.tealDark, fontSize: 24, lineHeight: 30, fontWeight: '700' }, detailFavorite: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }, demoDetail: { color: colors.muted, fontSize: 11, lineHeight: 17 },
  map: { flex: 1, minHeight: 180, overflow: 'hidden', backgroundColor: '#EEF2EF' }, mapEmpty: { padding: 24, alignItems: 'center', justifyContent: 'center', gap: 12, minHeight: 140 }, empty: { color: colors.navy, fontSize: 13, textAlign: 'center' }, emptyHint: { color: colors.muted, fontSize: 11, textAlign: 'center' }, cityDismiss: { zIndex: 1 }, cityControls: { position: 'absolute', top: 0, left: 8, zIndex: 3 }, cityExpanded: { width: 156, height: 129 }, cityTouch: { minHeight: 44, justifyContent: 'center' }, cityPill: { height: 24, borderRadius: 12, backgroundColor: 'white', paddingHorizontal: 7, gap: 3, flexDirection: 'row', alignItems: 'center', boxShadow: '0 1px 5px rgba(8,36,65,.12)' }, cityText: { color: colors.navy, fontSize: 9, fontWeight: '600' }, cityMenu: { position: 'absolute', top: 41, left: 0, minWidth: 156, paddingHorizontal: 10, borderRadius: 12, backgroundColor: 'white', boxShadow: '0 3px 12px rgba(8,36,65,.15)' }, cityOption: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }, zoom: { position: 'absolute', top: 9, right: 9, backgroundColor: 'white', borderRadius: 9, boxShadow: '0 1px 6px rgba(8,36,65,.13)', zIndex: 2 }, zoomButton: { width: 32, height: 32, justifyContent: 'center', alignItems: 'center' }, recenter: { position: 'absolute', bottom: 29, right: 9, width: 32, height: 32, borderRadius: 16, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center', boxShadow: '0 1px 6px rgba(8,36,65,.13)', zIndex: 2 }, mapNote: { position: 'absolute', bottom: 6, left: 10, fontSize: 9, color: '#536A75', backgroundColor: 'rgba(255,255,255,.9)', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5 }, error: { position: 'absolute', top: 99, left: 10, right: 10, padding: 12, backgroundColor: 'white', borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 8, zIndex: 4 }, errorText: { flex: 1, color: colors.muted, fontSize: 11 }, retry: { minHeight: 36, justifyContent: 'center' },
});
