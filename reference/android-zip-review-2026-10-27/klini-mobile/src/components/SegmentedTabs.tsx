import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from './ui';

type Props = {
  labels: [string, string];
  secondIcon?: React.ReactNode;
  testIDs: [string, string];
  secondSelected: boolean;
  onChange: (second: boolean) => void;
  testID?: string;
};

export default function SegmentedTabs({ labels, secondIcon, testIDs, secondSelected, onChange, testID }: Props) {
  return (
    <View testID={testID} style={s.tabs} accessibilityRole="tablist">
      {labels.map((label, index) => {
        const selected = secondSelected === (index === 1);
        return (
          <Pressable key={testIDs[index]} testID={testIDs[index]} accessibilityRole="tab"
            accessibilityLabel={label} accessibilityState={{ selected }} aria-selected={selected}
            hitSlop={{ top: 6, bottom: 6 }} onPress={() => onChange(index === 1)}
            onKeyDown={Platform.OS === 'web' ? event => {
              if (event.nativeEvent.key !== ' ' && event.nativeEvent.key !== 'Enter') return;
              event.preventDefault();
              onChange(index === 1);
            } : undefined}
            style={[s.tab, selected && s.activeTab]}>
            {index === 1 && secondIcon}
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
              style={[s.tabText, selected && s.activeTabText]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  tabs: { width: 248, maxWidth: '100%', alignSelf: 'center', height: 38, backgroundColor: '#E9EFF6',
    borderRadius: 20, padding: 3, flexDirection: 'row' },
  tab: { flex: 1, minWidth: 0, borderRadius: 17, flexDirection: 'row', gap: 5, justifyContent: 'center', alignItems: 'center' },
  activeTab: { backgroundColor: 'white', boxShadow: '0 1px 3px rgba(8,36,65,.08)' },
  tabText: { color: '#57738E', fontSize: 14, lineHeight: 19, flexShrink: 1 },
  activeTabText: { color: colors.tealDark, fontWeight: '600' },
});

