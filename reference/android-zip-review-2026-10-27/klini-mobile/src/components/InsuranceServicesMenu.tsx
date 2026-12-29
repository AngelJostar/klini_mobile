import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, Icon } from './ui';

const services = [
  { key: 'coverage', title: 'Coberturas' },
  { key: 'network', title: 'Red médica' },
] as const;

export type InsuranceMenuService = typeof services[number]['key'];

type Props = {
  testIDPrefix: 'insurance' | 'public-coverage';
  onSelect: (service: InsuranceMenuService) => void;
};

export default function InsuranceServicesMenu({ testIDPrefix, onSelect }: Props) {
  return <View testID={`${testIDPrefix}-menu`} style={s.menu}>
    {services.map((item, index) => (
      <Pressable key={item.key} testID={`${testIDPrefix}-service-${item.key}`}
        accessibilityRole="button" accessibilityLabel={item.title} onPress={() => onSelect(item.key)}
        style={({ pressed }) => [s.row, index === 0 && s.divider, pressed && s.pressed]}>
        <Text style={s.label}>{item.title}</Text>
        <Icon name="chevronRight" size={20} color={colors.navy} />
      </Pressable>
    ))}
  </View>;
}

const s = StyleSheet.create({
  menu: { marginTop: 3 },
  row: { minHeight: 76, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 22 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  pressed: { backgroundColor: '#F2FAF9', opacity: .8 },
  label: { flexShrink: 1, color: colors.navy, fontSize: 18, lineHeight: 24, fontWeight: '600' },
});
