import React from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { filterHospitalParameters, type HospitalEquipmentKind, type HospitalParameterKind } from '../domain/hospitalParameters';
import { colors, Icon } from './ui';

/** Content of the existing panel's ScrollView; every reference row remains visible without a reading. */
export default function HospitalParameterList({ onSelect, equipment = 'all' }: { onSelect: (kind: HospitalParameterKind) => void; equipment?: HospitalEquipmentKind | 'all' }) {
  const { fontScale } = useWindowDimensions();
  const height = Math.max(64, Math.ceil(48 * fontScale + 16));
  return <View testID="hospital-parameters-list">
    {filterHospitalParameters(equipment).map(parameter => <Pressable key={parameter.kind} testID={`hospital-row-${parameter.kind}`} accessibilityRole="button"
      accessibilityLabel={`${parameter.title}, sin lectura. Unidad: ${parameter.measurementUnit}. ${parameter.devices.map(device => `${device.name} ${device.detail}`).join('; ')}.`}
      onPress={() => onSelect(parameter.kind)} style={({ pressed }) => [s.row, { height }, pressed && s.pressed]}>
      <View style={s.icon}><Icon name={parameter.icon} size={25} color={colors.teal} /></View>
      <View style={s.main}>
        <Text numberOfLines={2} ellipsizeMode="tail" style={s.name}>{parameter.label}</Text>
        <Text testID={`hospital-row-${parameter.kind}-source`} numberOfLines={1} ellipsizeMode="tail" style={s.source}>{parameter.equipmentSummary}</Text>
      </View>
      <View testID={`hospital-row-${parameter.kind}-value`} style={s.valueColumn}><Text style={s.value}>—<Text style={s.unit}> {parameter.unit}</Text></Text></View>
      <Icon name="chevron" size={17} color="#6D89A0" />
    </Pressable>)}
  </View>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 9, borderBottomWidth: 1, borderBottomColor: '#EDF4F8', paddingVertical: 6 },
  icon: { width: 29, alignItems: 'center', flexShrink: 0 },
  main: { flex: 1, minWidth: 0 },
  name: { color: colors.navy, fontSize: 12, lineHeight: 15, fontWeight: '700' },
  source: { color: '#64748B', fontSize: 10, lineHeight: 14, marginTop: 2 },
  valueColumn: { flexShrink: 0, alignItems: 'flex-end' },
  value: { fontSize: 14, lineHeight: 20, color: '#64748B', textAlign: 'right' },
  unit: { fontSize: 10, color: '#64748B' },
  pressed: { opacity: .65 },
});
