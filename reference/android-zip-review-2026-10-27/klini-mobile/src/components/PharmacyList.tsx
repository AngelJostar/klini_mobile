import React, { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import SegmentedTabs from './SegmentedTabs';
import { toolbarInset } from './MenuHeader';
import { colors } from './ui';

type ListProps = {
  testID: string;
  labels: [string, string];
  secondSelected: boolean;
  onChange: (second: boolean) => void;
  children: ReactNode;
};

export function PharmacyList({ testID, labels, secondSelected, onChange, children }: ListProps) {
  return (
    <View>
      <View style={s.compactTabs}>
        <SegmentedTabs labels={labels} testIDs={[`${testID}-active`, `${testID}-previous`]}
          secondSelected={secondSelected} onChange={onChange} />
      </View>
      {children}
    </View>
  );
}

type RowProps = {
  title: string;
  summary: string;
  dot: string;
  label: string;
  accessibilityLabel?: string;
  testID: string;
  onPress: () => void;
  disabled?: boolean;
  plain?: boolean;
};

export function PharmacyListRow({ title, summary, dot, label, accessibilityLabel, testID, onPress, disabled, plain }: RowProps) {
  return (
    <View style={s.row}>
      <View style={s.copy}>
        <Text style={s.title}>{title}</Text>
        <View style={s.status}>
          <View accessible={false} style={[s.dot, { backgroundColor: dot }]} />
          <Text style={s.summary}>{summary}</Text>
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label}
        testID={testID} onPress={onPress} disabled={disabled}
        style={({ pressed }) => [s.action, (pressed || disabled) && s.dim]}>
        <View style={[s.pill, plain && s.plain]}>
          <Text style={s.actionText}>{label}</Text>
        </View>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  // Account for the pharmacy panel's own 21pt inset.
  compactTabs: { marginHorizontal: toolbarInset - 21, minHeight: 44, justifyContent: 'center', marginBottom: 4 },
  row: { flexDirection: 'row', minHeight: 73, alignItems: 'center', gap: 8, paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  copy: { flex: 1, gap: 3, minWidth: 0 },
  title: { color: colors.navy, fontSize: 16, fontWeight: '600', lineHeight: 21, letterSpacing: -.25 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  summary: { color: '#627588', fontSize: 13, lineHeight: 18, flexShrink: 1 },
  action: { minHeight: 44, justifyContent: 'center', maxWidth: '44%' },
  pill: { minHeight: 31, minWidth: 94, paddingVertical: 6, paddingHorizontal: 14, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#E5F7F3' },
  plain: { backgroundColor: 'transparent', paddingRight: 4, alignItems: 'flex-end' },
  actionText: { fontSize: 13, fontWeight: '600', lineHeight: 18, textAlign: 'center', color: colors.tealDark },
  dim: { opacity: .55 },
});
