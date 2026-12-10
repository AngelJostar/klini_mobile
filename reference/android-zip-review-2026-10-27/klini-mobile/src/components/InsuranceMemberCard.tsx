import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { Policy } from '../domain/types';
import { insuranceExpiryBadge, insurancePlanName, insuranceStatus, maskedPolicyNumber } from '../domain/insurancePresentation';
import { directoryInsurerLogoSource, resolveDirectoryInsurer } from './DirectoryInsurerLogo';
import { Icon } from './ui';

type Props = { policy: Policy; testID?: string; expiryTestID?: string };

/** The policy remains insurance data; the card adds no payment or coverage capability. */
export default function InsuranceMemberCard({ policy, testID = 'insurance-member-card', expiryTestID }: Props) {
  const [cardHeight, setCardHeight] = useState(198);
  const plan = insurancePlanName(policy);
  const expiry = insuranceExpiryBadge(policy);
  const status = insuranceStatus(policy);
  const number = maskedPolicyNumber(policy);
  const example = policy.id === 'policy-demo' && policy.insurer === 'Aseguradora de ejemplo';
  const insurer = resolveDirectoryInsurer(example ? 'AXA' : policy.insurer);
  const source = directoryInsurerLogoSource(example ? 'AXA' : policy.insurer);
  const insurerName = example ? 'AXA · Ejemplo' : insurer?.name ?? policy.insurer;
  const statusColor = status === 'Vigente' ? '#CCF5ED' : status === 'Vencida' ? '#F4B0B7' : '#EED49C';
  const cardTitle = example ? 'Gastos médicos mayores' : plan;

  return <View testID={testID} accessible accessibilityLabel={`${plan}. Titular: ${policy.holder}. Póliza ${number}. ${status}. ${expiry.label} ${expiry.date}. Aseguradora: ${insurerName}.`} style={s.shadow}>
    <LinearGradient colors={['#11B9B5', '#008D96', '#07384B']} locations={[0, .5, 1]} start={{ x: 1, y: 0 }} end={{ x: .6, y: 1 }} style={s.card} onLayout={({ nativeEvent: { layout } }) => setCardHeight(previous => Math.abs(previous - layout.height) < .5 ? previous : layout.height)}>
      <LinearGradient pointerEvents="none" accessible={false} colors={['#102D4B', '#071D36', '#0C2945']} start={{ x: .6, y: .2 }} end={{ x: 1, y: 1 }} style={[s.curve, { width: cardHeight * 5, height: cardHeight * 5, borderRadius: cardHeight * 2.5, right: -cardHeight * .008, top: -cardHeight * 2.7 }]} />
      <View style={s.top}>
        <View style={s.kliniBrand}><View style={s.kliniArtwork}>
          <Image testID={`${testID}-klini-logo`} accessible={false} source={require('../../assets/klini-logo.png')} resizeMode="stretch" style={s.kliniLogo} />
          <View pointerEvents="none" style={[s.logoDot, s.logoDotFirst]} /><View pointerEvents="none" style={[s.logoDot, s.logoDotSecond]} />
        </View></View>
        <View style={[s.status, { borderColor: statusColor }]}><View style={[s.dot, { backgroundColor: statusColor }]} /><Text style={[s.statusText, { color: statusColor }]}>{status}</Text></View>
      </View>
      <View style={s.planGroup}><Text style={s.kicker}>MI SEGURO</Text><Text testID={`${testID}-plan`} style={s.plan}>{cardTitle}</Text></View>
      <View style={s.bottom}>
        <View style={s.member}>
          <Text testID={`${testID}-holder`} style={s.holder}>{policy.holder.toLocaleUpperCase('es')}</Text>
          <Text testID={`${testID}-number`} style={s.number}>Póliza {number}</Text>
        </View>
        <View style={s.divider} />
        <View testID={expiryTestID} accessible accessibilityLabel={`${status}. ${expiry.label} ${expiry.date}`} style={s.expiry}><Text style={s.label}>{expiry.label}</Text><Text style={s.value}>{expiry.date}</Text></View>
        <View style={s.insurer}>
          <Text numberOfLines={1} style={s.insurerCaption}>Aseguradora</Text>
          {source ? <Image testID={`${testID}-insurer-logo-${insurer!.id}`} accessible={false} source={source} resizeMode="contain" style={s.insurerLogo} />
            : <Icon name="shield-outline" size={29} color="#CDEEEB" />}
          {!source && <Text testID={`${testID}-insurer-name`} style={s.insurerName}>{insurerName}</Text>}
        </View>
      </View>
    </LinearGradient>
    {source && <Text testID={`${testID}-insurer-name`} style={s.sourceName}>{insurerName}</Text>}
  </View>;
}

const s = StyleSheet.create({
  shadow: { width: '100%' },
  card: { minHeight: 198, padding: 16, borderRadius: 22, overflow: 'hidden', justifyContent: 'space-between', gap: 8, boxShadow: '0 7px 18px rgba(8,36,65,.13)' },
  curve: { position: 'absolute' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  kliniBrand: { width: 94, height: 38, overflow: 'hidden' },
  // Preserve the original 1938×812 artwork and restore its two turquoise dots
  // at their measured coordinates after tinting the wordmark white.
  kliniArtwork: { position: 'absolute', width: 122, height: 122 * 812 / 1938, left: -11.8, top: -7.4 },
  kliniLogo: { width: '100%', height: '100%', tintColor: '#FFFFFF' },
  logoDot: { position: 'absolute', top: 150 / 1938 * 122, width: 112 / 1938 * 122, height: 112 / 1938 * 122, borderRadius: 8, backgroundColor: '#00B5AF' },
  logoDotFirst: { left: 811 / 1938 * 122 },
  logoDotSecond: { left: 1486 / 1938 * 122 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1, borderWidth: .65, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3 },
  dot: { width: 4, height: 4, borderRadius: 2 },
  statusText: { fontSize: 10, lineHeight: 13 },
  planGroup: { gap: 6 },
  kicker: { color: '#8CE0D5', fontSize: 9, lineHeight: 11, letterSpacing: 1.5, fontWeight: '600' },
  plan: { color: '#FFFFFF', fontSize: 18, lineHeight: 22, fontWeight: '600', letterSpacing: -.4 },
  bottom: { flexDirection: 'row', alignItems: 'flex-end', gap: 9, paddingRight: 24 },
  member: { flex: 1.1, minWidth: 0, gap: 5, paddingBottom: 2 },
  holder: { color: '#FFFFFF', fontSize: 10.5, lineHeight: 14, fontWeight: '500', letterSpacing: .2 },
  number: { color: '#BBD2E1', fontSize: 9, lineHeight: 12 },
  divider: { width: .65, height: 27, backgroundColor: 'rgba(189,225,229,.36)', marginBottom: 2 },
  label: { color: '#BBD2E1', fontSize: 8.5, lineHeight: 12 },
  value: { color: '#FFFFFF', fontSize: 10.5, lineHeight: 14, fontWeight: '500' },
  expiry: { flex: 1, minWidth: 0, gap: 3, paddingBottom: 2 },
  insurer: { width: 43, flexShrink: 0, alignItems: 'center', gap: 4 },
  insurerCaption: { width: 62, alignSelf: 'flex-start', color: '#BBD2E1', fontSize: 7.5, lineHeight: 10 },
  insurerLogo: { width: 43, height: 43 },
  insurerName: { color: '#D1E6ED', fontSize: 8, lineHeight: 11, textAlign: 'center' },
  sourceName: { alignSelf: 'flex-end', color: '#6E8195', fontSize: 8, lineHeight: 12, marginTop: 4, marginRight: 5 },
});
