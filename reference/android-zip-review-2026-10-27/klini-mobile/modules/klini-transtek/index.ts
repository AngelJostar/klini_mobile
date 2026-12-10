import { requireOptionalNativeModule, type EventSubscription } from 'expo';

export type TranstekStatus = 'idle' | 'scanning' | 'pairing' | 'connecting' | 'connected' | 'waiting' | 'error' | 'disconnected';
export interface TranstekAvailability { supported: boolean; bluetoothState: 'on' | 'off' | 'unknown' | 'unavailable' | 'denied'; reason?: string }
export interface TranstekDevice { id: string; name: string; rssi: number | null }
export interface TranstekDeviceEvent extends TranstekDevice { ownerId: string }
export interface TranstekPairResult { id: string; name: string; userNumber: number }
export interface TranstekStateEvent { ownerId?: string; status: TranstekStatus; deviceId?: string; deviceName?: string; userNumber?: number; code?: string; message?: string }
export interface TranstekWeightEvent {
  ownerId: string; deviceId: string; deviceName: string;
  /** The supplied SDK returns kilograms regardless of its display-unit flag. */
  weightKg: number; stable: boolean; measurementUtc: number; userNumber: number; receivedAt: string;
}
export interface TranstekPairingUser { userNumber: number; name?: string; bound?: boolean }
export interface TranstekPairingRequest {
  ownerId: string; deviceId: string; requestId: string;
  kind: 'code' | 'confirm' | 'user'; users?: TranstekPairingUser[];
}
export interface TranstekPairingResponse {
  requestId: string; kind: TranstekPairingRequest['kind'];
  code?: string; confirmed?: boolean; userNumber?: number;
}
type Events = { onDevice: TranstekDeviceEvent; onState: TranstekStateEvent; onWeight: TranstekWeightEvent; onPairingRequest: TranstekPairingRequest };
export interface TranstekNativeModule {
  getAvailability(): Promise<TranstekAvailability>;
  requestPermissions(): Promise<{ granted: boolean }>;
  startScan(ownerId: string): Promise<void>;
  stopScan(): Promise<void>;
  pair(ownerId: string, id: string): Promise<TranstekPairResult>;
  respondToPairing(ownerId: string, response: TranstekPairingResponse): Promise<void>;
  resume(ownerId: string, id: string): Promise<void>;
  disconnect(): Promise<void>;
  forget(ownerId: string, id: string): Promise<void>;
  getConnectionState(): Promise<TranstekStateEvent>;
  addListener<K extends keyof Events>(event: K, listener: (value: Events[K]) => void): EventSubscription;
}
/** Missing native code is reported explicitly; never simulate a scale connection. */
export function getTranstekNativeModule(): TranstekNativeModule | null {
  return requireOptionalNativeModule<TranstekNativeModule>('KliniTranstek');
}
