import React, { PropsWithChildren, ReactNode, useCallback, useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, Icon } from './ui';
import { usePopupLayout } from './usePopupLayout';
import { usePopupAlreadyOpen } from './PopupTransition';
import DirectoryOptionsProvider, { useDirectoryOptions } from './DirectoryOptionsProvider';

type Props = PropsWithChildren<{
  title: string;
  onClose: () => void;
  onBack?: () => void;
  footer?: ReactNode;
  titleAction?: ReactNode;
  fixedHeader?: ReactNode;
  fillContent?: boolean;
  step?: number;
  eyebrow?: string;
  closeLabel?: string;
  scrollKey?: string;
}>;

export default function DirectoryPopup(props: Props) {
  return <DirectoryOptionsProvider><DirectoryPopupContent {...props} /></DirectoryOptionsProvider>;
}

function DirectoryPopupContent({
  title,
  onClose,
  onBack,
  children,
  footer,
  titleAction,
  fixedHeader,
  fillContent = false,
  step,
  eyebrow = 'DIRECTORIO MÉDICO',
  closeLabel = 'Cerrar directorio',
  scrollKey,
}: Props) {
  const compactResults = step === 2;
  const picker = useDirectoryOptions();
  const alreadyOpen = usePopupAlreadyOpen();
  const [progress] = useState(() => new Animated.Value(alreadyOpen ? 1 : 0));
  const [reduced, setReduced] = useState(false);
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { panelHeight, anchorTop, onLayout } = usePopupLayout();
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (!active) return;
      setReduced(value);
      Animated.timing(progress, {
        toValue: 1,
        duration: value || alreadyOpen ? 0 : 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }).start();
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      active = false;
      subscription.remove();
      progress.stopAnimation();
    };
  }, [progress, alreadyOpen]);
  const close = useCallback(() => {
    if (picker.active) { picker.close(); return; }
    Animated.timing(progress, {
      toValue: 0,
      duration: reduced ? 0 : 220,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start(({ finished }) => {
      if (finished) onClose();
    });
  }, [onClose, progress, reduced, picker]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (picker.active) picker.close();
      else if (onBack) onBack();
      else close();
      return true;
    });
    return () => subscription.remove();
  }, [onBack, close, picker]);
  return (
    <View style={s.root} onLayout={onLayout}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: 'rgba(8,36,65,.36)', opacity: progress },
        ]}
      />
      <Pressable
        testID="directory-backdrop"
        style={StyleSheet.absoluteFill}
        onPress={close}
        accessibilityLabel={closeLabel}
      />
      <KeyboardAvoidingView
        style={[s.position, anchorTop !== null && { justifyContent: 'flex-start', paddingTop: anchorTop }]}
        pointerEvents="box-none"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        enabled={!picker.active}
      >
        <Animated.View
          testID="directory-popup"
          accessibilityViewIsModal
          style={[
            s.panel,
            {
              height: panelHeight,
              paddingBottom: Math.max(insets.bottom, 12),
              transform: [
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [height, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <View style={[s.handle, compactResults && s.compactHandle]} />
          <View style={s.controls}>
            {onBack && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Volver"
                testID="directory-detail-back"
                onPress={onBack}
                style={s.back}
              >
                <Icon name="back" size={compactResults ? 20 : 24} />
                <Text style={{color: colors.muted, fontSize: compactResults ? 10 : 12}}>Atrás</Text>
              </Pressable>
            )}
            <View style={{ flex: 1 }} />
            <Pressable
              testID="directory-close"
              accessibilityRole="button"
              accessibilityLabel={closeLabel}
              onPress={close}
              hitSlop={compactResults ? 4 : undefined}
              style={[s.close, compactResults && s.compactClose]}
            >
              <Icon name="close" size={compactResults ? 21 : 25} />
            </Pressable>
          </View>
          {!!fixedHeader && <View style={s.fixedHeader}>
            <Text style={[s.eyebrow, compactResults && s.compactEyebrow]}>{eyebrow}</Text>
            <View style={s.titleRow}><Text accessibilityRole="header" style={[s.title, s.actionTitle, compactResults && s.compactTitle]}>{title}<Text style={{ color: colors.teal }}>.</Text></Text>{titleAction}</View>
            {fixedHeader}
          </View>}
          {fillContent ? <View style={s.fillContent}>{children}</View> : <ScrollView
            key={scrollKey ?? title}
            style={s.scroll}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[s.content, compactResults && s.resultsContent]}
          >
            {!fixedHeader && <><Text style={s.eyebrow}>{eyebrow}</Text>
            <Text accessibilityRole="header" style={s.title}>
              {title}
              <Text style={{ color: colors.teal }}>.</Text>
            </Text></>}
            {children}
            <Text style={s.note}>Datos de ejemplo</Text>
          </ScrollView>}
          {footer && <View style={s.footer}>{footer}</View>}
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}
const s = StyleSheet.create({
  root: { flex: 1 },
  position: { flex: 1, justifyContent: 'flex-end' },
  panel: {
    flexShrink: 1,
    backgroundColor: 'white',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    width: '100%',
    overflow: 'hidden',
  },
  handle: {
    width: 42,
    height: 4,
    backgroundColor: '#A5B3C5',
    borderRadius: 4,
    alignSelf: 'center',
    marginTop: 10,
  },
  controls: { flexDirection: 'row', paddingHorizontal: 20, marginTop: 3 },
  compactHandle: { width: 38, height: 3, marginTop: 8 },
  compactClose: { width: 36, height: 36, borderRadius: 18, marginTop: 4, marginRight: 4 },
  back: {flexDirection:'row', alignItems:'center', minHeight:44, gap:2},
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EDF2F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 24, paddingBottom: 14, justifyContent: 'flex-start' },
  resultsContent: { paddingHorizontal: 20 },
  fixedHeader: { paddingHorizontal: 20, paddingBottom: 3, flexShrink: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 1 },
  actionTitle: { flex: 1, minWidth: 0, marginBottom: 0 },
  fillContent: { flex: 1, minHeight: 0, overflow: 'hidden' },
  eyebrow: { color: '#527AA1', fontSize: 11, letterSpacing: 2, marginBottom: 6 },
  compactEyebrow: { fontSize: 9, lineHeight: 12, letterSpacing: 1.7, marginBottom: 3 },
  compactTitle: { fontSize: 25, lineHeight: 30, letterSpacing: -0.6 },
  title: {
    color: colors.navy,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.7,
    marginBottom: 18,
  },
  footer: { alignSelf: 'center', minWidth: 190, marginTop: 12, marginBottom: 8, maxWidth:'90%' },
  note: { textAlign: 'center', color: '#819BB6', fontSize: 11, marginTop: 22 },
});
