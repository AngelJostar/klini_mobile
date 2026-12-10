import type { HealthSourceSelection } from './appleHealth';
import { isHealthSourceSelections } from './appleHealth';
import { isLinkedHealthDeviceId } from './linkedHealthDevices';
import type { AppState } from './types';

/** A preference only. No measurements, native handles or connection claims. */
export type HeartRateSourceSelection =
  | { provider: 'apple-health'; source?: HealthSourceSelection }
  | { provider: 'jc-vital-v8'; deviceId: string }
  | { provider: 'saved' };

export function isHeartRateSourceSelection(value: unknown): value is HeartRateSourceSelection {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Object.hasOwn(value, 'provider')) return false;
  const selection = value as Record<string, unknown>;
  const keys = Object.keys(selection);
  if (selection.provider === 'saved') return keys.length === 1;
  if (selection.provider === 'jc-vital-v8') return keys.length === 2 && keys.includes('deviceId') && isLinkedHealthDeviceId(selection.deviceId);
  if (selection.provider !== 'apple-health' || keys.some(key => key !== 'provider' && key !== 'source')) return false;
  if (selection.source === undefined) return true;
  const source = selection.source;
  return !!source && typeof source === 'object' && Object.hasOwn(source, 'bundleIdentifier') && Object.hasOwn(source, 'name')
    && isHealthSourceSelections({ HKQuantityTypeIdentifierHeartRate: source });
}

export function getProfileHeartRateSource(state: AppState, profileId: string): HeartRateSourceSelection | undefined {
  return state.profile.id === profileId ? state.heartRateSource : state.family?.profiles[profileId]?.heartRateSource;
}

export function setProfileHeartRateSource(state: AppState, profileId: string, selection: HeartRateSourceSelection | undefined): AppState {
  if (selection !== undefined && !isHeartRateSourceSelection(selection)) throw new Error('La fuente de frecuencia cardiaca no tiene un formato válido.');
  const scope = state.family?.profiles[profileId];
  if (state.profile.id !== profileId && !scope) throw new Error('No se encontró el perfil de la fuente.');
  const next = state.profile.id === profileId ? { ...state, heartRateSource: selection } : { ...state };
  if (state.family && scope) next.family = { ...state.family, profiles: { ...state.family.profiles, [profileId]: { ...scope, heartRateSource: selection } } };
  return next;
}

export interface HeartRateSourceAction { type: 'SET_HEART_RATE_SOURCE'; profileId: string; selection: HeartRateSourceSelection }

export function applyHeartRateSourceAction(state: AppState, action: HeartRateSourceAction): AppState {
  if (!isHeartRateSourceSelection(action.selection)) throw new Error('La fuente de frecuencia cardiaca no tiene un formato válido.');
  if (state.profile.id !== action.profileId && !state.family?.profiles[action.profileId]) throw new Error('No se encontró el perfil de la fuente.');
  const previous = getProfileHeartRateSource(state, action.profileId);
  const same = previous?.provider === action.selection.provider && (previous.provider === 'saved'
    || previous.provider === 'jc-vital-v8' && action.selection.provider === 'jc-vital-v8' && previous.deviceId === action.selection.deviceId
    || previous.provider === 'apple-health' && action.selection.provider === 'apple-health'
      && previous.source?.bundleIdentifier === action.selection.source?.bundleIdentifier && previous.source?.name === action.selection.source?.name);
  return same ? state : setProfileHeartRateSource(state, action.profileId, action.selection);
}

/** FIFO selection writes retain their captured profile and roll back only this preference. */
export function createHeartRateSourceWriter(options: {
  current: () => AppState; generation: () => number; publish: (state: AppState) => void;
  persist: (state: AppState) => Promise<void>; reduce: (state: AppState, action: HeartRateSourceAction) => AppState;
}) {
  let tail: Promise<void> = Promise.resolve();
  return (profileId: string, selection: HeartRateSourceSelection): Promise<void> => {
    const generation = options.generation();
    const snapshot = { ...selection, ...(selection.provider === 'apple-health' && selection.source && { source: { ...selection.source } }) };
    const cancelled = () => generation !== options.generation();
    const operation = tail.then(async () => {
      if (cancelled()) throw new Error('La selección se canceló al restablecer la demostración.');
      const current = options.current(), previous = getProfileHeartRateSource(current, profileId);
      const next = options.reduce(current, { type: 'SET_HEART_RATE_SOURCE', profileId, selection: snapshot });
      if (next === current) return;
      const expected = getProfileHeartRateSource(next, profileId);
      options.publish(next);
      try {
        await options.persist(next);
        if (cancelled()) throw new Error('La selección se canceló al restablecer la demostración.');
      } catch (cause) {
        if (!cancelled() && getProfileHeartRateSource(options.current(), profileId) === expected) {
          const rollback = setProfileHeartRateSource(options.current(), profileId, previous);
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
