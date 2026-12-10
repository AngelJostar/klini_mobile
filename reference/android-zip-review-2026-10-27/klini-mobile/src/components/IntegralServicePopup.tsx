import React, { useEffect, useRef, type PropsWithChildren, type ReactNode } from 'react';
import { AccessibilityInfo, BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, Icon } from './ui';

/** An overlay within the current Expo Router modal, never a second native modal. */
export default function IntegralServicePopup({ title, subtitle, onClose, onBack, busy = false, footer, children, testID = 'integral-service-popup' }: PropsWithChildren<{
  title: string;
  subtitle?: string;
  onClose: () => void;
  onBack?: () => void;
  busy?: boolean;
  footer?: ReactNode;
  testID?: string;
}>) {
  const insets = useSafeAreaInsets();
  const card = useRef<React.ComponentRef<typeof View>>(null);
  const closeButton = useRef<React.ComponentRef<typeof View>>(null);
  const current = useRef({ onClose, onBack, busy });
  useEffect(() => { current.current = { onClose, onBack, busy }; }, [onClose, onBack, busy]);
  const dismiss = () => { if (!current.current.busy) { Keyboard.dismiss(); current.current.onClose(); } };
  const back = () => { if (!current.current.busy) { Keyboard.dismiss(); (current.current.onBack ?? current.current.onClose)(); } };
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => { if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    if (Platform.OS !== 'web') {
      const frame = requestAnimationFrame(() => { if (closeButton.current) AccessibilityInfo.sendAccessibilityEvent(closeButton.current, 'focus'); });
      return () => { subscription.remove(); cancelAnimationFrame(frame); };
    }
    const node = card.current as unknown as HTMLElement | null;
    const frame = requestAnimationFrame(() => node?.querySelector<HTMLElement>(`[data-testid="${testID}-close"]`)?.focus({ preventScroll: true }));
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); back(); return; }
      if (event.key !== 'Tab' || !node) return;
      const controls = Array.from(node.querySelectorAll<HTMLElement>('button,input,textarea,select,[tabindex="0"]')).filter(element => element.tabIndex >= 0 && element.getClientRects().length && element.getAttribute('aria-disabled') !== 'true' && !element.hasAttribute('disabled'));
      const first = controls[0], last = controls[controls.length - 1];
      if (!node.contains(document.activeElement)) { event.preventDefault(); (event.shiftKey ? last : first)?.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    window.addEventListener('keydown', keydown, true);
    return () => { subscription.remove(); cancelAnimationFrame(frame); window.removeEventListener('keydown', keydown, true); };
  }, [title, testID]);
  return <View testID={`${testID}-overlay`} style={s.overlay}>
    <Pressable testID={`${testID}-backdrop`} accessibilityRole="button" accessibilityLabel={`Cerrar ${title.toLowerCase()}`} disabled={busy} onPress={dismiss} style={StyleSheet.absoluteFill} />
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} pointerEvents="box-none" style={s.keyboard}>
      <View pointerEvents="box-none" style={[s.position, { paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View ref={card} testID={testID} role="dialog" aria-modal accessibilityViewIsModal accessibilityLabel={title} onAccessibilityEscape={back} style={s.card}>
          <View style={s.header}>
            {onBack && <Pressable testID={`${testID}-back`} accessibilityRole="button" accessibilityLabel="Volver al formulario" disabled={busy} onPress={back} style={s.back}><Icon name="back" size={21} /></Pressable>}
            <View style={s.heading}><Text accessibilityRole="header" style={s.title}>{title}</Text>{!!subtitle && <Text style={s.subtitle}>{subtitle}</Text>}</View>
            <Pressable ref={closeButton} testID={`${testID}-close`} accessibilityRole="button" accessibilityLabel={`Cerrar ${title.toLowerCase()}`} disabled={busy} onPress={dismiss} style={[s.close, busy && s.dim]}><View style={s.closeCircle}><Icon name="close" size={19} /></View></Pressable>
          </View>
          <ScrollView testID={`${testID}-scroll`} style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView>
          {!!footer && <View style={s.footer}>{footer}</View>}
        </View>
      </View>
    </KeyboardAvoidingView>
  </View>;
}

const s = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 40, backgroundColor: 'rgba(8,36,65,.28)' },
  keyboard: { flex: 1 },
  position: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 },
  card: { width: '100%', maxWidth: 360, maxHeight: '100%', flexShrink: 1, borderRadius: 24, backgroundColor: 'white', paddingHorizontal: 18, boxShadow: '0 12px 32px rgba(8,36,65,.16)' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 10, marginBottom: 10, flexShrink: 0 },
  heading: { flex: 1, minWidth: 0 },
  title: { color: colors.navy, fontSize: 20, lineHeight: 25, fontWeight: '700', letterSpacing: -.4 },
  subtitle: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 3 },
  back: { width: 34, minHeight: 44, justifyContent: 'center', alignItems: 'flex-start' },
  close: { width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  closeCircle: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#EEF4F6', alignItems: 'center', justifyContent: 'center' },
  scroll: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  content: { paddingBottom: 10 },
  footer: { alignItems: 'center', paddingTop: 12, paddingBottom: 18, flexShrink: 0 },
  dim: { opacity: .45 },
});
