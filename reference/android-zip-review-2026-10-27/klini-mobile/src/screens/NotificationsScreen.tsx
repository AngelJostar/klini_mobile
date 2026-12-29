import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, BackHandler, Easing, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../components/ui';
import MenuHeader from '../components/MenuHeader';
import { walletSheetLayout, walletSheetStyles as sheet } from '../components/walletSheetPresentation';
import { notificationDateLabel } from '../domain/notificationDemo';
import { useNotificationInbox } from '../state/notificationInbox';

type Props = { onClose: () => void };

/** Opening the inbox acknowledges new arrivals, separately from each row's read status. */
export default function NotificationsScreen({ onClose }: Props) {
  const { height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const geometry = walletSheetLayout(height, insets.top, fontScale);
  const { notices, markSeen } = useNotificationInbox();
  useEffect(() => { markSeen(); }, [markSeen]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [read, setRead] = useState<ReadonlySet<string>>(() => new Set());
  const selected = notices.find(notice => notice.id === selectedId);
  const [progress] = useState(() => new Animated.Value(0));
  const [isClosing, setIsClosing] = useState(false);
  const closing = useRef(false);
  const mounted = useRef(true);
  const reducedMotion = useRef(false);
  const animation = useRef<ReturnType<typeof Animated.timing> | null>(null);
  const finishClose = useRef<(() => void) | null>(null);

  const close = useCallback(() => {
    if (closing.current || !mounted.current) return;
    Keyboard.dismiss();
    closing.current = true;
    setIsClosing(true);
    finishClose.current = () => {
      if (!mounted.current || !finishClose.current) return;
      finishClose.current = null;
      onClose();
    };
    animation.current?.stop();
    animation.current = Animated.timing(progress, { toValue: 0, duration: reducedMotion.current ? 0 : 220,
      easing: Easing.in(Easing.cubic), useNativeDriver: Platform.OS !== 'web' });
    animation.current.start(({ finished }) => { if (finished) finishClose.current?.(); });
  }, [onClose, progress]);
  const back = useCallback(() => {
    if (closing.current) return;
    if (selectedId) setSelectedId(null);
    else close();
  }, [close, selectedId]);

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
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    if (Platform.OS !== 'web') return () => listener.remove();
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault(); event.stopImmediatePropagation(); back();
    };
    window.addEventListener('keydown', escape, true);
    return () => { listener.remove(); window.removeEventListener('keydown', escape, true); };
  }, [back]);

  return <View style={sheet.root}>
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: progress, backgroundColor: 'rgba(8,36,65,.30)' }]} />
    <Pressable testID="notifications-backdrop" accessibilityRole="button" accessibilityLabel="Cerrar notificaciones"
      disabled={isClosing} accessibilityState={{ disabled: isClosing }} style={StyleSheet.absoluteFill} onPress={close} />
    <View pointerEvents="box-none" style={sheet.position}>
      <Animated.View testID="notifications-sheet" accessibilityViewIsModal pointerEvents={isClosing ? 'none' : 'auto'}
        style={[sheet.sheet, { height: geometry.height, maxHeight: geometry.maxHeight, paddingBottom: Math.max(insets.bottom, 12),
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) }] }]}>
        <MenuHeader
          title={selected ? 'Notificación' : 'Notificaciones'}
          titleTestID="notifications-title"
          backTestID="notifications-back"
          backLabel={selected ? 'Volver a notificaciones' : 'Atrás'}
          closeTestID="notifications-close"
          closeLabel="Cerrar notificaciones"
          onBack={back}
          onClose={close}
          disabled={isClosing}
        />
        <ScrollView key={selected?.id ?? 'list'} testID="notifications-content" style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          {selected ? <View testID="notification-detail" style={s.detail}>
            <Text style={s.example}>{selected.received ? 'Notificación recibida' : 'Notificación de ejemplo'}</Text>
            <Text testID="notification-detail-title" style={s.detailTitle}>{selected.title}</Text>
            <Text style={s.date}>{notificationDateLabel(selected.date)} · {selected.time} h</Text>
            <Text testID="notification-detail-text" selectable style={s.body}>{selected.detail}</Text>
            {!selected.received && <Text style={s.caption}>Este aviso pertenece a la demostración de Klini.</Text>}
          </View> : notices.map((notice, index) => <React.Fragment key={notice.id}>
            {(index === 0 || notices[index - 1].date !== notice.date) && <Text testID={`notifications-date-${notice.date}`} style={s.group}>{notificationDateLabel(notice.date)}</Text>}
            <Pressable testID={`notification-${notice.id}`} accessibilityRole="button"
              accessibilityLabel={`${notice.title}. ${read.has(notice.id) ? 'Leída' : 'No leída'}. ${notice.summary}`}
              disabled={isClosing} accessibilityState={{ disabled: isClosing }} onPress={() => {
                if (closing.current) return;
                setRead(current => new Set([...current, notice.id])); setSelectedId(notice.id);
              }} style={({ pressed }) => [s.row, pressed && s.pressed]}>
              <View style={s.copy}><Text style={s.name}>{notice.title}</Text><Text style={s.summary}>{notice.summary}</Text></View>
              <View style={s.metadata}><Text style={s.date}>{notice.time}</Text>
                {!read.has(notice.id) && <View testID={`notification-unread-${notice.id}`} accessible={false} style={s.unread} />}</View>
            </Pressable>
          </React.Fragment>)}
        </ScrollView>
        {!selected?.received && <Text style={s.footer}>{notices.some(notice => notice.received) ? 'Incluye datos de ejemplo' : 'Datos de ejemplo'}</Text>}
      </Animated.View>
    </View>
  </View>;
}

const s = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: 24, paddingTop: 4, paddingBottom: 16 },
  group: { color: colors.muted, fontSize: 11, lineHeight: 16, fontWeight: '500', paddingTop: 17, paddingBottom: 4 },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  name: { color: colors.navy, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  summary: { color: '#627C90', fontSize: 12, lineHeight: 18 },
  date: { color: '#8295A6', fontSize: 10, lineHeight: 15 },
  metadata: { width: 48, alignItems: 'flex-end', alignSelf: 'stretch', justifyContent: 'center', gap: 7 },
  unread: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.teal, flexShrink: 0 },
  pressed: { opacity: .65 },
  detail: { paddingTop: 15, gap: 15 },
  example: { color: colors.tealDark, fontSize: 11, lineHeight: 16 },
  detailTitle: { color: colors.navy, fontSize: 19, lineHeight: 27, fontWeight: '600' },
  body: { color: colors.navy, fontSize: 15, lineHeight: 23 },
  caption: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  footer: { color: colors.muted, fontSize: 10, lineHeight: 14, textAlign: 'center', paddingHorizontal: 24, paddingVertical: 8 },
});
