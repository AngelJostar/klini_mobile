import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { getJcVitalNativeModule, type JcVitalNativeModule } from '../../modules/klini-jc-vital';
import { getProfileLinkedHealthDevices } from '../domain/linkedHealthDevices';
import { JcVitalContext } from '../services/jcVitalContext';
import { useJcVitalSession, type JcVitalController } from '../services/useJcVital';
import { useAppStore } from './store';

/** One owner session above navigation. Patient screens only consume its state. */
export default function JcVitalProvider({ children, nativeModule }: { children: React.ReactNode; nativeModule?: JcVitalNativeModule | null }) {
  const { ownerProfile, sessionEpoch } = useAppStore();
  return <OwnerSession key={`${ownerProfile.id}:${sessionEpoch}`} ownerId={ownerProfile.id} nativeModule={nativeModule}>{children}</OwnerSession>;
}

function OwnerSession({ children, ownerId, nativeModule }: { children: React.ReactNode; ownerId: string; nativeModule?: JcVitalNativeModule | null }) {
  const { state, ready, linkHealthDevicePersisted } = useAppStore();
  const [native] = useState(() => nativeModule !== undefined ? nativeModule : (Platform.OS === 'ios' || Platform.OS === 'android') && Constants.executionEnvironment !== 'storeClient' ? getJcVitalNativeModule() : null);
  const savedDevices = getProfileLinkedHealthDevices(state, ownerId);
  const devices = useMemo(() => (savedDevices ?? []).filter(device => device.provider === 'jc-vital-v8'), [savedDevices]);
  const controller = useJcVitalSession(ownerId, ready, ready ? native : null, { persistent: true, approvedDevices: devices });
  const { disconnect: disconnectNative, resume: resumeNative, scan: scanNative, connect: connectNative, refresh: refreshNative, device: connectedDevice, status, busy, availability, desiredDeviceId } = controller;
  const preferred = devices.find(device => device.autoConnect === true) ?? (devices.length === 1 && devices[0].autoConnect === undefined ? devices[0] : undefined);
  const initialized = useRef(false);
  const attemptedResume = useRef<string | null>(null);
  const stopped = useRef(false);
  const manualSearch = useRef(false);
  const confirmedSaved = useRef(new Set(devices.map(device => device.id)));
  const alive = useRef(false);
  const linkAttempt = useRef<string | null>(null);
  const linkInFlight = useRef(false);
  const [linkVersion, setLinkVersion] = useState(0);
  const [savingLink, setSavingLink] = useState(false);
  const [linkError, setLinkError] = useState('');
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  useEffect(() => {
    if (!ready || initialized.current) return;
    initialized.current = true;
    devices.forEach(device => confirmedSaved.current.add(device.id));
    // An empty or explicitly disabled association must cancel staged OS restoration.
    if (!preferred) void disconnectNative();
  }, [ready, devices, preferred, disconnectNative]);
  useEffect(() => {
    if (!ready || !preferred || stopped.current || manualSearch.current || !availability?.supported || busy || status === 'connected' || status === 'connecting' || status === 'scanning' || attemptedResume.current !== null) return;
    attemptedResume.current = preferred.id;
    void resumeNative(preferred);
  }, [ready, preferred, availability?.supported, busy, status, resumeNative]);
  useEffect(() => {
    if (!ready || !desiredDeviceId || !confirmedSaved.current.has(desiredDeviceId) || devices.some(device => device.id === desiredDeviceId)) return;
    stopped.current = true;
    void disconnectNative();
  }, [ready, devices, desiredDeviceId, disconnectNative]);

  const saveConnected = useCallback(async (device: { id: string; name: string }) => {
    if (linkInFlight.current || !alive.current || stopped.current) return;
    const previous = devices.find(item => item.id === device.id);
    if (previous?.name === device.name && previous.autoConnect === true) { confirmedSaved.current.add(device.id); return; }
    linkInFlight.current = true; setSavingLink(true); setLinkError('');
    try {
      await linkHealthDevicePersisted({ id: device.id, name: device.name, provider: 'jc-vital-v8', kind: 'bracelet', linkedAt: previous?.linkedAt ?? new Date().toISOString(), autoConnect: true }, ownerId);
      confirmedSaved.current.add(device.id);
    } catch {
      if (alive.current) setLinkError('El brazalete sigue conectado, pero no se pudo guardar la reconexión automática. Abre esta ventana para reintentar.');
    } finally { linkInFlight.current = false; if (alive.current) setSavingLink(false); }
  }, [devices, linkHealthDevicePersisted, ownerId]);
  useEffect(() => {
    if (status !== 'connected' || !connectedDevice || stopped.current) return;
    manualSearch.current = false;
    const key = `${connectedDevice.id}:${connectedDevice.name}:${linkVersion}`;
    if (linkAttempt.current === key) return;
    linkAttempt.current = key;
    void saveConnected(connectedDevice);
  }, [status, connectedDevice, linkVersion, saveConnected]);

  const disconnect = useCallback(async () => {
    stopped.current = true; manualSearch.current = false; attemptedResume.current = null; linkAttempt.current = null;
    const previous = connectedDevice && devices.find(device => device.id === connectedDevice!.id) || preferred;
    await disconnectNative();
    if (previous) try { await linkHealthDevicePersisted({ ...previous, autoConnect: false }, ownerId); }
    catch { if (alive.current) setLinkError('Se desconectó el brazalete, pero no se pudo guardar esa preferencia.'); }
  }, [connectedDevice, disconnectNative, devices, preferred, linkHealthDevicePersisted, ownerId]);
  const scan = useCallback(async () => { stopped.current = false; manualSearch.current = true; attemptedResume.current = 'manual-search'; await scanNative(); }, [scanNative]);
  const connect = useCallback(async (id: string) => { stopped.current = false; manualSearch.current = true; attemptedResume.current = id; return connectNative(id); }, [connectNative]);
  const resume = useCallback(async (device: { id: string; name: string }) => {
    const saved = devices.find(item => item.id === device.id);
    if (!saved) return;
    stopped.current = false; manualSearch.current = false; attemptedResume.current = saved.id;
    if (desiredDeviceId && desiredDeviceId !== saved.id) await disconnectNative();
    try { await linkHealthDevicePersisted({ ...saved, autoConnect: true }, ownerId); }
    catch { if (alive.current) setLinkError('No se pudo guardar la reconexión automática.'); }
    await resumeNative(saved);
  }, [devices, desiredDeviceId, disconnectNative, linkHealthDevicePersisted, ownerId, resumeNative]);
  const refresh = useCallback(async () => { setLinkVersion(value => value + 1); await refreshNative(); }, [refreshNative]);
  const shared: JcVitalController = { ...controller, scan, connect, resume, disconnect, refresh, globallyManaged: true, savingLink, linkError };
  return <JcVitalContext.Provider value={{ ownerId, controller: shared }}>{children}</JcVitalContext.Provider>;
}
