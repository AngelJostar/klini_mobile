import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { monthCells, parseDateValue, writeDateValue, type DateFormat } from '@/components/ui/date-value';

const navy = '#082441', teal = '#00AAA5', tealDark = '#007D79', mint = '#E0F5F3', muted = '#6E8195', line = '#DFE8EE';
const months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const hours = Array.from({ length: 24 }, (_, index) => index);
const minutes = Array.from({ length: 12 }, (_, index) => index * 5);
const two = (value: number) => String(value).padStart(2, '0');

type Props = {
  label: string; value: string; onChange: (value: string) => void; format: DateFormat;
  /** 'row' sits inside the hospital flow cards; 'box' matches the other forms. */
  variant?: 'row' | 'box'; disabled?: boolean; pastOnly?: boolean; futureOnly?: boolean;
};

export function DateField({ label, value, onChange, format, variant = 'box', disabled, pastOnly, futureOnly }: Props) {
  const [open, setOpen] = useState(false);
  const written = parseDateValue(value, format);
  const shown = written ? writeDateValue(written, format === 'iso' ? 'dmy' : format) : '';
  return <View style={variant === 'row' ? s.row : s.boxed}>
    <Text style={variant === 'row' ? s.rowLabel : s.boxLabel}>{label}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${shown || 'sin elegir'}`} accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled} onPress={() => setOpen(true)} style={variant === 'row' ? s.rowValue : s.boxValue}>
      <Text style={[s.value, (!shown || disabled) && s.empty]}>{shown || 'Elegir'}</Text>
      {disabled ? null : <Ionicons name={format === 'datetime' || format === 'time' ? 'time-outline' : 'calendar-outline'} size={18} color={tealDark} />}
    </Pressable>
    {open ? <Picker title={label} initial={written} format={format} pastOnly={pastOnly} futureOnly={futureOnly}
      onClose={() => setOpen(false)} onChange={next => { onChange(next); setOpen(false); }} /> : null}
  </View>;
}

function Picker({ title, initial, format, pastOnly, futureOnly, onClose, onChange }: {
  title: string; initial: Date | null; format: DateFormat; pastOnly?: boolean; futureOnly?: boolean; onClose: () => void; onChange: (value: string) => void;
}) {
  const [now] = useState(() => new Date());
  // A new delivery starts a few hours ahead, on a round time.
  const [date, setDate] = useState(() => initial ?? (format === 'datetime' ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 5) : now));
  const [view, setView] = useState({ year: date.getFullYear(), month: date.getMonth() });
  const [years, setYears] = useState(false);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const move = (step: number) => {
    const next = new Date(view.year, view.month + step, 1);
    setView({ year: next.getFullYear(), month: next.getMonth() });
  };
  const at = (year: number, month: number, day: number) => new Date(year, month, day, date.getHours(), date.getMinutes());
  const blocked = (day: number) => {
    const cell = new Date(view.year, view.month, day);
    return Boolean((pastOnly && cell > today) || (futureOnly && cell < today));
  };
  const yearList = Array.from({ length: futureOnly ? 3 : 121 }, (_, index) => (futureOnly ? now.getFullYear() + index : now.getFullYear() - index));

  return <Modal transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
    <View style={s.backdrop}>
      <View style={s.dialog}>
        <Text accessibilityRole="header" style={s.title}>{title.replace('*', '')}</Text>
        {format === 'time' ? null : <>
        <View style={s.month}>
          <Pressable accessibilityRole="button" accessibilityLabel="Mes anterior" onPress={() => move(-1)} style={s.arrow}><Ionicons name="chevron-back" size={20} color={navy} /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Elegir año" onPress={() => setYears(current => !current)} style={s.monthName}>
            <Text style={s.monthText}>{months[view.month]} {view.year} {years ? '▴' : '▾'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Mes siguiente" onPress={() => move(1)} style={s.arrow}><Ionicons name="chevron-forward" size={20} color={navy} /></Pressable>
        </View>
        {years ? <ScrollView style={s.years} contentContainerStyle={s.yearGrid}>
          {yearList.map(year => <Pressable key={year} accessibilityRole="button" onPress={() => { setView({ year, month: view.month }); setYears(false); }}
            style={[s.year, year === view.year && s.selected]}><Text style={[s.cellText, year === view.year && s.selectedText]}>{year}</Text></Pressable>)}
        </ScrollView> : <View style={s.grid}>
          {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((day, index) => <View key={index} style={s.cell}><Text style={s.weekday}>{day}</Text></View>)}
          {monthCells(view.year, view.month).map((day, index) => {
            const chosen = day > 0 && date.getFullYear() === view.year && date.getMonth() === view.month && date.getDate() === day;
            return <View key={index} style={s.cell}>{day ? <Pressable accessibilityRole="button" accessibilityLabel={`${day} de ${months[view.month]} de ${view.year}`}
              accessibilityState={{ selected: chosen, disabled: blocked(day) }} disabled={blocked(day)} onPress={() => setDate(at(view.year, view.month, day))}
              style={[s.day, chosen && s.selected]}><Text style={[s.cellText, chosen && s.selectedText, blocked(day) && s.off]}>{day}</Text></Pressable> : null}</View>;
          })}
        </View>}
        </>}
        {format === 'datetime' || format === 'time' ? <>
          <Chips label="Hora" values={hours} value={date.getHours()} change={hour => setDate(new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, date.getMinutes()))} />
          <Chips label="Minutos" values={minutes.includes(date.getMinutes()) ? minutes : [...minutes, date.getMinutes()].sort((a, b) => a - b)} value={date.getMinutes()} change={minute => setDate(new Date(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), minute))} />
        </> : null}
        <Text style={s.summary}>{writeDateValue(date, format === 'iso' ? 'dmy' : format)}</Text>
        <View style={s.actions}>
          <Pressable accessibilityRole="button" onPress={() => onChange('')} style={s.action}><Text style={s.clear}>Borrar</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={onClose} style={s.action}><Text style={s.clear}>Cancelar</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => onChange(writeDateValue(date, format))} style={[s.action, s.accept]}><Text style={s.acceptText}>Aceptar</Text></Pressable>
        </View>
      </View>
    </View>
  </Modal>;
}

function Chips({ label, values, value, change }: { label: string; values: number[]; value: number; change: (value: number) => void }) {
  return <View style={s.chipsRow}>
    <Text style={s.chipsLabel}>{label}</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}
      contentOffset={{ x: Math.max(0, values.indexOf(value) - 2) * 46, y: 0 }}>
      {values.map(entry => <Pressable key={entry} accessibilityRole="radio" accessibilityLabel={`${label} ${two(entry)}`} accessibilityState={{ checked: entry === value }}
        onPress={() => change(entry)} style={[s.chip, entry === value && s.selected]}><Text style={[s.cellText, entry === value && s.selectedText]}>{two(entry)}</Text></Pressable>)}
    </ScrollView>
  </View>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 }, rowLabel: { flex: 1, color: navy, fontSize: 13.5 },
  rowValue: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingLeft: 8 },
  boxed: { gap: 4 }, boxLabel: { color: navy, fontSize: 14, fontWeight: '700' },
  boxValue: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, borderWidth: 1, borderColor: line, borderRadius: 12, paddingHorizontal: 14, backgroundColor: '#FFFFFF' },
  value: { color: navy, fontSize: 14 }, empty: { color: muted },
  backdrop: { flex: 1, backgroundColor: 'rgba(8,36,65,.45)', justifyContent: 'center', padding: 20 },
  dialog: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: 16, gap: 10, width: '100%', maxWidth: 380, alignSelf: 'center' },
  title: { color: navy, fontSize: 17, fontWeight: '800', textAlign: 'center' },
  month: { flexDirection: 'row', alignItems: 'center' }, arrow: { width: 44, height: 40, alignItems: 'center', justifyContent: 'center' },
  monthName: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center' }, monthText: { color: navy, fontSize: 15, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' }, cell: { width: '14.28%', height: 40, alignItems: 'center', justifyContent: 'center' },
  weekday: { color: muted, fontSize: 12, fontWeight: '700' }, day: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  cellText: { color: navy, fontSize: 13.5 }, selected: { backgroundColor: navy }, selectedText: { color: '#FFFFFF', fontWeight: '700' }, off: { color: '#C4CFD8' },
  years: { maxHeight: 280 }, yearGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  year: { width: 68, height: 40, borderRadius: 14, backgroundColor: '#F5F8F9', alignItems: 'center', justifyContent: 'center' },
  chipsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 }, chipsLabel: { width: 58, color: muted, fontSize: 12.5 },
  chips: { gap: 6 }, chip: { width: 40, height: 38, borderRadius: 12, backgroundColor: '#F5F8F9', alignItems: 'center', justifyContent: 'center' },
  summary: { color: tealDark, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 6 }, action: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  clear: { color: muted, fontWeight: '700' }, accept: { backgroundColor: mint, borderWidth: 1, borderColor: teal }, acceptText: { color: tealDark, fontWeight: '800' },
});
