import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { JcVitalRecordingInterval, JcVitalRecordingSettings } from '../../modules/klini-jc-vital';
import type { JcVitalController } from '../services/useJcVital';
import { colors, Icon } from './ui';

const intervals: readonly JcVitalRecordingInterval[] = [5, 15, 30, 60];
const fields = [
  { key: 'heartRate', label: 'Frecuencia cardiaca' },
  { key: 'oxygen', label: 'Oxigenación' },
  { key: 'temperature', label: 'Temperatura' },
] as const;

/** Only the complete, all-day interval configuration can be called uniform. */
export function confirmedJcVitalInterval(settings?: JcVitalRecordingSettings): JcVitalRecordingInterval | undefined {
  if (!settings) return;
  const minutes = settings.heartRate.intervalMinutes as JcVitalRecordingInterval;
  if (!intervals.includes(minutes)) return;
  return fields.every(({ key }) => {
    const value = settings[key];
    return value.mode === 2 && value.intervalMinutes === minutes && value.startTime === '00:00' && value.endTime === '23:59' && value.weekMask === 127;
  }) ? minutes : undefined;
}

export type JcVitalRecordingControls = {
  recordingSupported?: boolean;
  recordingSettings?: JcVitalRecordingSettings;
  settingsBusy?: boolean;
  settingsOperation?: 'read' | 'write';
  settingsNeedsRead?: boolean;
  settingsError?: string;
  getRecordingSettings?: () => Promise<JcVitalRecordingSettings>;
  setRecordingInterval?: (minutes: JcVitalRecordingInterval) => Promise<JcVitalRecordingSettings>;
  cancelRecordingSettings?: () => void | Promise<void>;
};

/** Inner step of the bracelet popup. It never creates another native modal. */
export default function JcVitalRecordingPopup({ controller, onBusyChange }: {
  controller: JcVitalController & JcVitalRecordingControls;
  onBusyChange: (busy: boolean) => void;
}) {
  const [current, setCurrent] = useState<JcVitalRecordingSettings>();
  const [selected, setSelected] = useState<JcVitalRecordingInterval>();
  const [operation, setOperation] = useState<'read' | 'write'>();
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [mustRead, setMustRead] = useState(controller.settingsNeedsRead === true);
  const recovery = useRef(controller.settingsNeedsRead === true);
  const requireRead = useCallback((value: boolean) => { recovery.current = value; setMustRead(value); }, []);
  const api = useRef(controller);
  const alive = useRef(false);
  const generation = useRef<object>({});
  const pending = useRef<'read' | 'write' | undefined>(undefined);
  const draft = useRef<JcVitalRecordingInterval | undefined>(undefined);
  useEffect(() => { api.current = controller; }, [controller]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; generation.current = {}; }; }, []);
  const connected = controller.status === 'connected' && !!controller.device;
  const supported = controller.recordingSupported !== false && !!controller.getRecordingSettings && !!controller.setRecordingInterval;
  const connectionId = connected ? controller.device!.id : undefined;
  const nativeBusy = controller.busy || !!controller.settingsBusy;
  const reading = operation === 'read';
  const writing = operation === 'write' || controller.settingsOperation === 'write';
  const busy = !!operation || !!controller.settingsBusy;

  const cancelRead = useCallback(() => {
    if (pending.current !== 'read') return;
    pending.current = undefined; generation.current = {};
    try { void Promise.resolve(api.current.cancelRecordingSettings?.()).catch(() => {}); } catch { /* The session owns reporting native cancellation errors. */ }
  }, []);

  const readSettings = useCallback(async () => {
    const service = api.current;
    if (pending.current || service.status !== 'connected' || !service.device || !service.getRecordingSettings) return;
    const deviceId = service.device.id, token = {};
    generation.current = token;
    pending.current = 'read'; setOperation('read'); setError(''); setSuccess('');
    try {
      const result = await service.getRecordingSettings();
      if (!alive.current || token !== generation.current || api.current.device?.id !== deviceId || api.current.status !== 'connected') return;
      setCurrent(result); setSelected(draft.current ?? confirmedJcVitalInterval(result)); requireRead(false);
    } catch {
      if (alive.current && token === generation.current) setError(recovery.current || api.current.settingsNeedsRead ? 'No se pudo consultar la frecuencia del brazalete. Vuelve a consultar antes de aplicar cambios.' : 'No se pudo consultar la frecuencia actual. Puedes reintentar o aplicar la frecuencia elegida.');
    } finally {
      if (token === generation.current) pending.current = undefined;
      if (alive.current && token === generation.current) setOperation(undefined);
    }
  }, [requireRead]);

  useEffect(() => {
    generation.current = {}; pending.current = undefined; draft.current = undefined;
    void Promise.resolve().then(() => {
      if (!alive.current) return;
      setCurrent(undefined); setSelected(undefined); setError(''); setSuccess(''); requireRead(api.current.settingsNeedsRead === true); setOperation(undefined); onBusyChange(false);
      if (connectionId && supported) void readSettings();
    });
    return () => { cancelRead(); generation.current = {}; };
  }, [connectionId, supported, readSettings, onBusyChange, cancelRead, requireRead]);

  async function apply() {
    const service = api.current;
    if (!selected || mustRead || service.settingsNeedsRead || pending.current || service.status !== 'connected' || !service.device || !service.setRecordingInterval || service.busy || service.settingsBusy) return;
    const deviceId = service.device.id, minutes = selected, token = {};
    generation.current = token;
    pending.current = 'write'; setOperation('write'); setError(''); setSuccess(''); onBusyChange(true);
    try {
      const result = await service.setRecordingInterval(minutes);
      if (!alive.current || token !== generation.current || api.current.device?.id !== deviceId || api.current.status !== 'connected') return;
      if (confirmedJcVitalInterval(result) !== minutes) {
        setCurrent(undefined); requireRead(true);
        setError('El brazalete no confirmó toda la configuración. Algunos ajustes pueden haber cambiado. Consulta de nuevo antes de reintentar.');
      } else {
        setCurrent(result); setSelected(minutes); requireRead(false);
        setSuccess(`Frecuencia confirmada: cada ${minutes} minutos.`);
      }
    } catch {
      if (alive.current && token === generation.current) {
        setCurrent(undefined); requireRead(true);
        setError('No se pudo confirmar toda la configuración. Algunos ajustes pueden haber cambiado. Consulta de nuevo antes de reintentar.');
      }
    } finally {
      if (token === generation.current) pending.current = undefined;
      if (alive.current && token === generation.current) { setOperation(undefined); onBusyChange(false); }
    }
  }

  const shownCurrent = controller.settingsNeedsRead ? undefined : current;
  const mustQuery = mustRead || !!controller.settingsNeedsRead;
  const uniform = confirmedJcVitalInterval(shownCurrent);
  const unavailable = !connected ? 'Conecta tu brazalete para configurar la frecuencia.' : !supported ? 'Actualiza Klini para configurar la frecuencia del brazalete.' : '';
  const canApply = connected && supported && !!selected && !mustQuery && !busy && !nativeBusy && selected !== uniform;
  return <View testID="jc-vital-recording-popup" style={s.content}>
    <Text style={s.intro}>Elige cada cuánto medirá tu brazalete.</Text>
    <View style={s.current}>
      <Text style={s.currentLabel}>Frecuencia actual</Text>
      <Text testID="jc-vital-recording-current" accessibilityLiveRegion="polite" style={s.currentValue}>{reading && !shownCurrent ? 'Consultando…' : !shownCurrent ? 'Sin consultar' : uniform ? `Cada ${uniform} min` : 'Personalizada'}</Text>
    </View>
    {!!shownCurrent && <View testID="jc-vital-recording-settings" style={s.actual}>
      {fields.map(({ key, label }) => {
        const value = shownCurrent[key];
        const summary = value.mode === 0 ? 'Desactivada' : value.mode === 1 ? 'Continua' : `Cada ${value.intervalMinutes} min`;
        const customHours = value.mode === 2 && (value.startTime !== '00:00' || value.endTime !== '23:59' || value.weekMask !== 127);
        return <View key={key} testID={`jc-vital-recording-actual-${key}`} style={s.actualRow}><Text style={s.actualName}>{label}</Text><View style={s.actualRight}><Text style={s.actualValue}>{summary}</Text>{customHours && <Text style={s.actualDetail}>Horario personalizado</Text>}</View></View>;
      })}
    </View>}
    {!!unavailable && <Text testID="jc-vital-recording-unavailable" style={s.note}>{unavailable}</Text>}
    <View accessibilityRole="radiogroup" accessibilityLabel="Frecuencia de registros" style={s.choices}>
      {intervals.map(minutes => <Pressable key={minutes} testID={`jc-vital-recording-choice-${minutes}`} accessibilityRole="radio" accessibilityLabel={`Cada ${minutes} minutos`} accessibilityState={{ checked: selected === minutes, disabled: !connected || !supported || writing }} aria-checked={selected === minutes} disabled={!connected || !supported || writing} onPress={() => { draft.current = minutes; setSelected(minutes); setSuccess(''); }} style={({ pressed }) => [s.choice, selected === minutes && s.selectedChoice, pressed && s.pressed]}><Text style={s.choiceText}>Cada {minutes} minutos</Text><Icon name={selected === minutes ? 'check' : 'ellipse-outline'} size={selected === minutes ? 21 : 18} color={selected === minutes ? colors.tealDark : '#A0B0BC'} /></Pressable>)}
    </View>
    <Text style={s.note}>Se aplica a frecuencia cardiaca, oxigenación y temperatura, todos los días. Pasos y sueño se registran automáticamente por el brazalete.</Text>
    {!!(error || controller.settingsError) && <Text testID="jc-vital-recording-error" accessibilityRole="alert" style={s.error}>{error || controller.settingsError}</Text>}
    {!!success && !controller.settingsNeedsRead && <Text testID="jc-vital-recording-success" accessibilityLiveRegion="polite" style={s.success}>{success}</Text>}
    {connected && supported && (mustQuery || !!error) && !busy && <Pressable testID="jc-vital-recording-retry" accessibilityRole="button" disabled={nativeBusy} accessibilityState={{ disabled: nativeBusy }} onPress={() => void readSettings()} style={s.retry}><Text style={s.retryText}>Consultar de nuevo</Text></Pressable>}
    <Pressable testID="jc-vital-recording-apply" accessibilityRole="button" accessibilityLabel="Aplicar frecuencia al brazalete" accessibilityState={{ disabled: !canApply, busy }} disabled={!canApply} onPress={() => void apply()} style={[s.apply, !canApply && s.disabled]}><Text style={s.applyText}>{writing ? 'Confirmando…' : reading ? 'Consultando…' : 'Aplicar frecuencia'}</Text></Pressable>
    {nativeBusy && !operation && <Text style={s.busy}>Espera a que termine la operación actual del brazalete.</Text>}
  </View>;
}

const s = StyleSheet.create({
  content: { gap: 12 }, intro: { color: colors.navy, fontSize: 14, lineHeight: 21 },
  current: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 }, currentLabel: { flex: 1, color: '#657B8F', fontSize: 12, lineHeight: 18 }, currentValue: { color: colors.navy, fontSize: 13, fontWeight: '600', lineHeight: 19 },
  actual: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#DFE7ED', paddingTop: 4 }, actualRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 10 }, actualName: { flex: 1, color: '#657B8F', fontSize: 11, lineHeight: 17 }, actualRight: { alignItems: 'flex-end', maxWidth: '48%' }, actualValue: { color: colors.navy, fontSize: 11, lineHeight: 17 }, actualDetail: { fontSize: 9, lineHeight: 14, color: '#748DA8' },
  choices: { borderRadius: 16, overflow: 'hidden', backgroundColor: '#F5F9FA' }, choice: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E2ECEE' }, selectedChoice: { backgroundColor: '#E8F7F5' }, choiceText: { flex: 1, color: colors.navy, fontSize: 14, lineHeight: 20 },
  note: { color: '#74899D', fontSize: 11, lineHeight: 17 }, error: { color: colors.danger, fontSize: 12, lineHeight: 18 }, success: { color: colors.tealDark, fontSize: 12, lineHeight: 18 }, retry: { minHeight: 44, alignItems: 'center', justifyContent: 'center' }, retryText: { color: colors.tealDark, fontSize: 13, lineHeight: 19 },
  apply: { minHeight: 44, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tealDark, paddingHorizontal: 18, paddingVertical: 10 }, applyText: { color: 'white', fontSize: 13, lineHeight: 19, fontWeight: '600' }, disabled: { opacity: .45 }, pressed: { opacity: .7 }, busy: { color: '#74899D', fontSize: 10, lineHeight: 15, textAlign: 'center' },
});
