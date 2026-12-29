import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { createNotificationDemo, updateInbox, type Inbox, type NotificationDemo } from '../domain/notificationDemo';
import { subscribeInboxNotifications } from '../services/inboxNotifications';
import { useAppStore } from './store';

type InboxContext = Inbox & {
  receive: (notice: NotificationDemo) => void;
  markSeen: () => void;
};

const Context = createContext<InboxContext | null>(null);

export function useNotificationInbox() {
  const inbox = useContext(Context);
  if (!inbox) throw new Error('Falta NotificationInboxProvider');
  return inbox;
}

/** Session-only state, shared by the home header and the notification sheet. */
export default function NotificationInboxProvider({ children }: React.PropsWithChildren) {
  const { state, ready, sessionEpoch } = useAppStore();
  const profileId = state.profile.id;
  const [initial] = useState<Inbox>(() => ({ notices: createNotificationDemo(), hasNew: true }));
  const [profiles, setProfiles] = useState(() => new Map<string, Inbox>());
  const key = `${sessionEpoch}:${profileId}`;
  const inbox = profiles.get(key) ?? initial;
  const update = useCallback((notice: NotificationDemo | 'seen') => {
    setProfiles(previous => {
      const current = previous.get(key) ?? initial;
      const next = updateInbox(current, notice);
      return next === current ? previous : new Map(previous).set(key, next);
    });
  }, [initial, key]);
  const markSeen = useCallback(() => update('seen'), [update]);

  useEffect(() => {
    if (ready) return subscribeInboxNotifications(profileId, update);
  }, [ready, profileId, update]);

  return <Context.Provider value={{ ...inbox, receive: update, markSeen }}>{children}</Context.Provider>;
}
