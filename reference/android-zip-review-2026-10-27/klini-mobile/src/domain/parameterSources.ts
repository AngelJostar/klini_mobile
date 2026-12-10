import { isHealthSourceSelections, type HealthCategory, type HealthSourceSelection } from './appleHealth';
import { BODY_PARAMETERS, type BodyParameterKind, type BodyParameterSource } from './bodyParameters';
import { isLinkedHealthDeviceId } from './linkedHealthDevices';
import type { JcVitalReadingKind } from './jcVital';
import type { AppState } from './types';

/** Preferences only. Native samples and connection state stay in memory. */
export type ParameterSourceSelection =
  | { provider: 'apple-health'; source?: HealthSourceSelection }
  | { provider: 'jc-vital-v8'; deviceId: string }
  | { provider: 'transtek'; deviceId: string }
  | { provider: 'saved'; source?: BodyParameterSource };
export type ParameterSourceSelections = Partial<Record<BodyParameterKind, ParameterSourceSelection>>;

const appleCategories: Partial<Record<BodyParameterKind, HealthCategory>> = {
  'heart-rate': 'HKQuantityTypeIdentifierHeartRate',
  'resting-heart-rate': 'HKQuantityTypeIdentifierRestingHeartRate',
  steps: 'HKQuantityTypeIdentifierStepCount',
  sleep: 'HKCategoryTypeIdentifierSleepAnalysis',
  activity: 'HKQuantityTypeIdentifierActiveEnergyBurned',
};
const jcKinds: Partial<Record<BodyParameterKind, JcVitalReadingKind>> = {
  'heart-rate': 'heart-rate', steps: 'steps', sleep: 'sleep', oxygen: 'oxygen', temperature: 'temperature',
};
const savedSources: readonly BodyParameterSource[] = ['Manual', 'Apple Watch', 'Abbott', 'Oxímetro', 'Báscula inteligente'];
export const parameterHealthCategory = (kind: BodyParameterKind): HealthCategory | undefined => Object.hasOwn(appleCategories, kind) ? appleCategories[kind] : undefined;
export const parameterJcKind = (kind: BodyParameterKind): JcVitalReadingKind | undefined => Object.hasOwn(jcKinds, kind) ? jcKinds[kind] : undefined;
export const isParameterKind = (value: unknown): value is BodyParameterKind => typeof value === 'string' && BODY_PARAMETERS.some(item => item.kind === value);

/** Capabilities reflect the readers already implemented, not every manufacturer claim. */
export function isParameterSourceSelection(kind: BodyParameterKind, value: unknown): value is ParameterSourceSelection {
  if (!isParameterKind(kind) || !value || typeof value !== 'object' || Array.isArray(value) || !Object.hasOwn(value, 'provider')) return false;
  const selection = value as Record<string, unknown>, keys = Object.keys(selection);
  if (selection.provider === 'saved') return keys.every(key => key === 'provider' || key === 'source')
    && (selection.source === undefined || savedSources.includes(selection.source as BodyParameterSource));
  if (selection.provider === 'jc-vital-v8') return !!parameterJcKind(kind) && keys.length === 2 && keys.includes('deviceId') && isLinkedHealthDeviceId(selection.deviceId);
  if (selection.provider === 'transtek') return kind === 'weight' && keys.length === 2 && keys.includes('deviceId') && isLinkedHealthDeviceId(selection.deviceId);
  const category = parameterHealthCategory(kind);
  if (selection.provider !== 'apple-health' || !category || keys.some(key => key !== 'provider' && key !== 'source')) return false;
  if (selection.source === undefined) return true;
  const source = selection.source;
  return !!source && typeof source === 'object' && Object.hasOwn(source, 'bundleIdentifier') && Object.hasOwn(source, 'name')
    && isHealthSourceSelections({ [category]: source });
}
export function isParameterSourceSelections(value: unknown): value is ParameterSourceSelections {
  return !!value && typeof value === 'object' && !Array.isArray(value) && Object.entries(value).every(([kind, selection]) =>
    isParameterKind(kind) && isParameterSourceSelection(kind, selection));
}

export function getProfileParameterSources(state: AppState, profileId: string): ParameterSourceSelections | undefined {
  return state.profile.id === profileId ? state.parameterSources : state.family?.profiles[profileId]?.parameterSources;
}
/** Legacy HR choices remain effective until that parameter gets an explicit new choice. */
export function getProfileParameterSource(state: AppState, profileId: string, kind: BodyParameterKind): ParameterSourceSelection | undefined {
  const selected = getProfileParameterSources(state, profileId)?.[kind];
  if (selected !== undefined || kind !== 'heart-rate') return selected;
  return state.profile.id === profileId ? state.heartRateSource : state.family?.profiles[profileId]?.heartRateSource;
}
function setProfileParameterSources(state: AppState, profileId: string, selections: ParameterSourceSelections | undefined): AppState {
  if (selections !== undefined && !isParameterSourceSelections(selections)) throw new Error('Las fuentes de parámetros no tienen un formato válido.');
  const scope = state.family?.profiles[profileId];
  if (state.profile.id !== profileId && !scope) throw new Error('No se encontró el perfil de la fuente.');
  const next = state.profile.id === profileId ? { ...state, parameterSources: selections } : { ...state };
  if (state.family && scope) next.family = { ...state.family, profiles: { ...state.family.profiles, [profileId]: { ...scope, parameterSources: selections } } };
  return next;
}
function setProfileParameterSource(state: AppState, profileId: string, kind: BodyParameterKind, selection: ParameterSourceSelection | undefined): AppState {
  const previous = getProfileParameterSources(state, profileId);
  if (selection === undefined && previous === undefined) return setProfileParameterSources(state, profileId, undefined);
  const selections = { ...previous };
  if (selection === undefined) delete selections[kind]; else selections[kind] = selection;
  return setProfileParameterSources(state, profileId, selections);
}
const sameSelection = (a: ParameterSourceSelection | undefined, b: ParameterSourceSelection) => a?.provider === b.provider && (
  a.provider === 'saved' && b.provider === 'saved' && a.source === b.source
  || a.provider === 'jc-vital-v8' && b.provider === 'jc-vital-v8' && a.deviceId === b.deviceId
  || a.provider === 'transtek' && b.provider === 'transtek' && a.deviceId === b.deviceId
  || a.provider === 'apple-health' && b.provider === 'apple-health' && a.source?.bundleIdentifier === b.source?.bundleIdentifier && a.source?.name === b.source?.name
);
export interface ParameterSourceAction { type: 'SET_PARAMETER_SOURCE'; profileId: string; kind: BodyParameterKind; selection: ParameterSourceSelection }
export function applyParameterSourceAction(state: AppState, action: ParameterSourceAction): AppState {
  if (!isParameterSourceSelection(action.kind, action.selection)) throw new Error('La fuente no es compatible con este parámetro.');
  if (state.profile.id !== action.profileId && !state.family?.profiles[action.profileId]) throw new Error('No se encontró el perfil de la fuente.');
  const previous = getProfileParameterSources(state, action.profileId)?.[action.kind];
  return sameSelection(previous, action.selection) ? state : setProfileParameterSource(state, action.profileId, action.kind, action.selection);
}

/** One FIFO for all parameters, with rollback limited to the captured profile and kind. */
export function createParameterSourceWriter(options: {
  current: () => AppState; generation: () => number; publish: (state: AppState) => void;
  persist: (state: AppState) => Promise<void>; reduce: (state: AppState, action: ParameterSourceAction) => AppState;
}) {
  let tail: Promise<void> = Promise.resolve();
  return (profileId: string, kind: BodyParameterKind, selection: ParameterSourceSelection): Promise<void> => {
    if (!isParameterSourceSelection(kind, selection)) return Promise.reject(new Error('La fuente no es compatible con este parámetro.'));
    const generation = options.generation();
    const snapshot: ParameterSourceSelection = selection.provider === 'apple-health'
      ? { provider: 'apple-health', ...(selection.source && { source: { ...selection.source } }) } : { ...selection };
    const cancelled = () => generation !== options.generation();
    const operation = tail.then(async () => {
      if (cancelled()) throw new Error('La selección se canceló al restablecer la demostración.');
      const current = options.current(), previousMap = getProfileParameterSources(current, profileId), previous = previousMap?.[kind];
      const next = options.reduce(current, { type: 'SET_PARAMETER_SOURCE', profileId, kind, selection: snapshot });
      if (next === current) return;
      const expected = getProfileParameterSources(next, profileId)?.[kind];
      options.publish(next);
      try {
        await options.persist(next);
        if (cancelled()) throw new Error('La selección se canceló al restablecer la demostración.');
      } catch (cause) {
        if (!cancelled() && getProfileParameterSources(options.current(), profileId)?.[kind] === expected) {
          let rollback = setProfileParameterSource(options.current(), profileId, kind, previous);
          if (previousMap === undefined && !Object.keys(getProfileParameterSources(rollback, profileId) ?? {}).length) rollback = setProfileParameterSources(rollback, profileId, undefined);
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
