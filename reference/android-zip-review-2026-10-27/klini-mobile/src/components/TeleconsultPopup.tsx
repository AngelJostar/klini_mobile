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
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MenuHeader from './MenuHeader';
import { usePopupLayout } from './usePopupLayout';
import { usePopupAlreadyOpen } from './PopupTransition';

export default function TeleconsultPopup({
  title,
  titleTestID,
  subtitle,
  subtitleTestID,
  contentKey = title,
  backLabel,
  onClose,
  onBack,
  children,
  footer,
  toolbar,
  fixedHeader,
  header,
  heightFraction,
  overlay,
  onOverlayDismiss,
  footerAlignment = 'center',
  variant = 'teleconsult',
  animateEntrance = false,
  avoidKeyboard = false,
  dismissible = true,
  beforeClose,
  scrollRef,
}: PropsWithChildren<{
  title: string;
  titleTestID?: string;
  subtitle?: string;
  subtitleTestID?: string;
  contentKey?: string;
  backLabel?: string;
  onClose: () => void;
  onBack?: () => void;
  footer?: ReactNode;
  toolbar?: ReactNode;
  fixedHeader?: ReactNode;
  header?: ReactNode;
  heightFraction?: number;
  overlay?: ReactNode;
  onOverlayDismiss?: () => void;
  footerAlignment?: 'center' | 'right' | 'wide' | 'full';
  compact?: boolean;
  variant?: 'teleconsult' | 'insurance' | 'archive';
  animateEntrance?: boolean;
  avoidKeyboard?: boolean;
  dismissible?: boolean;
  beforeClose?: () => boolean;
  scrollRef?: React.Ref<React.ComponentRef<typeof ScrollView>>;
}>) {
  const sessionAlreadyOpen = usePopupAlreadyOpen();
  const alreadyOpen = sessionAlreadyOpen && !animateEntrance;
  const [progress] = useState(() => new Animated.Value(alreadyOpen ? 1 : 0));
  const [reduced, setReduced] = useState(false);
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { panelHeight, anchorTop, onLayout } = usePopupLayout(heightFraction);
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
    if (!dismissible) return;
    if (overlay && onOverlayDismiss) { onOverlayDismiss(); return; }
    if (beforeClose && !beforeClose()) return;
    Animated.timing(progress, {
      toValue: 0,
      duration: reduced ? 0 : 220,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start(({ finished }) => {
      if (finished) onClose();
    });
  }, [onClose, progress, reduced, dismissible, overlay, onOverlayDismiss, beforeClose]);
  const back = useCallback(() => {
    if (!dismissible) return;
    if (overlay && onOverlayDismiss) { onOverlayDismiss(); return; }
    if (!onBack) { close(); return; }
    if (!animateEntrance) { onBack(); return; }
    Animated.timing(progress, {
      toValue: 0,
      duration: reduced ? 0 : 220,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start(({ finished }) => {
      if (finished) onBack();
    });
  }, [onBack, animateEntrance, close, progress, reduced, dismissible, overlay, onOverlayDismiss]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => subscription.remove();
  }, [back]);
  const closeLabel = variant === 'archive' ? 'Cerrar archivo' : variant === 'insurance' ? 'Cerrar seguro médico' : 'Cerrar teleconsulta';
  return (
    <View style={s.root} onLayout={onLayout}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: 'rgba(8,36,65,.36)', opacity: progress },
        ]}
      />
      <Pressable
        testID={`${variant}-backdrop`}
        style={StyleSheet.absoluteFill}
        onPress={close}
        disabled={!dismissible}
        accessibilityLabel={closeLabel}
      />
      <KeyboardAvoidingView
        style={[s.position, anchorTop !== null && { justifyContent: 'flex-start', paddingTop: anchorTop }]}
        pointerEvents="box-none"
        behavior={Platform.OS === 'ios' ? 'padding' : avoidKeyboard && Platform.OS === 'android' ? 'height' : undefined}
      >
        <Animated.View
          testID={`${variant}-popup`}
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
          <View accessibilityElementsHidden={!!overlay} importantForAccessibility={overlay ? 'no-hide-descendants' : 'auto'}
            aria-hidden={!!overlay} pointerEvents={overlay ? 'none' : 'auto'}>
            {header ?? <MenuHeader title={title} titleTestID={titleTestID} subtitle={subtitle} subtitleTestID={subtitleTestID}
              onBack={back} backLabel={backLabel ? `Volver a ${backLabel}` : undefined} backTestID={`${variant}-detail-back`}
              onClose={close} closeTestID={`${variant}-close`} closeLabel={closeLabel} disabled={!dismissible} />}
            {toolbar}
            {fixedHeader && <View style={s.fixedHeader}>{fixedHeader}</View>}
          </View>
          <ScrollView
            ref={scrollRef}
            testID={`${variant}-content-scroll`}
            style={{ flex: 1 }}
            key={contentKey}
            accessibilityElementsHidden={!!overlay}
            importantForAccessibility={overlay ? 'no-hide-descendants' : 'auto'}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={variant !== 'archive' || !header}
            pointerEvents={overlay ? 'none' : 'auto'}
            aria-hidden={!!overlay}
            contentContainerStyle={s.content}
          >
            {children}
          </ScrollView>
          {footer && <View accessibilityElementsHidden={!!overlay} importantForAccessibility={overlay ? 'no-hide-descendants' : 'auto'}
            aria-hidden={!!overlay} pointerEvents={overlay ? 'none' : 'auto'}
            style={[s.footer, footerAlignment === 'right' && { alignSelf: 'flex-end', minWidth: 0, marginRight: 24 },
              footerAlignment === 'wide' && { width: '86%' }, footerAlignment === 'full' && s.fullFooter]}>{footer}</View>}
          {overlay}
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
  content: { paddingHorizontal: 24, paddingBottom: 14 },
  fixedHeader: { paddingHorizontal: 24, flexShrink: 0 },
  footer: { alignSelf: 'center', minWidth: 190, marginTop: 12, marginBottom: 8, maxWidth: '90%' },
  fullFooter: { width: '100%', maxWidth: '100%', marginTop: 0, marginBottom: 0 },
});
