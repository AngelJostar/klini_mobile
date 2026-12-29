import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { subscriptionPackages, type SubscriptionPackage } from '../domain/subscriptionPackages';
import { getSubscriptionOverview } from '../domain/subscriptionPlan';
import { useAppStore } from '../state/store';
import MenuHeader from './MenuHeader';
import SubscriptionPlanSummary from './SubscriptionPlanSummary';
import { colors, Icon } from './ui';

type Props = {
  onBack: () => void;
  onClose: () => void;
  onManageAi?: () => void;
  previewOnly?: boolean;
  focusNextPlan?: boolean;
};
const plansByMonthlyPrice = [...subscriptionPackages].sort((left, right) => left.monthlyPrice - right.monthlyPrice);

function PlanBenefits({ plan }: { plan: SubscriptionPackage }) {
  return <View style={s.planDetails}>
    <View style={s.benefits}>{plan.benefits.map(benefit => <View key={benefit} style={s.benefit}><Icon name="check" size={16} color="#009FA8" /><Text style={s.benefitText}>{benefit}</Text></View>)}</View>
    {!!plan.includes && <Text style={s.includes}>{plan.includes}{plan.id === 'integrated-ai' ? ', más IA.' : '.'}</Text>}
    {!!plan.note && <Text style={s.note}>{plan.note}</Text>}
  </View>;
}

type PlanCardProps = {
  plan: SubscriptionPackage;
  current: boolean;
  next: boolean;
  preview: boolean;
  onExpand: () => void;
  onSelect?: () => void;
};

function PlanCard({ plan, current, next, preview, onExpand, onSelect }: PlanCardProps) {
  const [expanded, setExpanded] = useState(false);
  const label = expanded ? 'Ocultar detalle' : 'Ver detalle';
  const name = <Text testID={`subscription-package-${plan.id}-name`} accessibilityRole="header" style={s.planName}>{plan.name}</Text>;
  const badge = (current || next) && <View style={s.cardTop}>
    {next && <Icon name="sparkles-outline" size={23} color="#009AA5" />}
    <View style={[s.badge, current && s.currentBadge]}>
      {current && <Icon name="check" size={13} color="#009AA5" />}
      <Text style={[s.badgeText, current && s.currentBadgeText]}>
        {current ? preview ? 'Plan de ejemplo' : 'Tu plan actual' : preview ? 'SIGUIENTE NIVEL' : 'TU SIGUIENTE PLAN'}
      </Text>
    </View>
  </View>;
  return <View testID={`subscription-package-${plan.id}`} style={[s.card, current && s.currentCard, next && s.nextCard]}>
    {/* Keep the plan summary and disclosure as sibling controls so they can be activated independently. */}
    {onSelect && <Pressable testID={`subscription-package-${plan.id}-select`} accessibilityRole="button"
      accessibilityLabel={`${plan.name}, ${plan.monthlyPrice} pesos al mes, ${plan.storageLabel}. Ver resumen del plan`}
      onPress={onSelect} style={({ pressed }) => [StyleSheet.absoluteFill, pressed && s.cardPressed]} />}
    <View style={s.summaryHeader} pointerEvents="box-none">
      <View style={s.summaryLabel} pointerEvents="none">{badge || name}</View>
      <Pressable testID={`subscription-package-${plan.id}-toggle`} accessibilityRole="button"
        accessibilityLabel={`${label} de ${plan.name}`} accessibilityState={{ expanded }} aria-expanded={expanded}
        onPress={() => {
          if (!expanded) onExpand();
          setExpanded(value => !value);
        }}
        style={({ pressed }) => [s.detailButton, pressed && s.detailPressed]}>
        <Text style={s.detailLabel}>{label}</Text>
        <View style={s.detailIcon}>
          <Icon name={expanded ? 'chevronUp' : 'chevronDown'} size={16} color={colors.tealDark} />
        </View>
      </Pressable>
    </View>
    <View pointerEvents={onSelect ? 'none' : 'auto'} style={s.planDetails}>
      {badge && name}
      <Text testID={`subscription-package-${plan.id}-price`} style={s.price}>${plan.monthlyPrice}<Text style={s.period}> MXN / mes</Text></Text>
      <Text testID={`subscription-package-${plan.id}-storage`} style={s.storage}>{plan.storageLabel} de almacenamiento</Text>
      {expanded && <View testID={`subscription-package-${plan.id}-details`}><PlanBenefits plan={plan} /></View>}
    </View>
  </View>;
}

export default function SubscriptionPackagesPanel({ onBack, onClose, onManageAi, previewOnly = false, focusNextPlan = false }: Props) {
  const { state } = useAppStore();
  const overview = getSubscriptionOverview(state);
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPackage | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const planList = useRef<{
    viewport?: number;
    listY?: number;
    card?: { y: number; height: number };
    targetId?: string;
    initial: boolean;
    offset: number;
  }>({ initial: focusNextPlan, targetId: focusNextPlan ? (overview.nextPlan ?? overview.currentPlan).id : undefined, offset: 0 });

  // Align the suggested plan on entry. When opening details, only reveal the part hidden by the footer.
  function positionPlan() {
    const { viewport, listY, card, initial, offset } = planList.current;
    if (!viewport || listY == null || !card?.height || !scroll.current) return;
    const top = listY + card.y;
    const inset = Math.min(12, Math.max(0, viewport - card.height));
    const y = initial ? top - inset : top + card.height + inset - viewport;
    if (initial || y > offset) scroll.current.scrollTo({ y: Math.max(0, y), animated: false });
    planList.current.initial = false;
    planList.current.targetId = undefined;
    planList.current.card = undefined;
  }

  const back = useCallback(() => {
    if (selectedPlan) setSelectedPlan(null);
    else onBack();
  }, [onBack, selectedPlan, setSelectedPlan]);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    if (Platform.OS !== 'web') return () => listener.remove();
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); back(); } };
    window.addEventListener('keydown', escape, true);
    return () => { listener.remove(); window.removeEventListener('keydown', escape, true); };
  }, [back]);

  return <View testID="subscription-packages" style={s.root}>
    <MenuHeader
      title={selectedPlan ? 'Detalle del plan' : previewOnly ? 'Planes de Klini' : 'Tu suscripción'}
      titleTestID="subscription-upgrade-title"
      backTestID="subscription-upgrade-back"
      backLabel="Volver"
      closeTestID="subscription-upgrade-close"
      closeLabel="Cerrar suscripción"
      onBack={back}
      onClose={onClose}
    />
    {selectedPlan && <SubscriptionPlanSummary plan={selectedPlan} onBack={back}>
      <PlanBenefits plan={selectedPlan} />
    </SubscriptionPlanSummary>}
    <ScrollView ref={scroll} testID="subscription-plans-scroll" style={selectedPlan ? s.hidden : s.scroll} keyboardShouldPersistTaps="handled"
      scrollEventThrottle={16}
      onScroll={event => { planList.current.offset = event.nativeEvent.contentOffset.y; }}
      onLayout={event => { planList.current.viewport = event.nativeEvent.layout.height; positionPlan(); }}
      contentContainerStyle={s.content}>
        <View style={s.accountScope}><Icon name="people" size={14} color="#7993A6" /><Text style={s.caption}>{!previewOnly ? 'Un plan para toda tu cuenta' : 'Comparación de planes de ejemplo'}</Text></View>
        <View testID="subscription-plan-list" style={s.planList}
          onLayout={event => { planList.current.listY = event.nativeEvent.layout.y; positionPlan(); }}>
          {plansByMonthlyPrice.map(plan => {
            const current = plan.id === overview.currentPlan.id;
            const next = plan.id === overview.nextPlan?.id;
            return <View key={plan.id} testID={current ? 'subscription-current-plan' : next ? 'subscription-next-plan' : undefined}
              onLayout={event => {
                if (planList.current.targetId !== plan.id) return;
                planList.current.card = event.nativeEvent.layout;
                positionPlan();
              }}>
              <PlanCard plan={plan} current={current} next={next} preview={previewOnly}
                onSelect={!previewOnly ? () => setSelectedPlan(plan) : undefined}
                onExpand={() => { planList.current.targetId = plan.id; }} />
            </View>;
          })}
        </View>
        {!overview.nextPlan && <View style={s.topPlan}><Icon name="checkCircle" size={26} color={colors.tealDark} /><Text style={s.sectionTitle}>{!previewOnly ? 'Ya tienes el plan más completo.' : 'IA MAX: nuestro nivel más completo.'}</Text></View>}
        <Text style={s.note}>Capacidad y beneficios propuestos para esta demostración.</Text>
        {!!onManageAi && <Pressable testID="subscription-manage-ai" accessibilityRole="button" onPress={onManageAi} style={s.linkButton}><Text style={s.link}>Gestionar acceso de Klini IA</Text><Icon name="chevronRight" size={14} color={colors.tealDark} /></Pressable>}
    </ScrollView>
    {!selectedPlan && <View style={s.footer}>
      {overview.nextPlan && <Pressable testID="subscription-upgrade-start" accessibilityRole="button"
        accessibilityState={{ disabled: previewOnly }} disabled={previewOnly}
        onPress={() => setSelectedPlan(overview.nextPlan ?? null)}
        style={({ pressed }) => [s.primary, (previewOnly || pressed) && s.dim]}>
        <Text style={s.primaryText}>Ver siguiente plan</Text>
      </Pressable>}
      <Text style={s.footerNote}>{previewOnly ? 'Vista previa · Compra de planes próximamente' : 'Consulta de planes · Compras no disponibles'}</Text>
    </View>}
  </View>;
}

const s = StyleSheet.create({
  hidden: { display: 'none' },
  summaryLabel: { flexShrink: 1, alignItems: 'flex-start' },
  cardPressed: { borderRadius: 12, backgroundColor: '#E7F7F6' },
  summaryHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6,
    marginRight: -6, marginVertical: -9 },
  detailButton: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44, maxWidth: '49%' },
  detailLabel: { fontSize: 12, fontWeight: '500', lineHeight: 18, color: colors.tealDark, flexShrink: 1 },
  detailIcon: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
  detailPressed: { opacity: .6 },
  planDetails: { gap: 5 },
  root: { flex: 1, minHeight: 0 },
  scroll: { flex: 1, minHeight: 0 }, content: { paddingHorizontal: 24, paddingBottom: 18, gap: 14 }, accountScope: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 6, marginBottom: 1 },
  planList: { gap: 14 }, card: { borderWidth: 1, borderColor: '#E1EAF0', borderRadius: 12, padding: 17, backgroundColor: '#FCFEFE', gap: 5 }, currentCard: { borderColor: '#C9DCEB' }, nextCard: { borderColor: '#00DEE0', backgroundColor: '#F7FDFD', boxShadow: '0 4px 18px rgba(0,210,215,.13)' }, cardTop: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 3 }, badge: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#E0F6F6', borderRadius: 15, paddingHorizontal: 9, paddingVertical: 3 }, badgeText: { flexShrink: 1, color: '#04868F', fontSize: 9, lineHeight: 14, fontWeight: '600', letterSpacing: .8 }, currentBadge: { backgroundColor: '#F5F9FC', paddingHorizontal: 4 }, currentBadgeText: { color: colors.navy, fontSize: 10, letterSpacing: 0 },
  planName: { flexShrink: 1, color: colors.navy, fontSize: 19, lineHeight: 26, fontWeight: '600' }, price: { color: colors.navy, fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -.7 }, period: { fontSize: 11, lineHeight: 18, letterSpacing: 0, fontWeight: '400' }, storage: { color: '#6A88A0', fontSize: 12, lineHeight: 19 }, benefits: { gap: 7, marginTop: 9 }, benefit: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 }, benefitText: { flex: 1, minWidth: 0, color: '#55758A', fontSize: 12, lineHeight: 18 }, includes: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#DCEAEC', paddingTop: 10, marginTop: 5, fontSize: 11, lineHeight: 17, color: '#87A1B4' }, note: { color: '#829AAD', fontSize: 10, lineHeight: 16 }, caption: { color: '#829AAD', fontSize: 11, lineHeight: 17 }, sectionTitle: { color: colors.navy, fontSize: 17, fontWeight: '600', lineHeight: 24 },
  footer: { paddingHorizontal: 24, paddingTop: 9, paddingBottom: 2, gap: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#EEF2F5' }, primary: { alignSelf: 'center', minHeight: 44, minWidth: 134, maxWidth: '100%', borderRadius: 25, paddingHorizontal: 23, paddingVertical: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#008F9B' }, primaryText: { color: 'white', fontSize: 12, lineHeight: 19, fontWeight: '600', textAlign: 'center' }, footerNote: { color: '#8AA0B1', fontSize: 9, lineHeight: 15, textAlign: 'center' }, linkButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44 }, link: { color: colors.tealDark, fontSize: 12, lineHeight: 19 }, dim: { opacity: .4 }, topPlan: { gap: 10, alignItems: 'center', paddingVertical: 20 },
});
