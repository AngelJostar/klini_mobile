import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

export type InsuranceCardMetrics = { top: number; middle: number; bottom: number; holder: number };
export const DEFAULT_INSURANCE_CARD_METRICS: InsuranceCardMetrics = { top: 38, middle: 42, bottom: 57, holder: 14 };
export type InsuranceCardMeasure = (slot: keyof InsuranceCardMetrics, height: number) => void;

type Props = {
  variant: 'private' | 'public';
  testID: string;
  layout?: InsuranceCardMetrics;
  onMeasure?: InsuranceCardMeasure;
  top: React.ReactNode;
  middle: React.ReactNode;
  bottom: React.ReactNode;
  footnote?: string;
  footnoteTestID?: string;
  accessibilityLabel?: string;
  decorative?: boolean;
};

/** Both coverage types share geometry; only their artwork and content differ. */
export default function InsuranceCardLayout({ variant, testID, layout = DEFAULT_INSURANCE_CARD_METRICS,
  onMeasure, top, middle, bottom, footnote, footnoteTestID, accessibilityLabel, decorative = false }: Props) {
  const [cardHeight, setCardHeight] = useState(198);
  const isPublic = variant === 'public';
  const content = { top, middle, bottom };
  return <View testID={testID} pointerEvents={decorative ? 'none' : undefined} accessible={!decorative}
    accessibilityLabel={accessibilityLabel} style={s.shadow}>
    <LinearGradient testID={`${testID}-surface`}
      colors={isPublic ? ['#00B4B0', '#5AD7CF', '#008E95'] : ['#11B9B5', '#008D96', '#07384B']}
      locations={[0, .5, 1]} start={{ x: 1, y: 0 }} end={{ x: .6, y: 1 }} style={s.card}
      onLayout={({ nativeEvent: { layout: measured } }) => setCardHeight(previous => Math.abs(previous - measured.height) < .5 ? previous : measured.height)}>
      <LinearGradient pointerEvents="none" accessible={false}
        colors={isPublic ? ['#DDF4F1', '#E1F5F2', '#D9F1ED'] : ['#102D4B', '#071D36', '#0C2945']}
        start={isPublic ? { x: 0, y: .3 } : { x: .6, y: .2 }} end={{ x: 1, y: 1 }}
        style={[s.curve, { width: cardHeight * 5, height: cardHeight * 5, borderRadius: cardHeight * 2.5,
          right: -cardHeight * .008, top: -cardHeight * 2.7 }]} />
      {(['top', 'middle', 'bottom'] as const).map(slot => <View key={slot} style={[{ minHeight: layout[slot] }, slot === 'bottom' && s.bottomSlot]}>
        <View onLayout={({ nativeEvent: { layout: measured } }) => onMeasure?.(slot, measured.height)}>{content[slot]}</View>
      </View>)}
    </LinearGradient>
    <View style={s.footnote} accessible={false}>
      <Text testID={footnoteTestID} numberOfLines={1} style={[s.sourceName, !footnote && s.invisible]}>{footnote || '\u00A0'}</Text>
    </View>
  </View>;
}

export function InsuranceCardBrand({ testID, color }: { testID: string; color: string }) {
  return <View testID={`${testID}-brand`} style={s.kliniBrand}><View style={s.kliniArtwork}>
    <Image testID={`${testID}-klini-logo`} accessible={false} source={require('../../assets/klini-logo.png')}
      resizeMode="stretch" style={[s.kliniLogo, { tintColor: color }]} />
    <View pointerEvents="none" style={[s.logoDot, s.logoDotFirst]} /><View pointerEvents="none" style={[s.logoDot, s.logoDotSecond]} />
  </View></View>;
}

/** Shared columns also reserve the policy-only fields on a public coverage card. */
export const insuranceCardStyles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  bottom: { flexDirection: 'row', alignItems: 'flex-end', gap: 9, paddingRight: 24 },
  member: { flex: 1.1, minWidth: 0, gap: 5, paddingBottom: 2 },
  holder: { fontSize: 10.5, lineHeight: 14, fontWeight: '500', letterSpacing: .2 },
  number: { fontSize: 9, lineHeight: 12 },
  divider: { width: .65, height: 27, marginBottom: 2 },
  expiry: { flex: 1, minWidth: 0, gap: 3, paddingBottom: 2 },
  expiryLabel: { fontSize: 8.5, lineHeight: 12 },
  expiryValue: { fontSize: 10.5, lineHeight: 14, fontWeight: '500' },
  insurer: { width: 43, flexShrink: 0, alignItems: 'center', gap: 4 },
  insurerCaption: { width: 62, alignSelf: 'flex-start', fontSize: 7.5, lineHeight: 10 },
  invisible: { opacity: 0 },
});

const s = StyleSheet.create({
  shadow: { width: '100%' },
  card: { minHeight: 198, padding: 16, borderRadius: 22, overflow: 'hidden', justifyContent: 'space-between', gap: 8,
    boxShadow: '0 7px 18px rgba(8,36,65,.13)' },
  curve: { position: 'absolute' },
  bottomSlot: { justifyContent: 'flex-end' },
  kliniBrand: { width: 94, height: 38, overflow: 'hidden' },
  // Original 1938×812 artwork, with its turquoise dots restored after tinting.
  kliniArtwork: { position: 'absolute', width: 122, height: 122 * 812 / 1938, left: -11.8, top: -7.4 },
  kliniLogo: { width: '100%', height: '100%' },
  logoDot: { position: 'absolute', top: 150 / 1938 * 122, width: 112 / 1938 * 122, height: 112 / 1938 * 122,
    borderRadius: 8, backgroundColor: '#00B5AF' },
  logoDotFirst: { left: 811 / 1938 * 122 },
  logoDotSecond: { left: 1486 / 1938 * 122 },
  footnote: { minHeight: 16, paddingTop: 4 },
  sourceName: { alignSelf: 'flex-end', color: '#6E8195', fontSize: 8, lineHeight: 12, marginRight: 5 },
  invisible: { opacity: 0 },
});
