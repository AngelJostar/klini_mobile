import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { ContentState } from '@/components/ui/content-state';
import { colors, spacing } from '@/theme/tokens';

export { DoctorListCard as PatientListCard, DoctorPage as PatientPage } from '@/features/doctor/doctor-ui';

export function QueryState({ pending, error, empty, retry, children }: { pending: boolean; error: boolean; empty: boolean; retry: () => void; children: React.ReactNode }) {
  if (pending) return <ContentState loading title="Cargando información" />;
  if (error) return <ContentState title="No pudimos cargar la información" message="Revisa tu conexión e intenta nuevamente." retry={retry} />;
  if (empty) return <ContentState title="Sin información" message="Aún no hay registros para mostrar." />;
  return children;
}

export const formatDateTime = (value: string | null) => value ? new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : 'Sin fecha';
export const formatDate = (value: string | null) => value ? new Intl.DateTimeFormat('es-MX', { dateStyle: 'long' }).format(new Date(`${value}T12:00:00`)) : 'Sin fecha';
export const go = (path: string) => router.push(path as never);

export const patientStyles = StyleSheet.create({
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '800', marginTop: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  metric: { width: '47%', minHeight: 105, justifyContent: 'space-between' },
  metricLabel: { color: colors.textMuted, fontWeight: '600' },
  metricValue: { color: colors.text, fontSize: 28, fontWeight: '800' },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
  value: { color: colors.text, fontSize: 16, lineHeight: 23 },
});
