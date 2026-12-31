import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ContentState } from '@/components/ui/content-state';
import { Sheet, uci } from '@/features/doctor/uci-ui';
import { colors, spacing } from '@/theme/tokens';

export function DoctorPage({ title, subtitle, refreshing = false, onRefresh, children }: { title: string; subtitle?: string; refreshing?: boolean; onRefresh?: () => void; children: React.ReactNode }) {
  const back = () => (router.canGoBack() ? router.back() : router.replace('/' as never));
  return <Sheet title={title} subtitle={subtitle} onBack={back} onClose={() => router.dismissTo('/' as never)} refreshing={refreshing} onRefresh={onRefresh}>{children}</Sheet>;
}
export function DoctorListCard({ title, caption, detail, onPress }: { title: string; caption?: string | null; detail?: string | null; onPress?: () => void }) {
  const content = <><View style={styles.body}><Text style={styles.cardTitle}>{title}</Text>{caption ? <Text style={styles.caption}>{caption}</Text> : null}{detail ? <Text style={styles.detail}>{detail}</Text> : null}</View>{onPress ? <Ionicons name="chevron-forward" size={18} color={uci.tealDark} /> : null}</>;
  return onPress ? <Pressable accessibilityRole="button" onPress={onPress} style={styles.row}>{content}</Pressable> : <View style={styles.row}>{content}</View>;
}
export function DoctorQueryState({ pending, error, empty, retry, children }: { pending: boolean; error: boolean; empty: boolean; retry: () => void; children: React.ReactNode }) {
  if (pending) return <ContentState loading title="Cargando información" />;
  if (error) return <ContentState title="No pudimos cargar la información" retry={retry} />;
  if (empty) return <ContentState title="Sin información" message="No hay registros para mostrar." />;
  return children;
}
export const goDoctor = (path: string) => router.push(path as never);
export const formatDoctorDate = (value: string | null) => value ? new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : 'Sin fecha';
export const doctorStyles = StyleSheet.create({ sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '800', marginTop: spacing.sm }, label: { color: colors.textMuted, fontSize: 13, fontWeight: '700' }, value: { color: colors.text, fontSize: 16, lineHeight: 23 }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }, metric: { width: '47%', minHeight: 105, justifyContent: 'space-between' }, metricValue: { color: colors.text, fontSize: 28, fontWeight: '800' } });
const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: uci.line }, body: { flex: 1, gap: 2 }, cardTitle: { color: uci.navy, fontSize: 15, fontWeight: '700' }, caption: { color: uci.tealDark, fontSize: 12.5, fontWeight: '600' }, detail: { color: uci.muted, fontSize: 12.5, lineHeight: 18 } });
