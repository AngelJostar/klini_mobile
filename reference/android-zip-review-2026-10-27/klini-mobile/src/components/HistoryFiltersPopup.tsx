import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, FlatList, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, Icon } from './ui';
import HistoryFilterDateWheel from './HistoryFilterDateWheel';
import { effectiveSelectedRecordTypes, emptyHistoryFilters, filterDateToISO, historyDatePresetLabel, resolveHistoryDateRange, type HistoryDatePreset, type HistoryFilters } from '../domain/historyFilters';
import { parseDate, todayISO } from '../domain/dates';
import { specialtySearchKey } from '../domain/medicalSpecialties';
import { clinicalTypeLabel, clinicalTypeOptions as recordTypes } from '../domain/clinicalRecordTypes';
import type { ClinicalRecord } from '../domain/types';

type Step = 'main' | 'date' | 'interval' | 'specialty' | 'institution' | 'condition' | 'recordType' | 'order';
type ListStep = Exclude<Step, 'main' | 'date' | 'interval'>;
type ListOption = { value: string; label: string };
const datePresets: HistoryDatePreset[] = ['any', 'today', 'last7', 'last30', 'year', 'custom'];
const isListStep = (step: Step): step is ListStep => step !== 'main' && step !== 'date' && step !== 'interval';
const allLabel = (step: ListStep) => step === 'specialty' ? 'Todas' : step === 'condition' ? 'Todos los padecimientos' : step === 'recordType' ? 'Todos' : 'Cualquiera';
const copyFilters = (filters: HistoryFilters): HistoryFilters => ({ ...filters, ...(filters.recordTypes ? { recordTypes: [...filters.recordTypes] } : {}) });
const datePreset = (filters: HistoryFilters): HistoryDatePreset => filters.datePreset ?? (filters.from || filters.to ? 'custom' : 'any');
type DateRange = Pick<HistoryFilters, 'from' | 'to'>;
const shortDate = (iso: string) => parseDate(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/\./g, '');
const dateError = ({ from, to }: DateRange) => {
  if ([from, to].some(value => value && filterDateToISO(value.split('-').reverse().join('/')) === null)) return 'Selecciona fechas válidas.';
  return from && to && from > to ? 'La fecha Desde debe ser anterior o igual a Hasta.' : '';
};

const selectedTypesLabel = (filters: HistoryFilters) => {
  const types = effectiveSelectedRecordTypes(filters);
  return types.length === 0 ? 'Todos' : types.length === 1 ? clinicalTypeLabel(types[0]) : `${types.length} seleccionados`;
};
const dateLabel = (filters: HistoryFilters) => datePreset(filters) === 'custom' ? rangeLabel(filters) : historyDatePresetLabel(datePreset(filters));
const SelectionCircle = ({ checked }: { checked: boolean }) => <View style={[s.circle, checked && s.circleChecked]}>{checked && <Icon name="check" size={17} color="white" />}</View>;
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
export default function HistoryFiltersPopup({ value, specialties, institutions, conditions = [], getResultCount, onApply, onClose }: {
  value: HistoryFilters; specialties: string[]; institutions: string[];
  conditions?: string[];
  getResultCount?: (draft: HistoryFilters) => number;
  onApply: (filters: HistoryFilters) => void; onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const [draft, setDraft] = useState<HistoryFilters>(() => copyFilters({ ...emptyHistoryFilters, ...value }));
  const [selection, setSelection] = useState<HistoryFilters>(() => copyFilters({ ...emptyHistoryFilters, ...value }));
  const [step, setStep] = useState<Step>('main');
  const [dates, setDates] = useState<DateRange>({ from: value.from, to: value.to });
  const [dateField, setDateField] = useState<keyof DateRange>('from');
  const [datesBusy, setDatesBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const card = useRef<React.ComponentRef<typeof View>>(null);
  const compact = height < 500;
  const cardHeight = Math.min(600, Math.max(0, (height - insets.top - insets.bottom) * .78));
  const closeSelection = () => { Keyboard.dismiss(); setDatesBusy(false); setError(''); setQuery(''); setStep('main'); };
  const leave = () => {
    Keyboard.dismiss();
    if (step === 'main') onClose();
    else if (step === 'interval') { setDatesBusy(false); setError(''); setStep('date'); }
    else closeSelection();
  };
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

  const catalog = useMemo<ListOption[]>(() => {
    if (!isListStep(step)) return [];
    if (step === 'order') return [{ value: 'recent', label: 'Más recientes' }, { value: 'oldest', label: 'Más antiguos' }];
    if (step === 'recordType') return [{ value: '', label: allLabel(step) }, ...recordTypes.map(type => ({ value: type, label: clinicalTypeLabel(type) }))];
    const source = step === 'specialty' ? specialties : step === 'institution' ? institutions : conditions;
    const values = [...new Set([...source, selection[step] ?? ''].filter(option => !!option.trim()))].sort((a, b) => a.localeCompare(b, 'es'));
    return [{ value: '', label: allLabel(step) }, ...values.map(option => ({ value: option, label: option }))];
  }, [step, specialties, institutions, conditions, selection]);
  const listStep = isListStep(step) ? step : null;
  const searchable = !!listStep && listStep !== 'order' && listStep !== 'recordType' && catalog.length > 9;
  const options = searchable ? catalog.filter(option => !option.value || specialtySearchKey(option.label).includes(specialtySearchKey(query))) : catalog;
  const selectedTypes = effectiveSelectedRecordTypes(selection);
  const selectedOption = listStep ? selection[listStep] ?? (listStep === 'order' ? 'recent' : '') : '';
  const count = getResultCount?.(draft);
  const applyLabel = count === undefined ? 'Ver registros' : `Ver ${count} ${count === 1 ? 'registro' : 'registros'}`;
  function chooseOption(option: string) {
    if (!isListStep(step)) return;
    if (step === 'order') {
      if (option !== 'recent' && option !== 'oldest') return;
      setSelection(current => ({ ...current, order: option }));
    } else if (step === 'recordType') {
      const recordType = recordTypes.find(type => type === option);
      if (option && !recordType) return;
      setSelection(current => {
        const types = effectiveSelectedRecordTypes(current);
        return { ...current, recordType: '', recordTypes: !recordType ? [] : types.includes(recordType) ? types.filter(type => type !== recordType) : [...types, recordType] };
      });
    } else setSelection(current => ({ ...current, [step]: option }));
  }
  function open(next: Exclude<Step, 'main' | 'interval'>) {
    Keyboard.dismiss(); setError(''); setQuery('');
    setSelection(copyFilters(draft));
    setStep(next);
  }
  function finishSelection() {
    if (step === 'date') {
      const problem = dateError(resolveHistoryDateRange(selection));
      if (problem) { setError(problem); return; }
      setDraft(current => ({ ...current, datePreset: datePreset(selection), from: selection.from, to: selection.to }));
    } else if (step === 'recordType') setDraft(current => ({ ...current, recordType: '', recordTypes: [...selectedTypes] }));
    else if (step === 'order') setDraft(current => ({ ...current, order: selection.order ?? 'recent' }));
    else if (isListStep(step)) setDraft(current => ({ ...current, [step]: selection[step] ?? '' }));
    closeSelection();
  }
  function openInterval() {
    Keyboard.dismiss(); setError(''); setDatesBusy(false); setDateField('from');
    setDates(datePreset(selection) === 'custom' ? { from: selection.from, to: selection.to } : resolveHistoryDateRange(selection));
    setStep('interval');
  }
  function apply() {
    const problem = dateError(resolveHistoryDateRange(draft));
    if (problem) { setError(problem); return; }
    Keyboard.dismiss(); onApply(copyFilters(draft));
  }
  function finishDates() {
    if (datesBusy) return;
    const problem = dateError(dates);
    if (problem) { setError(problem); return; }
    setSelection(current => ({ ...current, ...dates, datePreset: dates.from || dates.to ? 'custom' : 'any' }));
    setError(''); setStep('date');
  }
  function selectDateField(field: keyof DateRange) {
    setDateField(field); setError('');
    setDates(current => ({ ...current, [field]: current[field] || current.from || current.to || todayISO() }));
  }
  function mainRow(field: Exclude<Step, 'main' | 'interval'>, label: string, summary: string, active: boolean, icon: React.ReactNode) {
    return <Pressable testID={`filter-${field}`} accessibilityRole="button" accessibilityLabel={`${label}: ${summary}`} onPress={() => open(field)} style={({ pressed }) => [s.row, pressed && s.pressed]}>
      <View style={s.rowIcon}>{icon}</View>
      <Text style={s.rowLabel}>{label}</Text>
      <Text numberOfLines={field === 'recordType' ? 3 : 2} style={[s.rowValue, active && s.activeValue]}>{summary}</Text>
      <Icon name="chevronRight" size={17} color="#536C83" />
    </Pressable>;
  }
  const title = step === 'main' ? 'Filtros' : step === 'date' ? 'Fecha' : step === 'interval' ? 'Elegir intervalo' : step === 'specialty' ? 'Especialidad'
    : step === 'institution' ? 'Institución' : step === 'condition' ? 'Padecimiento' : step === 'recordType' ? 'Tipo de registro' : 'Orden';
  const searchLabel = step === 'specialty' ? 'Buscar especialidad' : step === 'institution' ? 'Buscar institución u hospital'
    : step === 'condition' ? 'Buscar padecimiento' : 'Buscar tipo de registro';
  const emptyLabel = query ? 'No se encontraron resultados.' : step === 'specialty' ? 'Aún no hay especialidades en tu historial.'
    : step === 'institution' ? 'Aún no hay instituciones en tu historial.' : 'Aún no hay padecimientos asociados a tus registros.';
  return <View testID="history-filter-overlay" style={s.overlay}>
    <Pressable testID="history-filter-backdrop" accessibilityRole="button" accessibilityLabel={step === 'main' ? 'Cerrar filtros sin aplicar' : 'Volver a filtros sin cambiar selección'} onPress={leave} style={StyleSheet.absoluteFill} />
    <KeyboardAvoidingView pointerEvents="box-none" behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={s.keyboard}>
      <View pointerEvents="box-none" style={[s.position, { paddingHorizontal: width < 360 ? 16 : 20, paddingTop: Math.max(insets.top, 12), paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View ref={card} role="dialog" aria-modal accessibilityViewIsModal accessibilityLabel={title} onAccessibilityEscape={leave} testID="history-filter-panel" style={[s.card, { height: cardHeight }, compact && s.compactCard]}>
          <View testID={step === 'main' ? 'history-filter-main' : 'history-filter-selector'} style={s.surface}>
            <View style={s.header}>
              {step !== 'main' && <Pressable testID="history-filter-selector-close" accessibilityRole="button" accessibilityLabel={step === 'interval' ? 'Volver a fechas sin cambiar intervalo' : 'Volver a filtros sin cambiar selección'} onPress={leave} style={s.back}><Icon name="back" size={21} /></Pressable>}
              <Text accessibilityRole="header" style={[s.title, step !== 'main' && s.subTitle]}>{title}</Text>
              <Pressable testID="history-filter-close" accessibilityRole="button" accessibilityLabel="Cerrar filtros sin aplicar" onPress={() => { Keyboard.dismiss(); onClose(); }} style={({ pressed }) => [s.close, pressed && s.pressed]}><View style={s.closeCircle}><Icon name="close" size={22} /></View></Pressable>
            </View>
            {step === 'main' && <>
              <ScrollView style={s.scroll} showsVerticalScrollIndicator={false} contentContainerStyle={s.mainContent}>
                {mainRow('condition', 'Padecimiento', draft.condition || 'Todos', !!draft.condition, <Icon name="heart" size={20} color={colors.tealDark} />)}
                {mainRow('recordType', 'Tipo de registro', selectedTypesLabel(draft), effectiveSelectedRecordTypes(draft).length > 0, <Icon name="file" size={20} color={colors.tealDark} />)}
                {mainRow('date', 'Fecha', dateLabel(draft), !!resolveHistoryDateRange(draft).from || !!resolveHistoryDateRange(draft).to, <Icon name="calendar" size={20} color={colors.tealDark} />)}
                {mainRow('specialty', 'Especialidad', draft.specialty || 'Todas', !!draft.specialty, <FontAwesome name="stethoscope" size={21} color={colors.tealDark} />)}
                {mainRow('institution', 'Institución u hospital', draft.institution || 'Cualquiera', !!draft.institution, <FontAwesome name="hospital-o" size={21} color={colors.tealDark} />)}
                {mainRow('order', 'Orden', draft.order === 'oldest' ? 'Más antiguos' : 'Más recientes', draft.order === 'oldest', <Icon name="swap-vertical" size={20} color={colors.tealDark} />)}
                {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
              </ScrollView>
              <View style={[s.footer, compact && s.compactFooter]}>
                <Pressable testID="history-filter-done" accessibilityRole="button" accessibilityLabel={applyLabel} onPress={apply} style={({ pressed }) => [s.apply, pressed && s.pressed]}><Text style={s.applyText}>{applyLabel}</Text></Pressable>
                <Pressable testID="history-filter-reset" accessibilityRole="button" accessibilityLabel="Limpiar filtros del borrador" onPress={() => { setDraft(copyFilters(emptyHistoryFilters)); setError(''); }} style={s.clear}><Text style={s.clearText}>Limpiar</Text></Pressable>
              </View>
            </>}
            {step === 'date' && <>
              <ScrollView testID="history-filter-date-presets" style={s.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                {datePresets.map(preset => {
                  const checked = datePreset(selection) === preset;
                  return <Pressable key={preset} testID={`history-filter-date-preset-${preset}`} accessibilityRole={preset === 'custom' ? 'button' : 'radio'} accessibilityState={preset === 'custom' ? { selected: checked } : { checked }} aria-checked={preset === 'custom' ? undefined : checked} accessibilityLabel={historyDatePresetLabel(preset)} onPress={() => { if (preset === 'custom') openInterval(); else { setSelection(current => ({ ...current, datePreset: preset })); setError(''); } }} style={({ pressed }) => [s.option, pressed && s.pressed]}>
                    <View style={s.optionText}><Text style={s.optionLabel}>{historyDatePresetLabel(preset)}</Text>{preset === 'custom' && checked && !!(selection.from || selection.to) && <Text style={s.optionCaption}>{rangeLabel(selection)}</Text>}</View>
                    {preset === 'custom' ? <Icon name="chevronRight" size={18} color="#536C83" /> : <SelectionCircle checked={checked} />}
                  </Pressable>;
                })}
                {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
              </ScrollView>
              <View style={s.dateFooter}><Pressable testID="history-filter-selection-done" accessibilityRole="button" accessibilityLabel="Listo, conservar fecha en el borrador" onPress={finishSelection} style={({ pressed }) => [s.apply, pressed && s.pressed]}><Text style={s.applyText}>Listo</Text></Pressable></View>
            </>}
            {step === 'interval' && <>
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
            {listStep && <>
              {searchable && <View style={s.search}><Icon name="search" size={17} color="#61788E" /><TextInput testID={`${step}-catalog-search`} accessibilityLabel={searchLabel} placeholder={step === 'institution' ? 'Buscar institución' : searchLabel} placeholderTextColor="#758A9E" value={query} onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" returnKeyType="search" style={s.searchInput} />{!!query && <Pressable testID="history-filter-search-clear" accessibilityRole="button" accessibilityLabel="Borrar búsqueda" onPress={() => setQuery('')} style={s.searchClear}><Icon name="close" size={15} color="#61788E" /></Pressable>}</View>}
              <FlatList testID="filter-options-scroll" style={s.optionScroll} keyboardShouldPersistTaps="handled" data={options} keyExtractor={option => option.value ? `value-${option.value}` : 'all'} showsVerticalScrollIndicator renderItem={({ item: option }) => {
                const checked = listStep === 'recordType' ? option.value ? selectedTypes.includes(option.value as ClinicalRecord['type']) : selectedTypes.length === 0 : selectedOption === option.value;
                return <Pressable testID={`history-filter-option-${option.value || 'all'}`} accessibilityRole={listStep === 'recordType' ? 'checkbox' : 'radio'} accessibilityLabel={option.label} accessibilityState={{ checked }} aria-checked={checked} onPress={() => chooseOption(option.value)} style={({ pressed }) => [s.option, pressed && s.pressed]}><Text style={s.optionLabel}>{option.label}</Text><SelectionCircle checked={checked} /></Pressable>;
              }} ListFooterComponent={step !== 'order' && step !== 'recordType' && options.length === 1 ? <Text testID="history-filter-empty" style={s.empty}>{emptyLabel}</Text> : undefined} />
              <View style={s.dateFooter}><Pressable testID="history-filter-selection-done" accessibilityRole="button" accessibilityLabel="Listo, conservar selección en el borrador" onPress={finishSelection} style={({ pressed }) => [s.apply, pressed && s.pressed]}><Text style={s.applyText}>Listo</Text></Pressable></View>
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
  surface: { flex: 1, minHeight: 0 },
  header: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 2, marginBottom: 8, flexShrink: 0 },
  title: { flex: 1, color: colors.navy, fontSize: 22, lineHeight: 28, fontWeight: '600' },
  subTitle: { fontSize: 20, lineHeight: 26 },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  closeCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#EDF2F7', alignItems: 'center', justifyContent: 'center' },
  back: { width: 48, height: 48, alignItems: 'flex-start', justifyContent: 'center' },
  scroll: { flex: 1, minHeight: 0 },
  mainContent: { paddingTop: 2 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E5ECF1', paddingVertical: 8 },
  rowIcon: { width: 24, alignItems: 'center' },
  rowLabel: { flex: 1, flexShrink: 1, color: colors.navy, fontSize: 14, lineHeight: 20, fontWeight: '500' },
  rowValue: { maxWidth: '44%', flexShrink: 1, color: '#7B8798', fontSize: 14, lineHeight: 20, textAlign: 'right' },
  activeValue: { color: colors.tealDark },
  footer: { alignItems: 'center', paddingTop: 16, paddingBottom: 0, flexShrink: 0 },
  compactFooter: { paddingTop: 8 },
  apply: { minWidth: 190, maxWidth: '100%', minHeight: 48, borderRadius: 26, backgroundColor: colors.tealDark, paddingHorizontal: 24, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  applyText: { color: 'white', fontWeight: '600', fontSize: 14, lineHeight: 20 },
  clear: { minHeight: 48, marginTop: 4, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  clearText: { color: '#60768F', fontSize: 14, lineHeight: 20 },
  dateRows: { marginBottom: 12 },
  dateRow: { minHeight: 48, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 9, borderBottomColor: '#E5ECF1', borderBottomWidth: StyleSheet.hairlineWidth },
  dateLabel: { flex: 1, color: colors.navy, fontSize: 14, fontWeight: '600' },
  dateValue: { color: colors.navy, fontSize: 14 },
  selected: { backgroundColor: '#DDF3EF', borderBottomColor: 'transparent' },
  dateClear: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  dateFooter: { paddingTop: 16, paddingBottom: 4, alignItems: 'center', flexShrink: 0 },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18, paddingTop: 10, paddingHorizontal: 3 },
  search: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, minHeight: 48, borderRadius: 13, backgroundColor: '#EFF4F7', gap: 8, marginBottom: 12, flexShrink: 0 },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 10, color: colors.navy, fontSize: 14, lineHeight: 20 },
  searchClear: { width: 32, height: 48, justifyContent: 'center', alignItems: 'center' },
  optionScroll: { flex: 1, minHeight: 0 },
  option: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E5ECF1' },
  optionText: { flex: 1, minWidth: 0 },
  optionLabel: { flex: 1, color: colors.navy, fontSize: 14, lineHeight: 20 },
  optionCaption: { color: colors.tealDark, fontSize: 12, lineHeight: 18, paddingTop: 3 },
  circle: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.4, borderColor: '#C2CBD3', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  circleChecked: { backgroundColor: colors.teal, borderColor: colors.teal },
  empty: { padding: 12, color: '#698097', fontSize: 13, lineHeight: 20 },
  pressed: { opacity: .65 },
});
