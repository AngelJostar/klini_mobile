import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { PharmacyList, PharmacyListRow } from './PharmacyList';
import { deliveryRows, type DeliveryRow, type DemoDelivery, type PharmacyPurchase } from '../domain/delivery';
import DeliveryMap from './DeliveryMap';
import IntegralServicePopup from './IntegralServicePopup';
import { colors, Icon } from './ui';

const dots = {
  'en-route': '#92CE76', preparing: '#F6C55D', delivered: '#A4BCD8', cancelled: '#CB9090', pending: '#F6C55D',
};

type Props = {
  tracking: boolean;
  demo: boolean;
  purchases: readonly PharmacyPurchase[];
  disabled: boolean;
  onSelect: (row: DeliveryRow) => void;
};

export default function DeliveryList({ tracking, demo, purchases, disabled, onSelect }: Props) {
  const [previous, setPrevious] = useState(false);
  const rows = deliveryRows(purchases, demo);
  const visible = rows.filter(row => row.status !== 'cancelled' && (row.status === 'delivered') === previous);
  const cancelled = previous ? rows.filter(row => row.status === 'cancelled') : [];
  return (
    <PharmacyList testID={tracking ? 'orders' : 'compras'}
      labels={tracking ? ['Activos', 'Anteriores'] : ['Por entregar', 'Entregadas']}
      secondSelected={previous} onChange={setPrevious}>
      {[...visible, ...cancelled].map(row => {
        const canTrack = 'sample' in row && row.sample.status === 'en-route';
        const label = !tracking ? 'Ver pedido' : canTrack ? 'Ver entrega' : 'Ver detalle';
        const id = !tracking ? 'compra' : canTrack ? 'order-track' : 'order-detail';
        return <React.Fragment key={row.id}>
          {!tracking && row === cancelled[0] && <Text style={s.section}>Canceladas</Text>}
          <PharmacyListRow testID={id + '-' + row.id} title={`Pedido #${row.id}`} summary={row.summary}
            dot={dots[row.status]} label={label} plain={tracking && !canTrack} disabled={disabled}
            accessibilityLabel={tracking ? label + ' del pedido ' + row.id : label + ' ' + row.id}
            onPress={() => onSelect(row)} />
        </React.Fragment>;
      })}
    </PharmacyList>
  );
}

export function OrderTrackingPopup({ order, onClose }: { order: DemoDelivery; onClose: () => void }) {
  const onRoute = order.status === 'en-route';
  const [contact, setContact] = useState<'call' | 'message' | null>(null);
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<string[]>([]);
  const returnToMap = () => setContact(null);
  const send = () => {
    const text = draft.trim();
    if (!text) return;
    setMessages(previous => [...previous, text]);
    setDraft('');
  };

  // Only demo deliveries have a map. Keep their contact actions within this order.
  if (onRoute && contact) {
    const calling = contact === 'call';
    return <IntegralServicePopup testID="delivery-contact" title={calling ? 'Llamada' : 'Mensaje'}
      subtitle={`Pedido #${order.id}`} onClose={returnToMap}
      footer={!calling && <View style={s.composer}>
        <TextInput testID="delivery-message-input" accessibilityLabel="Mensaje al mensajero"
          placeholder="Escribe un mensaje" placeholderTextColor={colors.muted} style={s.input}
          value={draft} onChangeText={setDraft} maxLength={500} returnKeyType="send" onSubmitEditing={send} />
        <Pressable testID="delivery-message-send" accessibilityRole="button" accessibilityLabel="Enviar mensaje de prueba"
          onPress={send} disabled={!draft.trim()} style={[s.contact, !draft.trim() && s.dim]}>
          <Icon name="send" color={colors.tealDark} />
        </Pressable>
      </View>}>
      <View style={s.conversation}>
        <Text style={s.estimateText}>{order.courier}</Text>
        <Text style={s.caption}>{calling ? 'Llamada simulada' : 'Demostración · Solo tú ves estos mensajes'}</Text>
        {calling ? <Pressable testID="delivery-hang-up" accessibilityRole="button" accessibilityLabel="Colgar"
          onPress={returnToMap} style={[s.contact, s.hangUp]}>
          <Icon name="call" color="#fff" />
        </Pressable> : messages.map((text, index) =>
          <Text key={index} style={s.bubble} accessibilityLiveRegion="polite">{text}</Text>)}
      </View>
    </IntegralServicePopup>;
  }
  return (
    <IntegralServicePopup testID={onRoute ? 'delivery' : 'order-detail'} title={`Pedido #${order.id}`} onClose={onClose}>
      {onRoute && <DeliveryMap route={order.route} />}
      <View style={s.detail}>
        <View style={s.estimate}>
          <View accessible={false} style={[s.dot, { backgroundColor: dots[order.status] }]} />
          <Text testID="order-status" style={s.estimateText}>{onRoute ? `Llega en ${order.minutes} min` :
            order.status === 'delivered' ? 'Entregado' : 'En preparación'}</Text>
          {order.status === 'delivered' && <Text testID="order-delivered-date" style={[s.value, s.deliveryDate]}>{order.date}</Text>}
        </View>
        {onRoute && <Detail label="Mensajero" value={order.courier} />}
        {!onRoute && <Detail label="Producto" value={order.item} />}
        <Detail label={order.status === 'delivered' ? 'Entregado en' : 'Destino'} value={order.destination} />
        {order.status === 'preparing' && <Text style={s.note}>La ruta aparecerá cuando salga tu pedido.</Text>}
        {onRoute ? <View style={s.actions}>
          <Pressable testID="delivery-call" accessibilityRole="button" accessibilityLabel={`Llamar a ${order.courier}`}
            accessibilityHint="Llamada simulada" onPress={() => setContact('call')} style={contactStyle}>
            <Icon name="call" size={22} color={colors.tealDark} />
          </Pressable>
          <Pressable testID="delivery-message" accessibilityRole="button" accessibilityLabel={`Enviar mensaje a ${order.courier}`}
            accessibilityHint="Chat de demostración" onPress={() => setContact('message')} style={contactStyle}>
            <Icon name="chatbubble-outline" size={22} color={colors.tealDark} />
          </Pressable>
        </View> : <Text style={s.caption}>Pedido de ejemplo</Text>}
      </View>
    </IntegralServicePopup>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <View style={s.detailRow}>
    <Text style={s.detailLabel}>{label}</Text>
    <Text style={s.value}>{value}</Text>
  </View>;
}

const contactStyle = ({ pressed }: { pressed: boolean }) => [s.contact, pressed && s.dim];
const s = StyleSheet.create({
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 32, borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line, paddingTop: 12, paddingBottom: 2 },
  contact: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E2F7F4' },
  dim: { opacity: .55 },
  hangUp: { backgroundColor: colors.danger, marginTop: 24, transform: [{ rotate: '135deg' }] },
  conversation: { alignItems: 'center', paddingVertical: 18 },
  composer: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, minWidth: 0, borderRadius: 22, paddingHorizontal: 14, height: 44, color: colors.navy, backgroundColor: '#EDF2F6' },
  bubble: { alignSelf: 'flex-end', maxWidth: '90%', marginTop: 10, backgroundColor: '#E2F7F4',
    borderRadius: 16, paddingHorizontal: 14, paddingVertical: 9, color: colors.navy, fontSize: 15 },
  section: { color: colors.muted, fontSize: 13, fontWeight: '600', marginTop: 20 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  detail: { paddingBottom: 16 },
  estimate: { flexDirection: 'row', alignItems: 'center', marginVertical: 14, gap: 8 },
  estimateText: { fontWeight: '700', color: colors.navy, fontSize: 20, lineHeight: 26, letterSpacing: -.5, flexShrink: 1 },
  deliveryDate: { marginLeft: 'auto', flexShrink: 0, fontVariant: ['tabular-nums'] },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 11, gap: 12,
    alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  detailLabel: { color: colors.muted, fontSize: 13, lineHeight: 19, flexShrink: 1 },
  value: { color: colors.navy, fontSize: 14, fontWeight: '500', lineHeight: 20, textAlign: 'right', flexShrink: 1 },
  note: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 10 },
  caption: { color: colors.muted, textAlign: 'center', fontSize: 11, lineHeight: 16, marginTop: 11 },
});
