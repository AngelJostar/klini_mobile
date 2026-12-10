import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import MedicationReminderView from '../components/MedicationReminderView';
import { medicationReminderSessionKey, useMedicationReminder } from '../components/MedicationReminderProvider';
import { useAppStore } from '../state/store';
import { dateLabel, todayISO } from '../domain/dates';

export default function MedicationReminderScreen() {
  const { event } = useMedicationReminder();
  return <ReminderContent key={event ? medicationReminderSessionKey(event) : 'empty'} />;
}

function ReminderContent() {
  const { event, dismiss, setResponding } = useMedicationReminder();
  const { state, acknowledgeMedicationReminder } = useAppStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const working = useRef(false);
  const alive = useRef(true);
  const key = event ? medicationReminderSessionKey(event) : undefined;
  const alert = state.medicationCare?.alerts.find(item => item.id === event?.alertId);
  const medication = state.medications.find(item => item.id === alert?.medicationId);
  const name = medication?.name ?? alert?.medicationName;
  const dose = medication?.dose ?? alert?.concentration;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  // Back, browser history and swipe dismissal leave no taken/skipped record.
  useEffect(() => () => { if (key) dismiss(key); }, [key, dismiss]);
  useEffect(() => {
    if (event && alert && name) return;
    if (router.canGoBack()) router.back(); else router.replace('/');
  }, [event, alert, name]);
  const close = () => { if (!working.current && key) dismiss(key); };
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { if (!working.current && key) dismiss(key); return true; });
    return () => subscription.remove();
  }, [dismiss, key]);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape' && !working.current && key) dismiss(key); };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [dismiss, key]);
  const respond = async (status: 'taken' | 'skipped') => {
    if (!event || !key || working.current) return;
    working.current = true; setResponding(key, true); setBusy(true); setError('');
    try {
      await acknowledgeMedicationReminder(event.alertId, event.date, event.time, status, event.occurrenceKey);
      dismiss(key);
    } catch (cause) {
      if (alive.current) setError(cause instanceof Error ? cause.message : 'No se pudo guardar. Intenta de nuevo.');
    } finally { setResponding(key, false); working.current = false; if (alive.current) setBusy(false); }
  };
  if (!event || !alert || !name) return <View style={s.root} />;
  return <MedicationReminderView time={event.time} dateLabel={event.date !== todayISO() ? dateLabel(event.date) : undefined} name={name} dose={dose || 'Consulta la dosis en tu receta'} demo={alert.id === 'demo-alert-atorvastatin-2000'} busy={busy} error={error} onTake={() => void respond('taken')} onSkip={() => void respond('skipped')} onClose={close} />;
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#00172D' },
});
