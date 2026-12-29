import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import InsurancePanel from '../components/InsurancePanel';
import { MenuToolbar } from '../components/MenuHeader';
import SegmentedTabs from '../components/SegmentedTabs';
import InsuranceServicesMenu, { type InsuranceMenuService } from '../components/InsuranceServicesMenu';
import InsuranceServicePopup from '../components/InsuranceServicePopup';
import InsuranceMemberCard from '../components/InsuranceMemberCard';
import PublicInsuranceCard from '../components/PublicInsuranceCard';
import PublicCoverageFlow from '../components/PublicCoverageFlow';
import { DEFAULT_INSURANCE_CARD_METRICS, type InsuranceCardMetrics } from '../components/InsuranceCardLayout';
import BookingFooterButton from '../components/BookingFooterButton';
import { colors, Icon } from '../components/ui';
import { insuranceExpiryBadge, insurancePlanName, insuranceStatus, isInsuranceRenewalDue, maskedPolicyNumber } from '../domain/insurancePresentation';
import { todayISO } from '../domain/dates';
import type { ClinicalRecord, Policy } from '../domain/types';
import {
  addPublicCoverageDemo, createPublicCoverageDemo, publicInstitutionName, type PublicCoverage,
} from '../domain/publicCoverageDemo';
import { openAttachment, pickAttachment } from '../services/files';
import { useAppStore } from '../state/store';
import InsuranceManagementScreen from './InsuranceManagementScreen';
import InsuranceEnrollmentScreen from './InsuranceEnrollmentScreen';

type Page = 'home' | 'summary' | 'add' | 'manage' | 'renew' | 'explore';
type CoverageType = 'private' | 'public';
type PublicNavigation = { profileId: string; mode: 'menu' | 'add'; coverageId?: string };
type HeaderMetrics = { row: number; title: number; secondary: number };
type SharedPresentation = {
  header: HeaderMetrics;
  card: InsuranceCardMetrics;
  measureHeader: (slot: keyof HeaderMetrics, height: number) => void;
  measureCard: (slot: keyof InsuranceCardMetrics, height: number) => void;
};
const defaultPresentation = {
  header: { row: 0, title: 20, secondary: 19 },
  card: DEFAULT_INSURANCE_CARD_METRICS,
};

function useInsurancePresentation(key: string): SharedPresentation {
  const [measurements, setMeasurements] = useState<Record<string, typeof defaultPresentation>>({});
  const current = measurements[key] ?? defaultPresentation;
  return {
    ...current,
    measureHeader: (slot, height) => setMeasurements(previous => {
      const value = previous[key] ?? defaultPresentation;
      return height > value.header[slot] + .5
        ? { ...previous, [key]: { ...value, header: { ...value.header, [slot]: height } } } : previous;
    }),
    measureCard: (slot, height) => setMeasurements(previous => {
      const value = previous[key] ?? defaultPresentation;
      return height > value.card[slot] + .5
        ? { ...previous, [key]: { ...value, card: { ...value.card, [slot]: height } } } : previous;
    }),
  };
}

function PolicyRow({ policy, onOpen, onRenew, active, presentation }: {
  policy: Policy; onOpen: () => void; onRenew: () => void; active: boolean; presentation: SharedPresentation;
}) {
  const expiry = insuranceExpiryBadge(policy);
  const renewalDue = isInsuranceRenewalDue(policy);
  const [expiryBottom, setExpiryBottom] = useState<number | null>(null);

  return <View style={s.policyGroup}>
    <Pressable
      testID={`insurance-select-${policy.id}`}
      accessibilityRole="button"
      accessibilityLabel={`Ver seguro ${insurancePlanName(policy)}, póliza ${maskedPolicyNumber(policy)}, ${insuranceStatus(policy)}, ${expiry.label} ${expiry.date}. Titular: ${policy.holder}. Aseguradora: ${policy.insurer}.`}
      accessibilityHint="Abre Coberturas y Red médica"
      disabled={!active} focusable={active}
      onPress={onOpen}
      style={({ pressed }) => [s.policyOpen, pressed && s.policyPressed]}
    >
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View testID={`insurance-policy-header-${policy.id}`}
          onLayout={({ nativeEvent: { layout } }) => presentation.measureHeader('row', layout.height)}
          style={[s.menuRow, s.policyRow, { minHeight: Math.max(presentation.header.row, renewalDue && expiryBottom !== null ? expiryBottom + 48 : 0) }]}>
          <Icon name="shield-outline" size={30} color={colors.teal} />
          <View style={[s.flex, s.policyText]}>
            <Text style={[s.menuTitle, { minHeight: presentation.header.title }]}
              onLayout={({ nativeEvent: { layout } }) => presentation.measureHeader('title', layout.height)}>{insurancePlanName(policy)}</Text>
            <Text style={[s.secondary, { minHeight: presentation.header.secondary }]}
              onLayout={({ nativeEvent: { layout } }) => presentation.measureHeader('secondary', layout.height)}>{policy.insurer}</Text>
            <Text style={s.small}>Póliza {maskedPolicyNumber(policy)}</Text>
          </View>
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
          <InsuranceMemberCard policy={policy} testID={`insurance-home-card-${policy.id}`}
            layout={presentation.card} onMeasure={presentation.measureCard} />
        </View>
      </View>
    </Pressable>
    {renewalDue && expiryBottom !== null && <Pressable
      testID={`insurance-renew-${policy.id}`}
      accessibilityRole="button"
      accessibilityLabel={`Renovar póliza ${insurancePlanName(policy)}, ${maskedPolicyNumber(policy)}`}
      disabled={!active} focusable={active}
      onPress={onRenew}
      style={({ pressed }) => [s.renewAction, { top: expiryBottom, opacity: pressed ? .75 : 1 }]}
    ><Text style={s.link}>Renovar</Text></Pressable>}
  </View>;
}

function InsuranceHomeContent({ value, policies, coverages, presentation, onPolicy, onRenew, onAddPolicy, onExplore, onCoverage, onAddCoverage }: {
  value: CoverageType; policies: readonly Policy[]; coverages: readonly PublicCoverage[];
  presentation: SharedPresentation;
  onPolicy: (id: string) => void; onRenew: (id: string) => void; onAddPolicy: () => void; onExplore: () => void;
  onCoverage: (id: string) => void; onAddCoverage: () => void;
}) {
  const { header, card } = presentation;
  const [pageHeights, setPageHeights] = useState({ private: 0, public: 0 });
  const prepared = pageHeights.private > 0 && pageHeights.public > 0;
  const measurePage = (kind: CoverageType, height: number) =>
    setPageHeights(current => height > current[kind] + .5 ? { ...current, [kind]: height } : current);
  const privateActive = value === 'private';
  const publicActive = value === 'public';

  // Measure both presentations once, then keep their shared geometry and mounted images.
  // The inactive page has no touch, focus or accessibility targets.
  return <View testID="insurance-home-pages" style={{ height: Math.max(pageHeights.private, pageHeights.public, 1) }}>
    <View testID="insurance-private-home" pointerEvents={privateActive ? 'auto' : 'none'} aria-hidden={!privateActive}
      accessibilityElementsHidden={!privateActive} importantForAccessibility={privateActive ? 'auto' : 'no-hide-descendants'}
      onLayout={({ nativeEvent: { layout } }) => measurePage('private', layout.height)}
      style={[s.homePage, !privateActive && s.inactivePage, prepared && !privateActive && s.hiddenPage]}>
      {policies.map(item => <PolicyRow key={item.id} policy={item} active={privateActive} presentation={presentation}
        onOpen={() => onPolicy(item.id)} onRenew={() => onRenew(item.id)} />)}
      {!policies.length && <Text style={s.secondary}>Agrega una póliza para consultar tu seguro.</Text>}
      <Pressable testID="insurance-add-policy" accessibilityRole="button" disabled={!privateActive} focusable={privateActive}
        onPress={onAddPolicy} style={s.addRow}><Icon name="plus" size={20} color={colors.tealDark} /><Text style={s.addLabel}>Agregar póliza</Text></Pressable>
      <Pressable testID="insurance-new" accessibilityRole="button" disabled={!privateActive} focusable={privateActive}
        accessibilityLabel="Contratar un seguro nuevo" onPress={onExplore} style={s.addRow}>
        <Icon name="plus" size={20} color={colors.tealDark} /><Text style={s.addLabel}>Contratar un seguro nuevo</Text>
      </Pressable>
    </View>
    <View testID="insurance-public-home" pointerEvents={publicActive ? 'auto' : 'none'} aria-hidden={!publicActive}
      accessibilityElementsHidden={!publicActive} importantForAccessibility={publicActive ? 'auto' : 'no-hide-descendants'}
      onLayout={({ nativeEvent: { layout } }) => measurePage('public', layout.height)}
      style={[s.homePage, !publicActive && s.inactivePage, prepared && !publicActive && s.hiddenPage]}>
      {coverages.map(coverage => <View key={coverage.id} style={s.policyGroup}>
        <Pressable testID={`insurance-public-select-${coverage.id}`} accessibilityRole="button"
          accessibilityLabel={`Ver datos de ${publicInstitutionName(coverage.institutionId)}. Titular: ${coverage.holder}. Registro de ejemplo.`}
          accessibilityHint="Abre Coberturas y Red médica"
          disabled={!publicActive} focusable={publicActive} onPress={() => onCoverage(coverage.id)}
          style={({ pressed }) => [s.policyOpen, pressed && s.policyPressed]}>
          <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View testID={`insurance-public-header-${coverage.id}`}
              onLayout={({ nativeEvent: { layout } }) => presentation.measureHeader('row', layout.height)}
              style={[s.menuRow, s.policyRow, { minHeight: header.row }]}>
              <Icon name="shield-outline" size={30} color={colors.teal} />
              <View style={[s.flex, s.policyText]}>
                <Text style={[s.menuTitle, { minHeight: header.title }]}
                  onLayout={({ nativeEvent: { layout } }) => presentation.measureHeader('title', layout.height)}>{publicInstitutionName(coverage.institutionId)}</Text>
                <Text style={[s.secondary, { minHeight: header.secondary }]}
                  onLayout={({ nativeEvent: { layout } }) => presentation.measureHeader('secondary', layout.height)}>Institución pública</Text>
                <Text accessible={false} style={[s.small, s.reservedText]}>{'\u00a0'}</Text>
              </View>
              <View style={s.expiryBadge} />
              <Icon name="chevronRight" size={16} color={colors.muted} />
            </View>
            <View style={s.homeMemberCard}>
              <PublicInsuranceCard holder={coverage.holder} institutionName={publicInstitutionName(coverage.institutionId)}
                testID={`insurance-public-card-${coverage.id}`} layout={card} onMeasure={presentation.measureCard} />
            </View>
          </View>
        </Pressable>
      </View>)}
      {!coverages.length && <Text testID="insurance-public-empty" style={s.secondary}>Agrega una cobertura pública para consultar sus datos.</Text>}
      <Pressable testID="insurance-public-add" accessibilityRole="button" accessibilityLabel="Agregar cobertura pública"
        disabled={!publicActive} focusable={publicActive} onPress={onAddCoverage} style={s.addRow}>
        <Icon name="plus" size={20} color={colors.tealDark} /><Text style={s.addLabel}>Agregar cobertura pública</Text>
      </Pressable>
    </View>
  </View>;
}

export default function InsuranceScreen({ onClose }: { onClose: () => void }) {
  const { state, storageError, addRecord } = useAppStore();
  const { width, fontScale } = useWindowDimensions();
  const presentationKey = `${state.profile.id}-${width}-${fontScale}`;
  const presentation = useInsurancePresentation(presentationKey);
  const [page, setPage] = useState<Page>('home');
  const [selectedId, setSelectedId] = useState(state.policies[0]?.id ?? '');
  const [service, setService] = useState<InsuranceMenuService | null>(null);
  const [coverageType, setCoverageType] = useState<CoverageType>('private');
  const [publicCoverageDrafts, setPublicCoverageDrafts] = useState<Record<string, readonly PublicCoverage[]>>({});
  const [publicNavigation, setPublicNavigation] = useState<PublicNavigation | null>(null);
  const publicCoverages = publicCoverageDrafts[state.profile.id] ?? createPublicCoverageDemo(state.profile);
  const activePublicNavigation = publicNavigation?.profileId === state.profile.id ? publicNavigation : null;
  const selectedPublicCoverage = publicCoverages.find(coverage => coverage.id === activePublicNavigation?.coverageId);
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

  if (activePublicNavigation) return <PublicCoverageFlow
    key={`${state.profile.id}-${activePublicNavigation.mode}-${activePublicNavigation.coverageId ?? 'new'}`}
    mode={activePublicNavigation.mode} coverage={selectedPublicCoverage} holder={state.profile.name}
    existingCoverages={publicCoverages} onBack={() => setPublicNavigation(null)} onClose={onClose}
    onSave={coverage => {
      const profile = state.profile;
      setPublicCoverageDrafts(current => ({
        ...current,
        [profile.id]: addPublicCoverageDemo(current[profile.id] ?? createPublicCoverageDemo(profile), coverage),
      }));
      setCoverageType('public'); setPublicNavigation(null);
    }}
  />;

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
      <InsurancePanel title="Seguro médico" contentKey={page} onClose={onClose} onBack={back}
        toolbar={page === 'home' && <MenuToolbar>
          <SegmentedTabs testID="insurance-coverage-tabs" labels={['Privado', 'Público']}
            testIDs={['insurance-type-private', 'insurance-type-public']} secondSelected={coverageType === 'public'}
            onChange={isPublic => setCoverageType(isPublic ? 'public' : 'private')} />
        </MenuToolbar>}>
        {!!storageError && <Text accessibilityRole="alert" style={s.error}>{storageError}</Text>}
        {page === 'home' && <>
          <InsuranceHomeContent key={presentationKey} value={coverageType}
            policies={state.policies} coverages={publicCoverages} presentation={presentation}
            onPolicy={id => { setSelectedId(id); setPage('summary'); }}
            onRenew={id => { setSelectedId(id); setPage('renew'); }} onAddPolicy={() => setPage('add')}
            onExplore={() => setPage('explore')}
            onCoverage={coverageId => setPublicNavigation({ profileId: state.profile.id, mode: 'menu', coverageId })}
            onAddCoverage={() => setPublicNavigation({ profileId: state.profile.id, mode: 'add' })} />
        </>}

        {page === 'summary' && (policy ?
          <InsuranceServicesMenu testIDPrefix="insurance" onSelect={setService} />
        : <>
          <Text style={s.subtitle}>No hay pólizas registradas.</Text>
          <BookingFooterButton title="Agregar póliza" icon="plus" onPress={() => setPage('add')} />
        </>)}


      </InsurancePanel>
    </View>
    {service && policy && <InsuranceServicePopup key={`${policy.id}-${service}`} kind={service} policy={policy} doctors={state.doctors} records={records} onClose={() => setService(null)} onOpenRecord={openRecord} onAttachDocument={attachDocument} />}
  </View>;
}

const s = StyleSheet.create({
  homePage: { position: 'absolute', top: 0, left: 0, right: 0 },
  inactivePage: { opacity: 0 },
  hiddenPage: { display: 'none' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  addLabel: { flex: 1, color: colors.tealDark, fontSize: 14, lineHeight: 21 },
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
  policyPressed: { backgroundColor: '#F2FAF9', opacity: .8 },
  menuTitle: { fontSize: 14, fontWeight: '600', color: colors.navy, lineHeight: 20 },
  secondary: { fontSize: 12, color: colors.muted, lineHeight: 19 },
  small: { fontSize: 10, color: '#8497AA', lineHeight: 17 },
  reservedText: { opacity: 0 },
  expiryBadge: { width: 92, flexShrink: 0, alignSelf: 'flex-start', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 0 },
  expiryLabel: { color: colors.tealDark, fontSize: 10, lineHeight: 14, textAlign: 'center' },
  expiryDate: { color: colors.tealDark, fontSize: 11, fontWeight: '500', lineHeight: 15, textAlign: 'center' },
  link: { color: colors.tealDark, fontSize: 12 },
});
