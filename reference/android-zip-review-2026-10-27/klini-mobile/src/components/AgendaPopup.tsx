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
import MenuHeader, { MenuToolbar } from './MenuHeader';
import SegmentedTabs from './SegmentedTabs';
import { colors, Icon } from './ui';
import { usePopupLayout } from './usePopupLayout';
import { usePopupAlreadyOpen } from './PopupTransition';

type AgendaToolbarProps = {
  testIDPrefix: 'agenda' | 'doctor-agenda';
  calendarOpen: boolean;
  onCalendarChange: (open: boolean) => void;
  filtersOpen: boolean;
  onOpenFilters: () => void;
  onClearFilters?: () => void;
};

function AgendaToolbar({
  testIDPrefix, calendarOpen, onCalendarChange, filtersOpen, onOpenFilters, onClearFilters,
}: AgendaToolbarProps) {
  return (
    <>
      <MenuToolbar testID={`${testIDPrefix}-toolbar`} right={
        <Pressable
          testID={`${testIDPrefix}-options`}
          accessibilityRole="button"
          accessibilityLabel={onClearFilters ? 'Filtros de agenda activos' : 'Filtros de agenda'}
          accessibilityState={{ expanded: filtersOpen }}
          onPress={onOpenFilters}
          style={s.filtersButton}
        >
          <Icon name="filters" size={24} color={colors.tealDark} />
        </Pressable>
      }>
        <SegmentedTabs
          testID={`${testIDPrefix}-tabs`}
          labels={['Lista', 'Calendario']}
          testIDs={[`${testIDPrefix}-list-toggle`, `${testIDPrefix}-calendar-toggle`]}
          secondSelected={calendarOpen}
          onChange={onCalendarChange}
        />
      </MenuToolbar>
      <View style={s.filterActionRow}>
        {onClearFilters && (
          <Pressable testID={`${testIDPrefix}-clear-filters`} accessibilityRole="button"
            accessibilityLabel="Borrar filtros de agenda" onPress={onClearFilters} style={s.clearFilters}>
            <Text style={s.clearFiltersText}>Borrar filtros</Text>
          </Pressable>
        )}
      </View>
    </>
  );
}

export default function AgendaPopup({
  title,
  onClose,
  onBack,
  toolbar,
  children,
  footer,
  scrollViewRef,
  onContentSizeChange,
}: PropsWithChildren<{
  title: string;
  onClose: () => void;
  onBack?: () => void;
  toolbar?: AgendaToolbarProps;
  footer?: ReactNode;
  scrollViewRef?: React.RefObject<React.ComponentRef<typeof ScrollView> | null>;
  onContentSizeChange?: (width: number, height: number) => void;
}>) {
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
    Animated.timing(progress, {
      toValue: 0,
      duration: reduced ? 0 : 220,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start(({ finished }) => {
      if (finished) onClose();
    });
  }, [onClose, progress, reduced]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (onBack) onBack();
      else close();
      return true;
    });
    return () => subscription.remove();
  }, [onBack, close]);
  return (
    <View style={s.root} onLayout={onLayout}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: 'rgba(8,36,65,.36)', opacity: progress },
        ]}
      />
      <Pressable
        testID="agenda-backdrop"
        style={StyleSheet.absoluteFill}
        onPress={close}
        accessibilityLabel="Cerrar agenda"
      />
      <KeyboardAvoidingView
        style={[s.position, anchorTop !== null && { justifyContent: 'flex-start', paddingTop: anchorTop }]}
        pointerEvents="box-none"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Animated.View
          testID="agenda-popup"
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
          <MenuHeader
            title={title}
            titleTestID="agenda-title"
            onBack={onBack ?? close}
            backTestID={onBack ? 'agenda-detail-back' : 'agenda-back'}
            onClose={close}
            closeTestID="agenda-close"
          />
          {toolbar && <AgendaToolbar {...toolbar} />}
          <ScrollView
            ref={scrollViewRef}
            onContentSizeChange={onContentSizeChange}
            testID="agenda-scroll"
            style={{ flex: 1, minHeight: 0 }}
            key={toolbar?.calendarOpen ? 'calendar' : title}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={s.content}
          >
            {children}
            <Text style={s.note}>Datos de ejemplo</Text>
          </ScrollView>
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
  filtersButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  // Keep the calendar and list in place when filters change.
  filterActionRow: { minHeight: 20, alignItems: 'flex-end', paddingRight: 4 },
  clearFilters: { minHeight: 20, minWidth: 70, alignItems: 'center', justifyContent: 'center' },
  clearFiltersText: { color: colors.tealDark, fontSize: 9, lineHeight: 13 },
  content: { paddingHorizontal: 24, paddingBottom: 14 },
  footer: { alignSelf: 'center', minWidth: 190, maxWidth: '90%', flexShrink: 0, marginTop: 12, marginBottom: 8 },
  note: { textAlign: 'center', color: '#819BB6', fontSize: 11, marginTop: 22 },
});
