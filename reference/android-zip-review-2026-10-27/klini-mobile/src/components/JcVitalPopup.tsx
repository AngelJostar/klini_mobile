import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { JcVitalController } from '../services/useJcVital';
import type { JcVitalReading } from '../domain/jcVital';
import BodyParameterListRow from './BodyParameterListRow';
import JcVitalRecordingPopup, { confirmedJcVitalInterval, type JcVitalRecordingControls } from './JcVitalRecordingPopup';
import { colors, Icon } from './ui';

const definitions = {
  'heart-rate': { label: 'Frecuencia cardiaca', icon: 'heart-outline' }, steps: { label: 'Pasos', icon: 'walk-outline' },
  sleep: { label: 'Sueño', icon: 'moon-outline' }, oxygen: { label: 'Oxigenación', icon: 'pulse-outline' }, temperature: { label: 'Temperatura', icon: 'thermometer-outline' },
};
const popupKinds = ['steps', 'sleep', 'oxygen', 'temperature'] as const;
const shortMonths = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function shortReadingDate(date: string | undefined) {
  const match = date?.match(/^\d{4}-(\d{2})-(\d{2})$/);
  return match && shortMonths[Number(match[1]) - 1] ? `${Number(match[2])} ${shortMonths[Number(match[1]) - 1]}` : '';
}
function parameterDetail(kind: typeof popupKinds[number], reading: JcVitalReading | undefined) {
  const date = shortReadingDate(reading?.date);
  if (kind === 'steps') return ['Total del día', date].filter(Boolean).join(' · ');
  if (kind === 'sleep') return ['Último intervalo', reading?.stage, reading?.time || date].filter(Boolean).join(' · ');
  return [date, reading?.time].filter(Boolean).join(' · ');
}
export function JcVitalReadingRow({ reading, onPress }: { reading: JcVitalReading; onPress: () => void }) {
  const definition = definitions[reading.kind];
  const metadata = [reading.kind === 'steps' ? 'Total del día registrado por el brazalete' : reading.kind === 'sleep' ? 'Último intervalo recibido' : 'Registro recibido del brazalete', reading.date, reading.time, reading.stage].filter(Boolean).join(' · ');
  return <BodyParameterListRow testID={`jc-vital-row-${reading.kind}`} label={definition.label} icon={definition.icon} source={reading.deviceName} sourceIcon="bluetooth-outline" value={reading.value.toLocaleString('es-MX', { maximumFractionDigits: 1 })} unit={reading.unit} metadata={metadata} onPress={onPress} />;
}
export function JcVitalConnectionRow({ controller, onPress }: { controller: JcVitalController; onPress: () => void }) {
  const connected = controller.status === 'connected' && !!controller.device;
  return <Pressable testID="jc-vital-open" accessibilityRole="button" accessibilityLabel={connected ? `Administrar brazalete ${controller.device!.name}` : 'Vincular brazalete JC Vital V8'} onPress={onPress} style={s.connection}>
    <Icon name="bluetooth-outline" size={20} color={colors.tealDark} />
    <View style={s.flex}><Text style={s.connectionTitle}>Brazalete JC Vital V8</Text><Text numberOfLines={1} style={s.caption}>{connected ? controller.device!.name : 'Conexión directa'}</Text></View>
    <Text style={s.link}>{connected ? 'Administrar' : 'Vincular'}</Text><Icon name="chevronRight" size={17} color={colors.tealDark} />
  </Pressable>;
}
export default function JcVitalPopup({ controller, onClose, savingLink = false, linkError = '', targetName }: { controller: JcVitalController & JcVitalRecordingControls; onClose: () => void; savingLink?: boolean; linkError?: string; targetName?: string }) {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const parameterHeight = Math.max(68, Math.ceil(38 * fontScale + 24));
  const [recordingOpen, setRecordingOpen] = useState(false);
  const [recordingBusy, setRecordingBusy] = useState(false);
  const configurationBusy = recordingBusy || (!!controller.settingsBusy && controller.settingsOperation !== 'read');
  const close = useRef(onClose);
  const card = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => { close.current = () => { if (configurationBusy) return; if (recordingOpen) setRecordingOpen(false); else onClose(); }; }, [configurationBusy, recordingOpen, onClose]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { close.current(); return true; });
    if (Platform.OS !== 'web') return () => subscription.remove();
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const node = card.current as unknown as HTMLElement | null;
    const frame = requestAnimationFrame(() => node?.querySelector<HTMLElement>('[data-testid="jc-vital-close"]')?.focus());
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close.current(); }
      if (event.key !== 'Tab' || !node) return;
      const controls = Array.from(node.querySelectorAll<HTMLElement>('button,[tabindex="0"]')).filter(item => item.getClientRects().length && item.getAttribute('aria-disabled') !== 'true' && !item.hasAttribute('disabled'));
      const first = controls[0], last = controls[controls.length - 1];
      if (!node.contains(document.activeElement)) { event.preventDefault(); (event.shiftKey ? last : first)?.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    window.addEventListener('keydown', keydown, true);
    return () => { subscription.remove(); cancelAnimationFrame(frame); window.removeEventListener('keydown', keydown, true); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  const supported = controller.availability?.supported === true;
  const connected = controller.status === 'connected' && !!controller.device;
  const scanning = controller.status === 'scanning';
  const connecting = controller.status === 'connecting' || !!controller.reconnecting;
  const operationBusy = controller.busy || savingLink;
  const configurationSupported = controller.recordingSupported !== false && !!controller.getRecordingSettings && !!controller.setRecordingInterval;
  const currentInterval = confirmedJcVitalInterval(controller.recordingSettings);
  const configurationDisabled = !connected || !configurationSupported || operationBusy || configurationBusy;
  const recordingButton = <View>
    <Pressable testID="jc-vital-recording-open" accessibilityRole="button" accessibilityLabel="Configurar frecuencia de registros" accessibilityState={{ disabled: configurationDisabled }} disabled={configurationDisabled} onPress={() => setRecordingOpen(true)} style={({ pressed }) => [s.recordingRow, configurationDisabled && s.disabled, pressed && { opacity: .65 }]}>
      <Icon name="clock" size={21} color={colors.tealDark} /><View style={s.flex}><Text style={s.recordingName}>Frecuencia de registros</Text><Text testID="jc-vital-recording-summary" style={s.caption}>{currentInterval ? `Cada ${currentInterval} minutos` : controller.recordingSettings ? 'Personalizada' : 'Configurar'}</Text></View><Icon name="chevronRight" size={18} color={colors.tealDark} />
    </Pressable>
    {configurationDisabled && <Text testID="jc-vital-recording-disabled-reason" style={s.recordingReason}>{!connected ? 'Conecta tu brazalete para configurar la frecuencia.' : !configurationSupported ? 'Actualiza Klini para configurar la frecuencia.' : 'Espera a que termine la operación actual del brazalete.'}</Text>}
  </View>;
  const closeOuter = () => { if (!configurationBusy) onClose(); };
  return <View testID="jc-vital-overlay" style={s.overlay}>
    <Pressable testID="jc-vital-backdrop" accessibilityRole="button" accessibilityLabel="Cerrar brazalete JC Vital" disabled={configurationBusy} onPress={closeOuter} style={StyleSheet.absoluteFill} />
    <View pointerEvents="box-none" style={[s.position, { paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 16) }]}>
      <View ref={card} testID="jc-vital-popup" role="dialog" aria-modal accessibilityViewIsModal accessibilityLabel={recordingOpen ? 'Frecuencia de registros del brazalete' : 'Brazalete JC Vital V8'} onAccessibilityEscape={() => close.current()} style={s.card}>
        <View style={[s.header, (connected || recordingOpen) && s.connectedHeader]}>
          {recordingOpen ? <Pressable testID="jc-vital-recording-back" accessibilityRole="button" accessibilityLabel="Volver al brazalete" disabled={configurationBusy} accessibilityState={{ disabled: configurationBusy }} onPress={() => setRecordingOpen(false)} style={s.recordingBack}><Icon name="back" size={23} color={colors.navy} /></Pressable> : connected && <View style={s.connectedBadge} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Icon name="watch-outline" size={29} color={colors.tealDark} /></View>}
          <View style={s.flex}>
            <Text accessibilityRole="header" style={[s.title, recordingOpen && s.recordingTitle]}>{recordingOpen ? 'Frecuencia de registros' : 'JC Vital V8'}</Text>
            {recordingOpen ? <Text numberOfLines={1} style={s.caption}>{controller.device?.name ?? targetName ?? 'JC Vital V8'}</Text> : connected ? <View style={s.connectedStatus}><View style={s.connectedDot} /><Text testID="jc-vital-status" accessibilityLiveRegion="polite" style={s.connectedStatusText}>Conectado</Text></View> : <Text style={s.caption}>{targetName ? `Seleccionado: ${targetName}` : 'Tu brazalete, conectado a Klini.'}</Text>}
          </View>
          <Pressable testID="jc-vital-close" accessibilityRole="button" accessibilityLabel="Cerrar brazalete JC Vital" disabled={configurationBusy} accessibilityState={{ disabled: configurationBusy }} onPress={closeOuter} style={[s.close, configurationBusy && s.disabled]}><Icon name="close" size={22} /></Pressable>
        </View>
        <ScrollView style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          {recordingOpen ? <JcVitalRecordingPopup controller={controller} onBusyChange={setRecordingBusy} /> : <>
          {!supported ? <View testID="jc-vital-unavailable" style={s.info}><Icon name="bluetooth-outline" size={27} color={colors.tealDark} /><Text style={s.body}>{controller.availability?.reason ?? 'Comprobando disponibilidad…'}</Text></View> : <>
            {!connected && <Text accessibilityLiveRegion="polite" testID="jc-vital-status" style={s.status}>{connecting ? controller.reconnecting ? 'Reconectando brazalete…' : 'Vinculando brazalete…' : scanning ? 'Buscando dispositivos cercanos…' : controller.scanFinished && !controller.devices.length ? 'No encontramos tu brazalete.' : 'Enciende y acerca tu brazalete para vincularlo.'}</Text>}
            {connected ? <>
              <View testID="jc-vital-device-summary" style={s.deviceSummary}>
                <Text testID="jc-vital-device-name" numberOfLines={1} ellipsizeMode="tail" style={s.deviceName}>{controller.device!.name}</Text>
                <View testID="jc-vital-battery" accessible accessibilityLabel={controller.battery === undefined ? 'Batería sin lectura' : `Batería ${controller.battery} por ciento`} style={s.battery}><Icon name={controller.battery === undefined || controller.battery < 30 ? 'battery-dead-outline' : controller.battery < 75 ? 'battery-half-outline' : 'battery-full-outline'} size={21} color={colors.tealDark} /><Text style={s.batteryText}>{controller.battery === undefined ? '—' : `${controller.battery} %`}</Text></View>
              </View>
              {recordingButton}
              <View style={s.parametersHeading}><Text accessibilityRole="header" style={s.section}>Parámetros disponibles</Text>{controller.busy && <Text testID="jc-vital-updating" accessibilityLiveRegion="polite" style={s.updating}>Actualizando…</Text>}</View>
              <View testID="jc-vital-parameters">
                {popupKinds.map(kind => {
                  const reading = controller.readings[kind];
                  const detail = parameterDetail(kind, reading);
                  const value = reading ? `${reading.value.toLocaleString('es-MX', { maximumFractionDigits: 1 })} ${reading.unit}` : 'Sin lectura';
                  const spokenDetail = [reading?.date, reading?.time, reading?.stage].filter(Boolean).join(', ');
                  return <View key={kind} testID={`jc-vital-parameter-${kind}`} accessible accessibilityLabel={`${definitions[kind].label}, ${value}${detail ? `, ${detail}` : ''}${spokenDetail ? `. ${spokenDetail}` : ''}`} style={[s.parameterRow, { height: parameterHeight }]}>
                    <View style={s.parameterIcon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Icon name={definitions[kind].icon} size={27} color={colors.tealDark} /></View>
                    <View style={s.parameterMain}><Text numberOfLines={1} ellipsizeMode="tail" style={s.parameterName}>{definitions[kind].label}</Text><Text numberOfLines={1} ellipsizeMode="tail" style={s.parameterDetail}>{detail || ' '}</Text></View>
                    <Text testID={`jc-vital-parameter-value-${kind}`} numberOfLines={1} ellipsizeMode="tail" style={[s.parameterValue, !reading && s.missingValue]}>{value}</Text>
                  </View>;
                })}
              </View>
              {savingLink && <Text testID="jc-vital-saving-link" accessibilityLiveRegion="polite" style={s.updating}>Guardando dispositivo…</Text>}
              {!!linkError && <Text testID="jc-vital-link-error" accessibilityRole="alert" style={s.error}>{linkError}</Text>}
              <Pressable testID="jc-vital-disconnect" accessibilityRole="button" disabled={savingLink} accessibilityState={{ disabled: savingLink }} onPress={() => void controller.disconnect()} style={[s.disconnect, savingLink && s.disabled]}><Text style={s.disconnectText}>Desconectar brazalete</Text></Pressable>
            </> : <>
              {connecting && <Pressable testID="jc-vital-cancel-connection" accessibilityRole="button" accessibilityLabel="Cancelar conexión del brazalete" onPress={() => void controller.disconnect()} style={s.secondary}><Text style={s.link}>Cancelar conexión</Text></Pressable>}
              {!connecting && <Pressable testID={scanning ? 'jc-vital-stop-scan' : 'jc-vital-scan'} accessibilityRole="button" accessibilityState={{ disabled: operationBusy, busy: operationBusy }} disabled={operationBusy} onPress={() => void (scanning ? controller.stopScan() : controller.scan())} style={[s.primary, operationBusy && s.disabled]}><Text style={s.primaryText}>{operationBusy ? 'Preparando…' : scanning ? 'Detener búsqueda' : 'Buscar brazalete'}</Text></Pressable>}
              {controller.devices.map(device => <Pressable key={device.id} testID={`jc-vital-device-${device.id}`} accessibilityRole="button" accessibilityLabel={`Vincular ${device.name}`} disabled={operationBusy || connecting} onPress={() => void controller.connect(device.id)} style={s.deviceOption}><Icon name="watch-outline" size={23} color={colors.tealDark} /><View style={s.flex}><Text numberOfLines={1} style={s.name}>{device.name}</Text><Text style={s.caption}>Selecciona tu brazalete</Text></View><Icon name="chevronRight" size={18} color={colors.tealDark} /></Pressable>)}
              {!scanning && !connecting && !controller.devices.length && (controller.scanFinished ? <Text testID="jc-vital-empty-scan" style={s.body}>Acerca el brazalete y vuelve a buscar. Si otra app lo está usando, desconéctalo desde ella y reintenta.</Text> : <Text style={s.body}>Selecciona el nombre de tu brazalete cuando aparezca. La búsqueda se detiene automáticamente.</Text>)}
              {recordingButton}
            </>}
          </>}
          {!!controller.error && <Text testID="jc-vital-error" accessibilityRole="alert" style={s.error}>{controller.error}</Text>}
          </>}
        </ScrollView>
        {!connected && !recordingOpen && <Text style={s.privacy}>Conexión directa · Lecturas temporales</Text>}
      </View>
    </View>
  </View>;
}
const s = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 50, backgroundColor: 'rgba(8,36,65,.3)' },
  position: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  card: { width: '100%', maxWidth: 380, maxHeight: '100%', borderRadius: 24, backgroundColor: 'white', padding: 18, flexShrink: 1, boxShadow: '0 12px 32px rgba(8,36,65,.16)' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  connectedHeader: { paddingTop: 5, paddingBottom: 17, marginBottom: 0, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#DDE5EB' },
  connectedBadge: { height: 48, width: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E2F8F3' },
  connectedStatus: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }, connectedDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.teal }, connectedStatusText: { fontSize: 13, lineHeight: 18, color: '#64748B' },
  flex: { flex: 1, minWidth: 0 }, title: { color: colors.navy, fontSize: 22, lineHeight: 28, fontWeight: '700' },
  caption: { color: colors.muted, fontSize: 11, lineHeight: 16 }, close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EDF4F6' },
  scroll: { flexShrink: 1, minHeight: 0 }, content: { gap: 12 },
  info: { backgroundColor: '#EFF8F7', borderRadius: 15, padding: 16, gap: 10 }, body: { color: '#526D85', fontSize: 13, lineHeight: 20 },
  status: { color: colors.navy, fontSize: 14, lineHeight: 21, fontWeight: '600' },
  primary: { minHeight: 44, backgroundColor: colors.tealDark, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 11 }, primaryText: { color: 'white', fontSize: 13, lineHeight: 20, fontWeight: '600' },
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center' }, link: { color: colors.tealDark, fontSize: 12, fontWeight: '600' }, disabled: { opacity: .45 },
  deviceOption: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 10 },
  name: { color: colors.navy, fontSize: 14, fontWeight: '600' },
  deviceSummary: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#DDE5EB' },
  deviceName: { flex: 1, minWidth: 0, color: '#38516B', fontSize: 14, lineHeight: 21 }, battery: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 }, batteryText: { color: colors.navy, fontSize: 14, lineHeight: 21 },
  recordingRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#DDE5EB' }, recordingName: { color: colors.navy, fontSize: 13, lineHeight: 20, fontWeight: '600' }, recordingReason: { color: '#74899D', fontSize: 10, lineHeight: 15, paddingVertical: 4 }, recordingBack: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }, recordingTitle: { fontSize: 18, lineHeight: 24 },
  parametersHeading: { minHeight: 30, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', gap: 4 }, section: { color: colors.navy, fontWeight: '700', fontSize: 16, lineHeight: 22 }, updating: { color: '#64748B', fontSize: 11, lineHeight: 16 },
  parameterRow: { flexDirection: 'row', alignItems: 'center', gap: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#DDE5EB' },
  parameterIcon: { width: 30, flexShrink: 0, alignItems: 'center' }, parameterMain: { flex: 1, minWidth: 0 },
  parameterName: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.navy }, parameterDetail: { marginTop: 2, fontSize: 11, lineHeight: 16, color: '#64748B' },
  parameterValue: { maxWidth: '45%', flexShrink: 1, color: colors.navy, fontSize: 15, lineHeight: 21, fontWeight: '600', textAlign: 'right' }, missingValue: { color: '#64748B', fontWeight: '400', fontSize: 13 },
  disconnect: { minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingVertical: 9 }, disconnectText: { color: colors.tealDark, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  privacy: { color: colors.muted, fontSize: 10, lineHeight: 15, textAlign: 'center', marginTop: 16 },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18 },
  connection: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }, connectionTitle: { color: colors.navy, fontSize: 12, lineHeight: 18, fontWeight: '600' },
});
