import React, { useEffect, useMemo, useRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { colors } from './ui';
import { parseDate } from '../domain/dates';

const ROW_HEIGHT = 38;
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const values = (count: number, start = 1) => Array.from({ length: count }, (_, index) => index + start);

function Wheel({ label, field, options, value, onChange, onMoving, format = String }: {
  label: string; field: string; options: number[]; value: number; onChange: (value: number) => void; onMoving: (moving: boolean) => void; format?: (value: number) => string;
}) {
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const control = useRef<React.ComponentRef<typeof View>>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const offset = useRef(0);
  const userScrolling = useRef(false);
  const index = Math.max(0, options.indexOf(value));
  const current = useRef({ options, value, onChange, onMoving });
  useEffect(() => { current.current = { options, value, onChange, onMoving }; }, [options, value, onChange, onMoving]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => scroll.current?.scrollTo({ y: index * ROW_HEIGHT, animated: false }));
    return () => { cancelAnimationFrame(frame); if (timer.current) clearTimeout(timer.current); };
  }, [index, options.length]);
  const settle = () => {
    if (timer.current) clearTimeout(timer.current);
    const state = current.current;
    const next = state.options[Math.max(0, Math.min(state.options.length - 1, Math.round(offset.current / ROW_HEIGHT)))];
    if (userScrolling.current && next !== undefined && next !== state.value) state.onChange(next);
    userScrolling.current = false;
    state.onMoving(false);
  };
  const recordOffset = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = event.nativeEvent.contentOffset.y;
    // Browser wheel/trackpad scrolling does not emit the native drag/momentum pair.
    if (Platform.OS === 'web' && userScrolling.current) {
      current.current.onMoving(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(settle, 140);
    }
  };
  const select = (next: number) => {
    if (timer.current) clearTimeout(timer.current);
    userScrolling.current = false;
    current.current.onMoving(false);
    current.current.onChange(next);
  };
  const adjust = (direction: number) => {
    const next = options[Math.max(0, Math.min(options.length - 1, index + direction))];
    if (next !== undefined) select(next);
  };
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = control.current as unknown as HTMLElement | null;
    const beginScroll = () => {
      userScrolling.current = true; current.current.onMoving(true);
      if (timer.current) clearTimeout(timer.current);
      // A wheel gesture at the first/last item may produce no scroll event.
      timer.current = setTimeout(settle, 180);
    };
    const keydown = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault(); event.stopPropagation();
      const state = current.current, position = state.options.indexOf(state.value);
      const next = state.options[Math.max(0, Math.min(state.options.length - 1, position + (event.key === 'ArrowUp' ? -1 : 1)))];
      if (next !== undefined) select(next);
    };
    node?.addEventListener('keydown', keydown);
    node?.addEventListener('wheel', beginScroll, { passive: true });
    node?.addEventListener('touchmove', beginScroll, { passive: true });
    return () => { node?.removeEventListener('keydown', keydown); node?.removeEventListener('wheel', beginScroll); node?.removeEventListener('touchmove', beginScroll); };
  }, []);
  return <View style={[s.column, field === 'month' && s.monthColumn]}>
    <View ref={control} testID={`history-filter-adjust-${field}`} accessible accessibilityRole="adjustable" tabIndex={0} accessibilityLabel={label} accessibilityValue={{ min: options[0], max: options[options.length - 1], now: value, text: format(value) }} accessibilityActions={[{ name: 'increment', label: `Siguiente ${label.toLowerCase()}` }, { name: 'decrement', label: `Anterior ${label.toLowerCase()}` }]} onAccessibilityAction={event => adjust(event.nativeEvent.actionName === 'increment' ? 1 : -1)} style={s.wheel}>
      <ScrollView ref={scroll} testID={`history-filter-wheel-${field}`} tabIndex={-1} focusable={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden snapToInterval={ROW_HEIGHT} decelerationRate="fast" showsVerticalScrollIndicator={false} nestedScrollEnabled bounces={false} scrollEventThrottle={16} onScroll={recordOffset} onScrollBeginDrag={() => { userScrolling.current = true; onMoving(true); }} onMomentumScrollBegin={() => { userScrolling.current = true; onMoving(true); if (timer.current) clearTimeout(timer.current); }} onMomentumScrollEnd={event => { recordOffset(event); settle(); }} onScrollEndDrag={event => { recordOffset(event); timer.current = setTimeout(settle, 180); }} onContentSizeChange={() => scroll.current?.scrollTo({ y: index * ROW_HEIGHT, animated: false })} contentContainerStyle={s.wheelContent}>
        {options.map(option => <Pressable key={option} testID={`history-filter-wheel-${field}-${option}`} accessible={false} tabIndex={-1} accessibilityRole="button" accessibilityLabel={`${label}: ${format(option)}`} accessibilityState={{ selected: option === value }} aria-pressed={option === value} onPress={() => select(option)} style={s.item}><Text numberOfLines={1} style={[s.itemText, option === value && s.itemSelected]}>{format(option)}</Text></Pressable>)}
      </ScrollView>
    </View>
  </View>;
}

export default function HistoryFilterDateWheel({ value, onChange, onBusyChange }: { value: string; onChange: (iso: string) => void; onBusyChange: (busy: boolean) => void }) {
  const moving = useRef(new Set<string>());
  const date = parseDate(value);
  const year = date.getFullYear(), month = date.getMonth() + 1, day = date.getDate();
  const days = useMemo(() => values(new Date(year, month, 0, 12).getDate()), [year, month]);
  const months = useMemo(() => values(12), []);
  const lastYear = Math.max(2100, new Date().getFullYear() + 10, year);
  const years = useMemo(() => values(lastYear - 1899, 1900), [lastYear]);
  function change(field: 'day' | 'month' | 'year', selected: number) {
    const nextYear = field === 'year' ? selected : year, nextMonth = field === 'month' ? selected : month;
    const nextDay = Math.min(field === 'day' ? selected : day, new Date(nextYear, nextMonth, 0, 12).getDate());
    onChange(`${nextYear}-${String(nextMonth).padStart(2, '0')}-${String(nextDay).padStart(2, '0')}`);
  }
  function motion(field: string, active: boolean) {
    if (active) moving.current.add(field); else moving.current.delete(field);
    onBusyChange(moving.current.size > 0);
  }
  return <View testID="history-filter-date-wheel" style={s.container}>
    <View pointerEvents="none" style={s.highlight} />
    <Wheel label="Día" field="day" options={days} value={day} onChange={next => change('day', next)} onMoving={active => motion('day', active)} />
    <Wheel label="Mes" field="month" options={months} value={month} format={next => MONTHS[next - 1]} onChange={next => change('month', next)} onMoving={active => motion('month', active)} />
    <Wheel label="Año" field="year" options={years} value={year} onChange={next => change('year', next)} onMoving={active => motion('year', active)} />
  </View>;
}

const s = StyleSheet.create({
  container: { flexDirection: 'row', height: ROW_HEIGHT * 3, width: '100%', position: 'relative' },
  highlight: { position: 'absolute', top: ROW_HEIGHT, height: ROW_HEIGHT, left: 0, right: 0, borderRadius: 9, backgroundColor: '#DDF3EF' },
  column: { flex: 1, minWidth: 0 },
  monthColumn: { flex: 1.7 },
  wheel: { height: ROW_HEIGHT * 3, overflow: 'hidden' },
  wheelContent: { paddingVertical: ROW_HEIGHT },
  item: { height: ROW_HEIGHT, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 2 },
  itemText: { color: '#929BA8', fontSize: 14, lineHeight: 21 },
  itemSelected: { color: colors.navy, fontWeight: '600' },
});

