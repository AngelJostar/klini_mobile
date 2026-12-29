import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { money } from '../domain/dates';
import { callUrl, directionsUrl, mapCalloutLayout, type MapPoint, type MapSize } from '../domain/mapCallout';
import type { DirectoryMapViewport } from './DirectoryMapCanvas.types';
import { colors, Icon } from './ui';

export function useMapSize() {
  const [size, setSize] = useState({ width: 360, height: 400 });
  const onLayout = ({ nativeEvent: { layout: { width, height } } }: LayoutChangeEvent) => {
    if (width && height && (width !== size.width || height !== size.height)) setSize({ width, height });
  };
  return { size, onLayout };
}

export function useMapCallout(viewport: DirectoryMapViewport, size: MapSize, point?: MapPoint) {
  const [height, setHeight] = useState(164);
  return { ...mapCalloutLayout(viewport, size, point, height), setHeight };
}

type Props = {
  prefix: 'directory-map' | 'public-hospital' | 'insurance-network';
  layout: ReturnType<typeof useMapCallout>;
  name: string;
  contact: { address: string; phone?: string };
  destination: MapPoint | string;
  doctor?: { specialty: string; price: number; favorite: boolean; onFavorite: () => void };
  onClose: () => void;
  onProfile?: () => void;
  onShowMap?: () => void;
};

export default function MapContactPopup({ prefix, layout, name, contact, destination, doctor, onClose, onProfile, onShowMap }: Props) {
  const { top, left, width, maxHeight, tip, setHeight } = layout;
  const [error, setError] = useState('');
  const tel = callUrl(contact.phone);
  const open = async (url: string, message: string) => {
    setError('');
    try { await Linking.openURL(url); }
    catch { setError(message); }
  };
  const isPublic = prefix === 'public-hospital';
  const popupId = prefix + (isPublic ? '-popup' : '-preview');
  const closeLabel = doctor ? 'Cerrar ficha del médico' : 'Cerrar ficha del hospital';
  const more = onProfile && <Pressable accessibilityRole="button" testID={prefix + '-profile'}
    accessibilityLabel={doctor ? 'Ver perfil de ' + name : 'Ver servicios de ' + name}
    onPress={onProfile} style={({ pressed }) => [s.link, pressed && s.pressed]}>
    <Text style={s.linkText}>{doctor ? 'Ver perfil' : 'Ver servicios'}</Text>
    <Icon name="chevronRight" size={12} color={colors.tealDark} />
  </Pressable>;

  return <View style={s.overlay} accessibilityViewIsModal onAccessibilityEscape={onClose}>
    <Pressable testID={prefix + '-dismiss'} style={[StyleSheet.absoluteFill, tip === null && s.shade]}
      onPress={onClose} accessible={false} />
    <View testID={popupId} style={[s.card, { top, left, width }]}
      onLayout={event => setHeight(event.nativeEvent.layout.height)}>
      {tip !== null && <View pointerEvents="none" style={[s.tip, { left: tip - 7 }]} />}
      <ScrollView style={[s.scroll, { maxHeight }]} contentContainerStyle={s.inner} keyboardShouldPersistTaps="handled"
        bounces={false} showsVerticalScrollIndicator>
        <View style={s.header}>
          <View style={s.heading}>
            <Text accessibilityRole="header" style={s.name}>{name}</Text>
            {doctor && <Text style={s.specialty}>{doctor.specialty}</Text>}
          </View>
          {doctor && <Pressable testID={prefix + '-favorite'} accessibilityRole="button" style={s.iconControl}
            accessibilityLabel={(doctor.favorite ? 'Quitar de favoritos a ' : 'Agregar a favoritos a ') + name}
            accessibilityState={{ selected: doctor.favorite }} aria-pressed={doctor.favorite} onPress={doctor.onFavorite}>
            <Icon name={doctor.favorite ? 'heartFilled' : 'heart'} size={18} color={colors.tealDark} />
          </Pressable>}
          <Pressable testID={isPublic ? prefix + '-close' : popupId + '-close'} accessibilityRole="button"
            accessibilityLabel={closeLabel} onPress={onClose} style={s.iconControl}>
            <Icon name="close" size={17} />
          </Pressable>
        </View>
        <View style={s.line}>
          <Icon name="location" color={colors.tealDark} size={15} />
          <Text selectable style={s.info}>{contact.address}</Text>
        </View>
        {(!!tel || (!doctor && more)) && <View style={[s.line, s.phoneLine]}>
          {!!tel && <><Icon name="phone" color={colors.tealDark} size={14} />
            <Text selectable style={s.info}>{contact.phone}{doctor && <Text style={s.example}> · Ejemplo</Text>}</Text></>}
          {!doctor && more}
        </View>}
        {doctor && <View style={s.priceRow}>
          <Text style={s.priceLabel}>Consulta <Text style={s.price}>{money(doctor.price)}</Text></Text>
          {more}
        </View>}
        {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
        <View style={s.actions}>
          {!!tel && <Pressable testID={prefix + '-call'} accessibilityRole="button" accessibilityLabel={'Llamar a ' + name}
            onPress={() => open(tel, 'No se pudo abrir el teléfono.')} style={({ pressed }) => [s.action, pressed && s.pressed]}>
            <View style={s.pill}><Icon name="call-sharp" size={13} color={colors.tealDark} />
              <Text style={s.label}>Llamar</Text></View>
          </Pressable>}
          <Pressable testID={prefix + '-directions'} accessibilityRole="button" accessibilityLabel={'Cómo llegar a ' + name}
            onPress={() => open(directionsUrl(destination), 'No se pudo abrir el mapa.')} style={({ pressed }) => [s.action, s.primary, pressed && s.pressed]}>
            <View style={[s.pill, s.solid]}><Icon name="navigate" size={13} color={colors.white} />
              <Text style={[s.label, s.white]}>Cómo llegar</Text></View>
          </Pressable>
        </View>
        {onShowMap && <Pressable testID="public-network-show-map" accessibilityRole="button" onPress={onShowMap} style={s.show}>
          <Icon name="map-outline" color={colors.tealDark} size={15} /><Text style={s.label}>Ver en mapa</Text>
        </Pressable>}
      </ScrollView>
    </View>
  </View>;
}

const s = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 10 },
  shade: { backgroundColor: 'rgba(8,36,65,.17)' },
  card: { position: 'absolute', borderRadius: 15, backgroundColor: colors.white, boxShadow: '0 3px 15px rgba(8,36,65,.24)' },
  tip: { position: 'absolute', height: 14, width: 14, bottom: -7, transform: [{ rotate: '45deg' }], backgroundColor: colors.white },
  scroll: { borderRadius: 15, flexGrow: 0 },
  inner: { paddingHorizontal: 14, paddingTop: 5, paddingBottom: 3 },
  header: { flexDirection: 'row', alignItems: 'flex-start', marginRight: -9, marginTop: -2, marginBottom: 3 },
  heading: { flex: 1, paddingTop: 8, paddingBottom: 3 },
  name: { color: colors.navy, fontSize: 14, lineHeight: 18, fontWeight: '700' },
  specialty: { color: '#566C82', fontSize: 11.5, lineHeight: 16 },
  iconControl: { width: 34, height: 34, justifyContent: 'center', alignItems: 'center' },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  info: { flex: 1, color: colors.navy, fontSize: 11, lineHeight: 14.5 },
  phoneLine: { alignItems: 'center', marginTop: 4, minHeight: 16 },
  example: { color: '#566C82' },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  priceLabel: { color: colors.navy, fontSize: 11, flex: 1 },
  price: { fontSize: 12, fontWeight: '700' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 30, maxWidth: '45%' },
  linkText: { color: colors.tealDark, fontSize: 11, fontWeight: '600', flexShrink: 1 },
  actions: { flexDirection: 'row', gap: 9, alignItems: 'stretch' },
  action: { flex: 1, minHeight: 44, paddingVertical: 6 },
  primary: { flex: 1.12 },
  pill: { flex: 1, borderRadius: 24, borderWidth: 1, borderColor: '#BEDFDE', gap: 5, paddingHorizontal: 5, paddingVertical: 4, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  solid: { backgroundColor: colors.tealDark, borderColor: colors.tealDark },
  label: { color: colors.tealDark, fontSize: 11, lineHeight: 15, fontWeight: '600', flexShrink: 1, textAlign: 'center' },
  white: { color: colors.white },
  pressed: { opacity: .65 },
  show: { alignItems: 'center', justifyContent: 'center', gap: 6, flexDirection: 'row', minHeight: 40 },
  error: { fontSize: 11, color: colors.danger, paddingTop: 4 },
});
