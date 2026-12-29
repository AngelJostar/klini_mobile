import type { AppState, ClinicalRecord } from './types';

export type ClinicalRecordPinAction = { type: 'SET_RECORD_PIN'; profileId: string; id: string; pinned: boolean };

export const profileClinicalRecords = (state: AppState, profileId: string): ClinicalRecord[] | undefined =>
  state.profile.id === profileId ? state.records : state.family?.profiles[profileId]?.records;

function setProfileRecords(state: AppState, profileId: string, records: ClinicalRecord[]): AppState {
  const scope = state.family?.profiles[profileId];
  if (state.profile.id !== profileId && !scope) throw new Error('No se encontró el perfil del registro.');
  const next = state.profile.id === profileId ? { ...state, records } : { ...state };
  if (scope && state.family) next.family = { ...state.family, profiles: { ...state.family.profiles, [profileId]: { ...scope, records } } };
  return next;
}

/** Pinning is profile-scoped metadata and never changes the record or its attachment. */
export function applyClinicalRecordPinAction(state: AppState, action: ClinicalRecordPinAction): AppState {
  if (typeof action.pinned !== 'boolean') throw new Error('El estado de anclaje no es válido.');
  const records = profileClinicalRecords(state, action.profileId);
  if (!records) throw new Error('No se encontró el perfil del registro.');
  const selected = records.find(record => record.id === action.id);
  if (!selected) throw new Error('No se encontró el registro.');
  if (!!selected.pinned === action.pinned) return state;
  return setProfileRecords(state, action.profileId, records.map(record => record.id === action.id ? { ...record, pinned: action.pinned } : record));
}

/** Revert only this failed flag, retaining subsequent content edits and removals. */
export function rollbackClinicalRecordPin(state: AppState, action: ClinicalRecordPinAction, previous: boolean | undefined): AppState {
  const records = profileClinicalRecords(state, action.profileId);
  const selected = records?.find(record => record.id === action.id);
  if (!records || !selected || selected.pinned !== action.pinned) return state;
  const restored = { ...selected };
  if (previous === undefined) delete restored.pinned;
  else restored.pinned = previous;
  return setProfileRecords(state, action.profileId, records.map(record => record.id === action.id ? restored : record));
}

/** Uses the app's FIFO storage queue and serializes decisions made before an earlier save settles. */
export function createClinicalRecordPinWriter(access: {
  current: () => AppState;
  generation: () => number;
  publish: (state: AppState) => void;
  persist: (state: AppState) => Promise<void>;
  reduce: (state: AppState, action: ClinicalRecordPinAction) => AppState;
}) {
  let tail: Promise<void> = Promise.resolve();
  return (profileId: string, id: string, pinned: boolean): Promise<void> => {
    const requestedGeneration = access.generation();
    const pending = tail.then(async () => {
      if (requestedGeneration !== access.generation()) throw new Error('El anclaje se canceló al restablecer la demostración.');
      const current = access.current();
      const previous = profileClinicalRecords(current, profileId)?.find(record => record.id === id)?.pinned;
      const action: ClinicalRecordPinAction = { type: 'SET_RECORD_PIN', profileId, id, pinned };
      const next = access.reduce(current, action);
      if (next === current) return;
      access.publish(next);
      try {
        await access.persist(next);
        if (requestedGeneration !== access.generation()) throw new Error('El anclaje se canceló al restablecer la demostración.');
      } catch (error) {
        if (requestedGeneration === access.generation()) {
          const latest = access.current();
          const rollback = rollbackClinicalRecordPin(latest, action, previous);
          if (rollback !== latest) {
            access.publish(rollback);
            await access.persist(rollback).catch(() => undefined);
          }
        }
        throw error;
      }
    });
    tail = pending.catch(() => undefined);
    return pending;
  };
}
