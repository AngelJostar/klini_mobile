import React, { useEffect, useRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from './ui';

export default function MedicationReminderView({ time, dateLabel, name, dose, demo, busy, error, onTake, onSkip, onClose }: {
  time: string; dateLabel?: string; name: string; dose: string; demo: boolean; busy: boolean; error: string;
  onTake: () => void; onSkip: () => void; onClose: () => void;
}) {
  const { height, width } = useWindowDimensions();
  const compact = height < 600;
  const card = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = card.current as unknown as HTMLElement | null;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = requestAnimationFrame(() => node?.querySelector<HTMLElement>('[data-testid="medication-reminder-take"]')?.focus({ preventScroll: true }));
    const trap = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !node) return;
      const controls = [...node.querySelectorAll<HTMLElement>('button,[tabindex="0"]')].filter(item => !item.hasAttribute('disabled') && item.getAttribute('aria-disabled') !== 'true' && item.getClientRects().length);
      const first = controls[0], last = controls[controls.length - 1];
      if (!node.contains(document.activeElement)) { event.preventDefault(); (event.shiftKey ? last : first)?.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    window.addEventListener('keydown', trap, true);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('keydown', trap, true); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  const timeSize = Math.min(116, Math.max(78, width * .29));
  return <LinearGradient colors={['#00172D', '#00182D', '#001326']} style={s.root}>
    <StatusBar style="light" />
    <SafeAreaView style={s.safe}>
      <View ref={card} testID="medication-reminder-popup" accessibilityViewIsModal aria-modal accessibilityRole="alert" accessibilityLabel="Recordatorio de medicamento" style={s.safe}>
        <ScrollView testID="medication-reminder-scroll" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={[s.content, compact && s.compactContent, { paddingBottom: compact ? 24 : Math.min(100, height * .1) }]}>
          <Text accessibilityLabel="Klini" style={[s.brand, compact && s.compactBrand]}>klini</Text>
          <View style={[s.bell, compact && s.compactBell]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Icon name="notifications-outline" size={compact ? 32 : 38} color="#00C8C3" /></View>
          <Text testID="medication-reminder-time" style={[s.time, { fontSize: timeSize, lineHeight: timeSize * 1.2 }]}>{time}</Text>
          {!!dateLabel && <Text style={s.date}>{dateLabel}</Text>}
          <Text style={[s.caption, compact && s.compactCaption]}>Recordatorio de medicamento</Text>
          <Text accessibilityRole="header" style={[s.message, compact && s.compactMessage]}>Es hora de tomar tu{ '\n' }<Text testID="medication-reminder-name">{name}</Text>.</Text>
          <Text testID="medication-reminder-dose" style={s.dose}>{dose}</Text>
          <View style={[s.spacer, compact && s.compactSpacer]} />
          <View style={s.actions}>
            <Pressable testID="medication-reminder-take" accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={onTake} style={({ pressed }) => [s.button, s.take, (pressed || busy) && s.dim]}><Text style={s.buttonText}>{busy ? 'Guardando…' : 'Tomar'}</Text></Pressable>
            <Pressable testID="medication-reminder-skip" accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={onSkip} style={({ pressed }) => [s.button, s.skip, (pressed || busy) && s.dim]}><Text style={s.buttonText}>Descartar</Text></Pressable>
          </View>
          {!!error && <Text testID="medication-reminder-error" accessibilityRole="alert" style={s.error}>{error}</Text>}
          {demo && <Text style={s.example}>Demostración</Text>}
        </ScrollView>
        <Pressable testID="medication-reminder-close" accessibilityRole="button" accessibilityLabel="Cerrar recordatorio sin registrar toma" accessibilityState={{ disabled: busy }} disabled={busy} onPress={onClose} style={({ pressed }) => [s.close, (pressed || busy) && s.dim]}><Icon name="close" size={21} color="#B9CADD" /></Pressable>
      </View>
    </SafeAreaView>
  </LinearGradient>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#00172D' }, safe: { flex: 1 },
  content: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 26, paddingTop: 24 },
  compactContent: { paddingHorizontal: 22, paddingTop: 14 },
  brand: { color: '#98B8E8', fontSize: 25, lineHeight: 32, fontWeight: '700', letterSpacing: -.8 }, compactBrand: { fontSize: 23, lineHeight: 29 },
  bell: { minHeight: 44, marginTop: 28, alignItems: 'center', justifyContent: 'center' }, compactBell: { marginTop: 12, minHeight: 36 },
  time: { color: '#F4F7FB', fontWeight: '200', letterSpacing: -4, fontVariant: ['tabular-nums'], textAlign: 'center' },
  date: { color: '#A7BAD0', fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 2 },
  caption: { color: '#A4B8CE', fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 14 }, compactCaption: { marginTop: 8, fontSize: 12, lineHeight: 18 },
  message: { maxWidth: 350, color: '#EFF4FA', fontSize: 28, lineHeight: 35, fontWeight: '600', textAlign: 'center', marginTop: 17 }, compactMessage: { marginTop: 12, fontSize: 23, lineHeight: 29 },
  dose: { color: '#A4B8CE', fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 8 },
  spacer: { flexGrow: 1, minHeight: 45, maxHeight: 100 }, compactSpacer: { minHeight: 26, maxHeight: 50 },
  actions: { width: '100%', maxWidth: 250, gap: 12 },
  button: { minHeight: 48, borderRadius: 26, paddingHorizontal: 20, paddingVertical: 11, alignItems: 'center', justifyContent: 'center' },
  take: { backgroundColor: '#10B6B8' }, skip: { backgroundColor: '#263E5A' }, buttonText: { color: '#FFF', fontSize: 16, lineHeight: 23, fontWeight: '600' },
  close: { position: 'absolute', top: 2, right: 8, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: .5 }, error: { maxWidth: 310, color: '#FFB8B0', fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 18 },
  example: { color: '#A4B8CE', fontSize: 11, lineHeight: 17, marginTop: 20, textAlign: 'center' },
});
