import React, { type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { DoctorDemoItem } from '../domain/doctorDemo';
import { colors, Icon } from './ui';

/** Display-only sample record. The surrounding popup owns navigation and scrolling. */
export default function DoctorDemoDetails({ item, avatar }: { item: DoctorDemoItem; avatar?: ReactNode }) {
  const tone = item.statusTone ?? 'teal';
  return <View testID="doctor-demo-detail" style={s.content}>
    <View style={s.identity}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={s.avatar}>
        {avatar ?? (item.initials
          ? <Text maxFontSizeMultiplier={1.5} style={s.initials}>{item.initials}</Text>
          : <Icon name={item.icon} size={25} color={colors.tealDark} />)}
      </View>
      <View style={s.identityText}>
        <Text testID="doctor-demo-detail-title" accessibilityRole="header" style={s.title}>{item.title}</Text>
        <Text style={s.subtitle}>{item.subtitle}</Text>
        {!!item.meta && <Text style={s.meta}>{item.meta}</Text>}
      </View>
    </View>
    {(item.status || item.value) && <View style={s.summary}>
      {!!item.status && <View style={[s.status, tone === 'muted' && s.statusMuted, tone === 'amber' && s.statusAmber]}>
        <Text style={[s.statusText, tone === 'muted' && s.statusTextMuted, tone === 'amber' && s.statusTextAmber]}>{item.status}</Text>
      </View>}
      {!!item.value && <Text testID="doctor-demo-detail-value" style={s.value}>{item.value}</Text>}
    </View>}
    <View style={s.fields}>
      {item.details.map((detail, index) => <View key={`${detail.label}-${index}`} testID={`doctor-demo-detail-field-${index}`} style={s.field}>
        <Text style={s.label}>{detail.label}</Text>
        <Text style={s.fieldValue}>{detail.value}</Text>
      </View>)}
    </View>
  </View>;
}

const s = StyleSheet.create({
  content: { paddingTop: 5, paddingBottom: 10 },
  identity: { flexDirection: 'row', alignItems: 'flex-start', gap: 13, paddingBottom: 21 },
  avatar: { width: 52, height: 52, flexShrink: 0, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8F7F5' },
  initials: { color: colors.tealDark, fontSize: 18, lineHeight: 24, fontWeight: '600' },
  identityText: { flex: 1, minWidth: 0, gap: 4 },
  title: { color: colors.navy, fontSize: 21, lineHeight: 28, fontWeight: '700', letterSpacing: -.3 },
  subtitle: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  meta: { color: '#8195A7', fontSize: 11, lineHeight: 17 },
  summary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, paddingBottom: 20 },
  status: { maxWidth: '100%', alignSelf: 'flex-start', borderRadius: 15, paddingHorizontal: 11, paddingVertical: 5, backgroundColor: '#E8F7F5' },
  statusMuted: { backgroundColor: '#F1F5F7' },
  statusAmber: { backgroundColor: '#FFF5E5' },
  statusText: { color: colors.tealDark, fontSize: 11, lineHeight: 17, fontWeight: '500' },
  statusTextMuted: { color: colors.muted },
  statusTextAmber: { color: '#936312' },
  value: { color: colors.navy, fontSize: 21, lineHeight: 28, fontWeight: '600', flexShrink: 1 },
  fields: { borderTopWidth: 1, borderTopColor: colors.line },
  field: { paddingVertical: 15, gap: 5, borderBottomWidth: 1, borderBottomColor: '#EDF2F5' },
  label: { color: colors.muted, fontSize: 11, lineHeight: 17 },
  fieldValue: { color: colors.navy, fontSize: 14, lineHeight: 21 },
});
