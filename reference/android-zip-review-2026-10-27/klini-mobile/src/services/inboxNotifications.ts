import { AppState, Platform } from 'react-native';
import type { Notification } from 'expo-notifications';
import { receivedNotice, type NotificationDemo } from '../domain/notificationDemo';
import { MEDICATION_NOTIFICATION_PREFIX } from './medicationNotificationPlan';

/** Observe existing deliveries without registering for push or changing presentation permissions. */
export function subscribeInboxNotifications(profileId: string, receive: (notice: NotificationDemo) => void) {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return;
  const started = Date.now();
  const subscriptions: { remove: () => void }[] = [];
  let active = true;
  const deliver = ({ request, date }: Notification) => {
    // The reminder provider validates, scopes and deduplicates its own occurrences.
    if (!active || request.identifier.startsWith(MEDICATION_NOTIFICATION_PREFIX)) return;
    const recipient = request.content.data?.profileId;
    if (recipient != null && recipient !== profileId) return;
    if (!Number.isFinite(date) || date < started || date > Date.now()) return;
    receive(receivedNotice(`device-${request.identifier}-${date}`, new Date(date)));
  };
  const cleanup = () => {
    active = false;
    subscriptions.splice(0).forEach(subscription => subscription.remove());
  };
  void import('expo-notifications').then(notifications => {
    if (!active) return;
    subscriptions.push(notifications.addNotificationReceivedListener(deliver));
    subscriptions.push(notifications.addNotificationResponseReceivedListener(response => deliver(response.notification)));
    subscriptions.push(AppState.addEventListener('change', status => {
      if (status !== 'active') return;
      void notifications.getPresentedNotificationsAsync()
        .then(items => items.sort((a, b) => a.date - b.date).forEach(deliver))
        .catch(() => { /* Some runtimes only support foreground events. */ });
    }));
  }).catch(cleanup);
  return cleanup;
}
