import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TranstekPairingRequest, TranstekPairingResponse } from '../../modules/klini-transtek';
import type { TranstekController } from '../services/useTranstek';
import { colors, Icon } from './ui';

const weightText = (value: number) => value.toLocaleString('es-MX', { maximumFractionDigits: 2 });

/** Sibling overlay in the existing Parameters route; no additional native modal. */
export default function TranstekPopup({ controller, onClose, targetName }: { controller: TranstekController; onClose: () => void; targetName?: string }) {
  const insets = useSafeAreaInsets();
  const card = useRef<React.ComponentRef<typeof View>>(null);
  const close = useRef(onClose);
  const alive = useRef(false);
  const [actionError, setActionError] = useState('');
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    alive.current = true;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { close.current(); return true; });
    if (Platform.OS !== 'web') return () => { alive.current = false; subscription.remove(); };
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const node = card.current as unknown as HTMLElement | null;
    const frame = requestAnimationFrame(() => node?.querySelector<HTMLElement>('[data-testid="transtek-close"]')?.focus({ preventScroll: true }));
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close.current(); return; }
      if (event.key !== 'Tab' || !node) return;
      const controls = [...node.querySelectorAll<HTMLElement>('button,input,[tabindex="0"]')].filter(item => item.getClientRects().length && !item.hasAttribute('disabled') && item.getAttribute('aria-disabled') !== 'true');
      const first = controls[0], last = controls[controls.length - 1];
      if (!first) { event.preventDefault(); return; }
      if (!node.contains(document.activeElement)) { event.preventDefault(); (event.shiftKey ? last : first)?.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', keydown, true);
    return () => { alive.current = false; subscription.remove(); cancelAnimationFrame(frame); window.removeEventListener('keydown', keydown, true); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  const supported = controller.availability?.supported === true;
  const connected = controller.status === 'connected' && !!controller.device;
  const waiting = controller.status === 'waiting' && !!controller.device;
  const scanning = controller.status === 'scanning';
  const pairing = controller.status === 'pairing';
  const connecting = controller.status === 'connecting';
  const reading = controller.device && controller.reading?.deviceId === controller.device.id ? controller.reading : undefined;
  async function run(action: () => Promise<unknown>) {
    setActionError('');
    try { await action(); } catch { if (alive.current) setActionError('No se pudo completar la operación. Intenta de nuevo.'); }
  }
  const status = connected ? 'Conectada' : waiting ? 'En espera · Vinculada' : pairing ? 'Vinculando…' : connecting ? 'Conectando…' : 'Tu peso, en Klini.';
  return <View testID="transtek-overlay" style={s.overlay}>
    <Pressable testID="transtek-backdrop" accessibilityRole="button" accessibilityLabel="Cerrar báscula Transtek" onPress={onClose} style={StyleSheet.absoluteFill} />
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} pointerEvents="box-none" style={[s.position, { paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 16) }]}>
      <View ref={card} testID="transtek-popup" role="dialog" aria-modal accessibilityViewIsModal accessibilityLabel="Báscula Transtek" onAccessibilityEscape={onClose} style={s.card}>
        <View style={s.header}>
          <View style={s.scaleIcon}><Icon name="scale-outline" size={30} color={colors.tealDark} /></View>
          <View style={s.flex}><Text accessibilityRole="header" style={s.title}>Transtek</Text><Text testID="transtek-status" accessibilityLiveRegion="polite" style={[s.caption, connected && s.connected]}>{status}</Text></View>
          <Pressable testID="transtek-close" accessibilityRole="button" accessibilityLabel="Cerrar báscula Transtek" onPress={onClose} style={s.close}><Icon name="close" size={23} /></Pressable>
        </View>
        <ScrollView style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {(controller.device || targetName) && <Text testID="transtek-device-name" style={s.deviceName}>{controller.device?.name ?? targetName}</Text>}
          {!supported ? <View style={s.notice}><Icon name="bluetooth-outline" size={25} color={colors.tealDark} /><Text testID="transtek-unavailable" style={s.note}>{controller.availability === null ? 'Comprobando Bluetooth…' : controller.availability.reason || 'Para conectar tu báscula, instala una versión compatible de Klini con Transtek.'}</Text></View>
            : controller.pairingRequest ? <PairingChallenge key={controller.pairingRequest.requestId} request={controller.pairingRequest} respond={controller.respondToPairing} />
              : connected || waiting ? <>
                <View style={s.weight}>
                  <Text style={s.section}>Último peso estable</Text>
                  <Text testID="transtek-weight" accessibilityLabel={reading ? `${weightText(reading.weightKg)} kilogramos` : 'Sin lectura'} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.5} style={reading ? s.value : s.emptyValue}>{reading ? <>{weightText(reading.weightKg)}<Text style={s.unit}> kg</Text></> : 'Sin lectura'}</Text>
                  {!!reading && <Text testID="transtek-weight-time" style={s.caption}>{reading.date ? `${reading.date}${reading.time ? ` · ${reading.time}` : ''}` : 'Fecha de medición no disponible'}</Text>}
                  {controller.previewKg !== undefined && <Text testID="transtek-weight-preview" accessibilityLiveRegion="polite" style={s.preview}>Lectura en curso · {weightText(controller.previewKg)} kg</Text>}
                </View>
                <Text style={s.note}>{waiting ? 'Activa la báscula para recibir una nueva medición. El vínculo se conserva mientras está en reposo.' : 'Sube a la báscula y espera a que termine la medición. El peso estable aparecerá en Peso.'}</Text>
                <Pressable testID="transtek-disconnect" accessibilityRole="button" onPress={() => void run(controller.disconnect)} style={s.secondary}><Text style={s.secondaryText}>Desconectar báscula</Text></Pressable>
              </> : pairing || connecting ? <>
                <Text testID="transtek-connecting" accessibilityLiveRegion="polite" style={s.note}>{pairing ? 'Mantén la báscula activa. Sigue las indicaciones que aparezcan para vincularla.' : 'Activa y acerca tu báscula para conectar.'}</Text>
                <Pressable testID="transtek-cancel-connection" accessibilityRole="button" onPress={() => void run(controller.disconnect)} style={s.secondary}><Text style={s.secondaryText}>Cancelar conexión</Text></Pressable>
              </> : <>
                <Text style={s.note}>Activa tu báscula y acércala al teléfono para vincularla.</Text>
                <Pressable testID="transtek-scan" accessibilityRole="button" accessibilityState={{ disabled: controller.busy, busy: scanning }} disabled={controller.busy} onPress={() => void run(scanning ? controller.stopScan : controller.scan)} style={[s.primary, controller.busy && s.disabled]}><Text style={s.primaryText}>{scanning ? 'Detener búsqueda' : 'Buscar báscula'}</Text></Pressable>
                {scanning && <Text testID="transtek-searching" accessibilityLiveRegion="polite" style={s.caption}>Buscando básculas cercanas…</Text>}
                {!!controller.scanFinished && !controller.devices.length && <Text testID="transtek-empty-scan" style={s.note}>No se encontraron básculas. Actívala y vuelve a buscar.</Text>}
                <View testID="transtek-devices">
                  {controller.devices.map(device => <Pressable key={device.id} testID={`transtek-pair-${device.id}`} accessibilityRole="button" accessibilityLabel={`Vincular ${device.name}`} disabled={controller.busy} accessibilityState={{ disabled: controller.busy }} onPress={() => void run(() => controller.pair(device.id))} style={[s.deviceRow, controller.busy && s.disabled]}><Icon name="scale-outline" size={23} color={colors.tealDark} /><Text style={s.deviceChoice}>{device.name}</Text><Icon name="chevronRight" size={18} color="#74899D" /></Pressable>)}
                </View>
              </>}
          {!!(actionError || controller.error || controller.linkError) && <Text testID="transtek-error" accessibilityRole="alert" style={s.error}>{actionError || controller.error || controller.linkError}</Text>}
          {!!controller.linkError && !!controller.retryLink && <Pressable testID="transtek-link-retry" accessibilityRole="button" disabled={controller.savingLink} accessibilityState={{ disabled: !!controller.savingLink }} onPress={() => void run(() => controller.retryLink!())} style={s.secondary}><Text style={s.secondaryText}>Reintentar</Text></Pressable>}
          {!!controller.savingLink && <Text testID="transtek-saving-link" accessibilityLiveRegion="polite" style={s.caption}>Guardando vínculo…</Text>}
        </ScrollView>
        <Text style={s.footer}>Los pesos recibidos se muestran durante esta sesión.</Text>
      </View>
    </KeyboardAvoidingView>
  </View>;
}

function PairingChallenge({ request, respond }: { request: TranstekPairingRequest; respond: (response: TranstekPairingResponse) => Promise<void> }) {
  const [code, setCode] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const alive = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  async function send(response: Omit<TranstekPairingResponse, 'requestId' | 'kind'>) {
    if (sending) return;
    setSending(true); setError('');
    try { await respond({ requestId: request.requestId, kind: request.kind, ...response }); if (alive.current) setCode(''); }
    catch { if (alive.current) setError('No se pudo confirmar. Revisa la indicación de la báscula y vuelve a intentar.'); }
    finally { if (alive.current) setSending(false); }
  }
  return <View testID="transtek-pairing-challenge" style={s.challenge}>
    <Text accessibilityRole="header" style={s.challengeTitle}>{request.kind === 'code' ? 'Código de la báscula' : request.kind === 'confirm' ? 'Confirma la vinculación' : 'Elige tu perfil en la báscula'}</Text>
    {request.kind === 'code' ? <>
      <Text style={s.note}>Escribe el código que muestra tu báscula.</Text>
      <TextInput testID="transtek-pairing-code" accessibilityLabel="Código mostrado en la báscula" value={code} onChangeText={setCode} secureTextEntry autoCorrect={false} autoCapitalize="none" keyboardType="default" maxLength={32} editable={!sending} style={s.input} />
      <Pressable testID="transtek-pairing-submit-code" accessibilityRole="button" accessibilityState={{ disabled: sending || !code.trim(), busy: sending }} disabled={sending || !code.trim()} onPress={() => void send({ code: code.trim() })} style={[s.primary, (sending || !code.trim()) && s.disabled]}><Text style={s.primaryText}>{sending ? 'Confirmando…' : 'Continuar'}</Text></Pressable>
    </> : request.kind === 'confirm' ? <>
      <Text style={s.note}>Confirma que quieres vincular esta báscula a tu perfil.</Text>
      <Pressable testID="transtek-pairing-confirm" accessibilityRole="button" disabled={sending} accessibilityState={{ disabled: sending, busy: sending }} onPress={() => void send({ confirmed: true })} style={[s.primary, sending && s.disabled]}><Text style={s.primaryText}>{sending ? 'Confirmando…' : 'Confirmar'}</Text></Pressable>
      <Pressable testID="transtek-pairing-decline" accessibilityRole="button" disabled={sending} accessibilityState={{ disabled: sending }} onPress={() => void send({ confirmed: false })} style={s.secondary}><Text style={s.secondaryText}>Cancelar vinculación</Text></Pressable>
    </> : <>
      <Text style={s.note}>Selecciona el perfil que usarás para tus mediciones.</Text>
      {(request.users ?? []).map(user => <Pressable key={user.userNumber} testID={`transtek-pairing-user-${user.userNumber}`} accessibilityRole="button" disabled={sending || user.bound === true} accessibilityState={{ disabled: sending || user.bound === true }} onPress={() => void send({ userNumber: user.userNumber })} style={[s.deviceRow, (sending || user.bound === true) && s.disabled]}><View style={s.flex}><Text style={s.deviceChoice}>{user.name || `Perfil ${user.userNumber}`}</Text>{user.bound && <Text style={s.caption}>Ya vinculado</Text>}</View><Icon name="chevronRight" size={18} color="#74899D" /></Pressable>)}
      {!request.users?.some(user => user.bound !== true) && <Text style={s.error}>No hay perfiles disponibles en la báscula.</Text>}
    </>}
    {!!error && <Text testID="transtek-pairing-error" accessibilityRole="alert" style={s.error}>{error}</Text>}
  </View>;
}

const s = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 60, backgroundColor: 'rgba(8,36,65,.32)' }, position: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  card: { width: '100%', maxWidth: 390, maxHeight: '100%', flexShrink: 1, backgroundColor: 'white', borderRadius: 25, padding: 18, boxShadow: '0 14px 36px rgba(8,36,65,.16)' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingBottom: 15, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#DFE8ED' }, flex: { flex: 1, minWidth: 0 },
  scaleIcon: { width: 48, height: 48, backgroundColor: '#E7F8F5', borderRadius: 15, alignItems: 'center', justifyContent: 'center' }, title: { color: colors.navy, fontSize: 22, lineHeight: 28, fontWeight: '700' },
  caption: { color: '#74899D', fontSize: 11, lineHeight: 17, marginTop: 3 }, connected: { color: colors.tealDark }, close: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#EFF5F7', alignItems: 'center', justifyContent: 'center' },
  scroll: { flexShrink: 1, minHeight: 0 }, content: { gap: 16, paddingVertical: 16 }, deviceName: { color: '#6D859A', fontSize: 13, lineHeight: 20 },
  notice: { gap: 12, padding: 16, borderRadius: 17, backgroundColor: '#F0F8F7' }, note: { color: '#6C8397', fontSize: 13, lineHeight: 20 }, weight: { alignItems: 'center', paddingVertical: 12 }, section: { color: '#74899D', fontSize: 12, lineHeight: 18 },
  value: { color: colors.navy, fontSize: 42, lineHeight: 56, fontWeight: '700' }, unit: { color: '#74899D', fontSize: 20, fontWeight: '400' }, emptyValue: { color: colors.navy, fontSize: 27, lineHeight: 48, fontWeight: '600' }, preview: { color: colors.tealDark, fontSize: 13, lineHeight: 20, marginTop: 10 },
  primary: { minHeight: 44, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 17, paddingVertical: 11, backgroundColor: colors.tealDark }, primaryText: { color: 'white', fontSize: 14, lineHeight: 20, fontWeight: '600' },
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 10 }, secondaryText: { color: colors.tealDark, fontSize: 13, lineHeight: 20, fontWeight: '600' },
  deviceRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E2EBEF' }, deviceChoice: { color: colors.navy, fontSize: 14, lineHeight: 21, flex: 1 },
  challenge: { gap: 14 }, challengeTitle: { color: colors.navy, fontSize: 17, lineHeight: 24, fontWeight: '600' }, input: { minHeight: 46, borderRadius: 14, backgroundColor: '#F0F7F8', paddingHorizontal: 14, paddingVertical: 10, color: colors.navy, fontSize: 17 },
  footer: { color: '#7A90A3', fontSize: 10, lineHeight: 16, textAlign: 'center', paddingTop: 10 }, error: { color: colors.danger, fontSize: 12, lineHeight: 19 }, disabled: { opacity: .45 },
});
