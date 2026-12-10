import React, { useEffect, useMemo, useState } from 'react';
import { BackHandler, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DirectoryMapCanvas from './DirectoryMapCanvas';
import type { DirectoryMapMarker, DirectoryMapViewport } from './DirectoryMapCanvas.types';
import DoctorPortrait from './DoctorPortrait';
import { colors, Icon } from './ui';
import { DIRECTORY_MAP_CITIES, directoryMapInitialViewport, getDirectoryDoctorLocation } from '../domain/directoryMap';
import { money } from '../domain/dates';
import type { Doctor } from '../domain/types';
import { loadDoctorMapPhotos } from '../services/doctorMapPhotos';

export default function DirectoryDoctorMap({ doctors, favorites, viewport, onViewportChange, selectedId, onSelectId, onOpenDoctor, onToggleFavorite }: {
  doctors: Doctor[];
  favorites: string[];
  viewport: DirectoryMapViewport;
  onViewportChange: (viewport: DirectoryMapViewport) => void;
  selectedId: string | null;
  onSelectId: (id: string | null) => void;
  onOpenDoctor: (doctor: Doctor) => void;
  onToggleFavorite: (id: string) => void;
}) {
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [mapError, setMapError] = useState('');
  const [retry, setRetry] = useState(0);
  const [cityMenuOpen, setCityMenuOpen] = useState(false);
  useEffect(() => {
    if (!cityMenuOpen) return;
    const dismiss = () => { setCityMenuOpen(false); return true; };
    const back = Platform.OS === 'android' ? BackHandler.addEventListener('hardwareBackPress', dismiss) : undefined;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault(); event.stopImmediatePropagation(); dismiss();
    };
    if (Platform.OS === 'web') window.addEventListener('keydown', escape, true);
    return () => { back?.remove(); if (Platform.OS === 'web') window.removeEventListener('keydown', escape, true); };
  }, [cityMenuOpen]);
  const doctorKey = doctors.map(item => item.id).join('|');
  useEffect(() => {
    let active = true;
    void loadDoctorMapPhotos(doctors).then(result => { if (active) setPhotos(result); }).catch(() => undefined);
    return () => { active = false; };
  }, [doctors, doctorKey, retry]);
  const markers = useMemo(() => doctors.flatMap((doctor): DirectoryMapMarker[] => {
    const location = getDirectoryDoctorLocation(doctor);
    return location ? [{ id: doctor.id, name: doctor.name, initials: doctor.initials, avatarColor: doctor.avatarColor,
      latitude: location.latitude, longitude: location.longitude, photoUri: photos[doctor.id], selected: selectedId === doctor.id, favorite: favorites.includes(doctor.id) }] : [];
  }), [doctors, favorites, photos, selectedId]);
  const cities = DIRECTORY_MAP_CITIES.filter(city => doctors.some(doctor => getDirectoryDoctorLocation(doctor)?.cityId === city.id));
  const nearest = [...cities].sort((a, b) => Math.hypot(a.latitude - viewport.latitude, a.longitude - viewport.longitude) - Math.hypot(b.latitude - viewport.latitude, b.longitude - viewport.longitude))[0];
  const selected = doctors.find(item => item.id === selectedId && !!getDirectoryDoctorLocation(item));
  const favorite = !!selected && favorites.includes(selected.id);
  const zoom = (delta: number) => {
    setCityMenuOpen(false);
    onViewportChange({ ...viewport, zoom: Math.max(5, Math.min(18, viewport.zoom + delta)) });
  };
  const recenter = () => {
    setCityMenuOpen(false);
    const target = cities.find(city => city.id === nearest?.id);
    onViewportChange(target ? { latitude: target.latitude, longitude: target.longitude, zoom: target.zoom } : directoryMapInitialViewport(doctors));
  };
  return <View testID="directory-map" style={s.root}>
    {!!markers.length && <DirectoryMapCanvas key={retry} markers={markers} viewport={viewport} onMarkerPress={id => { setCityMenuOpen(false); if (doctors.some(doctor => doctor.id === id)) onSelectId(id); }} onViewportChange={onViewportChange} onReady={() => setMapError('')} onError={setMapError} />}
    {!markers.length && <View style={s.empty}><Icon name="map-outline" size={32} color={colors.tealDark} /><Text style={s.emptyText}>No hay ubicaciones de ejemplo para estos médicos.</Text></View>}
    {!!markers.length && <>
      {cityMenuOpen && <Pressable testID="directory-map-city-dismiss" accessibilityRole="button" accessibilityLabel="Cerrar selector de ciudad" onPress={() => setCityMenuOpen(false)} style={[StyleSheet.absoluteFill, s.cityDismiss]} />}
      <View pointerEvents="box-none" style={[s.cities, cityMenuOpen && s.citiesOpen]}>
        <Pressable testID="directory-map-city-toggle" accessibilityRole="button" accessibilityLabel={`${nearest?.label ?? 'Ciudad'}, cambiar ciudad`} accessibilityState={{ expanded: cityMenuOpen }} aria-expanded={cityMenuOpen} disabled={cities.length < 2} onPress={() => setCityMenuOpen(value => !value)} style={({ pressed }) => [s.cityTouch, pressed && s.pressed]}>
          <View style={s.city}><Icon name="location-outline" size={10} color={colors.tealDark} /><Text numberOfLines={1} style={s.cityText}>{nearest?.label ?? 'Ciudad'}</Text>{cities.length > 1 && <Icon name="chevronDown" size={10} color={colors.muted} />}</View>
        </Pressable>
        {cityMenuOpen && <View testID="directory-map-city-menu" onAccessibilityEscape={() => setCityMenuOpen(false)} style={s.cityMenu}>
          {cities.map(city => <Pressable key={city.id} testID={`directory-map-city-${city.id}`} accessibilityRole="button" accessibilityLabel={`Ver médicos en ${city.label}`} accessibilityState={{ selected: nearest?.id === city.id }} aria-pressed={nearest?.id === city.id} onPress={() => { setCityMenuOpen(false); onSelectId(null); onViewportChange({ latitude: city.latitude, longitude: city.longitude, zoom: city.zoom }); }} style={({ pressed }) => [s.cityOption, pressed && s.pressed]}>
            <Text style={s.cityOptionText}>{city.label}</Text>{nearest?.id === city.id && <Icon name="checkmark" size={14} color={colors.tealDark} />}
          </Pressable>)}
        </View>}
      </View>
      <View style={s.zoom}>
        <View pointerEvents="none" style={s.zoomSurface} />
        <Pressable testID="directory-map-zoom-in" accessibilityRole="button" accessibilityLabel="Acercar mapa" disabled={viewport.zoom >= 18} hitSlop={6} onPress={() => zoom(1)} style={[s.control, viewport.zoom >= 18 && s.dim]}><Icon name="add" size={18} /></Pressable>
        <View style={s.zoomLine} />
        <Pressable testID="directory-map-zoom-out" accessibilityRole="button" accessibilityLabel="Alejar mapa" disabled={viewport.zoom <= 5} hitSlop={6} onPress={() => zoom(-1)} style={[s.control, viewport.zoom <= 5 && s.dim]}><Icon name="remove" size={18} /></Pressable>
      </View>
      {!selected && <Pressable testID="directory-map-recenter" accessibilityRole="button" accessibilityLabel="Centrar médicos de esta ciudad" hitSlop={6} onPress={recenter} style={({ pressed }) => [s.recenter, pressed && s.pressed]}><Icon name="locate-outline" size={18} color={colors.navy} /></Pressable>}
    </>}
    {!!mapError && <View style={s.errorBanner}><Text testID="directory-map-error" accessibilityRole="alert" style={s.errorText}>{mapError}</Text><Pressable testID="directory-map-retry" accessibilityRole="button" onPress={() => { setMapError(''); setRetry(value => value + 1); }} style={s.retry}><Text style={s.link}>Reintentar</Text></Pressable></View>}
    {!!selected && <View testID="directory-map-preview" style={s.preview}>
      <View style={s.previewTop}>
        <DoctorPortrait doctor={selected} size={44} />
        <View style={s.flex}><Text style={s.name}>{selected.name}</Text><Text style={s.specialty}>{selected.specialty}</Text></View>
        <Pressable testID="directory-map-favorite" accessibilityRole="button" accessibilityLabel={`${favorite ? 'Quitar de' : 'Agregar a'} favoritos a ${selected.name}`} accessibilityState={{ selected: favorite }} aria-pressed={favorite} onPress={() => onToggleFavorite(selected.id)} style={s.previewControl}><Icon name={favorite ? 'heartFilled' : 'heart'} size={21} color={favorite ? colors.tealDark : colors.muted} /></Pressable>
        <Pressable testID="directory-map-preview-close" accessibilityRole="button" accessibilityLabel="Cerrar ficha del médico" onPress={() => onSelectId(null)} style={s.previewControl}><Icon name="close" size={20} /></Pressable>
      </View>
      <Text style={s.address}>{selected.address.replace('Consultorio de ejemplo · ', '')}</Text>
      <View style={s.previewBottom}><Text style={s.price}>{money(selected.price)}</Text><Pressable testID="directory-map-profile" accessibilityRole="button" accessibilityLabel={`Ver perfil y horarios de ${selected.name}`} onPress={() => onOpenDoctor(selected)} style={({ pressed }) => [s.profile, pressed && s.pressed]}><Text style={s.profileText}>Ver perfil</Text><Icon name="chevronRight" size={14} color={colors.tealDark} /></Pressable></View>
    </View>}
    {!selected && <Text pointerEvents="none" style={s.demoNote}>Ubicaciones de ejemplo</Text>}
  </View>;
}

const s = StyleSheet.create({
  root: { flex: 1, minHeight: 180, overflow: 'hidden', backgroundColor: '#EEF2EF', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#DFE9EC' },
  cityDismiss: { zIndex: 1 }, cities: { position: 'absolute', top: 0, left: 8, alignItems: 'flex-start', zIndex: 3 }, cityTouch: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-start' }, city: { height: 24, paddingHorizontal: 7, borderRadius: 12, backgroundColor: 'white', flexDirection: 'row', alignItems: 'center', gap: 3, boxShadow: '0 1px 5px rgba(8,36,65,.12)' }, cityText: { color: colors.navy, fontSize: 9, fontWeight: '600' },
  citiesOpen: { width: 156, height: 129 },
  cityMenu: { position: 'absolute', top: 41, left: 0, minWidth: 156, paddingHorizontal: 10, borderRadius: 12, backgroundColor: 'white', boxShadow: '0 3px 12px rgba(8,36,65,.15)' }, cityOption: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }, cityOptionText: { color: colors.navy, fontSize: 11 },
  zoom: { position: 'absolute', right: 3, top: 3, width: 44, paddingVertical: 6, alignItems: 'center', zIndex: 2 }, zoomSurface: { position: 'absolute', left: 6, right: 6, top: 6, bottom: 6, backgroundColor: 'white', borderRadius: 9, boxShadow: '0 1px 6px rgba(8,36,65,.13)' }, control: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }, zoomLine: { width: 20, height: StyleSheet.hairlineWidth, backgroundColor: '#E2E9ED' },
  recenter: { position: 'absolute', bottom: 29, right: 9, width: 32, height: 32, borderRadius: 16, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center', boxShadow: '0 1px 6px rgba(8,36,65,.13)', zIndex: 2 },
  preview: { position: 'absolute', left: 10, right: 10, bottom: 25, backgroundColor: 'white', borderRadius: 18, padding: 12, boxShadow: '0 4px 18px rgba(8,36,65,.18)', zIndex: 2 }, previewTop: { flexDirection: 'row', alignItems: 'center', gap: 8 }, flex: { flex: 1, minWidth: 0 }, name: { color: colors.navy, fontSize: 13, lineHeight: 18, fontWeight: '700' }, specialty: { color: colors.muted, fontSize: 11, lineHeight: 16 }, previewControl: { width: 32, minHeight: 44, alignItems: 'center', justifyContent: 'center' }, address: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 8 }, previewBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 5 }, price: { color: colors.navy, fontSize: 13, fontWeight: '600' }, profile: { minHeight: 38, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, backgroundColor: '#E9F8F5' }, profileText: { color: colors.tealDark, fontSize: 12, fontWeight: '600' },
  demoNote: { position: 'absolute', bottom: 6, left: 10, color: '#536A75', fontSize: 9, backgroundColor: 'rgba(255,255,255,.9)', borderRadius: 5, paddingHorizontal: 5, paddingVertical: 2 }, empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 }, emptyText: { color: colors.muted, fontSize: 13, textAlign: 'center' }, errorBanner: { position: 'absolute', left: 10, right: 10, top: 99, backgroundColor: 'rgba(255,255,255,.96)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 8 }, errorText: { flex: 1, color: colors.muted, fontSize: 11, lineHeight: 16 }, retry: { minHeight: 36, justifyContent: 'center' }, link: { color: colors.tealDark, fontSize: 11, fontWeight: '600' }, pressed: { opacity: .65 }, dim: { opacity: .4 },
});
