import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { SubscriptionPackage } from '../domain/subscriptionPackages';
import { colors } from './ui';

type Props = React.PropsWithChildren<{ plan: SubscriptionPackage; onBack: () => void }>;

// The catalog describes proposed plans. A price alone cannot create a subscription.
export default function SubscriptionPlanSummary({ plan, onBack, children }: Props) {
  return <>
    <ScrollView style={s.scroll} contentContainerStyle={s.content}>
      <View style={s.heading}>
        <Text testID="subscription-checkout-plan" accessibilityRole="header" style={s.name}>{plan.name}</Text>
        <Text style={s.storage}>{plan.storageLabel} de almacenamiento</Text>
      </View>
      <View style={s.row}>
        <Text style={s.label}>Precio mensual</Text>
        <Text testID="subscription-checkout-amount" style={s.amount}>${plan.monthlyPrice} MXN</Text>
      </View>
      {children}
      <Text testID="subscription-purchase-status" style={s.note}>
        {plan.monthlyPrice === 0
          ? 'Este plan es gratuito. Consultarlo no cambia tu suscripción.'
          : 'La compra de este plan aún no está disponible en la app. No se realizó ningún cobro.'}
      </Text>
    </ScrollView>
    <View style={s.footer}>
      <Pressable testID="subscription-checkout-done" accessibilityRole="button" onPress={onBack}
        style={({ pressed }) => [s.button, pressed && s.pressed]}>
        <Text style={s.buttonText}>Volver a los planes</Text>
      </Pressable>
    </View>
  </>;
}

const s = StyleSheet.create({
  scroll: { flex: 1, minHeight: 0 },
  content: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 20, gap: 14 },
  heading: { gap: 4 },
  name: { fontSize: 21, lineHeight: 28, fontWeight: '600', color: colors.navy },
  storage: { fontSize: 13, lineHeight: 20, color: '#55758A' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10,
    paddingBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#DCEAEC' },
  label: { flexShrink: 1, fontSize: 14, lineHeight: 21, color: colors.navy },
  amount: { fontSize: 18, lineHeight: 25, fontWeight: '600', color: colors.navy },
  note: { color: '#45677A', fontSize: 13, lineHeight: 20, backgroundColor: '#F0F8F8', padding: 14, borderRadius: 12 },
  footer: { alignItems: 'center', paddingHorizontal: 24, paddingVertical: 8 },
  button: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 24,
    paddingHorizontal: 22, paddingVertical: 10, backgroundColor: '#E3F7F5' },
  buttonText: { color: colors.tealDark, textAlign: 'center', fontSize: 13, lineHeight: 20, fontWeight: '600' },
  pressed: { opacity: .65 },
});
