import React, { createContext, useContext, useState } from 'react';
import { saveNptEntry, type NptEntry } from '../domain/hospitalNpt';
import { useAppStore } from './store';

const Context = createContext<{ entries: readonly NptEntry[]; save: (entry: NptEntry) => void } | null>(null);

// Demo requests never enter the clinical record, device storage, or the network.
export default function HospitalNptSession({ children }: React.PropsWithChildren) {
  const { state, sessionEpoch } = useAppStore();
  const profile = state.profile.id;
  const [session, setSession] = useState(() => ({ epoch: sessionEpoch, profiles: new Map<string, NptEntry[]>() }));
  const entries = session.epoch === sessionEpoch ? session.profiles.get(profile) ?? [] : [];
  function save(entry: NptEntry) {
    setSession(previous => {
      const profiles = new Map(previous.epoch === sessionEpoch ? previous.profiles : undefined);
      profiles.set(profile, saveNptEntry(profiles.get(profile) ?? [], entry));
      return { epoch: sessionEpoch, profiles };
    });
  }
  return <Context.Provider value={{ entries, save }}>{children}</Context.Provider>;
}

export function useHospitalNptSession() {
  const session = useContext(Context);
  if (!session) throw new Error('Falta el contexto de solicitudes hospitalarias.');
  return session;
}
