import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import { getJcVitalNativeModule, type JcVitalAvailability, type JcVitalDevice, type JcVitalNativeModule, type JcVitalStatus, type JcVitalRecordingSettings, type JcVitalRecordingInterval } from '../../modules/klini-jc-vital';
import { JcVitalContext } from './jcVitalContext';
import type { LinkedHealthDevice } from '../domain/linkedHealthDevices';
import { confirmsJcVitalRecordingInterval, parseJcVitalRecordingSettings } from '../domain/jcVitalRecording';
import { mergeJcVitalHistory, mergeJcVitalReadings, parseJcVitalDevice, parseJcVitalPacket, type JcVitalReading, type JcVitalReadings } from '../domain/jcVital';

export interface JcVitalSession {
  availability: JcVitalAvailability | null;
  status: JcVitalStatus;
  devices: JcVitalDevice[];
  device: JcVitalDevice | null;
  readings: JcVitalReadings;
  history?: JcVitalReading[];
  battery?: number;
  busy: boolean;
  error: string;
  scanFinished?: boolean;
  reconnecting?: boolean;
  recordingSettings?: JcVitalRecordingSettings;
  settingsBusy?: boolean;
  settingsOperation?: 'read' | 'write';
  settingsNeedsRead?: boolean;
  settingsError?: string;
  globallyManaged?: boolean;
  savingLink?: boolean;
  linkError?: string;
  desiredDeviceId?: string;
  recordingSupported?: boolean;
}
const initial: JcVitalSession = { availability: null, status: 'idle', devices: [], device: null, readings: {}, busy: false, error: '', scanFinished: false };
const buildMessage = 'La conexión JC Vital necesita una nueva compilación de Klini con el SDK. Expo Go no incluye este módulo.';

/** Screens consume the app-wide owner session; isolated consumers own their transport. */
export function useJcVital(profileId: string, permitted: boolean) {
  const shared = useContext(JcVitalContext);
  const [native] = useState(() => !shared && (Platform.OS === 'ios' || Platform.OS === 'android') && Constants.executionEnvironment !== 'storeClient' ? getJcVitalNativeModule() : null);
  const local = useJcVitalSession(profileId, permitted && !shared, shared ? null : native);
  return shared && shared.ownerId === profileId && permitted ? shared.controller : local;
}

/** Transport boundary keeps session cancellation independent of native SDK parsing. */
export function useJcVitalSession(profileId: string, permitted: boolean, native: JcVitalNativeModule | null, options: { persistent?: boolean; approvedDevices?: readonly LinkedHealthDevice[] } = {}) {
  const [session, setSession] = useState<JcVitalSession>(initial);
  const deviceRef = useRef<JcVitalDevice | null>(null);
  const requested = useRef<JcVitalDevice | null>(null);
  const discovered = useRef(new Map<string, JcVitalDevice>());
  const alive = useRef(false);
  const busy = useRef(false);
  const preparingScan = useRef(false);
  const generation = useRef(0);
  const cooldown = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const initialRead = useRef<string | null>(null);
  const settingsTask = useRef<{ id: object; cancel(): void } | null>(null);
  const settingsRecoveryDevice = useRef<string | null>(null);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const approved = useRef(options.approvedDevices ?? []);
  useEffect(() => { approved.current = options.approvedDevices ?? []; }, [options.approvedDevices]);
  const persistent = options.persistent !== false;
  useEffect(() => {
    alive.current = true;
    let subscribed = true;
    const token = ++generation.current;
    const devices = discovered.current;
    const invalidate = () => {
      settingsTask.current?.cancel();
      generation.current++; busy.current = false; preparingScan.current = false; requested.current = null; deviceRef.current = null; devices.clear(); clearTimeout(cooldown.current);
    };
    const subscriptions: { remove(): void }[] = [];
    if (native && permitted) {
      subscriptions.push(native.addListener('onDevice', value => {
        const device = parseJcVitalDevice(value);
        // CoreBluetooth may return an already-connected peripheral before the
        // Bluetooth permission sheet's inactive transition finishes. Retain
        // only candidate metadata during that pending, connection-free search.
        const permissionCandidate = AppState.currentState === 'inactive' && preparingScan.current && !requested.current && !deviceRef.current;
        if (!alive.current || !device || (AppState.currentState !== 'active' && !permissionCandidate)) return;
        if (!discovered.current.has(device.id) && discovered.current.size >= 25) return;
        discovered.current.set(device.id, device);
        setSession(value => ({ ...value, devices: [...discovered.current.values()].sort((a, b) => a.rssi == null ? b.rssi == null ? 0 : 1 : b.rssi == null ? -1 : b.rssi - a.rssi) }));
      }));
      subscriptions.push(native.addListener('onState', event => {
        if (!alive.current || !['idle', 'scanning', 'connecting', 'connected', 'disconnected', 'error'].includes(event.status)) return;
        // scan() deliberately closes the previous native session before asking
        // for permission. Its acknowledgement must not unlock the new operation.
        if (event.status === 'disconnected' && preparingScan.current) return;
        if ((event.status === 'connected' || event.status === 'connecting') && event.deviceId !== requested.current?.id) return;
        if (event.deviceId && event.deviceId !== requested.current?.id && event.deviceId !== deviceRef.current?.id) return;
        const retrying = !!event.reconnecting && persistent && !!requested.current;
        if (event.status === 'connected') deviceRef.current = requested.current;
        if (event.status === 'connecting' && retrying) { settingsTask.current?.cancel(); deviceRef.current = null; busy.current = false; }
        if (event.status === 'disconnected' || event.status === 'error') { settingsTask.current?.cancel(); deviceRef.current = null; if (!retrying) requested.current = null; busy.current = false; discovered.current.clear(); clearTimeout(cooldown.current); }
        setSession(value => ({ ...value, status: event.status, device: deviceRef.current,
          desiredDeviceId: requested.current?.id,
          settingsNeedsRead: !!requested.current && settingsRecoveryDevice.current === requested.current.id,
          reconnecting: retrying,
          ...(event.status === 'scanning' && { scanFinished: false }),
          ...(event.status === 'idle' && value.status === 'scanning' && { scanFinished: true }),
          ...((event.status === 'disconnected' || event.status === 'error') && { devices: [], readings: {}, battery: undefined, recordingSettings: undefined, settingsBusy: false, settingsOperation: undefined, busy: false, scanFinished: false }),
          ...(event.status === 'error' && { error: 'No se pudo completar la conexión. Revisa Bluetooth y vuelve a intentarlo.' }) }));
      }));
      subscriptions.push(native.addListener('onPacket', packet => {
        const device = deviceRef.current;
        if (!alive.current || !device || AppState.currentState !== 'active') return;
        const parsed = parseJcVitalPacket(packet, device);
        if (!parsed.readings.length && parsed.battery === undefined) return;
        setSession(value => value.device?.id === device.id ? { ...value, readings: mergeJcVitalReadings(value.readings, parsed.readings), history: mergeJcVitalHistory(value.history ?? [], parsed.readings), ...(parsed.battery !== undefined && { battery: parsed.battery }) } : value);
      }));
    }
    const availability = !permitted ? Promise.resolve({ supported: false, bluetoothState: 'unavailable' as const, reason: 'Vincula el brazalete desde el perfil general del titular.' })
      : native ? native.getAvailability() : Promise.resolve({ supported: false, bluetoothState: 'unavailable' as const, reason: buildMessage });
    void availability.then(value => { if (alive.current && subscribed) setSession(state => ({ ...state, availability: value })); }).catch(() => { if (alive.current && subscribed) setSession(state => ({ ...state, availability: { supported: false, bluetoothState: 'unavailable', reason: 'No se pudo comprobar Bluetooth. Cierra y vuelve a abrir Parámetros.' } })); });
    if (native?.getConnectionState && permitted) void native.getConnectionState().then(snapshot => {
      if (!alive.current || token !== generation.current) return;
      const known = approved.current.find(device => device.id === snapshot.deviceId && device.provider === 'jc-vital-v8' && device.autoConnect !== false);
      if (!known) { if (snapshot.deviceId) void native.disconnect().catch(() => {}); return; }
      if (!['connected', 'connecting'].includes(snapshot.status)) return;
      requested.current = { id: known.id, name: known.name, rssi: null };
      deviceRef.current = snapshot.status === 'connected' ? requested.current : null;
      setSession(value => ({ ...value, status: snapshot.status, device: deviceRef.current, desiredDeviceId: known.id, reconnecting: !!snapshot.reconnecting, busy: false }));
      // Restored OS peripherals remain staged until this hydrated association approves them.
      if (snapshot.status === 'connecting') void native.resumeConnection?.(known.id, known.name).catch(() => {});
    }).catch(() => {});
    const appState = AppState.addEventListener('change', state => {
      setForeground(state === 'active');
      if (state === 'active') return;
      // The iOS Bluetooth permission sheet can briefly make the app inactive.
      // Keep only this pending, connection-free search alive; real background
      // transitions and all established sessions still cancel below.
      if (state === 'inactive' && preparingScan.current && !requested.current && !deviceRef.current) return;
      if (persistent && (requested.current || deviceRef.current)) {
        if (state === 'background') {
          settingsTask.current?.cancel();
          generation.current++; busy.current = false; clearTimeout(cooldown.current); initialRead.current = null;
          if (alive.current) setSession(value => ({ ...value, busy: false, settingsBusy: false, settingsOperation: undefined, settingsNeedsRead: settingsRecoveryDevice.current === requested.current?.id, recordingSettings: value.settingsBusy ? undefined : value.recordingSettings }));
        }
        return;
      }
      invalidate();
      if (alive.current) setSession(value => ({ ...value, status: 'disconnected', device: null, devices: [], readings: {}, battery: undefined, busy: false, error: '', scanFinished: false }));
      void native?.stopScan().catch(() => {}); void native?.disconnect().catch(() => {});
    });
    return () => {
      subscribed = false; alive.current = false; invalidate();
      subscriptions.forEach(item => item.remove()); appState.remove();
      void native?.stopScan().catch(() => {}); void native?.disconnect().catch(() => {});
    };
  }, [native, permitted, profileId, persistent]);

  const fail = useCallback((error: unknown) => {
    if (!alive.current) return;
    // Native failures are technical statuses; never expose SDK payloads to logs.
    const text = error instanceof Error && /permission|denied|unauthor|permiso/i.test(error.message) ? 'No se concedió permiso Bluetooth. Puedes volver a intentarlo.' : 'No se pudo completar la operación. Comprueba el brazalete y Bluetooth e intenta de nuevo.';
    setSession(value => ({ ...value, error: text, busy: false }));
  }, []);
  const stopScan = useCallback(async () => {
    generation.current++; busy.current = false; preparingScan.current = false;
    await native?.stopScan().catch(() => {});
    if (alive.current) setSession(value => ({ ...value, busy: false, status: value.status === 'scanning' ? 'idle' : value.status, scanFinished: value.scanFinished || value.status === 'scanning' }));
  }, [native]);
  const disconnect = useCallback(async () => {
    settingsTask.current?.cancel();
    generation.current++; busy.current = false; preparingScan.current = false; requested.current = null; deviceRef.current = null; discovered.current.clear(); clearTimeout(cooldown.current);
    if (alive.current) setSession(value => ({ ...value, status: 'disconnected', device: null, desiredDeviceId: undefined, reconnecting: false, recordingSettings: undefined, settingsBusy: false, settingsOperation: undefined, settingsError: '', devices: [], readings: {}, history: [], battery: undefined, busy: false, error: '', scanFinished: false }));
    await native?.disconnect().catch(() => {});
  }, [native]);
  const scan = async () => {
    if (!native || !permitted || !session.availability?.supported || busy.current) return;
    const token = ++generation.current;
    busy.current = true; preparingScan.current = true; requested.current = null; deviceRef.current = null; discovered.current.clear(); clearTimeout(cooldown.current);
    setSession(value => ({ ...value, status: 'idle', device: null, desiredDeviceId: undefined, reconnecting: false, recordingSettings: undefined, settingsBusy: false, settingsOperation: undefined, settingsError: '', readings: {}, history: [], battery: undefined, devices: [], error: '', busy: true, scanFinished: false }));
    try {
      await native.disconnect();
      if (!alive.current || token !== generation.current) return;
      const permission = await native.requestPermissions();
      if (!alive.current || token !== generation.current) return;
      if (!permission.granted) throw new Error('Bluetooth permission denied');
      await native.startScan();
      if (!alive.current || token !== generation.current) return;
      setSession(value => ({ ...value, busy: false }));
    } catch (error) { if (token === generation.current) fail(error); }
    finally { if (token === generation.current) { busy.current = false; preparingScan.current = false; } }
  };
  const refresh = useCallback(async () => {
    if (!native || !deviceRef.current || busy.current || AppState.currentState !== 'active') return;
    const token = generation.current;
    busy.current = true; setSession(value => ({ ...value, busy: true, error: '' }));
    let failed = false;
    try { await native.readLatest(); }
    catch (error) { if (token === generation.current) { failed = true; busy.current = false; if (AppState.currentState === 'active') fail(error); } }
    finally {
      if (alive.current && token === generation.current && !failed) {
        clearTimeout(cooldown.current);
        cooldown.current = setTimeout(() => { if (alive.current && token === generation.current) { busy.current = false; setSession(value => ({ ...value, busy: false })); } }, 3000);
      }
    }
  }, [native, fail]);
  const connectedDevice = session.status === 'connected' ? session.device : null;
  useEffect(() => {
    if (!connectedDevice) { initialRead.current = null; return; }
    const connectedReadKey = `${generation.current}:${connectedDevice.id}`;
    // Ready events and promise settlement can arrive in either order. Wait for
    // both, then query exactly once for this connection, never once per packet.
    if (!foreground || session.busy || initialRead.current === connectedReadKey) return;
    initialRead.current = connectedReadKey;
    void refresh();
  }, [connectedDevice, session.busy, foreground, refresh]);
  const resume = useCallback(async (device: { id: string; name: string }) => {
    if (!native?.resumeConnection || !permitted || requested.current?.id === device.id) return;
    const known = approved.current.find(item => item.provider === 'jc-vital-v8' && item.id === device.id);
    if (!known) return;
    const token = ++generation.current;
    requested.current = { id: known.id, name: known.name, rssi: null }; deviceRef.current = null; busy.current = false;
    setSession(value => ({ ...value, status: 'connecting', device: null, desiredDeviceId: known.id, readings: {}, history: [], recordingSettings: undefined, settingsNeedsRead: settingsRecoveryDevice.current === known.id, reconnecting: true, busy: false, error: '' }));
    try { await native.resumeConnection(known.id, known.name); }
    catch (error) { if (alive.current && token === generation.current) { requested.current = null; fail(error); setSession(value => ({ ...value, status: 'error', reconnecting: false })); } }
  }, [native, permitted, fail]);
  const runRecordingOperation = useCallback(async (minutes?: JcVitalRecordingInterval) => {
    if (!native?.getRecordingSettings || minutes !== undefined && !native.setRecordingInterval) throw new Error('Actualiza Klini para configurar el brazalete.');
    if (!deviceRef.current || busy.current || AppState.currentState !== 'active') throw new Error('Espera a que termine la lectura y conecta el brazalete.');
    const deviceId = deviceRef.current.id, token = generation.current, id = {};
    const operation = minutes === undefined ? 'read' : 'write';
    const message = operation === 'read' ? 'No se pudo consultar la frecuencia de registros. Vuelve a consultar.' : 'No se pudo confirmar el ajuste en todos los parámetros. Algún ajuste puede haber cambiado; vuelve a consultar.';
    let cancelled = false, started = false, rejectCancellation: (reason: Error) => void = () => {};
    const cancellation = new Promise<never>((_, reject) => { rejectCancellation = reject; });
    const cancel = () => {
      if (cancelled || settingsTask.current?.id !== id) return;
      cancelled = true;
      if (operation === 'write' && started) settingsRecoveryDevice.current = deviceId;
      if (started) void native.cancelRecordingSettings?.().catch(() => {});
      rejectCancellation(new Error(message));
    };
    settingsTask.current = { id, cancel };
    const timer = setTimeout(cancel, operation === 'read' ? 50_000 : 100_000);
    busy.current = true; setSession(value => ({ ...value, busy: true, settingsBusy: true, settingsOperation: operation, settingsError: '' }));
    try {
      const command = (async () => {
        // Reconcile actual native ownership before retrying after cancellation.
        if (native.getConnectionState) {
          const snapshot = await native.getConnectionState();
          if (snapshot.busy || snapshot.status !== 'connected' || snapshot.deviceId !== deviceId) throw new Error('El canal del brazalete sigue ocupado.');
        }
        if (cancelled || !alive.current || token !== generation.current || settingsTask.current?.id !== id || deviceRef.current?.id !== deviceId) throw new Error('Consulta cancelada.');
        started = true;
        return minutes === undefined ? native.getRecordingSettings!() : native.setRecordingInterval!(minutes);
      })();
      const settings = parseJcVitalRecordingSettings(await Promise.race([command, cancellation]));
      if (cancelled || !settings || !alive.current || token !== generation.current || settingsTask.current?.id !== id || deviceRef.current?.id !== deviceId || minutes !== undefined && !confirmsJcVitalRecordingInterval(settings, minutes)) throw new Error(message);
      if (settingsRecoveryDevice.current === deviceId) settingsRecoveryDevice.current = null;
      setSession(value => ({ ...value, recordingSettings: settings, settingsNeedsRead: false }));
      return settings;
    } catch {
      if (operation === 'write' && settingsTask.current?.id === id) settingsRecoveryDevice.current = deviceId;
      if (alive.current && token === generation.current && settingsTask.current?.id === id) setSession(value => ({ ...value, ...(operation === 'write' && { recordingSettings: undefined }), settingsNeedsRead: settingsRecoveryDevice.current === deviceId, settingsError: message }));
      throw new Error(message);
    } finally {
      clearTimeout(timer);
      if (settingsTask.current?.id === id) {
        settingsTask.current = null;
        if (alive.current && token === generation.current) { busy.current = false; setSession(value => ({ ...value, busy: false, settingsBusy: false, settingsOperation: undefined })); }
      }
    }
  }, [native]);
  const cancelRecordingSettings = useCallback(async () => { settingsTask.current?.cancel(); }, []);
  const getRecordingSettings = useCallback(() => runRecordingOperation(), [runRecordingOperation]);
  const setRecordingInterval = useCallback(async (minutes: JcVitalRecordingInterval) => {
    if (![5, 15, 30, 60].includes(minutes)) throw new Error('Elige una frecuencia válida.');
    if (deviceRef.current && settingsRecoveryDevice.current === deviceRef.current.id) throw new Error('Consulta la configuración antes de reintentar el cambio.');
    const settings = await runRecordingOperation(minutes);
    // Programming a future measurement is separate from receiving its records.
    void refresh();
    return settings;
  }, [runRecordingOperation, refresh]);
  useEffect(() => {
    if (!foreground || session.status !== 'connected' || session.busy) return;
    const timer = setTimeout(() => { void refresh(); }, 60_000);
    return () => clearTimeout(timer);
  }, [foreground, session.status, session.busy, refresh]);
  const connect = async (id: string) => {
    const device = discovered.current.get(id);
    if (!native || !device || busy.current) return null;
    const token = ++generation.current;
    busy.current = true; requested.current = device;
    setSession(value => ({ ...value, status: 'connecting', busy: true, error: '', device: null, desiredDeviceId: device.id, reconnecting: false, recordingSettings: undefined, settingsBusy: false, settingsOperation: undefined, settingsNeedsRead: settingsRecoveryDevice.current === device.id, settingsError: '', readings: {}, history: [], battery: undefined }));
    try {
      await native.stopScan();
      if (!alive.current || token !== generation.current) return null;
      await native.connect(id);
      if (!alive.current || token !== generation.current) return null;
      // Connected state is published only by the native notification-ready event.
      busy.current = false; setSession(value => ({ ...value, busy: false }));
      const connected = deviceRef.current?.id === id ? deviceRef.current : null;
      return connected;
    } catch (error) {
      if (token === generation.current) { await disconnect(); fail(error); }
      return null;
    }
  };
  return { ...session, recordingSupported: !!native?.getRecordingSettings && !!native?.setRecordingInterval, scan, stopScan, connect, disconnect, refresh, resume, getRecordingSettings, setRecordingInterval, cancelRecordingSettings };
}
export type JcVitalController = ReturnType<typeof useJcVitalSession>;
