import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { Policy } from '../domain/types';
import { insuranceExpiryBadge, insurancePlanName, insuranceStatus, maskedPolicyNumber } from '../domain/insurancePresentation';
import { directoryInsurerLogoSource, resolveDirectoryInsurer } from './DirectoryInsurerLogo';
import InsuranceCardLayout, { DEFAULT_INSURANCE_CARD_METRICS, InsuranceCardBrand, insuranceCardStyles as card } from './InsuranceCardLayout';
import type { InsuranceCardMeasure, InsuranceCardMetrics } from './InsuranceCardLayout';
import { Icon } from './ui';

type Props = { policy: Policy; testID?: string; expiryTestID?: string; layout?: InsuranceCardMetrics; onMeasure?: InsuranceCardMeasure };

/** The policy remains insurance data; the card adds no payment or coverage capability. */
export default function InsuranceMemberCard({ policy, testID = 'insurance-member-card', expiryTestID,
  layout = DEFAULT_INSURANCE_CARD_METRICS, onMeasure }: Props) {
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

  return <InsuranceCardLayout variant="private" testID={testID} layout={layout} onMeasure={onMeasure}
    accessibilityLabel={`${plan}. Titular: ${policy.holder}. Póliza ${number}. ${status}. ${expiry.label} ${expiry.date}. Aseguradora: ${insurerName}.`}
    footnote={source ? insurerName : undefined} footnoteTestID={source ? `${testID}-insurer-name` : undefined}
    top={<View style={card.top}>
      <InsuranceCardBrand testID={testID} color="#FFFFFF" />
      <View style={[s.status, { borderColor: statusColor }]}><View style={[s.dot, { backgroundColor: statusColor }]} /><Text style={[s.statusText, { color: statusColor }]}>{status}</Text></View>
    </View>}
    middle={<View style={s.planGroup}><Text style={s.kicker}>MI SEGURO</Text><Text testID={`${testID}-plan`} style={s.plan}>{cardTitle}</Text></View>}
    bottom={<View style={card.bottom}>
      <View style={card.member}>
        <View style={{ minHeight: layout.holder }}><Text testID={`${testID}-holder`} style={[card.holder, s.holder]}
          onLayout={({ nativeEvent: { layout: measured } }) => onMeasure?.('holder', measured.height)}>{policy.holder.toLocaleUpperCase('es')}</Text></View>
        <Text testID={`${testID}-number`} style={[card.number, s.number]}>Póliza {number}</Text>
      </View>
      <View style={[card.divider, s.divider]} />
      <View testID={expiryTestID} accessible accessibilityLabel={`${status}. ${expiry.label} ${expiry.date}`} style={card.expiry}>
        <Text style={[card.expiryLabel, s.label]}>{expiry.label}</Text><Text style={[card.expiryValue, s.value]}>{expiry.date}</Text>
      </View>
      <View style={card.insurer}>
        <Text numberOfLines={1} style={[card.insurerCaption, s.label]}>Aseguradora</Text>
        {source ? <Image testID={`${testID}-insurer-logo-${insurer!.id}`} accessible={false} source={source} resizeMode="contain" style={s.insurerLogo} />
          : <Icon name="shield-outline" size={29} color="#CDEEEB" />}
        {!source && <Text testID={`${testID}-insurer-name`} style={s.insurerName}>{insurerName}</Text>}
      </View>
    </View>} />;
}

const s = StyleSheet.create({
  status: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1, borderWidth: .65, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3 },
  dot: { width: 4, height: 4, borderRadius: 2 },
  statusText: { fontSize: 10, lineHeight: 13 },
  planGroup: { gap: 6 },
  kicker: { color: '#8CE0D5', fontSize: 9, lineHeight: 11, letterSpacing: 1.5, fontWeight: '600' },
  plan: { color: '#FFFFFF', fontSize: 18, lineHeight: 22, fontWeight: '600', letterSpacing: -.4 },
  holder: { color: '#FFFFFF' },
  number: { color: '#BBD2E1' },
  divider: { backgroundColor: 'rgba(189,225,229,.36)' },
  label: { color: '#BBD2E1' },
  value: { color: '#FFFFFF' },
  insurerLogo: { width: 43, height: 43 },
  insurerName: { color: '#D1E6ED', fontSize: 8, lineHeight: 11, textAlign: 'center' },
});
