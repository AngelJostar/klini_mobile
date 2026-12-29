import React, { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import ArchivePopup from './ArchivePopup';
import DoctorDemoDetails from './DoctorDemoDetails';
import { colors, Icon } from './ui';
import type { DoctorHomeShortcut, DoctorHomeSection } from '../domain/doctorHome';
import { createDoctorDemoModules, type DoctorDemoItem } from '../domain/doctorDemo';

const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es-MX');

/** Design fixtures never write to the clinical store or contact a provider. */
export default function DoctorDemoModule({ module, onClose, renderSelectedItem, showFooterAction = true }: {
  module: DoctorHomeShortcut;
  onClose: () => void;
  renderSelectedItem?: (item: DoctorDemoItem, onBack: () => void) => ReactNode;
  showFooterAction?: boolean;
}) {
  const modules = useMemo(() => createDoctorDemoModules(), []);
  const data = modules[module.section as DoctorHomeSection];
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Todos');
  const [selected, setSelected] = useState<DoctorDemoItem | null>(null);
  const search = normalized(query.trim());
  const items = data.items.filter(item => (category === 'Todos' || item.category === category)
    && (!search || normalized([item.title, item.subtitle, item.meta, item.status ?? ''].join(' ')).includes(search)));
  const back = useCallback(() => { Keyboard.dismiss(); if (selected) setSelected(null); else onClose(); }, [onClose, selected]);
  useEffect(() => {
    if (Platform.OS !== 'web' || !renderSelectedItem || selected) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault(); back();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [back, renderSelectedItem, selected]);
  if (selected && renderSelectedItem) return <>{renderSelectedItem(selected, back)}</>;
  return <ArchivePopup title={module.label.replace('\n', ' ')} titleTestID="doctor-module-title"
    contentKey={selected?.id ?? module.section} onClose={onClose} onBack={back} avoidKeyboard
    fixedHeader={!selected ? <View style={s.header}>
      <Text style={s.intro}>{data.intro}</Text>
      <View testID="doctor-demo-metrics" style={s.metrics}>{data.metrics.map(metric => <View key={metric.label} style={s.metric}>
        <Text style={s.metricValue}>{metric.value}</Text><Text style={s.metricLabel}>{metric.label}</Text>
      </View>)}</View>
      <View style={s.search}><Icon name="search" size={17} color={colors.muted} />
        <TextInput testID="doctor-demo-search" accessibilityLabel={data.searchPlaceholder} placeholder={data.searchPlaceholder}
          placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" style={s.input} />
        {!!query && <Pressable testID="doctor-demo-clear-search" accessibilityRole="button" accessibilityLabel="Borrar búsqueda" onPress={() => setQuery('')} style={s.clear}><Icon name="close" size={17} color={colors.muted} /></Pressable>}
      </View>
      <View testID="doctor-demo-filters" style={s.filters}>{['Todos', ...data.categories].map(label => <Pressable key={label}
        testID={`doctor-demo-filter-${label}`} accessibilityRole="button" accessibilityLabel={`Filtrar: ${label}`} accessibilityState={{ selected: category === label }} aria-pressed={category === label}
        onPress={() => { Keyboard.dismiss(); setCategory(label); }} style={[s.filter, category === label && s.filterSelected]}>
        <Text style={[s.filterText, category === label && s.filterTextSelected]}>{label}</Text>
      </Pressable>)}</View>
    </View> : undefined}
    footer={<View style={s.footer}><Text testID="doctor-demo-disclaimer" style={s.disclaimer}>Datos de ejemplo</Text>
      {showFooterAction && <Pressable testID="doctor-module-back-home" accessibilityRole="button" accessibilityLabel="Volver al inicio" onPress={onClose} style={s.button}><Text style={s.buttonText}>Volver al inicio</Text></Pressable>}
    </View>}
  >
    <View testID={`doctor-module-${module.section}`}>
      {selected ? <DoctorDemoDetails item={selected} /> : <View testID="doctor-demo-list">
        <Text accessibilityLiveRegion="polite" testID="doctor-demo-count" style={s.count}>{items.length} {items.length === 1 ? 'registro' : 'registros'}</Text>
        {items.map(item => <Pressable key={item.id} testID={`doctor-demo-row-${item.id}`} accessibilityRole="button"
          accessibilityLabel={`Ver ficha: ${item.title}`} onPress={() => { Keyboard.dismiss(); setSelected(item); }}
          style={({ pressed }) => [s.row, pressed && s.pressed]}>
          <View style={s.avatar}>{item.initials ? <Text style={s.initials}>{item.initials}</Text> : <Icon name={item.icon} size={22} color={colors.tealDark} />}</View>
          <View style={s.rowMain}><Text style={s.rowTitle}>{item.title}</Text><Text style={s.subtitle}>{item.subtitle}</Text><Text style={s.meta}>{item.meta}</Text></View>
          <View style={s.rowRight}>{!!item.value && <Text style={s.value}>{item.value}</Text>}{!!item.status && <Text style={[s.status, item.statusTone === 'amber' && s.amber, item.statusTone === 'muted' && s.muted]}>{item.status}</Text>}</View>
          <Icon name="chevronRight" size={16} color={colors.muted} />
        </Pressable>)}
        {!items.length && <View testID="doctor-demo-empty" style={s.empty}><Text style={s.rowTitle}>Sin resultados</Text><Text style={s.intro}>Prueba otro nombre o cambia los filtros.</Text>
          <Pressable accessibilityRole="button" onPress={() => { setQuery(''); setCategory('Todos'); }} style={s.button}><Text style={s.buttonText}>Mostrar todos</Text></Pressable>
        </View>}
      </View>}
    </View>
  </ArchivePopup>;
}

const s = StyleSheet.create({
  header: { gap: 13, paddingTop: 3, paddingBottom: 8 },
  intro: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  metrics: { flexDirection: 'row', borderRadius: 16, paddingVertical: 14, backgroundColor: '#F0F8F8' },
  metric: { flex: 1, minWidth: 0, paddingHorizontal: 9, gap: 4 },
  metricValue: { color: colors.navy, fontSize: 18, lineHeight: 24, fontWeight: '600' },
  metricLabel: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  search: { minHeight: 44, paddingLeft: 13, paddingRight: 4, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 22, backgroundColor: '#F0F5F7' },
  input: { flex: 1, minWidth: 0, fontSize: 12, color: colors.navy, paddingVertical: 11 },
  clear: { width: 40, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filter: { minHeight: 44, paddingHorizontal: 12, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  filterSelected: { backgroundColor: colors.mint },
  filterText: { color: colors.muted, fontSize: 11 },
  filterTextSelected: { color: colors.tealDark, fontWeight: '600' },
  count: { color: colors.muted, fontSize: 11, marginTop: 3, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 88, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rowMain: { flex: 1, minWidth: 0, gap: 3 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EAF7F5' },
  initials: { color: colors.tealDark, fontSize: 12, fontWeight: '600' },
  rowTitle: { color: colors.navy, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  subtitle: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  meta: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  rowRight: { maxWidth: 85, alignItems: 'flex-end', gap: 5 },
  value: { color: colors.navy, fontSize: 12, lineHeight: 17, fontWeight: '600', textAlign: 'right' },
  status: { color: colors.tealDark, fontSize: 10, lineHeight: 15, textAlign: 'right' },
  amber: { color: '#946927' },
  muted: { color: colors.muted },
  pressed: { opacity: .65 },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 30 },
  footer: { alignItems: 'center', gap: 8 },
  disclaimer: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  button: { minHeight: 44, borderRadius: 24, paddingHorizontal: 23, paddingVertical: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EAF7F8' },
  buttonText: { color: colors.tealDark, fontSize: 12, fontWeight: '500' },
});
