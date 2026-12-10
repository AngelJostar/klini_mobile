import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, FlatList, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, Icon } from './ui';
import HistoryFilterDateWheel from './HistoryFilterDateWheel';
import { emptyHistoryFilters, filterDateToISO, type HistoryFilters } from '../domain/historyFilters';
import { parseDate, todayISO } from '../domain/dates';
import { specialtySearchKey } from '../domain/medicalSpecialties';

type Step = 'main' | 'date' | 'specialty' | 'institution';
type DateRange = Pick<HistoryFilters, 'from' | 'to'>;
const shortDate = (iso: string) => parseDate(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/\./g, '');
const dateError = ({ from, to }: DateRange) => {
  if ([from, to].some(value => value && filterDateToISO(value.split('-').reverse().join('/')) === null)) return 'Selecciona fechas válidas.';
  return from && to && from > to ? 'La fecha Desde debe ser anterior o igual a Hasta.' : '';
};
const rangeLabel = ({ from, to }: DateRange) => {
  if (from && to) {
    if (from === to) return shortDate(from);
    const start = parseDate(from), end = parseDate(to);
    if (from.slice(0, 7) === to.slice(0, 7)) return `${start.getDate()}–${shortDate(to)}`;
    if (start.getFullYear() === end.getFullYear()) return `${start.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }).replace(/\./g, '')} – ${shortDate(to)}`;
    return `${shortDate(from)} – ${shortDate(to)}`;
  }
  return from ? `Desde ${shortDate(from)}` : to ? `Hasta ${shortDate(to)}` : 'Cualquier fecha';
};

/** Sibling overlay inside the route's existing native modal. All edits remain local until Apply. */
export default function HistoryFiltersPopup({ value, specialties, institutions, onApply, onClose }: {
  value: HistoryFilters; specialties: string[]; institutions: string[];
  onApply: (filters: HistoryFilters) => void; onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const [draft, setDraft] = useState<HistoryFilters>(() => ({ ...value }));
  const [step, setStep] = useState<Step>('main');
  const [dates, setDates] = useState<DateRange>({ from: value.from, to: value.to });
  const [dateField, setDateField] = useState<keyof DateRange>('from');
  const [datesBusy, setDatesBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const card = useRef<React.ComponentRef<typeof View>>(null);
  const navigation = useRef({ step, onClose });
  useEffect(() => { navigation.current = { step, onClose }; }, [step, onClose]);
  const compact = height < 500;
  const closeSelection = () => { Keyboard.dismiss(); setDatesBusy(false); setError(''); setQuery(''); setStep('main'); };
  const leave = () => { Keyboard.dismiss(); if (navigation.current.step === 'main') navigation.current.onClose(); else closeSelection(); };
  const leaveRef = useRef(leave);
  useEffect(() => { leaveRef.current = leave; });

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => { if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { leaveRef.current(); return true; });
    if (Platform.OS !== 'web') {
      const frame = requestAnimationFrame(() => { if (card.current) AccessibilityInfo.sendAccessibilityEvent(card.current, 'focus'); });
      return () => { subscription.remove(); cancelAnimationFrame(frame); };
    }
    const node = card.current as unknown as HTMLElement | null;
    const frame = requestAnimationFrame(() => node?.querySelector<HTMLElement>('[data-testid="history-filter-close"], [data-testid="history-filter-selector-close"]')?.focus({ preventScroll: true }));
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); leaveRef.current(); return; }
      if (event.key !== 'Tab' || !node) return;
      const controls = Array.from(node.querySelectorAll<HTMLElement>('button,input,[tabindex="0"]')).filter(element => element.tabIndex >= 0 && element.getClientRects().length && element.getAttribute('aria-disabled') !== 'true' && !element.hasAttribute('disabled'));
      const first = controls[0], last = controls[controls.length - 1];
      if (!node.contains(document.activeElement)) { event.preventDefault(); (event.shiftKey ? last : first)?.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    window.addEventListener('keydown', keydown, true);
    return () => { subscription.remove(); cancelAnimationFrame(frame); window.removeEventListener('keydown', keydown, true); };
  }, [step]);

  const options = useMemo(() => {
    if (step !== 'specialty' && step !== 'institution') return [];
    const source = step === 'specialty' ? specialties : institutions;
    return [...new Set([...source, draft[step]].filter(option => !!option.trim()))].sort((a, b) => a.localeCompare(b, 'es')).filter(option => specialtySearchKey(option).includes(specialtySearchKey(query)));
  }, [step, specialties, institutions, draft, query]);
  function open(next: Exclude<Step, 'main'>) {
    Keyboard.dismiss(); setError(''); setQuery('');
    if (next === 'date') { setDates({ from: draft.from, to: draft.to }); setDateField('from'); setDatesBusy(false); }
    setStep(next);
  }
  function apply() {
    const problem = dateError(draft);
    if (problem) { setError(problem); return; }
    Keyboard.dismiss(); onApply({ ...draft });
  }
  function finishDates() {
    if (datesBusy) return;
    const problem = dateError(dates);
    if (problem) { setError(problem); return; }
    setDraft(current => ({ ...current, ...dates })); closeSelection();
  }
  function selectDateField(field: keyof DateRange) {
    setDateField(field); setError('');
    setDates(current => ({ ...current, [field]: current[field] || current.from || current.to || todayISO() }));
  }
  function mainRow(field: Exclude<Step, 'main'>, label: string, selection: string, icon: React.ReactNode) {
    return <Pressable testID={`filter-${field}`} accessibilityRole="button" accessibilityLabel={`${label}: ${selection}`} onPress={() => open(field)} style={({ pressed }) => [s.row, compact && s.compactRow, pressed && s.pressed]}>
      <View style={s.rowIcon}>{icon}</View>
      <Text style={[s.rowLabel, width < 360 && s.smallLabel]}>{label}</Text>
      <Text numberOfLines={2} style={s.rowValue}>{selection}</Text>
      <Icon name="chevronRight" size={19} color="#536C83" />
    </Pressable>;
  }
  const title = step === 'main' ? 'Filtros' : step === 'date' ? 'Fecha' : step === 'specialty' ? 'Especialidad' : 'Institución u hospital';
  const isList = step === 'specialty' || step === 'institution';
  return <View testID="history-filter-overlay" style={s.overlay}>
    <Pressable testID="history-filter-backdrop" accessibilityRole="button" accessibilityLabel={step === 'main' ? 'Cerrar filtros sin aplicar' : 'Volver a filtros sin cambiar selección'} onPress={leave} style={StyleSheet.absoluteFill} />
    <KeyboardAvoidingView pointerEvents="box-none" behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={s.keyboard}>
      <View pointerEvents="box-none" style={[s.position, { paddingHorizontal: width < 360 ? 16 : 22, paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View ref={card} role="dialog" aria-modal accessibilityViewIsModal accessibilityLabel={title} onAccessibilityEscape={leave} testID="history-filter-panel" style={[s.card, isList && s.listCard, compact && s.compactCard]}>
          <View testID={step === 'main' ? 'history-filter-main' : 'history-filter-selector'} style={s.surface}>
            <View style={s.header}>
              {step !== 'main' && <Pressable testID="history-filter-selector-close" accessibilityRole="button" accessibilityLabel="Volver a filtros sin cambiar selección" onPress={closeSelection} style={s.back}><Icon name="back" size={21} /></Pressable>}
              <Text accessibilityRole="header" style={[s.title, step !== 'main' && s.subTitle]}>{title}</Text>
              {step === 'main' && <Pressable testID="history-filter-close" accessibilityRole="button" accessibilityLabel="Cerrar filtros sin aplicar" onPress={() => { Keyboard.dismiss(); onClose(); }} style={({ pressed }) => [s.close, pressed && s.pressed]}><Icon name="close" size={22} /></Pressable>}
            </View>
            {step === 'main' && <>
              <ScrollView style={s.scroll} showsVerticalScrollIndicator={false} contentContainerStyle={s.mainContent}>
                {mainRow('date', 'Fecha', rangeLabel(draft), <Icon name="calendar" size={24} color={colors.tealDark} />)}
                {mainRow('specialty', 'Especialidad', draft.specialty || 'Todas', <FontAwesome name="stethoscope" size={26} color={colors.tealDark} />)}
                {mainRow('institution', 'Institución u hospital', draft.institution || 'Cualquiera', <FontAwesome name="hospital-o" size={25} color={colors.tealDark} />)}
                {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
              </ScrollView>
              <View style={[s.footer, compact && s.compactFooter]}>
                <Pressable testID="history-filter-done" accessibilityRole="button" accessibilityLabel="Aplicar filtros" onPress={apply} style={({ pressed }) => [s.apply, pressed && s.pressed]}><Text style={s.applyText}>Aplicar filtros</Text></Pressable>
                <Pressable testID="history-filter-reset" accessibilityRole="button" accessibilityLabel="Limpiar filtros del borrador" onPress={() => { setDraft({ ...emptyHistoryFilters }); setError(''); }} style={s.clear}><Text style={s.clearText}>Limpiar</Text></Pressable>
              </View>
            </>}
            {step === 'date' && <>
              <ScrollView style={s.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                <View style={s.dateRows}>{(['from', 'to'] as const).map(field => <Pressable key={field} testID={`filter-${field}`} accessibilityRole="button" disabled={datesBusy} accessibilityState={{ selected: dateField === field, disabled: datesBusy }} accessibilityLabel={`${field === 'from' ? 'Desde' : 'Hasta'}: ${dates[field] ? shortDate(dates[field]) : 'Elegir fecha'}`} onPress={() => selectDateField(field)} style={[s.dateRow, dateField === field && s.selected]}>
                  <Text style={s.dateLabel}>{field === 'from' ? 'Desde' : 'Hasta'}</Text><Text style={s.dateValue}>{dates[field] ? shortDate(dates[field]) : 'Elegir fecha'}</Text><Icon name="chevronRight" size={17} color="#536C83" />
                </Pressable>)}</View>
                <HistoryFilterDateWheel key={dateField} value={dates[dateField] || todayISO()} onChange={iso => { setDates(current => ({ ...current, [dateField]: iso })); setError(''); }} onBusyChange={setDatesBusy} />
                {!!error && <Text testID="history-filter-date-error" accessibilityRole="alert" style={s.error}>{error}</Text>}
                <Pressable testID="history-filter-dates-clear" accessibilityRole="button" disabled={datesBusy} accessibilityLabel="Quitar las fechas del borrador" onPress={() => { setDates({ from: '', to: '' }); setError(''); }} style={[s.dateClear, datesBusy && s.pressed]}><Text style={s.clearText}>Quitar fechas</Text></Pressable>
              </ScrollView>
              <View style={s.dateFooter}><Pressable testID="history-filter-dates-done" accessibilityRole="button" disabled={datesBusy} accessibilityState={{ disabled: datesBusy, busy: datesBusy }} accessibilityLabel="Listo, conservar fechas en el borrador" onPress={finishDates} style={({ pressed }) => [s.apply, (pressed || datesBusy) && s.pressed]}><Text style={s.applyText}>Listo</Text></Pressable></View>
            </>}
            {isList && <>
              <View style={s.search}><Icon name="search" size={17} color="#61788E" /><TextInput testID={step === 'specialty' ? 'specialty-catalog-search' : 'institution-catalog-search'} accessibilityLabel={step === 'specialty' ? 'Buscar especialidad' : 'Buscar institución u hospital'} placeholder={step === 'specialty' ? 'Buscar especialidad' : 'Buscar institución'} placeholderTextColor="#758A9E" value={query} onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" returnKeyType="search" style={s.searchInput} />{!!query && <Pressable testID="history-filter-search-clear" accessibilityRole="button" accessibilityLabel="Borrar búsqueda" onPress={() => setQuery('')} style={s.searchClear}><Icon name="close" size={15} color="#61788E" /></Pressable>}</View>
              <FlatList testID="filter-options-scroll" style={s.optionScroll} keyboardShouldPersistTaps="handled" data={['', ...options]} keyExtractor={option => option || 'all'} showsVerticalScrollIndicator renderItem={({ item: option }) => <Pressable testID={`history-filter-option-${option || 'all'}`} accessibilityRole="button" accessibilityLabel={option || (step === 'specialty' ? 'Todas' : 'Cualquiera')} accessibilityState={{ selected: draft[step] === option }} aria-pressed={draft[step] === option} onPress={() => { setDraft(current => ({ ...current, [step]: option })); closeSelection(); }} style={({ pressed }) => [s.option, draft[step] === option && s.selected, pressed && s.pressed]}><Text style={s.optionLabel}>{option || (step === 'specialty' ? 'Todas' : 'Cualquiera')}</Text>{draft[step] === option && <Icon name="check" size={20} color={colors.tealDark} />}</Pressable>} ListFooterComponent={!options.length ? <Text testID="history-filter-empty" style={s.empty}>{query ? 'No se encontraron resultados.' : step === 'specialty' ? 'Aún no hay especialidades en tu historial.' : 'Aún no hay instituciones en tu historial.'}</Text> : undefined} />
            </>}
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  </View>;
}

const s = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 60, backgroundColor: 'rgba(8,36,65,.34)' },
  keyboard: { flex: 1 },
  position: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  card: { width: '100%', maxWidth: 390, maxHeight: '100%', flexShrink: 1, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 26, backgroundColor: 'white', boxShadow: '0 16px 42px rgba(8,36,65,.20)' },
  compactCard: { paddingVertical: 8 },
  listCard: { height: 420 },
  surface: { flexShrink: 1, minHeight: 0 },
  header: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 2, marginBottom: 8, flexShrink: 0 },
  title: { flex: 1, color: colors.navy, fontSize: 26, lineHeight: 32, fontWeight: '700' },
  subTitle: { fontSize: 19, lineHeight: 25 },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#EDF2F7', alignItems: 'center', justifyContent: 'center' },
  back: { width: 44, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  scroll: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  mainContent: { paddingTop: 2 },
  row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: '#E5ECF1', paddingVertical: 12 },
  compactRow: { minHeight: 60, paddingVertical: 8 },
  rowIcon: { width: 27, alignItems: 'center' },
  rowLabel: { flex: 1, flexShrink: 1, color: colors.navy, fontSize: 16, lineHeight: 22, fontWeight: '600' },
  smallLabel: { fontSize: 14, lineHeight: 19 },
  rowValue: { maxWidth: '42%', flexShrink: 1, color: '#59718A', fontSize: 14, lineHeight: 20 },
  footer: { alignItems: 'center', paddingTop: 24, paddingBottom: 0, flexShrink: 0 },
  compactFooter: { paddingTop: 14 },
  apply: { minHeight: 44, borderRadius: 24, backgroundColor: '#008C88', paddingHorizontal: 27, alignItems: 'center', justifyContent: 'center' },
  applyText: { color: 'white', fontWeight: '600', fontSize: 15, lineHeight: 21 },
  clear: { minHeight: 44, marginTop: 6, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  clearText: { color: '#60768F', fontSize: 14, lineHeight: 20 },
  dateRows: { marginBottom: 15 },
  dateRow: { minHeight: 45, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 9, borderBottomColor: '#E5ECF1', borderBottomWidth: StyleSheet.hairlineWidth },
  dateLabel: { flex: 1, color: colors.navy, fontSize: 14, fontWeight: '600' },
  dateValue: { color: colors.navy, fontSize: 14 },
  selected: { backgroundColor: '#DDF3EF', borderBottomColor: 'transparent' },
  dateClear: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  dateFooter: { paddingTop: 10, paddingBottom: 4, alignItems: 'center', flexShrink: 0 },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18, paddingTop: 10, paddingHorizontal: 3 },
  search: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, minHeight: 42, borderRadius: 13, backgroundColor: '#EFF4F7', gap: 8, marginBottom: 12, flexShrink: 0 },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 10, color: colors.navy, fontSize: 13, lineHeight: 18 },
  searchClear: { width: 28, height: 36, justifyContent: 'center', alignItems: 'center' },
  optionScroll: { flexGrow: 1, flexShrink: 1, minHeight: 0 },
  option: { minHeight: 47, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 11, paddingVertical: 11, borderRadius: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E5ECF1' },
  optionLabel: { flex: 1, color: colors.navy, fontSize: 14, lineHeight: 21 },
  empty: { padding: 12, color: '#698097', fontSize: 13, lineHeight: 20 },
  pressed: { opacity: .65 },
});
