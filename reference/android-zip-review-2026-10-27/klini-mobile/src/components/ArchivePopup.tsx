import React, { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Popup from './TeleconsultPopup';
import { colors, Icon } from './ui';

export default function ArchivePopup(props: Omit<ComponentProps<typeof Popup>, 'variant'>) {
  return <Popup {...props} variant="archive" />;
}

type ActionProps = { testID: string; label: string; onPress: () => void };

export function ArchiveFilterButton({ testID, label, expanded, onPress }: ActionProps & { expanded: boolean }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ expanded }} onPress={onPress} style={s.filter}>
      <Icon name="filters" size={24} color={colors.tealDark} />
    </Pressable>
  );
}

export function ArchiveAddButton({ testID, label, disabled, onPress }: ActionProps & { disabled?: boolean }) {
  return (
    <View style={s.footer}>
      <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
        accessibilityState={{ disabled: !!disabled }} onPress={onPress} hitSlop={4}
        style={({ pressed }) => [s.add, (pressed || disabled) && s.dim]}>
        <Icon name="plus" size={17} color={colors.teal} />
        <Text style={s.addText}>{label}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  filter: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  footer: { alignItems: 'center', justifyContent: 'center', minHeight: 42 },
  add: { minWidth: 124, maxWidth: '100%', minHeight: 36, borderRadius: 20, backgroundColor: '#E0F6F4',
    paddingHorizontal: 4, paddingVertical: 8, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center' },
  addText: { color: colors.tealDark, fontSize: 12, lineHeight: 18, fontWeight: '500', flexShrink: 1, textAlign: 'center' },
  dim: { opacity: 0.5 },
});
