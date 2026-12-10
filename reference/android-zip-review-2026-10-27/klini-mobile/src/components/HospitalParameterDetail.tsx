import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { hospitalParameterDefinition, type HospitalParameterKind } from '../domain/hospitalParameters';
import { colors, Icon } from './ui';

/** Reference-only detail. Readings stay empty until hospital equipment has a real integration. */
export default function HospitalParameterDetail({ kind }: { kind: HospitalParameterKind }) {
  const parameter = hospitalParameterDefinition(kind);
  return <View testID="hospital-parameter-detail">
    <View style={s.reading}>
      <Text testID="hospital-parameter-detail-value" style={s.value}>—</Text>
      <Text testID="hospital-parameter-detail-unit" style={s.unit}>{parameter.unit}</Text>
    </View>
    <Text style={s.noReading}>Sin lectura</Text>
    <View style={s.measurementUnit}><Text style={s.caption}>Unidad de medida</Text><Text style={s.measurementText}>{parameter.measurementUnit}</Text></View>
    <Text accessibilityRole="header" style={s.sectionTitle}>Equipos compatibles</Text>
    {parameter.devices.map((device, index) => <View key={`${device.name}-${device.unit}`} testID={`hospital-parameter-device-${index}`} style={s.deviceRow}>
      <View style={s.deviceIcon}><Icon name={device.name.includes('Cama') ? 'bed-outline' : device.name.includes('Incubadora') ? 'medical-outline' : 'hardware-chip-outline'} size={23} color={colors.teal} /></View>
      <View style={s.deviceText}><Text style={s.deviceName}>{device.name}</Text><Text style={s.deviceDescription}>{device.detail}</Text></View>
      <Text style={s.deviceUnit}>{device.unit}</Text>
    </View>)}
    <Text style={s.note}>Aún no hay lecturas de equipos hospitalarios.</Text>
  </View>;
}

const s = StyleSheet.create({
  reading: { flexDirection: 'row', alignItems: 'baseline', gap: 5, marginTop: 3 },
  value: { color: colors.navy, fontSize: 42, lineHeight: 52, fontWeight: '700', letterSpacing: -.8 },
  unit: { color: '#748DA8', fontSize: 17, flexShrink: 1 },
  noReading: { color: '#8197AF', fontSize: 12, marginTop: 2 },
  measurementUnit: { marginTop: 26, gap: 4 },
  caption: { color: '#8197AF', fontSize: 11, lineHeight: 16 },
  measurementText: { color: colors.navy, fontSize: 14, lineHeight: 20 },
  sectionTitle: { color: '#8197AF', fontSize: 12, lineHeight: 18, marginTop: 28, marginBottom: 5 },
  deviceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 68, borderBottomWidth: 1, borderBottomColor: '#EDF4F8', paddingVertical: 12 },
  deviceIcon: { width: 29, flexShrink: 0, alignItems: 'center' },
  deviceText: { flex: 1, minWidth: 0 },
  deviceName: { color: colors.navy, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  deviceDescription: { color: '#64748B', fontSize: 11, lineHeight: 16, marginTop: 2 },
  deviceUnit: { maxWidth: '33%', flexShrink: 1, color: '#64748B', fontSize: 11, lineHeight: 16, textAlign: 'right' },
  note: { color: '#8197AF', fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 30 },
});
