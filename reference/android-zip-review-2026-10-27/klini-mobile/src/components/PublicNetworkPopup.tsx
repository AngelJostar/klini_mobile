import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, FlatList, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import DirectoryMapCanvas from './DirectoryMapCanvas';
import MapContactPopup, { useMapCallout, useMapSize } from './MapContactPopup';
import type { DirectoryMapViewport } from './DirectoryMapCanvas.types';
import { useDirectoryOptions } from './DirectoryOptionsProvider';
import DirectoryPopup from './DirectoryPopup';
import { colors, Icon } from './ui';
import { getPublicFacilities, PUBLIC_FACILITIES_DATE, type PublicFacility } from '../domain/publicFacilities';
import { publicHospitalMapContact } from '../domain/publicHospitalContacts';
import { DEFAULT_PUBLIC_STATE, filterPublicFacilities, fitFacilities, publicMapGroups } from '../domain/publicNetwork';

const tabs = [
  { id: 'hospital', title: 'Hospitales' },
  { id: 'clinic', title: 'Centros de consulta' },
] as const;
type Kind = PublicFacility['kind'];
const cityCenter = { latitude: 19.432, longitude: -99.112, zoom: 13 };
const compactCenter = { latitude: 19.421, longitude: -99.110, zoom: 13 };

type ToolbarProps = {
  kind: Kind; state: string; states: string[]; query: string; list: boolean;
  onTab: (value: Kind) => void; onState: (value: string) => void;
  onQuery: (value: string) => void; onToggle: () => void;
};

function Toolbar({ kind, state, states, query, list, onTab, onState, onQuery, onToggle }: ToolbarProps) {
  const picker = useDirectoryOptions();
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 380;
  const button = useRef<React.ComponentRef<typeof View>>(null);
  const chooseState = () => picker.open({
    kind: 'options', field: 'city', label: 'Estado', options: states, value: state,
    allLabel: 'Todo México', onSelect: onState,
    restoreNativeFocus: () => {
      if (button.current && Platform.OS !== 'web') AccessibilityInfo.sendAccessibilityEvent(button.current, 'focus');
    },
  });
  return <>
    <View style={s.tabs} accessibilityRole="tablist">
      {tabs.map(tab => <Pressable key={tab.id} testID={`public-network-${tab.id}`}
        accessibilityRole="tab" accessibilityState={{ selected: kind === tab.id }} aria-selected={kind === tab.id}
        onPress={() => onTab(tab.id)} hitSlop={{ top: 7, bottom: 7 }} style={[s.tab, kind === tab.id && s.activeTab]}>
        <Text style={[s.tabLabel, kind === tab.id && s.selected]}>{tab.title}</Text>
      </Pressable>)}
    </View>
    <View style={s.toolbar}>
      <View style={s.search}>
        <Icon name="search" size={15} color={colors.muted} />
        <TextInput testID="public-network-search" accessibilityLabel="Buscar por nombre, municipio o código postal"
          placeholder={compact ? 'Nombre o CP' : 'Nombre, municipio o CP'} placeholderTextColor={colors.muted}
          value={query} onChangeText={onQuery} autoCorrect={false} maxLength={90} returnKeyType="search"
          onSubmitEditing={Keyboard.dismiss} style={s.input} />
        {!!query && <Pressable testID="public-network-clear" accessibilityRole="button" accessibilityLabel="Limpiar búsqueda"
          onPress={() => onQuery('')} hitSlop={6}><Icon name="close" size={16} color={colors.muted} /></Pressable>}
      </View>
      <Pressable ref={button} testID="public-network-state" accessibilityRole="button"
        accessibilityLabel={`Estado: ${state || 'Todo México'}. Cambiar estado`} onPress={chooseState} style={s.stateButton}>
        <View style={s.statePill}>
          <Text numberOfLines={1} style={s.stateText}>{compact && state === DEFAULT_PUBLIC_STATE ? 'CDMX' : state || 'Todo México'}</Text>
          <Icon name="chevron-down" size={13} color={colors.tealDark} />
        </View>
      </Pressable>
      <Pressable testID="public-network-view-toggle" accessibilityRole="button" accessibilityLabel={list ? 'Mostrar mapa' : 'Mostrar lista'}
        onPress={onToggle} style={s.toggle}>
        <View style={s.toggleCircle}><Icon name={list ? 'map-outline' : 'list-outline'} size={18} color={colors.tealDark} /></View>
      </Pressable>
    </View>
  </>;
}

function ClinicDetail({ facility, onShow }: { facility: PublicFacility; onShow: () => void }) {
  return <ScrollView testID="public-network-detail" contentContainerStyle={s.detail}>
    <Text style={s.kind}>Centro de consulta</Text>
    <Text style={s.title}>{facility.name}</Text>
    <Text style={s.address}>{[facility.address, facility.municipality, facility.state, facility.postalCode && 'CP ' + facility.postalCode].filter(Boolean).join(', ')}</Text>
    <Pressable testID="public-network-show-map" accessibilityRole="button" onPress={onShow}
      style={({ pressed }) => [s.action, pressed && s.pressed]}>
      <Icon name="map-outline" color={colors.tealDark} size={18} />
      <Text style={s.actionText}>Ver en mapa</Text>
    </Pressable>
    <Text selectable style={s.meta}>CLUES · {facility.id}</Text>
    <Text style={s.meta}>Secretaría de Salud · {PUBLIC_FACILITIES_DATE}</Text>
    <Text style={s.note}>Confirma los servicios y horarios con la unidad antes de acudir.</Text>
  </ScrollView>;
}

export default function PublicNetworkPopup({ onClose }: { onClose: () => void }) {
  const [facilities] = useState(getPublicFacilities);
  const states = useMemo(() => [...new Set(facilities.map(item => item.state))].sort((a, b) => a.localeCompare(b, 'es')), [facilities]);
  const [kind, setKind] = useState<Kind>('hospital');
  const [state, setState] = useState(DEFAULT_PUBLIC_STATE);
  const [queries, setQueries] = useState({ hospital: '', clinic: '' });
  const [list, setList] = useState(false);
  const [detail, setDetail] = useState<PublicFacility | null>(null);
  const [group, setGroup] = useState<PublicFacility[] | null>(null);
  const { size, onLayout } = useMapSize();
  const [camera, setCamera] = useState<DirectoryMapViewport | null>(null);
  const [focused, setFocused] = useState<string>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  const query = queries[kind];
  const results = useMemo(() => filterPublicFacilities(facilities, kind, state, query), [facilities, kind, state, query]);
  const initial = useMemo(() => state === DEFAULT_PUBLIC_STATE && !query.trim()
    ? (size.height < 425 || size.width < 375 ? compactCenter : cityCenter)
    : fitFacilities(results, size), [state, query, results, size]);
  const hospital = detail?.kind === 'hospital' ? detail : undefined;
  const clinic = detail?.kind === 'clinic' ? detail : undefined;
  const showingList = list || !!group;
  const callout = useMapCallout(camera ?? initial, size, showingList ? undefined : hospital);
  const viewport = callout.viewport;
  const selectedId = hospital?.id ?? focused;
  const groups = useMemo(() => publicMapGroups(results, viewport, size, selectedId), [results, viewport, size, selectedId]);
  const back = useCallback(() => {
    if (detail) setDetail(null);
    else if (group) setGroup(null);
    else onClose();
  }, [detail, group, onClose]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      back();
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [back]);

  const resetMap = () => { setDetail(null); setCamera(null); setFocused(undefined); setGroup(null); };
  const zoom = (delta: number) => {
    setFocused(undefined);
    setCamera({ ...viewport, zoom: Math.max(3, Math.min(18, viewport.zoom + delta)) });
  };
  const openMarker = (id: string) => {
    const items = groups.find(entry => entry.marker.id === id)?.items;
    if (!items?.length) return;
    Keyboard.dismiss();
    if (items.length === 1) { setDetail(items[0]); return; }
    const first = items[0];
    if (viewport.zoom >= 18 || items.every(item => item.latitude === first.latitude && item.longitude === first.longitude)) {
      setGroup(items);
      return;
    }
    const next = fitFacilities(items, size);
    setFocused(undefined);
    setCamera({ ...next, zoom: Math.max(viewport.zoom + 1, next.zoom) });
  };
  const showOnMap = (item: PublicFacility) => {
    setDetail(null);
    setGroup(null);
    setList(false);
    setFocused(item.id);
    setCamera({ latitude: item.latitude, longitude: item.longitude, zoom: 16 });
  };
  const toolbar = <Toolbar kind={kind} state={state} states={states} query={query} list={list}
    onTab={value => { if (kind !== value) { Keyboard.dismiss(); setKind(value); resetMap(); } }}
    onState={value => { setState(value); resetMap(); }}
    onQuery={value => { setQueries(previous => ({ ...previous, [kind]: value })); resetMap(); }}
    onToggle={() => { Keyboard.dismiss(); setDetail(null); setList(!list); }} />;

  return <View testID="public-network-popup" style={s.flex}>
    <DirectoryPopup title="Red médica" eyebrow="IMSS BIENESTAR" closeLabel="Cerrar red médica"
      onClose={onClose} onBack={back} step={2} fixedHeader={clinic || group ? <View /> : toolbar}
      fillContent>
      <View style={s.flex} onLayout={onLayout} accessibilityElementsHidden={!!hospital}
        importantForAccessibility={hospital ? 'no-hide-descendants' : 'auto'}>
      {clinic ? <ClinicDetail facility={clinic} onShow={() => showOnMap(clinic)} />
      : !results.length ? <View style={s.empty}>
        <Text accessibilityLiveRegion="polite" style={s.emptyTitle}>Sin resultados</Text>
        <Text style={s.note}>Prueba otra búsqueda o cambia de estado.</Text>
        <Pressable accessibilityRole="button" onPress={() => { setQueries(previous => ({ ...previous, [kind]: '' })); setState(''); resetMap(); }}
          style={s.action}><Text style={s.actionText}>Ver todo México</Text></Pressable>
      </View>
      : showingList ? <FlatList testID="public-network-list" key={`${kind}-${state}-${query}`}
        data={group ?? results} keyExtractor={item => item.id} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        initialNumToRender={10} windowSize={5} contentContainerStyle={s.list}
        ListHeaderComponent={group ? <Text style={s.groupTitle}>Unidades en esta ubicación</Text> : undefined}
        renderItem={({ item }) => <Pressable testID={`public-network-item-${item.id}`} accessibilityRole="button"
          style={({ pressed }) => [s.row, pressed && s.pressed]} onPress={() => { Keyboard.dismiss(); setDetail(item); }}>
          <View style={s.flex}>
            <Text style={s.rowTitle}>{item.name}</Text>
            <Text style={s.rowLocation}>{item.municipality} · {item.state}</Text>
          </View>
          <Icon name="chevronRight" color={colors.tealDark} size={18} />
        </Pressable>} />
      : <View testID="public-network-map" style={s.map}>
          <DirectoryMapCanvas key={retry} markers={groups.map(entry => entry.marker)} viewport={viewport}
            accessibilityLabel={`Mapa de ${kind === 'clinic' ? 'centros de consulta' : 'hospitales'} de IMSS Bienestar`}
            onMarkerPress={openMarker} onViewportChange={value => {
              if (hospital) return;
              if (value.zoom !== viewport.zoom || Math.abs(value.latitude - viewport.latitude) > .00001 || Math.abs(value.longitude - viewport.longitude) > .00001) {
                setFocused(undefined);
                setCamera(value);
              }
            }} onEscape={back} onReady={() => setError('')} onError={setError} />
          {(!hospital || callout.left + callout.width + 54 <= size.width || callout.top > 158) && <>
          <View style={s.zoom}>
            <Pressable testID="public-network-zoom-in" accessibilityRole="button" accessibilityLabel="Acercar mapa"
              onPress={() => zoom(1)} disabled={viewport.zoom >= 18} style={s.control}>
              <Icon name="add" color={viewport.zoom >= 18 ? colors.line : colors.navy} size={20} />
            </Pressable>
            <View style={s.separator} />
            <Pressable testID="public-network-zoom-out" accessibilityRole="button" accessibilityLabel="Alejar mapa"
              onPress={() => zoom(-1)} disabled={viewport.zoom <= 3} style={s.control}>
              <Icon name="remove" color={viewport.zoom <= 3 ? colors.line : colors.navy} size={20} />
            </Pressable>
          </View>
          <Pressable testID="public-network-recenter" accessibilityRole="button" accessibilityLabel="Centrar resultados"
            onPress={resetMap} style={[s.control, s.recenter]}><Icon name="locate-outline" size={19} /></Pressable>
          </>}
          {!!error && <View style={s.error}>
            <Text accessibilityRole="alert" style={s.errorText}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={() => { setError(''); setRetry(value => value + 1); }} style={s.retry}>
              <Text style={s.actionText}>Reintentar</Text>
            </Pressable>
          </View>}
        </View>}
      </View>
      {hospital && <MapContactPopup prefix="public-hospital" layout={callout}
        name={hospital.name} contact={publicHospitalMapContact(hospital)} destination={hospital}
        onClose={back} onShowMap={showingList ? () => showOnMap(hospital) : undefined} />}
    </DirectoryPopup>
  </View>;
}

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  tabs: { alignSelf: 'center', flexDirection: 'row', backgroundColor: '#EDF1F7', width: 270, maxWidth: '100%', padding: 3, borderRadius: 18, marginTop: 8, marginBottom: 4 },
  tab: { flex: 1, minHeight: 24, justifyContent: 'center', alignItems: 'center', borderRadius: 15 },
  activeTab: { backgroundColor: colors.white },
  tabLabel: { color: colors.muted, fontSize: 11, lineHeight: 16, textAlign: 'center' },
  selected: { color: colors.tealDark, fontWeight: '600' },
  toolbar: { flexDirection: 'row', gap: 5, alignItems: 'center', minHeight: 44 },
  search: { flexDirection: 'row', flex: 1, alignItems: 'center', borderRadius: 18, backgroundColor: '#EFEEF4', paddingHorizontal: 10, gap: 6, minHeight: 30 },
  input: { flex: 1, minWidth: 0, paddingVertical: 0, minHeight: 30, color: colors.navy, fontSize: 11 },
  stateButton: { maxWidth: '36%', minHeight: 44, justifyContent: 'center' },
  statePill: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#EFFAFA', gap: 3, paddingHorizontal: 9, minHeight: 30, borderRadius: 18 },
  stateText: { flexShrink: 1, color: colors.tealDark, fontSize: 11, lineHeight: 16 },
  toggle: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center', marginRight: -7 },
  toggleCircle: { width: 30, height: 30, borderRadius: 15, justifyContent: 'center', alignItems: 'center', backgroundColor: '#E3F6F1' },
  map: { flex: 1, overflow: 'hidden', backgroundColor: '#EEF2EF' },
  zoom: { position: 'absolute', right: 10, top: 10, borderRadius: 13, backgroundColor: colors.white, alignItems: 'center', boxShadow: '0 2px 8px rgba(8,36,65,.14)' },
  control: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  separator: { width: 24, height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
  recenter: { position: 'absolute', top: 108, right: 10, backgroundColor: colors.white, borderRadius: 22, boxShadow: '0 2px 8px rgba(8,36,65,.14)' },
  error: { position: 'absolute', bottom: 26, left: 10, right: 62, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, backgroundColor: colors.white, borderRadius: 14, gap: 8 },
  errorText: { flex: 1, paddingVertical: 6, color: colors.muted, fontSize: 11, lineHeight: 16 },
  retry: { minHeight: 44, justifyContent: 'center' },
  list: { paddingHorizontal: 20, paddingBottom: 10 },
  groupTitle: { marginVertical: 14, color: colors.muted, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 68, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, paddingVertical: 14 },
  rowTitle: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: colors.navy },
  rowLocation: { fontSize: 12, lineHeight: 18, color: colors.muted, marginTop: 2 },
  pressed: { opacity: .65 },
  detail: { paddingVertical: 24, paddingHorizontal: 20 },
  kind: { fontSize: 12, fontWeight: '600', color: colors.tealDark, marginBottom: 6 },
  title: { fontSize: 20, fontWeight: '700', lineHeight: 26, color: colors.navy },
  address: { marginTop: 10, fontSize: 14, lineHeight: 21, color: colors.navy },
  meta: { fontSize: 12, lineHeight: 19, color: colors.muted },
  action: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 24, minHeight: 44, backgroundColor: colors.mint, borderRadius: 24, marginVertical: 24 },
  actionText: { fontSize: 13, fontWeight: '600', color: colors.tealDark },
  empty: { padding: 26, alignItems: 'center' },
  emptyTitle: { color: colors.navy, fontSize: 16, fontWeight: '600' },
  note: { fontSize: 12, lineHeight: 18, marginTop: 12, color: colors.muted },
});
