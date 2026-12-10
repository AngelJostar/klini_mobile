import React from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { colors, Icon } from './ui';

/** Shared layout for saved parameters and ephemeral Apple Health readings. */
export default function BodyParameterListRow({ label, icon, value, unit, source, metadata, onPress, expanded, testID, accessibilityLabel }: {
  label: string; icon: string; value: string; unit?: string; source: string;
  sourceIcon: string; metadata?: string; onPress: () => void; expanded?: boolean;
  testID: string; accessibilityLabel?: string;
}) {
  const { fontScale } = useWindowDimensions();
  const height = Math.max(54, Math.ceil(34 * fontScale + 20));
  const rowLabel = accessibilityLabel ?? `${label}, ${value}${unit ? ` ${unit}` : ''}, ${source}`;
  const spokenLabel = metadata && !rowLabel.includes(metadata) ? `${rowLabel}. ${metadata}` : rowLabel;
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={spokenLabel}
    accessibilityState={expanded === undefined ? undefined : { expanded }} onPress={onPress} style={({ pressed }) => [s.row, { height }, pressed && s.pressed]}>
    <View testID={`${testID}-icon`} style={s.icon}><Icon name={icon} size={25} color={colors.teal} /></View>
    <View style={s.main}>
      <Text numberOfLines={1} ellipsizeMode="tail" style={s.name}>{label}</Text>
      <Text testID={`${testID}-source`} numberOfLines={1} ellipsizeMode="tail" style={s.source}>{source}</Text>
    </View>
    <View testID={`${testID}-value`} style={s.valueColumn}><Text numberOfLines={1} ellipsizeMode="tail" style={s.value}>{value}{!!unit && <Text style={s.unit}> {unit}</Text>}</Text></View>
    <Icon name={expanded ? 'chevronUp' : 'chevron'} size={17} color="#6D89A0" />
  </Pressable>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 9, borderBottomWidth: 1, borderBottomColor: '#EDF4F8', paddingVertical: 8 },
  icon: { width: 29, alignItems: 'center', flexShrink: 0 },
  main: { flex: 1, minWidth: 0 }, name: { color: colors.navy, fontSize: 13, lineHeight: 18, fontWeight: '700' },
  source: { color: '#64748B', fontSize: 11, lineHeight: 16, marginTop: 2 },
  valueColumn: { maxWidth: '40%', flexShrink: 1, alignItems: 'flex-end' },
  value: { fontSize: 14, lineHeight: 20, color: '#64748B', textAlign: 'right' }, unit: { fontSize: 10, color: '#64748B' },
  pressed: { opacity: .65 },
});
