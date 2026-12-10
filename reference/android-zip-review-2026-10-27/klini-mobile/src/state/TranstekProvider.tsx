import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { getTranstekNativeModule, type TranstekNativeModule, type TranstekPairResult } from '../../modules/klini-transtek';
import { getProfileLinkedHealthDevices } from '../domain/linkedHealthDevices';
import { TranstekContext } from '../services/transtekContext';
import { useTranstekSession, type TranstekController } from '../services/useTranstek';
import { useAppStore } from './store';

export default function TranstekProvider({ children, nativeModule }: { children: React.ReactNode; nativeModule?: TranstekNativeModule | null }) {
  const { ownerProfile, sessionEpoch } = useAppStore();
  return <OwnerScale key={`${ownerProfile.id}:${sessionEpoch}`} ownerId={ownerProfile.id} nativeModule={nativeModule}>{children}</OwnerScale>;
}

function OwnerScale({ ownerId, nativeModule, children }: { ownerId: string; nativeModule?: TranstekNativeModule | null; children: React.ReactNode }) {
  const { state, ready, linkHealthDevicePersisted } = useAppStore();
  const [native] = useState(() => nativeModule !== undefined ? nativeModule : (Platform.OS === 'ios' || Platform.OS === 'android') && Constants.executionEnvironment !== 'storeClient' ? getTranstekNativeModule() : null);
  const saved = getProfileLinkedHealthDevices(state, ownerId);
  const devices = useMemo(() => (saved ?? []).filter(device => device.provider === 'transtek'), [saved]);
  const controller = useTranstekSession(ownerId, ready, ready ? native : null, devices);
  const { pair: pairNative, resume: resumeNative, disconnect: disconnectNative, scan: scanNative, device, status, availability, busy } = controller;
  const preferred = devices.find(item => item.autoConnect === true) ?? (devices.length === 1 && devices[0].autoConnect === undefined ? devices[0] : undefined);
  const initialized = useRef(false), stopped = useRef(false), manualSearch = useRef(false), alive = useRef(false);
  const intent = useRef(0), intendedDevice = useRef<string | null>(null);
  const attempted = useRef<string | null>(null), confirmed = useRef(new Set<string>()), pairResult = useRef<{ result: TranstekPairResult; intent: number } | null>(null);
  const linkInFlight = useRef(false);
  const [savingLink, setSavingLink] = useState(false), [linkError, setLinkError] = useState('');
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!ready || initialized.current) return;
    initialized.current = true;
    devices.forEach(item => confirmed.current.add(item.id));
    if (!preferred) void disconnectNative();
  }, [ready, devices, preferred, disconnectNative]);
  useEffect(() => {
    if (!ready || !preferred || stopped.current || manualSearch.current || !availability?.supported || busy || attempted.current !== null || ['connected', 'waiting', 'connecting', 'pairing', 'scanning'].includes(status)) return;
    attempted.current = preferred.id;
    intent.current++; intendedDevice.current = preferred.id;
    void resumeNative(preferred);
  }, [ready, preferred, availability?.supported, busy, status, resumeNative]);
  useEffect(() => {
    if (!ready || !device || !confirmed.current.has(device.id) || devices.some(item => item.id === device.id)) return;
    stopped.current = true; intent.current++; intendedDevice.current = null; pairResult.current = null;
    void disconnectNative();
  }, [ready, devices, device, disconnectNative]);
  const saveLink = useCallback(async (result: TranstekPairResult, expectedIntent: number) => {
    if (!alive.current || stopped.current || linkInFlight.current || intent.current !== expectedIntent || intendedDevice.current !== result.id) return;
    linkInFlight.current = true; setSavingLink(true); setLinkError('');
    const previous = devices.find(item => item.id === result.id);
    try {
      await linkHealthDevicePersisted({ id: result.id, name: result.name, provider: 'transtek', kind: 'scale', linkedAt: previous?.linkedAt ?? new Date().toISOString(), autoConnect: true }, ownerId);
      confirmed.current.add(result.id);
    } catch {
      if (alive.current && intent.current === expectedIntent && intendedDevice.current === result.id) setLinkError('La báscula se vinculó, pero no se pudo guardar la asociación. Vuelve a intentarlo.');
    } finally { linkInFlight.current = false; if (alive.current) setSavingLink(false); }
  }, [devices, linkHealthDevicePersisted, ownerId]);
  const pair = useCallback(async (id: string) => {
    const expectedIntent = ++intent.current; intendedDevice.current = id; pairResult.current = null; setLinkError('');
    stopped.current = false; manualSearch.current = true; attempted.current = id;
    // A fresh explicit pairing after unlink must not look like an in-flight
    // approved association that was just removed.
    if (!devices.some(item => item.id === id)) confirmed.current.delete(id);
    const result = await pairNative(id);
    if (!result || !alive.current || stopped.current || intent.current !== expectedIntent || intendedDevice.current !== id) return null;
    pairResult.current = { result, intent: expectedIntent }; manualSearch.current = false;
    await saveLink(result, expectedIntent);
    return alive.current && !stopped.current && intent.current === expectedIntent ? result : null;
  }, [devices, pairNative, saveLink]);
  const retryLink = useCallback(async () => {
    const previous = pairResult.current;
    if (previous && previous.intent === intent.current && previous.result.id === intendedDevice.current) await saveLink(previous.result, previous.intent);
  }, [saveLink]);
  const scan = useCallback(async () => { intent.current++; intendedDevice.current = null; stopped.current = false; manualSearch.current = true; attempted.current = 'manual-search'; pairResult.current = null; setLinkError(''); await scanNative(); }, [scanNative]);
  const resume = useCallback(async (selected: { id: string; name: string }) => {
    const previous = devices.find(item => item.id === selected.id);
    if (!previous) return;
    const expectedIntent = ++intent.current; intendedDevice.current = previous.id; pairResult.current = null; setLinkError('');
    stopped.current = false; manualSearch.current = false; attempted.current = previous.id;
    if (device && device.id !== selected.id) await disconnectNative();
    if (!alive.current || stopped.current || intent.current !== expectedIntent || intendedDevice.current !== previous.id) return;
    try { await linkHealthDevicePersisted({ ...previous, autoConnect: true }, ownerId); }
    catch { if (alive.current && intent.current === expectedIntent) setLinkError('No se pudo guardar la preferencia de conexión.'); }
    if (!alive.current || stopped.current || intent.current !== expectedIntent || intendedDevice.current !== previous.id) return;
    await resumeNative(previous);
  }, [devices, device, disconnectNative, linkHealthDevicePersisted, ownerId, resumeNative]);
  const disconnect = useCallback(async () => {
    intent.current++; intendedDevice.current = null; setLinkError('');
    stopped.current = true; manualSearch.current = false; attempted.current = null; pairResult.current = null;
    const previous = device ? devices.find(item => item.id === device.id) : preferred;
    await disconnectNative();
    if (previous) try { await linkHealthDevicePersisted({ ...previous, autoConnect: false }, ownerId); }
    catch { if (alive.current) setLinkError('Se detuvo la conexión, pero no se pudo guardar la preferencia.'); }
  }, [device, devices, preferred, disconnectNative, linkHealthDevicePersisted, ownerId]);
  const value: TranstekController = { ...controller, scan, pair, resume, disconnect, retryLink, savingLink, linkError };
  return <TranstekContext.Provider value={{ ownerId, controller: value }}>{children}</TranstekContext.Provider>;
}
