import React, { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, Icon } from './ui';

type HeaderProps = {
  title: string;
  subtitle?: string;
  onBack: () => void;
  onClose: () => void;
  titleTestID?: string;
  subtitleTestID?: string;
  backTestID?: string;
  closeTestID?: string;
  backLabel?: string;
  closeLabel?: string;
  disabled?: boolean;
};

export default function MenuHeader({
  title, subtitle, onBack, onClose, disabled = false,
  titleTestID, subtitleTestID, backTestID, closeTestID, backLabel = 'Atrás', closeLabel = 'Cerrar',
}: HeaderProps) {
  return (
    <View testID="menu-header" style={s.header}>
      <View style={s.handle} />
      <View style={s.row}>
        <Pressable testID={backTestID} accessibilityRole="button" accessibilityLabel={backLabel}
          disabled={disabled} accessibilityState={{ disabled }} onPress={onBack} style={buttonStyle}>
          <Icon name="back" size={23} color={colors.navy} />
        </Pressable>
        <View style={s.heading}>
          <Text testID={titleTestID} accessibilityRole="header" style={s.title}>{title}</Text>
          {!!subtitle && <Text testID={subtitleTestID} style={s.subtitle}>{subtitle}</Text>}
        </View>
        <Pressable testID={closeTestID} accessibilityRole="button" accessibilityLabel={closeLabel}
          disabled={disabled} accessibilityState={{ disabled }} onPress={onClose} style={buttonStyle}>
          <Icon name="close" size={23} color={colors.navy} />
        </Pressable>
      </View>
    </View>
  );
}

// Reserve the same space on both sides, even when there is no filter.
export const toolbarInset = 16 + 44;

export function MenuToolbar({ children, right, testID }: { children: ReactNode; right?: ReactNode; testID?: string }) {
  return (
    <View testID={testID} style={s.toolbar}>
      <View style={s.side} />
      <View style={s.center}>{children}</View>
      <View style={s.side}>{right}</View>
    </View>
  );
}

const buttonStyle = ({ pressed }: { pressed: boolean }) => [s.control, pressed && s.pressed];
const s = StyleSheet.create({
  header: { backgroundColor: '#fff', flexShrink: 0 },
  handle: { alignSelf: 'center', marginTop: 10, width: 42, height: 4, borderRadius: 2, backgroundColor: '#C3D1DC' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, marginTop: 6, marginBottom: 5 },
  control: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#EDF2F6', alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: '#DCE6EF' },
  heading: { flex: 1, minWidth: 0, paddingHorizontal: 4 },
  title: { textAlign: 'center', color: colors.navy, fontSize: 18, fontWeight: '600', lineHeight: 24 },
  subtitle: { textAlign: 'center', color: colors.muted, fontSize: 13, lineHeight: 18 },
  toolbar: { flexDirection: 'row', paddingHorizontal: 16, marginTop: 3, marginBottom: 6, backgroundColor: '#fff' },
  side: { width: 44, minHeight: 44, alignItems: 'center' },
  center: { flex: 1, minWidth: 0, height: 44, alignItems: 'center', justifyContent: 'center' },
});
