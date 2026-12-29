import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  displayBirthDate, infusionFields, nptChoices, patientFields, requiredFields, units,
  type NptDraft, type NptField,
} from '../domain/hospitalNpt';
import { nptCatalog, type NptGroup } from '../domain/nptDemoCatalog';
import HistoryFilterDateWheel from './HistoryFilterDateWheel';
import { colors, Icon } from './ui';

export type NptPicker = keyof typeof nptChoices | 'birth';
type FormFieldsProps = {
  patient: boolean;
  draft: NptDraft;
  error?: string;
  onChange: (key: NptField, value: string) => void;
  onPick: (picker: NptPicker) => void;
};

const labelFor = (key: NptField) => [...patientFields, ...infusionFields].find(([id]) => id === key)![1];
const groups = [patientFields.slice(0, 4), patientFields.slice(4, 8), patientFields.slice(8)];
const infusionGroups = [infusionFields.slice(0, 2), infusionFields.slice(2)];

export function NptFormFields({ patient, draft, error, onChange, onPick }: FormFieldsProps) {
  return <>
    {(patient ? groups : infusionGroups).map(rows => <View key={rows[0][0]} style={[s.card, !patient && s.infusion]}>
      {rows.map(([key, label], index) => {
        const value = draft.fields[key];
        const unit = units[key];
        const required = requiredFields.has(key);
        const picker = key === 'birth' || key === 'sex' || key === 'type' || key === 'route';
        const accessibleLabel = label + (required ? ', obligatorio' : '') + (unit ? ', ' + unit : '');
        const title = <Text style={[s.label, error === key && s.invalid]}>{label}{required && <Text style={s.star}>*</Text>}</Text>;
        const rowStyle = [s.row, !patient && s.tall, index > 0 && s.line];
        if (picker) {
          const visibleValue = key === 'birth' ? displayBirthDate(value) : value || 'Seleccionar';
          return <Pressable key={key} testID={'npt-' + key} accessibilityRole="button"
            accessibilityLabel={accessibleLabel + ', ' + visibleValue} onPress={() => onPick(key)}
            style={({ pressed }) => [...rowStyle, pressed && s.pressed]}>
            {title}
            <Text style={s.choice}>{visibleValue}</Text>
            <Icon name={key === 'birth' ? 'calendar' : 'chevronDown'} color={colors.muted} size={15} />
          </Pressable>;
        }
        return <View key={key} style={rowStyle}>
          {title}
          <TextInput testID={'npt-' + key} accessibilityLabel={accessibleLabel} value={value}
            style={[s.input, error === key && s.invalid]} placeholder="—" placeholderTextColor={colors.muted}
            autoCorrect={false} maxLength={unit ? 12 : key === 'diagnosis' ? 320 : 90}
            inputMode={unit ? 'decimal' : 'text'} returnKeyType="done"
            onChangeText={text => onChange(key, text)} />
          {unit && <Text style={s.unit}>{unit}</Text>}
        </View>;
      })}
    </View>)}
    {!patient && <Text style={s.hint}>El tipo de NPT define el manual de soporte médico.</Text>}
  </>;
}

export function NptPickerPanel({ picker, value, onSelect, onDismiss }: {
  picker: NptPicker; value: string; onSelect: (value: string) => void; onDismiss: () => void;
}) {
  const [birth, setBirth] = useState(value);
  const [moving, setMoving] = useState(false);
  return <>
    <View style={s.pickerTitle}>
      <Text accessibilityRole="header" style={s.pickerLabel}>{labelFor(picker)}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar selector" style={s.pickerClose} onPress={onDismiss}>
        <Icon name="close" />
      </Pressable>
    </View>
    {picker === 'birth' ? <>
      <HistoryFilterDateWheel value={birth} onChange={setBirth} onBusyChange={setMoving} />
      <Pressable accessibilityRole="button" style={[s.done, moving && s.pressed]} disabled={moving}
        testID="npt-date-done" onPress={() => onSelect(birth)}><Text style={s.doneText}>Listo</Text></Pressable>
    </> : nptChoices[picker].map((option, index) => <Pressable key={option} testID={'npt-option-' + index}
      accessibilityRole="radio" accessibilityState={{ checked: value === option }} onPress={() => onSelect(option)}
      style={({ pressed }) => [s.row, s.tall, index > 0 && s.line, pressed && s.pressed]}>
      <Text style={s.label}>{option}</Text>
      {option === value && <Icon name="check" color={colors.tealDark} />}
    </Pressable>)}
  </>;
}

export function NptIngredients({ group, draft, error, onChange }: {
  group: NptGroup; draft: NptDraft; error?: string; onChange: (id: string, value: string) => void;
}) {
  return <>
    {nptCatalog[group].map((item, index) => <View key={item.id} style={[s.ingredient, group === 'macros' && s.macro, index > 0 && s.line]}>
      <View style={s.name}>
        <Text style={s.label}>{item.name}</Text>
        {!!item.detail && <Text style={s.detail}>{item.detail}</Text>}
      </View>
      <View style={[s.amount, group === 'electrolytes' && s.longUnit, error === item.id && s.invalidBox]}>
        <TextInput testID={'npt-amount-' + item.id} accessibilityLabel={[item.name, item.detail, item.unit].filter(Boolean).join(', ')}
          placeholder="—" placeholderTextColor={colors.muted} value={draft.amounts[item.id] ?? ''}
          inputMode="decimal" maxLength={12} returnKeyType="done" selectTextOnFocus
          onChangeText={value => onChange(item.id, value)} style={s.amountInput} />
        <Text pointerEvents="none" style={s.amountUnit}>{item.unit}</Text>
      </View>
    </View>)}
  </>;
}

const muted = '#546778';
const s = StyleSheet.create({
  card: { borderRadius: 18, paddingHorizontal: 15, marginTop: 8, backgroundColor: '#F5F8F9' },
  infusion: { marginTop: 13 },
  row: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 1 },
  tall: { minHeight: 57 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  label: { color: colors.navy, fontSize: 14.5, lineHeight: 19, letterSpacing: -0.25, flexShrink: 1 },
  star: { color: colors.tealDark, fontWeight: '700' },
  invalid: { color: '#BB384D' },
  invalidBox: { borderColor: colors.danger, borderWidth: 1 },
  input: { flex: 1, minWidth: 48, alignSelf: 'stretch', textAlign: 'right', color: '#36556C', fontSize: 14.5, paddingVertical: 3, paddingHorizontal: 0 },
  unit: { color: muted, fontSize: 13.5 },
  choice: { flexShrink: 1, marginLeft: 'auto', textAlign: 'right', color: '#36556C', fontSize: 14.5, lineHeight: 20 },
  hint: { fontSize: 13.5, color: muted, marginTop: 16, lineHeight: 19 },
  pressed: { opacity: 0.55 },
  pickerTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  pickerLabel: { color: colors.navy, fontSize: 18, fontWeight: '700', flexShrink: 1 },
  pickerClose: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#EDF2F6', alignItems: 'center', justifyContent: 'center' },
  done: { alignSelf: 'center', marginTop: 10, paddingHorizontal: 25, height: 44, borderRadius: 22, justifyContent: 'center', backgroundColor: colors.mint },
  doneText: { fontSize: 14, fontWeight: '600', color: colors.tealDark },
  ingredient: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 55, paddingVertical: 6 },
  macro: { minHeight: 63 },
  name: { flex: 1, minWidth: 0 },
  detail: { color: muted, fontSize: 12.5, lineHeight: 17, marginTop: 1 },
  amount: { flexDirection: 'row', alignItems: 'center', width: 98, minHeight: 40, borderRadius: 12, backgroundColor: '#F1F5F7' },
  longUnit: { width: 110 },
  amountInput: { flex: 1, minWidth: 0, color: colors.navy, fontSize: 14, paddingLeft: 10, paddingRight: 1, paddingVertical: 4, alignSelf: 'stretch' },
  amountUnit: { fontSize: 12, color: muted, paddingRight: 10, paddingLeft: 3 },
});
