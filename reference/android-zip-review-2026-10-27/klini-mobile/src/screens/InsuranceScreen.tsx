import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import InsurancePanel from '../components/InsurancePanel';
import InsuranceServicePopup from '../components/InsuranceServicePopup';
import InsuranceMemberCard from '../components/InsuranceMemberCard';
import BookingFooterButton from '../components/BookingFooterButton';
import { colors, Icon } from '../components/ui';
import { insuranceExpiryBadge, insurancePlanName, insuranceStatus, isInsuranceRenewalDue, maskedPolicyNumber } from '../domain/insurancePresentation';
import { todayISO } from '../domain/dates';
import type { ClinicalRecord, Policy } from '../domain/types';
import { openAttachment, pickAttachment } from '../services/files';
import { useAppStore } from '../state/store';
import InsuranceManagementScreen from './InsuranceManagementScreen';
import InsuranceEnrollmentScreen from './InsuranceEnrollmentScreen';

type Page = 'home' | 'summary' | 'add' | 'manage' | 'renew' | 'explore';
type Service = 'credential' | 'coverage' | 'network' | 'documents';
const services: { key: Service; title: string }[] = [
  { key: 'coverage', title: 'Coberturas' },
  { key: 'network', title: 'Red médica' },
];

function PolicyRow({ policy, onOpen, onRenew }: { policy: Policy; onOpen: () => void; onRenew: () => void }) {
  const expiry = insuranceExpiryBadge(policy);
  const renewalDue = isInsuranceRenewalDue(policy);
  const [expiryBottom, setExpiryBottom] = useState<number | null>(null);

  return <View style={s.policyGroup}>
    <Pressable
      testID={`insurance-select-${policy.id}`}
      accessibilityRole="button"
      accessibilityLabel={`Ver seguro ${insurancePlanName(policy)}, póliza ${maskedPolicyNumber(policy)}, ${insuranceStatus(policy)}, ${expiry.label} ${expiry.date}. Titular: ${policy.holder}. Aseguradora: ${policy.insurer}.`}
      accessibilityHint="Abre Coberturas y Red médica"
      onPress={onOpen}
      style={({ pressed }) => [s.policyOpen, pressed && s.policyPressed]}
    >
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[s.menuRow, s.policyRow, renewalDue && expiryBottom !== null && { minHeight: expiryBottom + 48 }]}>
          <Icon name="shield-outline" size={30} color={colors.teal} />
          <View style={[s.flex, s.policyText]}><Text style={s.menuTitle}>{insurancePlanName(policy)}</Text><Text style={s.secondary}>{policy.insurer}</Text><Text style={s.small}>Póliza {maskedPolicyNumber(policy)}</Text></View>
          <View
            testID={`insurance-expiry-${policy.id}`}
            style={s.expiryBadge}
            onLayout={renewalDue ? ({ nativeEvent: { layout } }) => setExpiryBottom(layout.y + layout.height) : undefined}
          >
            <Text style={s.expiryLabel}>{expiry.label}</Text>
            <Text style={s.expiryDate}>{expiry.date}</Text>
          </View>
          <Icon name="chevronRight" size={16} color={colors.muted} />
        </View>
        <View style={s.homeMemberCard}>
          <InsuranceMemberCard policy={policy} testID={`insurance-home-card-${policy.id}`} />
        </View>
      </View>
    </Pressable>
    {renewalDue && expiryBottom !== null && <Pressable
      testID={`insurance-renew-${policy.id}`}
      accessibilityRole="button"
      accessibilityLabel={`Renovar póliza ${insurancePlanName(policy)}, ${maskedPolicyNumber(policy)}`}
      onPress={onRenew}
      style={({ pressed }) => [s.renewAction, { top: expiryBottom, opacity: pressed ? .75 : 1 }]}
    ><Text style={s.link}>Renovar</Text></Pressable>}
  </View>;
}

export default function InsuranceScreen({ onClose }: { onClose: () => void }) {
  const { state, storageError, addRecord } = useAppStore();
  const [page, setPage] = useState<Page>('home');
  const [selectedId, setSelectedId] = useState(state.policies[0]?.id ?? '');
  const [service, setService] = useState<Service | null>(null);
  const policy = state.policies.find(item => item.id === selectedId) ?? state.policies[0];
  const records = policy ? state.records.filter(record => record.title === `Póliza · ${policy.insurer} · ${policy.number}` && record.attachment) : [];

  function back() {
    if (page === 'home') onClose();
    else setPage('home');
  }
  async function attachDocument() {
    if (!policy) return;
    const attachment = await pickAttachment();
    if (!attachment) return;
    addRecord({ type: 'Nota', title: `Póliza · ${policy.insurer} · ${policy.number}`, date: todayISO(), doctorName: policy.insurer, description: `Documento administrativo de la póliza. Titular: ${policy.holder}.`, attachment });
  }
  async function openRecord(record: ClinicalRecord) {
    if (!record.attachment) throw new Error('Este registro no tiene un documento adjunto.');
    await openAttachment(record.attachment);
  }

  if (page === 'add' || page === 'manage' || page === 'renew') return <InsuranceManagementScreen
    key={`${page}-${selectedId}`}
    initialCreate={page === 'add'}
    initialPolicyId={page === 'manage' ? policy?.id : undefined}
    initialRenewalPolicyId={page === 'renew' ? selectedId : undefined}
    onClose={() => setPage(page === 'manage' && state.policies.some(item => item.id === selectedId) ? 'summary' : 'home')}
    onPolicySaved={id => { setSelectedId(id); setPage('summary'); }}
  />;

  if (page === 'explore') return <InsuranceEnrollmentScreen onClose={onClose} onBack={() => setPage('home')} />;


  return <View style={{ flex: 1 }}>
    <View style={{ flex: 1 }} pointerEvents={service ? 'none' : 'auto'} accessibilityElementsHidden={!!service} importantForAccessibility={service ? 'no-hide-descendants' : 'auto'}>
      <InsurancePanel title="Mi seguro" contentKey={page} onClose={onClose} onBack={back}>
        {!!storageError && <Text accessibilityRole="alert" style={s.error}>{storageError}</Text>}
        {page === 'home' && <>
          {state.policies.map(item => <PolicyRow
            key={item.id}
            policy={item}
            onOpen={() => { setSelectedId(item.id); setPage('summary'); }}
            onRenew={() => { setSelectedId(item.id); setPage('renew'); }}
          />)}
          {!state.policies.length && <Text style={s.secondary}>Agrega una póliza para consultar tu seguro.</Text>}
          <Pressable testID="insurance-add-policy" accessibilityRole="button" onPress={() => setPage('add')} style={s.textButton}><Icon name="plus" size={19} color={colors.tealDark} /><Text style={s.link}>Agregar póliza</Text></Pressable>
          <Pressable testID="insurance-new" accessibilityRole="button" onPress={() => setPage('explore')} style={[s.menuRow, s.newPolicyRow]}>
            <Icon name="shield-outline" size={30} color={colors.teal} />
            <View style={s.flex}><Text style={s.menuTitle}>Contratar un seguro nuevo</Text><Text style={s.secondary}>Explorar opciones</Text></View>
            <Icon name="chevronRight" size={20} color={colors.muted} />
          </Pressable>
        </>}

        {page === 'summary' && (policy ? <>
          <View style={s.services}>
            {services.map((item, index) => <Pressable key={item.key} testID={`insurance-service-${item.key}`} accessibilityRole="button" accessibilityLabel={item.title} onPress={() => setService(item.key)} style={({ pressed }) => [s.serviceRow, index === 0 && s.serviceDivider, pressed && s.policyPressed]}>
              <Text style={s.serviceLabel}>{item.title}</Text><Icon name="chevronRight" size={20} color={colors.navy} />
            </Pressable>)}
          </View>
        </> : <>
          <Text style={s.subtitle}>No hay pólizas registradas.</Text>
          <BookingFooterButton title="Agregar póliza" icon="plus" onPress={() => setPage('add')} />
        </>)}


      </InsurancePanel>
    </View>
    {service && policy && <InsuranceServicePopup key={`${policy.id}-${service}`} kind={service} policy={policy} doctors={state.doctors} records={records} onClose={() => setService(null)} onOpenRecord={openRecord} onAttachDocument={attachDocument} />}
  </View>;
}

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  error: { color: colors.danger, fontSize: 12, marginBottom: 12 },
  subtitle: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 12 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 20, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  policyGroup: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  policyOpen: { marginHorizontal: -24, paddingHorizontal: 24 },
  homeMemberCard: { paddingTop: 8, paddingBottom: 18 },
  policyRow: { gap: 10, borderBottomWidth: 0 },
  policyText: { alignSelf: 'flex-start' },
  renewAction: { position: 'absolute', right: 26, width: 92, minHeight: 44, paddingTop: 4, alignItems: 'center', justifyContent: 'flex-start' },
  newPolicyRow: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, borderBottomWidth: 0 },
  policyPressed: { backgroundColor: '#F2FAF9', opacity: .8 },
  menuTitle: { fontSize: 14, fontWeight: '600', color: colors.navy, lineHeight: 20 },
  secondary: { fontSize: 12, color: colors.muted, lineHeight: 19 },
  small: { fontSize: 10, color: '#8497AA', lineHeight: 17 },
  expiryBadge: { width: 92, flexShrink: 0, alignSelf: 'flex-start', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 0 },
  expiryLabel: { color: colors.tealDark, fontSize: 10, lineHeight: 14, textAlign: 'center' },
  expiryDate: { color: colors.tealDark, fontSize: 11, fontWeight: '500', lineHeight: 15, textAlign: 'center' },
  textButton: { flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start', paddingVertical: 15 },
  link: { color: colors.tealDark, fontSize: 12 },
  services: { marginTop: 3 },
  serviceRow: { minHeight: 76, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 22 },
  serviceDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  serviceLabel: { color: colors.navy, fontSize: 18, lineHeight: 24, fontWeight: '600' },
});
