import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { uci as colors } from '@/features/doctor/uci-ui';

export type DoctorShortcutIconName = 'calendar' | 'patients' | 'teleconsult' | 'follow-up' | 'office' | 'insurers' | 'insurance' | 'notices' | 'hospitals' | 'fees';

/** A round-capped line in the tile's coordinate system, without another native dependency. */
function Line({ x1, y1, x2, y2, color, stroke }: { x1: number; y1: number; x2: number; y2: number; color: string; stroke: number }) {
  const length = Math.hypot(x2 - x1, y2 - y1);
  return <View style={{ position: 'absolute', left: (x1 + x2 - length) / 2, top: (y1 + y2 - stroke) / 2, width: length, height: stroke, borderRadius: stroke / 2, backgroundColor: color, transform: [{ rotate: `${Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI}deg` }] }} />;
}

function Cross({ centerX, centerY, length, stroke, color }: { centerX: number; centerY: number; length: number; stroke: number; color: string }) {
  return <><Line x1={centerX - length / 2} y1={centerY} x2={centerX + length / 2} y2={centerY} color={color} stroke={stroke} /><Line x1={centerX} y1={centerY - length / 2} x2={centerX} y2={centerY + length / 2} color={color} stroke={stroke} /></>;
}

/** Decorative glyphs only. The existing carousel owns the tile, radius, spacing and label. */
export function DoctorShortcutIcon({ name, size }: { name: DoctorShortcutIconName; size: number }) {
  const stroke = Math.max(1.25, size * .027);
  const paper: ViewStyle = { position: 'absolute', left: size * .305, top: size * .225, width: size * .39, height: size * .54, borderRadius: size * .025, borderWidth: stroke };
  let glyph: React.ReactNode;
  if (name === 'calendar') {
    glyph = <View style={s.layers}>
      <Ionicons name="calendar-clear-outline" size={size * .61} color={colors.teal} />
      <Text allowFontScaling={false} style={[s.day, { top: size * .235, fontSize: size * .25, lineHeight: size * .3 }]}>28</Text>
    </View>;
  } else if (name === 'patients') {
    glyph = <Ionicons name="people-outline" size={size * .64} color="white" />;
  } else if (name === 'teleconsult') {
    glyph = <Ionicons name="videocam-outline" size={size * .61} color="white" />;
  } else if (name === 'insurers') {
    glyph = <Ionicons name="shield-checkmark-outline" size={size * .67} color="white" />;
  } else if (name === 'insurance') {
    glyph = <Ionicons name="shield-checkmark-outline" size={size * .67} color={colors.navy} />;
  } else if (name === 'notices') {
    glyph = <Ionicons name="notifications-outline" size={size * .64} color="white" />;
  } else if (name === 'follow-up') {
    const points = [[.19, .65], [.38, .46], [.52, .57], [.8, .29]] as const;
    glyph = <>
      {points.slice(0, -1).map(([x, y], index) => <Line key={index} x1={x * size} y1={y * size} x2={points[index + 1][0] * size} y2={points[index + 1][1] * size} stroke={stroke} color={colors.navy} />)}
      <View testID="doctor-follow-up-dot" style={{ position: 'absolute', left: size * .8 - size * .043, top: size * .29 - size * .043, width: size * .086, height: size * .086, borderRadius: size * .043, backgroundColor: colors.teal }} />
    </>;
  } else if (name === 'office') {
    glyph = <>
      <View style={[paper, { borderColor: colors.teal }]} />
      <Cross centerX={size * .5} centerY={size * .425} length={size * .16} stroke={stroke} color={colors.teal} />
      <View style={{ position: 'absolute', left: size * .61, top: size * .58, width: stroke * 1.35, height: stroke * 1.35, borderRadius: stroke, backgroundColor: colors.teal }} />
      <Line x1={size * .24} y1={size * .765} x2={size * .76} y2={size * .765} color={colors.teal} stroke={stroke} />
    </>;
  } else if (name === 'hospitals') {
    glyph = <>
      <View style={{ position: 'absolute', left: size * .23, top: size * .23, width: size * .54, height: size * .54, borderRadius: size * .045, borderWidth: stroke, borderColor: 'white' }} />
      <Cross centerX={size * .5} centerY={size * .5} length={size * .22} stroke={stroke} color="white" />
    </>;
  } else {
    const left = size * .305, right = size * .695, top = size * .225, bottom = size * .72;
    glyph = <>
      <Line x1={left} y1={top} x2={right} y2={top} color={colors.navy} stroke={stroke} />
      <Line x1={left} y1={top} x2={left} y2={bottom} color={colors.navy} stroke={stroke} />
      <Line x1={right} y1={top} x2={right} y2={bottom} color={colors.navy} stroke={stroke} />
      {Array.from({ length: 6 }, (_, index) => <Line key={index} x1={left + (right - left) * index / 6} y1={bottom + (index % 2 ? size * .035 : 0)} x2={left + (right - left) * (index + 1) / 6} y2={bottom + ((index + 1) % 2 ? size * .035 : 0)} color={colors.navy} stroke={stroke} />)}
      <Text allowFontScaling={false} style={[s.dollar, { left, top: size * .315, width: right - left, fontSize: size * .27, lineHeight: size * .33 }]}>$</Text>
    </>;
  }
  return <View testID={`doctor-shortcut-icon-${name}`} pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[s.root, { width: size, height: size }]}>{glyph}</View>;
}

const s = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center' },
  layers: { alignItems: 'center', justifyContent: 'center' },
  day: { position: 'absolute', color: colors.teal, fontWeight: '600', textAlign: 'center' },
  dollar: { position: 'absolute', color: colors.navy, fontWeight: '400', textAlign: 'center', includeFontPadding: false },
});
