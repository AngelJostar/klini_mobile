import type { AppState } from './types';

/** Local association metadata. Connection state and measurements are never persisted here. */
export interface LinkedHealthDevice {
  id: string;
  name: string;
  provider: 'jc-vital-v8' | 'transtek' | 'other';
  kind: 'bracelet' | 'ring' | 'scale';
  linkedAt: string;
  /** Reconnection intent only; never proof of a current Bluetooth connection. */
  autoConnect?: boolean;
}
export const MAX_LINKED_HEALTH_DEVICES = 25;
const fields = new Set(['id', 'name', 'provider', 'kind', 'linkedAt']);
const allowedFields = new Set([...fields, 'autoConnect']);
export const isLinkedHealthDeviceId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9:_-]{1,128}$/.test(value);

export function isLinkedHealthDevice(value: unknown): value is LinkedHealthDevice {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const device = value as Record<string, unknown>;
  if ([...fields].some(key => !Object.hasOwn(device, key)) || Object.keys(device).some(key => !allowedFields.has(key)) || !isLinkedHealthDeviceId(device.id) ||
    typeof device.name !== 'string' || !device.name.trim() || device.name !== device.name.trim() || device.name.length > 80 || /[\u0000-\u001F\u007F]/.test(device.name) ||
    !['jc-vital-v8', 'transtek', 'other'].includes(device.provider as string) || !['bracelet', 'ring', 'scale'].includes(device.kind as string) ||
    (device.provider === 'jc-vital-v8' && device.kind !== 'bracelet') || (device.provider === 'transtek' && device.kind !== 'scale') ||
    (device.autoConnect !== undefined && (typeof device.autoConnect !== 'boolean' || !['jc-vital-v8', 'transtek'].includes(device.provider as string))) || typeof device.linkedAt !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(device.linkedAt)) return false;
  const date = new Date(device.linkedAt);
  return Number.isFinite(date.getTime()) && date.toISOString() === device.linkedAt;
}

export function isLinkedHealthDevices(value: unknown): value is LinkedHealthDevice[] {
  if (!Array.isArray(value) || value.length > MAX_LINKED_HEALTH_DEVICES || !value.every(isLinkedHealthDevice) || new Set(value.map(device => device.id)).size !== value.length) return false;
  const automatic = value.filter(device => device.autoConnect === true);
  return new Set(automatic.map(device => device.provider)).size === automatic.length;
}

export function getProfileLinkedHealthDevices(state: AppState, profileId: string): LinkedHealthDevice[] | undefined {
  return state.profile.id === profileId ? state.linkedHealthDevices : state.family?.profiles[profileId]?.linkedHealthDevices;
}

export function setProfileLinkedHealthDevices(state: AppState, profileId: string, devices: LinkedHealthDevice[] | undefined): AppState {
  if (devices !== undefined && !isLinkedHealthDevices(devices)) throw new Error('Los dispositivos vinculados no tienen un formato válido.');
  const scope = state.family?.profiles[profileId];
  if (state.profile.id !== profileId && !scope) throw new Error('No se encontró el perfil del dispositivo.');
  const next = state.profile.id === profileId ? { ...state, linkedHealthDevices: devices } : { ...state };
  if (state.family && scope) next.family = { ...state.family, profiles: { ...state.family.profiles, [profileId]: { ...scope, linkedHealthDevices: devices } } };
  return next;
}

export type LinkedHealthDeviceMutation = { type: 'LINK_HEALTH_DEVICE'; device: LinkedHealthDevice } | { type: 'UNLINK_HEALTH_DEVICE'; id: string };
export type LinkedHealthDeviceAction = LinkedHealthDeviceMutation & { profileId: string };

export function applyLinkedHealthDeviceAction(state: AppState, action: LinkedHealthDeviceAction): AppState {
  if (state.profile.id !== action.profileId && !state.family?.profiles[action.profileId]) throw new Error('No se encontró el perfil del dispositivo.');
  const previous = getProfileLinkedHealthDevices(state, action.profileId) ?? [];
  if (action.type === 'UNLINK_HEALTH_DEVICE') {
    if (!isLinkedHealthDeviceId(action.id)) throw new Error('El identificador del dispositivo no es válido.');
    if (!previous.some(device => device.id === action.id)) return state;
    return setProfileLinkedHealthDevices(state, action.profileId, previous.filter(device => device.id !== action.id));
  }
  if (!isLinkedHealthDevice(action.device)) throw new Error('Los datos del dispositivo no tienen un formato válido.');
  const existing = previous.find(device => device.id === action.device.id);
  if (existing && (existing.provider !== action.device.provider || existing.kind !== action.device.kind)) throw new Error('No se puede cambiar el tipo de un dispositivo vinculado.');
  const linked = { ...existing, ...action.device, linkedAt: existing?.linkedAt ?? action.device.linkedAt };
  if (existing?.name === linked.name && existing.autoConnect === linked.autoConnect && !(linked.autoConnect && previous.some(device => device.id !== linked.id && device.provider === linked.provider && device.autoConnect))) return state;
  const devices = existing ? previous.map(device => device.id === linked.id ? linked : device) : [...previous, linked];
  return setProfileLinkedHealthDevices(state, action.profileId, linked.autoConnect ? devices.map(device => device.id !== linked.id && device.provider === linked.provider && device.autoConnect ? { ...device, autoConnect: false } : device) : devices);
}

/** Serialize associations, capture the requested profile and roll back only this slice. */
export function createLinkedHealthDeviceWriter(options: {
  current: () => AppState;
  generation: () => number;
  publish: (state: AppState) => void;
  persist: (state: AppState) => Promise<void>;
  reduce: (state: AppState, action: LinkedHealthDeviceAction) => AppState;
}) {
  let tail: Promise<void> = Promise.resolve();
  return (profileId: string, mutation: LinkedHealthDeviceMutation): Promise<void> => {
    const generation = options.generation();
    const action: LinkedHealthDeviceAction = mutation.type === 'LINK_HEALTH_DEVICE'
      ? { type: mutation.type, profileId, device: { ...mutation.device } } : { type: mutation.type, profileId, id: mutation.id };
    const cancelled = () => generation !== options.generation();
    const operation = tail.then(async () => {
      if (cancelled()) throw new Error('La vinculación se canceló al restablecer la demostración.');
      const current = options.current();
      const previous = getProfileLinkedHealthDevices(current, profileId);
      const next = options.reduce(current, action);
      if (next === current) return;
      const expected = getProfileLinkedHealthDevices(next, profileId);
      options.publish(next);
      try {
        await options.persist(next);
        if (cancelled()) throw new Error('La vinculación se canceló al restablecer la demostración.');
      } catch (cause) {
        if (!cancelled() && getProfileLinkedHealthDevices(options.current(), profileId) === expected) {
          const rollback = setProfileLinkedHealthDevices(options.current(), profileId, previous);
          options.publish(rollback);
          await options.persist(rollback).catch(() => undefined);
        }
        throw cause;
      }
    });
    tail = operation.catch(() => undefined);
    return operation;
  };
}
