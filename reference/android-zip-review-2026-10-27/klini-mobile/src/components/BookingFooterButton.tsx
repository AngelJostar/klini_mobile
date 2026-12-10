import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, Icon } from './ui';

export default function BookingFooterButton({ title, onPress, disabled = false, icon, testID, compact = false }: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: string;
  testID?: string;
  compact?: boolean;
}) {
  const button = <Pressable
    accessibilityRole="button"
    accessibilityLabel={title}
    accessibilityState={{ disabled }}
    disabled={disabled}
    testID={testID}
    hitSlop={compact ? 7 : 5}
    onPress={onPress}
    style={({ pressed }) => [s.button, compact && s.compactButton, { opacity: disabled ? .38 : pressed ? .75 : 1 }]}
  >
    {icon && <Icon name={icon} size={compact ? 13 : 15} color={colors.tealDark} />}
    <Text style={[s.label, compact && s.compactLabel]}>{title}</Text>
  </Pressable>;
  return compact ? <View style={s.compactTarget}>{button}</View> : button;
}

const s = StyleSheet.create({
  button: { alignSelf: 'center', maxWidth: '100%', minHeight: 34, borderRadius: 20, backgroundColor: '#DDF5F2', paddingHorizontal: 18, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  label: { color: colors.tealDark, fontSize: 11, fontWeight: '500', textAlign: 'center', flexShrink: 1 },
  compactTarget: { alignSelf: 'center', maxWidth: '100%', minHeight: 44, justifyContent: 'center' },
  compactButton: { minHeight: 30, borderRadius: 15, paddingHorizontal: 13, paddingVertical: 5, gap: 5 },
  compactLabel: { lineHeight: 15 },
});
