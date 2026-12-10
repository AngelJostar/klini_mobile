import React, { useEffect, useRef, type PropsWithChildren, type ReactNode } from 'react';
import { AccessibilityInfo, BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, Icon } from './ui';

/** A compact form above the alert list, within the existing route's native modal. */
export default function AlertFormPopup({ title, busy, active, onClose, footer, children }: PropsWithChildren<{
  title: string;
  busy: boolean;
  active: boolean;
  onClose: () => void;
  footer: ReactNode;
}>) {
  const insets = useSafeAreaInsets();
  const card = useRef<React.ComponentRef<typeof View>>(null);
  const closeButton = useRef<React.ComponentRef<typeof View>>(null);
  const dismiss = useRef(onClose);
  const pending = useRef(busy);
  const lastFocused = useRef<HTMLElement | null>(null);
  useEffect(() => { dismiss.current = onClose; pending.current = busy; }, [onClose, busy]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => { if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    if (!active) return;
    const close = () => { if (!pending.current) { Keyboard.dismiss(); dismiss.current(); } };
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    if (Platform.OS !== 'web') {
      const frame = requestAnimationFrame(() => { if (closeButton.current) AccessibilityInfo.sendAccessibilityEvent(closeButton.current, 'focus'); });
      return () => { subscription.remove(); cancelAnimationFrame(frame); };
    }
    const node = card.current as unknown as HTMLElement | null;
    const frame = requestAnimationFrame(() => {
      const target = lastFocused.current;
      if (target?.isConnected && node?.contains(target)) target.focus({ preventScroll: true });
      else node?.querySelector<HTMLElement>('[data-testid="alert-form-close"]')?.focus();
    });
    const focus = (event: FocusEvent) => { if (event.target instanceof HTMLElement && node?.contains(event.target)) lastFocused.current = event.target; };
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close(); }
      if (event.key !== 'Tab' || !node) return;
      const controls = Array.from(node.querySelectorAll<HTMLElement>('button,input,[tabindex="0"]')).filter(element => element.getClientRects().length && element.getAttribute('aria-disabled') !== 'true' && !element.hasAttribute('disabled'));
      const first = controls[0], last = controls[controls.length - 1];
      if (!node.contains(document.activeElement)) { event.preventDefault(); (event.shiftKey ? last : first)?.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    window.addEventListener('keydown', keydown, true);
    node?.addEventListener('focusin', focus);
    return () => { subscription.remove(); cancelAnimationFrame(frame); window.removeEventListener('keydown', keydown, true); node?.removeEventListener('focusin', focus); };
  }, [active]);

  const close = () => { if (!busy) { Keyboard.dismiss(); onClose(); } };
  return <View testID="alert-form-overlay" pointerEvents={active ? 'auto' : 'none'} aria-hidden={!active} accessibilityElementsHidden={!active} importantForAccessibility={active ? 'auto' : 'no-hide-descendants'} style={[s.overlay, !active && s.hidden]}>
    <Pressable testID="alert-form-backdrop" accessibilityRole="button" accessibilityLabel="Cerrar formulario de alerta sin guardar" disabled={busy} onPress={close} style={StyleSheet.absoluteFill} />
    <KeyboardAvoidingView enabled={active} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} pointerEvents="box-none" style={s.keyboard}>
      <View pointerEvents="box-none" style={[s.position, { paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View ref={card} testID="alert-form-popup" role="dialog" aria-modal accessibilityViewIsModal accessibilityLabel={title} onAccessibilityEscape={close} style={s.card}>
          <View style={s.header}>
            <Text testID="medication-alert-title" accessibilityRole="header" style={s.title}>{title}</Text>
            <Pressable ref={closeButton} testID="alert-form-close" accessibilityRole="button" accessibilityLabel="Cerrar formulario de alerta sin guardar" disabled={busy} onPress={close} style={({ pressed }) => [s.close, (pressed || busy) && s.dim]}><View style={s.closeCircle}><Icon name="close" size={19} /></View></Pressable>
          </View>
          <ScrollView style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView>
          <View style={s.footer}>{footer}</View>
        </View>
      </View>
    </KeyboardAvoidingView>
  </View>;
}

const s = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 30, backgroundColor: 'rgba(8,36,65,.25)' },
  hidden: { display: 'none' },
  keyboard: { flex: 1 },
  position: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 },
  card: { width: '100%', maxWidth: 340, maxHeight: '100%', flexShrink: 1, borderRadius: 24, backgroundColor: 'white', paddingHorizontal: 18, boxShadow: '0 14px 32px rgba(8,36,65,.22)' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, marginBottom: 10, flexShrink: 0 },
  title: { flex: 1, color: colors.navy, fontSize: 22, lineHeight: 28, fontWeight: '700' },
  close: { width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  closeCircle: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#EDF1F7', alignItems: 'center', justifyContent: 'center' },
  scroll: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  content: { paddingBottom: 2 },
  footer: { alignItems: 'center', paddingTop: 18, paddingBottom: 18, flexShrink: 0 },
  dim: { opacity: 0.5 },
});
