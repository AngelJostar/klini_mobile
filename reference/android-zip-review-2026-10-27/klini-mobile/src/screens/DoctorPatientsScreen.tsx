import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DirectoryPopup from '../components/DirectoryPopup';
import DirectoryMapCanvas from '../components/DirectoryMapCanvas';
import type { DirectoryMapMarker, DirectoryMapViewport } from '../components/DirectoryMapCanvas.types';
import DoctorDemoDetails from '../components/DoctorDemoDetails';
import BookingFooterButton from '../components/BookingFooterButton';
import { colors, Icon } from '../components/ui';
import { createDoctorDemoModules, type DoctorDemoItem } from '../domain/doctorDemo';

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es-MX');
const initialViewport: DirectoryMapViewport = { latitude: 19.402, longitude: -99.164, zoom: 13 };
// Fictitious demonstration points. They do not represent patients' addresses.
const demoPoints = [
  { latitude: 19.394, longitude: -99.167 }, { latitude: 19.417, longitude: -99.163 },
  { latitude: 19.408, longitude: -99.174 }, { latitude: 19.388, longitude: -99.158 },
  { latitude: 19.425, longitude: -99.168 }, { latitude: 19.403, longitude: -99.150 },
] as const;

/** Local sample patients, isolated from clinical records and directory physician favorites. */
export default function DoctorPatientsScreen({ onClose }: { onClose: () => void }) {
  const data = useMemo(() => createDoctorDemoModules()['professional-patients'], []);
  const [query, setQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => data.items[0] ? [data.items[0].id] : []);
  const [category, setCategory] = useState('Todos');
  const [filterOpen, setFilterOpen] = useState(false);
  const [view, setView] = useState<'list' | 'map'>('list');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewport, setViewport] = useState<DirectoryMapViewport>(initialViewport);
  const [mapError, setMapError] = useState('');
  const [mapAttempt, setMapAttempt] = useState(0);
  const selected = data.items.find(item => item.id === selectedId);
  const search = normalize(query.trim());
  const results = data.items.filter(item => (!onlyFavorites || favorites.includes(item.id))
    && (category === 'Todos' || item.category === category)
    && (!search || normalize([item.title, item.subtitle, item.meta, item.status ?? ''].join(' ')).includes(search)));
  const closeFilters = useCallback(() => setFilterOpen(false), []);
  const applyFilters = useCallback((value: string) => { setCategory(value); setFilterOpen(false); }, []);
  const back = useCallback(() => {
    Keyboard.dismiss();
    if (selectedId) setSelectedId(null);
    else onClose();
  }, [onClose, selectedId]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || filterOpen) return;
      event.preventDefault(); back();
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [back, filterOpen]);
  const toggleFavorite = (id: string) => setFavorites(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]);
  const openPatient = (id: string) => { Keyboard.dismiss(); setSelectedId(id); };
  const reset = () => { setQuery(''); setCategory('Todos'); setOnlyFavorites(false); };
  const markers: DirectoryMapMarker[] = results.map(item => ({
    id: item.id, name: item.title, initials: item.initials ?? '', avatarColor: '#DDF3EF',
    ...demoPoints[data.items.findIndex(value => value.id === item.id)], favorite: favorites.includes(item.id),
  }));
  return <View testID="doctor-module-professional-patients" style={s.root}>
    <View style={s.root} pointerEvents={filterOpen ? 'none' : 'auto'} accessibilityElementsHidden={filterOpen} importantForAccessibility={filterOpen ? 'no-hide-descendants' : 'auto'} aria-hidden={filterOpen}>
      <DirectoryPopup title={selected ? 'Ficha del paciente' : 'Tus pacientes'} eyebrow="DIRECTORIO DE PACIENTES"
        closeLabel="Cerrar pacientes" step={selected ? undefined : 2} onClose={onClose} onBack={back}
        scrollKey={selected?.id ?? 'doctor-patients-list'} fillContent={!selected && view === 'map' && results.length > 0}
        fixedHeader={!selected ? <>
          <Text testID="doctor-patients-count" accessibilityLiveRegion="polite" style={s.subtitle}>{results.length} {results.length === 1 ? 'paciente disponible' : 'pacientes disponibles'}</Text>
          <View style={s.tabs}>{[false, true].map(favoriteTab => <Pressable key={String(favoriteTab)}
            testID={favoriteTab ? 'doctor-patients-tab-favorites' : 'doctor-patients-tab-all'} accessibilityRole="tab"
            accessibilityState={{ selected: onlyFavorites === favoriteTab }} aria-selected={onlyFavorites === favoriteTab}
            hitSlop={{ top: 7, bottom: 7 }} onPress={() => setOnlyFavorites(favoriteTab)} style={[s.tab, onlyFavorites === favoriteTab && s.tabActive]}>
            {favoriteTab && <Icon name="heartFilled" size={12} color={colors.tealDark} />}
            <Text style={[s.tabText, onlyFavorites === favoriteTab && s.tabSelected]}>{favoriteTab ? `Favoritos (${favorites.length})` : 'Todos'}</Text>
          </Pressable>)}</View>
          <View testID="doctor-patients-toolbar" style={s.toolbar}>
            <View style={s.search}><Icon name="search" size={15} color={colors.muted} /><TextInput testID="doctor-patients-search"
              accessibilityLabel="Buscar paciente" placeholder="Buscar paciente" placeholderTextColor="#819BB6" value={query} onChangeText={setQuery}
              autoCorrect={false} autoCapitalize="none" style={s.input} /></View>
            <Pressable testID="doctor-patients-filters" accessibilityRole="button" accessibilityLabel={category === 'Todos' ? 'Filtros de pacientes' : 'Filtros de pacientes activos'} accessibilityState={{ expanded: filterOpen }}
              onPress={() => { Keyboard.dismiss(); setFilterOpen(true); }} style={s.filterTarget}><View style={[s.filterPill, category !== 'Todos' && s.activeFilter]}><Icon name="filter" size={13} color={colors.tealDark} /><Text style={s.filterText}>Filtros</Text></View></Pressable>
            <Pressable testID="doctor-patients-view-toggle" accessibilityRole="button" accessibilityLabel={view === 'list' ? 'Mostrar mapa de pacientes' : 'Mostrar lista de pacientes'} aria-pressed={view === 'map'}
              onPress={() => { Keyboard.dismiss(); setView(value => value === 'list' ? 'map' : 'list'); }} style={({ pressed }) => [s.viewToggle, pressed && s.pressed]}>
              <View style={s.viewCircle}><Icon name={view === 'list' ? 'map-outline' : 'list-outline'} size={18} color={colors.tealDark} /></View>
            </Pressable>
          </View>
        </> : undefined}
      >
        {selected ? <View testID="doctor-patients-detail"><DoctorDemoDetails item={selected} /></View>
          : view === 'map' && results.length > 0 ? <View testID="doctor-patients-map" accessibilityLabel="Mapa de pacientes de ejemplo" style={s.map}>
            <DirectoryMapCanvas key={mapAttempt} accessibilityLabel="Mapa de pacientes de ejemplo" markers={markers} viewport={viewport} onViewportChange={setViewport} onMarkerPress={openPatient}
              onReady={() => setMapError('')} onError={setMapError} onEscape={() => setView('list')} />
            <View pointerEvents="none" style={s.city}><Icon name="location-outline" size={12} color={colors.tealDark} /><Text style={s.cityText}>Ciudad de México</Text></View>
            <View style={s.zoom}><Pressable accessibilityRole="button" accessibilityLabel="Acercar mapa" onPress={() => setViewport(current => ({ ...current, zoom: Math.min(18, current.zoom + 1) }))} style={s.zoomButton}><Text style={s.zoomText}>+</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Alejar mapa" onPress={() => setViewport(current => ({ ...current, zoom: Math.max(5, current.zoom - 1) }))} style={s.zoomButton}><Text style={s.zoomText}>−</Text></Pressable></View>
            <Pressable testID="doctor-patients-recenter" accessibilityRole="button" accessibilityLabel="Centrar ubicaciones de ejemplo" onPress={() => setViewport(initialViewport)} style={s.recenter}><Icon name="locate-outline" size={20} /></Pressable>
            <Text pointerEvents="none" style={s.demoLocations}>Ubicaciones de ejemplo</Text>
            {!!mapError && <View style={s.mapError}><Text accessibilityRole="alert" style={s.emptyText}>{mapError}</Text><Pressable accessibilityRole="button" onPress={() => { setMapError(''); setMapAttempt(value => value + 1); }} style={s.emptyAction}><Text style={s.actionText}>Reintentar mapa</Text></Pressable></View>}
          </View> : <View testID="doctor-patients-list">
            {results.map(item => <PatientRow key={item.id} item={item} favorite={favorites.includes(item.id)} onOpen={() => openPatient(item.id)} onFavorite={() => toggleFavorite(item.id)} />)}
            {!results.length && <View testID="doctor-patients-empty" style={s.empty}><Text style={s.emptyTitle}>No encontramos coincidencias</Text><Text style={s.emptyText}>Prueba otro nombre, expediente o filtro.</Text><Pressable testID="doctor-patients-reset" accessibilityRole="button" onPress={reset} style={s.emptyAction}><Text style={s.actionText}>Restablecer búsqueda</Text></Pressable></View>}
          </View>}
      </DirectoryPopup>
    </View>
    {filterOpen && <PatientFilters value={category} categories={data.categories} onClose={closeFilters} onApply={applyFilters} />}
  </View>;
}

function PatientRow({ item, favorite, onOpen, onFavorite }: { item: DoctorDemoItem; favorite: boolean; onOpen: () => void; onFavorite: () => void }) {
  return <View style={s.row}>
    <Pressable testID={`doctor-patients-row-${item.id}`} accessibilityRole="button" accessibilityLabel={`Ver ficha de ${item.title}`} onPress={onOpen} style={({ pressed }) => [s.patient, pressed && s.pressed]}>
      <View accessibilityElementsHidden style={s.avatar}><Text style={s.initials}>{item.initials}</Text></View>
      <View style={s.flex}><Text numberOfLines={1} style={s.name}>{item.title}</Text><Text numberOfLines={1} style={s.meta}>{item.subtitle}</Text><Text numberOfLines={1} style={s.location}>{item.meta}</Text><Text numberOfLines={1} style={s.status}>{item.status}</Text></View>
    </Pressable>
    <Pressable testID={`doctor-patients-favorite-${item.id}`} accessibilityRole="button" accessibilityState={{ selected: favorite }} aria-pressed={favorite}
      accessibilityLabel={`${favorite ? 'Quitar de favoritos a' : 'Agregar a favoritos a'} ${item.title}`} onPress={onFavorite} style={s.favorite}>
      <Icon name={favorite ? 'heartFilled' : 'heart'} size={18} color={favorite ? colors.tealDark : '#819BB6'} />
    </Pressable>
  </View>;
}

function PatientFilters({ value, categories, onClose, onApply }: { value: string; categories: readonly string[]; onClose: () => void; onApply: (value: string) => void }) {
  const [draft, setDraft] = useState(value);
  const insets = useSafeAreaInsets();
  const card = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    if (Platform.OS !== 'web') return () => listener.remove();
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const element = card.current as unknown as HTMLElement | null;
    const frame = requestAnimationFrame(() => element?.querySelector<HTMLElement>('[data-testid="doctor-patients-filter-close"]')?.focus());
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); onClose(); }
      else if (event.key === 'Tab' && element) {
        const controls = Array.from(element.querySelectorAll<HTMLElement>('button, [tabindex="0"]')).filter(node => node.getClientRects().length);
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    window.addEventListener('keydown', key, true);
    return () => { listener.remove(); cancelAnimationFrame(frame); window.removeEventListener('keydown', key, true); if (previous?.isConnected) previous.focus(); };
  }, [onClose]);
  return <View style={[s.filterOverlay, { paddingTop: Math.max(24, insets.top + 16), paddingBottom: Math.max(24, insets.bottom + 16) }]}>
    <Pressable testID="doctor-patients-filter-backdrop" accessibilityRole="button" accessibilityLabel="Cerrar filtros sin aplicar" onPress={onClose} style={StyleSheet.absoluteFill} />
    <View ref={card} testID="doctor-patients-filter-popup" role="dialog" aria-modal accessibilityViewIsModal accessibilityLabel="Filtros de pacientes" style={s.filterCard}>
      <View style={s.filterHeader}><Text accessibilityRole="header" style={s.filterTitle}>Filtros</Text><Pressable testID="doctor-patients-filter-close" accessibilityRole="button" accessibilityLabel="Cerrar filtros sin aplicar" onPress={onClose} style={s.close}><Icon name="close" size={21} /></Pressable></View>
      <ScrollView style={s.filterScroll} contentContainerStyle={s.filterOptions} keyboardShouldPersistTaps="handled">
        <Text style={s.optionHeading}>Atención del paciente</Text>
        {['Todos', ...categories].map(label => <Pressable key={label} testID={`doctor-patients-filter-${label}`} accessibilityRole="radio" accessibilityState={{ checked: draft === label }} aria-checked={draft === label}
          onPress={() => setDraft(label)} style={s.option}><Text style={s.optionText}>{label}</Text><Icon name={draft === label ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={draft === label ? colors.tealDark : '#A1B2BF'} /></Pressable>)}
      </ScrollView>
      <BookingFooterButton testID="doctor-patients-filter-apply" title="Aplicar" onPress={() => onApply(draft)} />
    </View>
  </View>;
}

const s = StyleSheet.create({
  root: { flex: 1 }, flex: { flex: 1, minWidth: 0 }, pressed: { opacity: .65 },
  subtitle: { color: '#819BB6', fontSize: 12, lineHeight: 16 },
  tabs: { flexDirection: 'row', alignSelf: 'center', width: 234, maxWidth: '100%', backgroundColor: '#EDF1F7', borderRadius: 18, padding: 3, marginTop: 8, marginBottom: 4 },
  tab: { flex: 1, minHeight: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 15 },
  tabActive: { backgroundColor: 'white' }, tabText: { fontSize: 11, color: colors.muted }, tabSelected: { color: colors.tealDark, fontWeight: '600' },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44 },
  search: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 30, borderRadius: 18, backgroundColor: '#EFEEF4' },
  input: { flex: 1, minWidth: 0, height: 30, paddingVertical: 0, fontSize: 11, color: colors.navy },
  filterTarget: { minHeight: 44, justifyContent: 'center' }, filterPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, minHeight: 30, borderRadius: 20, backgroundColor: '#EFFAFA' },
  activeFilter: { backgroundColor: '#DDF3EF' }, filterText: { color: colors.tealDark, fontSize: 11 },
  viewToggle: { width: 44, height: 44, marginRight: -7, alignItems: 'center', justifyContent: 'center' }, viewCircle: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#E3F6F1', alignItems: 'center', justifyContent: 'center' },
  row: { borderBottomWidth: 1, borderBottomColor: '#E2EBF0', position: 'relative' },
  patient: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, minHeight: 76, paddingRight: 33 },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#DDF3EF', alignItems: 'center', justifyContent: 'center' },
  initials: { color: colors.tealDark, fontSize: 13, fontWeight: '600' }, name: { fontSize: 13, lineHeight: 16, fontWeight: '700', color: colors.navy },
  meta: { fontSize: 11, lineHeight: 13, color: '#819BB6' }, location: { fontSize: 10, lineHeight: 13, color: '#819BB6' }, status: { fontSize: 10.5, lineHeight: 13, color: colors.tealDark },
  favorite: { position: 'absolute', right: -8, top: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  empty: { paddingVertical: 35, alignItems: 'center', gap: 12 }, emptyTitle: { color: colors.navy, fontSize: 16, fontWeight: '600', textAlign: 'center' }, emptyText: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  emptyAction: { minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 18, borderRadius: 22, backgroundColor: '#DDF3EF' }, actionText: { color: colors.tealDark, fontSize: 12, fontWeight: '500' },
  map: { flex: 1, minHeight: 0, overflow: 'hidden', backgroundColor: '#EEF1EB' },
  city: { position: 'absolute', left: 11, top: 12, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'white', borderRadius: 16, paddingHorizontal: 10, paddingVertical: 7 }, cityText: { color: colors.navy, fontSize: 10, fontWeight: '600' },
  zoom: { position: 'absolute', right: 11, top: 11, backgroundColor: 'white', borderRadius: 13, overflow: 'hidden' }, zoomButton: { width: 37, height: 37, alignItems: 'center', justifyContent: 'center' }, zoomText: { color: colors.navy, fontSize: 23 },
  recenter: { position: 'absolute', right: 11, bottom: 39, width: 40, height: 40, backgroundColor: 'white', borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  demoLocations: { position: 'absolute', bottom: 27, left: 12, color: colors.navy, backgroundColor: 'rgba(255,255,255,.9)', paddingHorizontal: 7, paddingVertical: 4, borderRadius: 10, fontSize: 9 },
  mapError: { position: 'absolute', top: 62, left: 18, right: 58, backgroundColor: 'white', borderRadius: 16, padding: 12, gap: 8 },
  filterOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,36,65,.3)' },
  filterCard: { width: '100%', maxWidth: 300, maxHeight: '85%', borderRadius: 22, backgroundColor: 'white', padding: 18, gap: 12 },
  filterHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, filterTitle: { color: colors.navy, fontSize: 20, fontWeight: '600' }, close: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#EDF2F6', alignItems: 'center', justifyContent: 'center' },
  filterScroll: { flexShrink: 1, minHeight: 0 }, filterOptions: { gap: 4 }, optionHeading: { color: colors.muted, fontSize: 12, marginBottom: 8 }, option: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 10 }, optionText: { flex: 1, color: colors.navy, fontSize: 13 },
});
