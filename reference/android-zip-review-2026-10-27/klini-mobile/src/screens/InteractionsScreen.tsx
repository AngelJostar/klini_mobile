import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, BackHandler, Easing, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, Icon } from '../components/ui';
import { walletSheetLayout, walletSheetStyles as sheet } from '../components/walletSheetPresentation';
import MenuHeader from '../components/MenuHeader';
import { menuItems } from '../domain/navigation';

type Props = { onClose: () => void; onNavigate: (section: string) => void };
const interactionItems = ['requests', 'messages', 'alerts'].flatMap(id => menuItems.filter(item => item.id === id));

/** A route sheet over the home screen; destinations retain their existing behavior. */
export default function InteractionsScreen({ onClose, onNavigate }: Props) {
  const { height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const geometry = walletSheetLayout(height, insets.top, fontScale);
  const [progress] = useState(() => new Animated.Value(0));
  const [isClosing, setIsClosing] = useState(false);
  const closing = useRef(false);
  const mounted = useRef(true);
  const reducedMotion = useRef(false);
  const animation = useRef<ReturnType<typeof Animated.timing> | null>(null);
  const finishClose = useRef<(() => void) | null>(null);

  const close = useCallback((destination?: string) => {
    if (closing.current || !mounted.current) return;
    Keyboard.dismiss();
    closing.current = true;
    setIsClosing(true);
    finishClose.current = () => {
      if (!mounted.current || !finishClose.current) return;
      finishClose.current = null;
      if (destination) onNavigate(destination);
      else onClose();
    };
    animation.current?.stop();
    animation.current = Animated.timing(progress, { toValue: 0, duration: reducedMotion.current ? 0 : 220,
      easing: Easing.in(Easing.cubic), useNativeDriver: Platform.OS !== 'web' });
    animation.current.start(({ finished }) => { if (finished) finishClose.current?.(); });
  }, [onClose, onNavigate, progress]);

  useEffect(() => {
    mounted.current = true;
    let active = true;
    let preferenceChanged = false;
    const open = (reduced: boolean) => {
      if (!active || !mounted.current || closing.current) return;
      if (!preferenceChanged) reducedMotion.current = reduced;
      animation.current = Animated.timing(progress, { toValue: 1, duration: reducedMotion.current ? 0 : 320,
        easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' });
      animation.current.start();
    };
    void AccessibilityInfo.isReduceMotionEnabled().then(open).catch(() => open(false));
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', reduced => {
      preferenceChanged = true;
      reducedMotion.current = reduced;
      if (!reduced || !mounted.current) return;
      animation.current?.stop();
      progress.setValue(closing.current ? 0 : 1);
      if (closing.current) finishClose.current?.();
    });
    return () => {
      active = false;
      mounted.current = false;
      finishClose.current = null;
      motion.remove();
      animation.current?.stop();
      progress.stopAnimation();
    };
  }, [progress]);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    if (Platform.OS !== 'web') return () => back.remove();
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
    };
    window.addEventListener('keydown', escape, true);
    return () => { back.remove(); window.removeEventListener('keydown', escape, true); };
  }, [close]);

  return <View style={sheet.root}>
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: progress, backgroundColor: 'rgba(8,36,65,.30)' }]} />
    <Pressable testID="interactions-backdrop" accessibilityRole="button" accessibilityLabel="Cerrar interacciones"
      disabled={isClosing} accessibilityState={{ disabled: isClosing }} style={StyleSheet.absoluteFill} onPress={() => close()} />
    <View pointerEvents="box-none" style={sheet.position}>
      <Animated.View testID="interactions-sheet" accessibilityViewIsModal pointerEvents={isClosing ? 'none' : 'auto'}
        style={[sheet.sheet, { height: geometry.height, maxHeight: geometry.maxHeight, paddingBottom: Math.max(insets.bottom, 12),
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) }] }]}>
        <MenuHeader
          title="Interacciones"
          titleTestID="interactions-title"
          backTestID="interactions-back"
          closeTestID="interactions-close"
          closeLabel="Cerrar interacciones"
          onBack={() => close()}
          onClose={() => close()}
          disabled={isClosing}
        />
        <ScrollView style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          {interactionItems.map(item => <Pressable key={item.id} testID={`nav-${item.id}`} accessibilityRole="button"
            accessibilityLabel={item.title} disabled={isClosing} accessibilityState={{ disabled: isClosing }}
            onPress={() => close(item.destination.section)} style={({ pressed }) => [s.row, pressed && s.pressed]}>
            <View style={s.icon}><Icon name={item.icon} size={20} color={colors.tealDark} /></View>
            <Text style={s.name}>{item.title}</Text><Icon name="chevronRight" size={17} color={colors.tealDark} />
          </Pressable>)}
        </ScrollView>
        <Text style={s.footer}>Datos de ejemplo</Text>
      </Animated.View>
    </View>
  </View>;
}

const s = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: 24, paddingTop: 4, paddingBottom: 16 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: colors.line },
  icon: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1, color: colors.navy, fontSize: 13, lineHeight: 20, fontWeight: '500' },
  pressed: { opacity: .65 },
  footer: { color: colors.muted, fontSize: 10, lineHeight: 14, textAlign: 'center', paddingHorizontal: 24, paddingVertical: 8 },
});
