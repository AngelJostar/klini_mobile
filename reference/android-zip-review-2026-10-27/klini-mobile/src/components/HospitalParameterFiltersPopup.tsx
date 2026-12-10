import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, Icon } from './ui';

export type HospitalEquipmentFilter = 'all' | 'cpap' | 'bpap' | 'incubator' | 'bed';
const options: readonly { value: HospitalEquipmentFilter; label: string }[] = [
  { value: 'all', label: 'Todos los equipos' },
  { value: 'cpap', label: 'CPAP' },
  { value: 'bpap', label: 'BPAP' },
  { value: 'incubator', label: 'Incubadora neonatal' },
  { value: 'bed', label: 'Cama hospitalaria' },
];

/** Edits a local filter draft; dismissing never applies the pending selection. */
export default function HospitalParameterFiltersPopup({ value, onApply, onClose }: {
  value: HospitalEquipmentFilter;
  onApply: (value: HospitalEquipmentFilter) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<HospitalEquipmentFilter>(value);
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const card = useRef<React.ComponentRef<typeof View>>(null);
  const closeButton = useRef<React.ComponentRef<typeof View>>(null);
  const callbacks = useRef({ onClose, onApply });
  useEffect(() => { callbacks.current = { onClose, onApply }; }, [onClose, onApply]);
  const close = () => { Keyboard.dismiss(); callbacks.current.onClose(); };
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => { if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    if (Platform.OS !== 'web') {
      const frame = requestAnimationFrame(() => { if (closeButton.current) AccessibilityInfo.sendAccessibilityEvent(closeButton.current, 'focus'); });
      return () => { subscription.remove(); cancelAnimationFrame(frame); };
    }
    const node = card.current as unknown as HTMLElement | null;
    const frame = requestAnimationFrame(() => node?.querySelector<HTMLElement>('[data-testid="hospital-filter-close"]')?.focus({ preventScroll: true }));
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close(); return; }
      if (event.key !== 'Tab' || !node) return;
      const controls = Array.from(node.querySelectorAll<HTMLElement>('button,[tabindex="0"]')).filter(element => element.tabIndex >= 0 && element.getClientRects().length && element.getAttribute('aria-disabled') !== 'true' && !element.hasAttribute('disabled'));
      const first = controls[0], last = controls[controls.length - 1];
      if (!node.contains(document.activeElement)) { event.preventDefault(); (event.shiftKey ? last : first)?.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    window.addEventListener('keydown', keydown, true);
    return () => { subscription.remove(); cancelAnimationFrame(frame); window.removeEventListener('keydown', keydown, true); };
  }, []);

  return <View testID="hospital-filter-overlay" style={s.overlay}>
    <Pressable testID="hospital-filter-backdrop" accessibilityRole="button" accessibilityLabel="Cerrar filtros sin aplicar" onPress={close} style={StyleSheet.absoluteFill} />
    <View pointerEvents="box-none" style={[s.position, { paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 16) }]}>
      <View ref={card} testID="hospital-filter-popup" role="dialog" aria-modal accessibilityViewIsModal accessibilityLabel="Filtros hospitalarios" onAccessibilityEscape={close} style={s.card}>
        <View style={s.header}><Text accessibilityRole="header" style={s.title}>Filtros</Text><Pressable ref={closeButton} testID="hospital-filter-close" accessibilityRole="button" accessibilityLabel="Cerrar filtros sin aplicar" onPress={close} style={s.close}><View style={s.closeCircle}><Icon name="close" size={19} /></View></Pressable></View>
        <ScrollView style={s.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={s.caption}>Equipo compatible</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Equipo compatible">
            {options.map(option => <Pressable key={option.value} testID={`hospital-filter-option-${option.value}`} accessibilityRole="radio" accessibilityLabel={option.label} accessibilityState={{ checked: draft === option.value }} onPress={() => setDraft(option.value)} style={({ pressed }) => [s.row, { minHeight: Math.max(48, Math.ceil(22 * fontScale + 22)) }, pressed && s.pressed]}><Text style={s.label}>{option.label}</Text><View style={s.check}>{draft === option.value && <Icon name="check" color={colors.tealDark} size={21} />}</View></Pressable>)}
          </View>
        </ScrollView>
        <View style={s.footer}><Pressable testID="hospital-filter-apply" accessibilityRole="button" accessibilityLabel="Aplicar filtros hospitalarios" onPress={() => { Keyboard.dismiss(); callbacks.current.onApply(draft); }} style={({ pressed }) => [s.apply, pressed && s.pressed]}><Text style={s.applyText}>Aplicar</Text></Pressable><Pressable testID="hospital-filter-clear" accessibilityRole="button" accessibilityLabel="Limpiar selección de equipos" onPress={() => setDraft('all')} style={s.clear}><Text style={s.clearText}>Limpiar</Text></Pressable></View>
      </View>
    </View>
  </View>;
}

const s = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 40, backgroundColor: 'rgba(8,36,65,.28)' },
  position: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 22 },
  card: { width: '100%', maxWidth: 340, maxHeight: '100%', flexShrink: 1, borderRadius: 24, backgroundColor: 'white', paddingHorizontal: 18, boxShadow: '0 12px 32px rgba(8,36,65,.16)' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, marginBottom: 12, flexShrink: 0 },
  title: { flex: 1, color: colors.navy, fontSize: 21, lineHeight: 27, fontWeight: '700', letterSpacing: -.4 },
  close: { width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  closeCircle: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#EEF4F6', alignItems: 'center', justifyContent: 'center' },
  scroll: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  caption: { color: colors.muted, fontSize: 11, lineHeight: 16, marginBottom: 5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E5EDF1', paddingVertical: 10 },
  label: { flex: 1, color: colors.navy, fontSize: 14, lineHeight: 20 },
  check: { width: 24, alignItems: 'center' },
  footer: { alignItems: 'center', paddingTop: 20, paddingBottom: 10, flexShrink: 0 },
  apply: { minWidth: 135, minHeight: 44, paddingHorizontal: 25, paddingVertical: 12, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tealDark },
  applyText: { color: 'white', fontSize: 13, lineHeight: 18, fontWeight: '600' },
  clear: { minHeight: 44, minWidth: 100, paddingHorizontal: 14, justifyContent: 'center', alignItems: 'center' },
  clearText: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  pressed: { opacity: .55 },
});
