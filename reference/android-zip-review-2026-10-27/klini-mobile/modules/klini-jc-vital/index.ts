import { requireOptionalNativeModule, type EventSubscription } from 'expo';

/** null means iOS supplied an already-connected peripheral without a radio sample. */
export interface JcVitalDevice { id: string; name: string; rssi: number | null }
export interface JcVitalAvailability {
  supported: boolean;
  bluetoothState: 'unknown' | 'on' | 'off' | 'unauthorized' | 'unavailable';
  reason?: string;
}
export type JcVitalStatus = 'idle' | 'scanning' | 'connecting' | 'connected' | 'disconnected' | 'error';
export interface JcVitalStateEvent { status: JcVitalStatus; deviceId?: string; deviceName?: string; code?: string; message?: string; reconnecting?: boolean; busy?: boolean }
export type JcVitalRecordingInterval = 5 | 15 | 30 | 60;
export interface JcVitalMonitoringSetting { mode: 0 | 1 | 2; intervalMinutes: number; startTime: string; endTime: string; weekMask: number }
export interface JcVitalRecordingSettings { heartRate: JcVitalMonitoringSetting; oxygen: JcVitalMonitoringSetting; temperature: JcVitalMonitoringSetting }
export type JcVitalPacketKind = 'battery' | 'heart-rate' | 'steps' | 'sleep' | 'oxygen' | 'temperature';
export interface JcVitalPacket {
  kind: JcVitalPacketKind;
  payload: unknown;
  deviceId: string;
  deviceName: string;
  receivedAt: string;
}
type Events = { onDevice: JcVitalDevice; onState: JcVitalStateEvent; onPacket: JcVitalPacket };
export interface JcVitalNativeModule {
  getAvailability(): Promise<JcVitalAvailability>;
  requestPermissions(): Promise<{ granted: boolean }>;
  startScan(): Promise<void>;
  stopScan(): Promise<void>;
  connect(id: string): Promise<void>;
  disconnect(): Promise<void>;
  readLatest(): Promise<void>;
  getConnectionState?(): Promise<JcVitalStateEvent>;
  resumeConnection?(id: string, name: string): Promise<void>;
  getRecordingSettings?(): Promise<JcVitalRecordingSettings>;
  setRecordingInterval?(minutes: JcVitalRecordingInterval): Promise<JcVitalRecordingSettings>;
  cancelRecordingSettings?(): Promise<void>;
  addListener<K extends keyof Events>(event: K, listener: (value: Events[K]) => void): EventSubscription;
}

/** The application remains usable in Expo Go or an older build without this SDK. */
export function getJcVitalNativeModule(): JcVitalNativeModule | null {
  return requireOptionalNativeModule<JcVitalNativeModule>('KliniJCVital');
}
