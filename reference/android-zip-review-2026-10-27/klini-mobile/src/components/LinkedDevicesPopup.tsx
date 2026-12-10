import React, { useEffect, useRef, type ReactNode } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, Icon } from './ui';
import type { LinkedHealthDevice } from '../domain/linkedHealthDevices';

export interface LinkedDeviceDisplay {
  id: string;
  name: string;
  kind: 'bracelet' | 'ring' | 'scale';
  provider: LinkedHealthDevice['provider'];
  connected: boolean;
  reconnecting?: boolean;
  waiting?: boolean;
}

export function LinkedDevicesRow({ count, onPress }: { count: number; onPress: () => void }) {
  return <Pressable testID="linked-devices-open" accessibilityRole="button" accessibilityLabel={`Dispositivos vinculados: ${count}. Ver equipos y Apple Salud`} onPress={onPress} style={({ pressed }) => [s.openRow, pressed && s.pressed]}>
    <View style={s.openIcon}><Icon name="watch-outline" size={21} color={colors.tealDark} /></View>
    <Text style={s.openLabel}>Dispositivos vinculados</Text>
    <Text testID="linked-devices-count" style={s.openCount}>{count}</Text>
    <Icon name="chevronRight" size={19} color="#648096" />
  </Pressable>;
}

function DeviceIcon({ kind }: { kind: LinkedDeviceDisplay['kind'] }) {
  return <View style={s.deviceIcon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Icon name={kind === 'scale' ? 'scale-outline' : kind === 'ring' ? 'ellipse-outline' : 'watch-outline'} size={25} color={colors.tealDark} />
  </View>;
}

export default function LinkedDevicesPopup({ devices, onClose, onAddJcVital, onAddTranstek, onManageDevice, onUnlink, busy, error, healthContent }: {
  devices: readonly LinkedDeviceDisplay[];
  onClose: () => void;
  onAddJcVital: () => void;
  onAddTranstek?: () => void;
  onManageDevice: (id: string) => void;
  onUnlink: (id: string) => void;
  busy: boolean;
  error: string;
  healthContent: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const card = useRef<React.ComponentRef<typeof View>>(null);
  const navigation = useRef({ onClose, busy });
  useEffect(() => { navigation.current = { onClose, busy }; }, [onClose, busy]);
  useEffect(() => {
    const dismiss = () => { if (!navigation.current.busy) navigation.current.onClose(); };
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { dismiss(); return true; });
    if (Platform.OS !== 'web') return () => subscription.remove();
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const node = card.current as unknown as HTMLElement | null;
    const frame = requestAnimationFrame(() => node?.querySelector<HTMLElement>('[data-testid="linked-devices-close"]')?.focus({ preventScroll: true }));
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); dismiss(); return; }
      if (event.key !== 'Tab' || !node) return;
      const controls = [...node.querySelectorAll<HTMLElement>('button,input,[tabindex="0"]')].filter(element => element.getClientRects().length && !element.hasAttribute('disabled') && element.getAttribute('aria-disabled') !== 'true' && !element.closest('[aria-hidden="true"]'));
      const first = controls[0], last = controls[controls.length - 1];
      if (!first) { event.preventDefault(); return; }
      if (!node.contains(document.activeElement)) { event.preventDefault(); (event.shiftKey ? last : first)?.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', keydown, true);
    return () => { subscription.remove(); cancelAnimationFrame(frame); window.removeEventListener('keydown', keydown, true); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  const dismiss = () => { if (!busy) onClose(); };
  return <View testID="linked-devices-overlay" style={s.overlay}>
    <Pressable testID="linked-devices-backdrop" accessibilityRole="button" accessibilityLabel="Cerrar dispositivos vinculados" disabled={busy} accessibilityState={{ disabled: busy }} onPress={dismiss} style={StyleSheet.absoluteFill} />
    <View pointerEvents="box-none" style={[s.position, { paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 16) }]}>
      <View ref={card} testID="linked-devices-popup" role="dialog" aria-modal accessibilityViewIsModal accessibilityLabel="Dispositivos vinculados" onAccessibilityEscape={dismiss} style={s.card}>
        <View style={s.header}>
          <View style={s.flex}><Text accessibilityRole="header" style={s.title}>Dispositivos vinculados</Text><Text testID="linked-devices-total" accessibilityLiveRegion="polite" style={s.caption}>{devices.length} {devices.length === 1 ? 'vinculado' : 'vinculados'}</Text></View>
          <Pressable testID="linked-devices-close" accessibilityRole="button" accessibilityLabel="Cerrar dispositivos vinculados" disabled={busy} accessibilityState={{ disabled: busy }} onPress={dismiss} style={[s.close, busy && s.disabled]}><Icon name="close" size={22} /></Pressable>
        </View>
        <ScrollView testID="linked-devices-scroll" style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View>
          <Text accessibilityRole="header" style={s.sectionTitle}>Vinculados</Text>
          <View testID="linked-devices-list" style={devices.length ? s.linkedTable : undefined}>
            {devices.map(device => {
              const manageable = device.provider === 'jc-vital-v8' || device.provider === 'transtek';
              const status = device.connected ? device.kind === 'scale' ? 'Conectada' : 'Conectado' : device.reconnecting ? 'Reconectando…' : device.waiting ? 'En espera · Vinculada' : 'Sin conexión · Vinculado';
              const main = <><DeviceIcon kind={device.kind} /><View style={s.flex}><Text numberOfLines={2} style={s.deviceName}>{device.name}</Text><View style={s.statusLine}><View style={[s.dot, device.connected && s.connectedDot]} /><Text testID={`linked-devices-status-${device.id}`} style={[s.status, device.connected && s.connectedText]}>{status}</Text></View></View>{manageable && <Icon name="chevronRight" size={18} color="#6E889D" />}</>;
              return <View key={device.id} testID={`linked-devices-device-${device.id}`} style={s.deviceRow}>
                {manageable ? <Pressable testID={`linked-devices-manage-${device.id}`} accessibilityRole="button" accessibilityLabel={`Administrar ${device.name}, ${status}`} disabled={busy} accessibilityState={{ disabled: busy }} onPress={() => onManageDevice(device.id)} style={({ pressed }) => [s.deviceMain, pressed && s.pressed]}>{main}</Pressable> : <View style={s.deviceMain}>{main}</View>}
                <Pressable testID={`linked-devices-unlink-${device.id}`} accessibilityRole="button" accessibilityLabel={`Desvincular ${device.name}`} disabled={busy} accessibilityState={{ disabled: busy }} onPress={() => onUnlink(device.id)} style={({ pressed }) => [s.unlink, (pressed || busy) && s.pressed]}><Icon name="remove-circle-outline" size={21} color="#7C8FA1" /></Pressable>
              </View>;
            })}
            {!devices.length && <Text testID="linked-devices-empty" style={s.emptyText}>Sin dispositivos vinculados.</Text>}
          </View>
          </View>
          <View>
            <Text accessibilityRole="header" style={s.sectionTitle}>Disponibles</Text>
            <View testID="linked-devices-available" style={s.availableTable}>
              <View testID="linked-devices-available-health" style={s.availableHealth} pointerEvents={busy ? 'none' : 'auto'} aria-hidden={busy} accessibilityElementsHidden={busy} importantForAccessibility={busy ? 'no-hide-descendants' : 'auto'}>
                <View style={s.availableIcon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Icon name="heartFilled" size={24} color="#ED7592" /></View>
                <View style={s.flex}>{healthContent}</View>
              </View>
              <Pressable testID="linked-devices-add-jcvital" accessibilityRole="button" accessibilityLabel="Vincular JC Vital V8, brazalete" disabled={busy} accessibilityState={{ disabled: busy, busy }} onPress={onAddJcVital} style={({ pressed }) => [s.availableRow, (pressed || busy) && s.pressed]}>
                <View style={s.availableIcon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Icon name="watch-outline" size={24} color={colors.tealDark} /></View>
                <View style={s.flex}><Text style={s.deviceName}>JC Vital V8</Text><Text style={s.availableCaption}>Brazalete</Text></View>
                <Icon name="chevronRight" size={19} color="#648096" />
              </Pressable>
              {!!onAddTranstek && <Pressable testID="linked-devices-add-transtek" accessibilityRole="button" accessibilityLabel="Vincular báscula Transtek" disabled={busy} accessibilityState={{ disabled: busy }} onPress={onAddTranstek} style={({ pressed }) => [s.availableRow, s.availableDivider, (pressed || busy) && s.pressed]}>
                <View style={s.availableIcon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Icon name="scale-outline" size={24} color={colors.tealDark} /></View>
                <View style={s.flex}><Text style={s.deviceName}>Transtek</Text><Text style={s.availableCaption}>Báscula</Text></View>
                <Icon name="chevronRight" size={19} color="#648096" />
              </Pressable>}
            </View>
          </View>
          {!!error && <Text testID="linked-devices-error" accessibilityRole="alert" style={s.error}>{error}</Text>}
        </ScrollView>
        <View style={s.footer}>
          <Text style={s.footerNote}>Los equipos sin conexión siguen vinculados.</Text>
        </View>
      </View>
    </View>
  </View>;
}

const s = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 50, backgroundColor: 'rgba(8,36,65,.32)' },
  position: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  card: { width: '100%', maxWidth: 390, maxHeight: '100%', flexShrink: 1, backgroundColor: 'white', borderRadius: 25, padding: 18, boxShadow: '0 14px 36px rgba(8,36,65,.16)' },
  header: { flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 14 }, flex: { flex: 1, minWidth: 0 },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: colors.navy }, caption: { fontSize: 12, lineHeight: 18, color: '#748A9E', marginTop: 4 },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EFF4F7' },
  scroll: { flexShrink: 1, minHeight: 0 }, content: { gap: 16 },
  linkedTable: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E1EAF0' },
  deviceRow: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 72, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E1EAF0' },
  deviceMain: { flex: 1, minWidth: 0, minHeight: 72, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  deviceIcon: { width: 42, height: 48, borderRadius: 13, backgroundColor: '#EDF8F6', alignItems: 'center', justifyContent: 'center' },
  deviceName: { color: colors.navy, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  statusLine: { flexDirection: 'row', gap: 5, alignItems: 'center', marginTop: 4 }, dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#93A3B1' }, connectedDot: { backgroundColor: '#2D9D73' },
  status: { color: '#72879B', fontSize: 11, lineHeight: 16, flexShrink: 1 }, connectedText: { color: '#238467' },
  unlink: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { color: '#72879B', fontSize: 12, lineHeight: 18, fontWeight: '600', marginBottom: 9 },
  availableTable: { borderRadius: 15, borderWidth: StyleSheet.hairlineWidth, borderColor: '#E1EAF0', overflow: 'hidden' },
  availableHealth: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E1EAF0' },
  availableRow: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, paddingVertical: 9 },
  availableDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E1EAF0' },
  availableIcon: { width: 30, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  availableCaption: { color: '#72879B', fontSize: 11, lineHeight: 16, marginTop: 3 },
  emptyText: { color: '#72879B', fontSize: 12, lineHeight: 18, paddingVertical: 12 },
  footer: { paddingTop: 14 },
  footerNote: { color: '#7B90A2', fontSize: 10, lineHeight: 15, textAlign: 'center' }, error: { color: colors.danger, fontSize: 12, lineHeight: 18 }, disabled: { opacity: .45 }, pressed: { opacity: .6 },
  openRow: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 54, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E7F0F4' }, openIcon: { width: 29, alignItems: 'center', flexShrink: 0 }, openLabel: { flex: 1, minWidth: 0, color: colors.navy, fontSize: 13, lineHeight: 19, fontWeight: '600' }, openCount: { color: colors.tealDark, fontSize: 14, lineHeight: 21, fontWeight: '600', minWidth: 20, textAlign: 'right' },
});
