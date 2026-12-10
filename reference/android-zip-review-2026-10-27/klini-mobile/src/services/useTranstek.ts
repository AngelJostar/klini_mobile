import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { TranstekAvailability, TranstekDevice, TranstekNativeModule, TranstekPairingRequest, TranstekPairingResponse, TranstekPairResult, TranstekStatus } from '../../modules/klini-transtek';
import { isLinkedHealthDeviceId, type LinkedHealthDevice } from '../domain/linkedHealthDevices';
import { mergeTranstekHistory, newestTranstekWeight, parseTranstekDevice, parseTranstekPairResult, parseTranstekWeight, type TranstekWeightReading } from '../domain/transtek';
import { TranstekContext } from './transtekContext';

interface TranstekSession {
  availability: TranstekAvailability | null; status: TranstekStatus; devices: TranstekDevice[]; device: TranstekDevice | null;
  userNumber?: number; reading?: TranstekWeightReading; history: TranstekWeightReading[]; previewKg?: number;
  pairingRequest?: TranstekPairingRequest; busy: boolean; error: string; scanFinished?: boolean;
  savingLink?: boolean; linkError?: string;
}
export interface TranstekController extends TranstekSession {
  scan(): Promise<void>; stopScan(): Promise<void>; pair(id: string): Promise<TranstekPairResult | null>;
  respondToPairing(response: TranstekPairingResponse): Promise<void>; resume(device: { id: string; name: string }): Promise<void>;
  disconnect(): Promise<void>; forget(id: string): Promise<void>; retryLink?(): Promise<void>;
}
const initial: TranstekSession = { availability: null, status: 'idle', devices: [], device: null, history: [], busy: false, error: '', scanFinished: false };
const statuses: readonly string[] = ['idle', 'scanning', 'pairing', 'connecting', 'connected', 'waiting', 'error', 'disconnected'];
const validSlot = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 255;

export function useTranstek(profileId: string, permitted: boolean): TranstekController {
  const shared = useContext(TranstekContext);
  const disabled = useTranstekSession(profileId, false, null);
  return shared && permitted && shared.ownerId === profileId ? shared.controller : disabled;
}

/** One global owner session. Native pairing credentials never cross this bridge. */
export function useTranstekSession(ownerId: string, permitted: boolean, native: TranstekNativeModule | null, approvedDevices: readonly LinkedHealthDevice[] = []): TranstekController {
  const [session, setSession] = useState<TranstekSession>(initial);
  const alive = useRef(false), busy = useRef(false), generation = useRef(0), searching = useRef(false), preparing = useRef(false);
  const target = useRef<TranstekDevice | null>(null), slot = useRef<number | undefined>(undefined);
  const challenge = useRef<TranstekPairingRequest | undefined>(undefined);
  const approved = useRef(approvedDevices), devices = useRef(new Map<string, TranstekDevice>());
  const pending = useRef<{ cancel(): void } | null>(null);
  const stagedWeights = useRef<(ReturnType<typeof parseTranstekWeight> & { userNumber: number })[]>([]);
  const flushStaged = useCallback((deviceId: string, approvedSlot: number) => {
    const staged = stagedWeights.current.filter(item => item.userNumber === approvedSlot);
    stagedWeights.current = [];
    if (!staged.length) return;
    setSession(value => {
      if (value.device?.id !== deviceId || value.userNumber !== approvedSlot) return value;
      let reading = value.reading, history = value.history, previewKg = value.previewKg;
      for (const item of staged) {
        if (item.reading) { reading = newestTranstekWeight(reading, item.reading); history = mergeTranstekHistory(history, [item.reading]); previewKg = undefined; }
        else if (item.previewKg !== undefined) previewKg = item.previewKg;
      }
      return { ...value, reading, history, previewKg };
    });
  }, []);
  useEffect(() => { approved.current = approvedDevices; }, [approvedDevices]);
  useEffect(() => {
    alive.current = true;
    let subscribed = true;
    generation.current++;
    const invalidate = () => { generation.current++; pending.current?.cancel(); busy.current = false; searching.current = false; };
    const subscriptions: { remove(): void }[] = [];
    if (native && permitted) {
      subscriptions.push(native.addListener('onDevice', event => {
        if (!alive.current || !searching.current || AppState.currentState !== 'active') return;
        const device = parseTranstekDevice(event, ownerId);
        if (!device || !devices.current.has(device.id) && devices.current.size >= 25) return;
        devices.current.set(device.id, device);
        setSession(value => ({ ...value, devices: [...devices.current.values()] }));
      }));
      subscriptions.push(native.addListener('onState', event => {
        if (!alive.current || !event || event.ownerId !== ownerId || !statuses.includes(event.status)) return;
        if (event.status === 'scanning' && !searching.current) return;
        if (event.status === 'disconnected' && preparing.current) return;
        if (event.deviceId && event.deviceId !== target.current?.id) return;
        if (['pairing', 'connecting', 'connected', 'waiting'].includes(event.status) && (!event.deviceId || event.deviceId !== target.current?.id)) return;
        if (event.status === 'idle' && target.current) return;
        if (event.status === 'idle' && searching.current) searching.current = false;
        if (validSlot(event.userNumber)) {
          if (slot.current !== undefined && slot.current !== event.userNumber) return;
          // State notifications do not authorize a different patient slot.
          // Only the pairing result or validated native binding snapshot does.
        }
        setSession(value => ({ ...value, status: event.status, device: target.current, userNumber: slot.current,
          ...(event.status === 'idle' && { scanFinished: true }),
          ...(event.status === 'error' && { error: 'No se pudo completar la conexión con la báscula. Vuelve a intentarlo.' }),
        }));
      }));
      subscriptions.push(native.addListener('onPairingRequest', event => {
        if (!alive.current || event?.ownerId !== ownerId || event.deviceId !== target.current?.id || !busy.current || AppState.currentState !== 'active' || typeof event.requestId !== 'string' || !/^[a-zA-Z0-9:-]{1,128}$/.test(event.requestId) || !['code', 'confirm', 'user'].includes(event.kind)) return;
        const users = Array.isArray(event.users) ? event.users.slice(0, 32).filter(user => validSlot(user?.userNumber)).map(user => ({ userNumber: user.userNumber, ...(typeof user.name === 'string' && { name: user.name.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 80) }), ...(typeof user.bound === 'boolean' && { bound: user.bound }) })) : undefined;
        const request: TranstekPairingRequest = { ownerId, deviceId: event.deviceId, requestId: event.requestId, kind: event.kind, ...(users && { users }) };
        challenge.current = request;
        setSession(value => ({ ...value, pairingRequest: request }));
      }));
      subscriptions.push(native.addListener('onWeight', event => {
        const device = target.current, userNumber = slot.current;
        if (!alive.current || !device || AppState.currentState !== 'active') return;
        if (userNumber === undefined) {
          if (!busy.current || !event || !validSlot(event.userNumber)) return;
          const staged = parseTranstekWeight(event, { ownerId, deviceId: device.id, userNumber: event.userNumber });
          if (staged.reading || staged.previewKg !== undefined) { stagedWeights.current.push({ ...staged, userNumber: event.userNumber }); if (stagedWeights.current.length > 64) stagedWeights.current.shift(); }
          return;
        }
        const parsed = parseTranstekWeight(event, { ownerId, deviceId: device.id, userNumber });
        if (!parsed.reading && parsed.previewKg === undefined) return;
        setSession(value => value.device?.id !== device.id ? value : parsed.reading ? { ...value, reading: newestTranstekWeight(value.reading, parsed.reading), history: mergeTranstekHistory(value.history, [parsed.reading]), previewKg: undefined } : { ...value, previewKg: parsed.previewKg });
      }));
    }
    const availability = !permitted ? Promise.resolve<TranstekAvailability>({ supported: false, bluetoothState: 'unavailable', reason: 'Vincula la báscula desde el perfil general del titular.' })
      : native ? native.getAvailability() : Promise.resolve<TranstekAvailability>({ supported: false, bluetoothState: 'unavailable', reason: 'La báscula Transtek requiere una compilación de Klini con su SDK. Expo Go no incluye este módulo.' });
    void availability.then(value => { if (alive.current && subscribed) setSession(state => ({ ...state, availability: value })); }).catch(() => { if (alive.current && subscribed) setSession(state => ({ ...state, availability: { supported: false, bluetoothState: 'unknown', reason: 'No se pudo comprobar Bluetooth.' } })); });
    const appState = AppState.addEventListener('change', state => {
      if (state === 'inactive' && preparing.current) return;
      if (state === 'background' && (searching.current || busy.current)) {
        pending.current?.cancel(); generation.current++; searching.current = false; preparing.current = false; busy.current = false; challenge.current = undefined; stagedWeights.current = [];
        void native?.stopScan().catch(() => {});
        if (slot.current === undefined) { target.current = null; void native?.disconnect().catch(() => {}); }
        if (alive.current) setSession(value => ({ ...value, busy: false, pairingRequest: undefined, devices: [], status: target.current ? 'waiting' : 'disconnected', device: target.current }));
      }
      if (state === 'active' && target.current && slot.current !== undefined && native && permitted) void native.resume(ownerId, target.current.id).catch(() => {});
    });
    return () => {
      subscribed = false; alive.current = false; invalidate();
      subscriptions.forEach(subscription => subscription.remove()); appState.remove();
      void native?.stopScan().catch(() => {}); void native?.disconnect().catch(() => {});
    };
  }, [ownerId, native, permitted]);

  const run = useCallback(async <T,>(token: number, milliseconds: number, command: () => Promise<T>) => {
    let rejectCancellation: (error: Error) => void = () => {};
    let cancelled = false;
    const cancellation = new Promise<never>((_, reject) => { rejectCancellation = reject; });
    const task = { cancel: () => { if (!cancelled) { cancelled = true; rejectCancellation(new Error('Operación cancelada.')); } } };
    pending.current = task;
    const timer = setTimeout(() => { if (pending.current === task) { task.cancel(); void native?.disconnect().catch(() => {}); } }, milliseconds);
    try {
      const result = await Promise.race([command(), cancellation]);
      if (cancelled || !alive.current || token !== generation.current) throw new Error('Operación cancelada.');
      return result;
    } finally {
      clearTimeout(timer);
      if (pending.current === task) pending.current = null;
    }
  }, [native]);
  const disconnect = useCallback(async () => {
    generation.current++; pending.current?.cancel(); busy.current = false; searching.current = false; preparing.current = false;
    target.current = null; slot.current = undefined; challenge.current = undefined; devices.current.clear(); stagedWeights.current = [];
    if (alive.current) setSession(value => ({ ...initial, availability: value.availability, status: 'disconnected' }));
    await native?.disconnect().catch(() => {});
  }, [native]);
  const stopScan = useCallback(async () => {
    if (preparing.current) { generation.current++; pending.current?.cancel(); }
    searching.current = false; preparing.current = false;
    await native?.stopScan().catch(() => {});
    if (alive.current) setSession(value => ({ ...value, busy: false, status: value.status === 'scanning' ? 'idle' : value.status, scanFinished: true }));
    busy.current = false;
  }, [native]);
  const scan = useCallback(async () => {
    if (!native || !permitted || busy.current) return;
    const token = ++generation.current;
    busy.current = true; preparing.current = true; searching.current = true; target.current = null; slot.current = undefined; devices.current.clear(); challenge.current = undefined; stagedWeights.current = [];
    setSession(value => ({ ...initial, availability: value.availability, status: 'scanning', busy: true }));
    try {
      await run(token, 45_000, async () => {
        await native.disconnect();
        if (token !== generation.current) throw new Error('Cancelada.');
        const permission = await native.requestPermissions();
        if (!permission.granted || token !== generation.current) throw new Error('Permiso Bluetooth no concedido.');
        await native.startScan(ownerId);
      });
      if (alive.current && token === generation.current) setSession(value => ({ ...value, status: searching.current ? 'scanning' : 'idle', busy: false }));
    } catch { if (alive.current && token === generation.current) { searching.current = false; setSession(value => ({ ...value, busy: false, status: 'error', error: 'No se pudo buscar la báscula. Revisa Bluetooth y los permisos.' })); } }
    finally { if (token === generation.current) { busy.current = false; preparing.current = false; } }
  }, [native, permitted, ownerId, run]);
  const pair = useCallback(async (id: string) => {
    const candidate = devices.current.get(id);
    if (!native || !permitted || !candidate || busy.current) return null;
    const token = ++generation.current;
    busy.current = true; searching.current = false; target.current = candidate; slot.current = undefined; challenge.current = undefined; stagedWeights.current = [];
    setSession(value => ({ ...value, status: 'pairing', device: candidate, busy: true, pairingRequest: undefined, error: '', reading: undefined, history: [], previewKg: undefined }));
    try {
      const result = await run(token, 130_000, async () => { await native.stopScan(); if (token !== generation.current) throw new Error('Cancelada.'); return native.pair(ownerId, id); });
      const paired = parseTranstekPairResult(result, id);
      if (!paired) throw new Error('La báscula no confirmó el vínculo.');
      slot.current = paired.userNumber; target.current = { id: paired.id, name: paired.name, rssi: candidate.rssi }; challenge.current = undefined;
      setSession(value => ({ ...value, device: target.current, userNumber: paired.userNumber, pairingRequest: undefined, busy: false, status: value.status === 'connected' ? 'connected' : 'waiting' }));
      flushStaged(paired.id, paired.userNumber);
      return paired;
    } catch { if (alive.current && token === generation.current) { challenge.current = undefined; stagedWeights.current = []; setSession(value => ({ ...value, status: 'error', busy: false, pairingRequest: undefined, error: 'No se pudo vincular la báscula. Actívala y vuelve a intentarlo.' })); } return null; }
    finally { if (token === generation.current) busy.current = false; }
  }, [native, permitted, ownerId, run, flushStaged]);
  const respondToPairing = useCallback(async (response: TranstekPairingResponse) => {
    const request = challenge.current;
    if (!native || !permitted || !request || request.ownerId !== ownerId || request.deviceId !== target.current?.id || response.requestId !== request.requestId || response.kind !== request.kind) throw new Error('Esta solicitud ya no está activa.');
    if (request.kind === 'user' && !request.users?.some(user => user.userNumber === response.userNumber && user.bound !== true)) throw new Error('Selecciona un usuario disponible de la báscula.');
    if (request.kind === 'code' && (typeof response.code !== 'string' || !/^[a-zA-Z0-9]{1,32}$/.test(response.code))) throw new Error('Escribe el código que muestra la báscula.');
    await native.respondToPairing(ownerId, response);
    if (alive.current && challenge.current?.requestId === request.requestId) { challenge.current = undefined; setSession(value => ({ ...value, pairingRequest: undefined })); }
  }, [native, permitted, ownerId]);
  const resume = useCallback(async (saved: { id: string; name: string }) => {
    if (!native || !permitted || busy.current || !approved.current.some(device => device.provider === 'transtek' && device.id === saved.id)) return;
    const token = ++generation.current;
    busy.current = true; searching.current = false;
    const same = target.current?.id === saved.id;
    const expectedSlot = same ? slot.current : undefined;
    target.current = { ...saved, rssi: null }; slot.current = expectedSlot; stagedWeights.current = [];
    setSession(value => ({ ...value, device: target.current, userNumber: expectedSlot, status: 'connecting', busy: true, error: '', ...(!same && { reading: undefined, history: [], previewKg: undefined }) }));
    try {
      const snapshot = await run(token, 30_000, async () => {
        await native.resume(ownerId, saved.id);
        const state = await native.getConnectionState();
        if (token !== generation.current || state.ownerId !== ownerId || state.deviceId !== saved.id || !validSlot(state.userNumber) || expectedSlot !== undefined && state.userNumber !== expectedSlot || !['waiting', 'connecting', 'connected'].includes(state.status)) throw new Error('Sesión no confirmada.');
        return state;
      });
      slot.current = snapshot.userNumber;
      setSession(value => ({ ...value, status: snapshot.status, userNumber: snapshot.userNumber, busy: false }));
      flushStaged(saved.id, snapshot.userNumber!);
    } catch { if (alive.current && token === generation.current) { stagedWeights.current = []; setSession(value => ({ ...value, status: 'error', busy: false, error: 'No se pudo recuperar el vínculo. Abre la báscula o vuelve a vincularla.' })); } }
    finally { if (token === generation.current) busy.current = false; }
  }, [native, permitted, ownerId, run, flushStaged]);
  const forget = useCallback(async (id: string) => {
    if (!native || !permitted || !isLinkedHealthDeviceId(id)) return;
    if (target.current?.id === id) await disconnect();
    await native.forget(ownerId, id);
  }, [native, permitted, ownerId, disconnect]);
  return { ...session, scan, stopScan, pair, respondToPairing, resume, disconnect, forget };
}
