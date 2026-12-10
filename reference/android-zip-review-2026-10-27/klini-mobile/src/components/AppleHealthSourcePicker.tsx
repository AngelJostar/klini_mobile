import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { HealthCategory, HealthSourceSelection } from '../domain/appleHealth';
import { listAppleHealthSources, requestAppleHealthAccess } from '../services/appleHealth';
import { colors, Icon } from './ui';

/** Inner step of the existing popup; it never mounts another native modal. */
export default function AppleHealthSourcePicker({ categoryId, label, selected, requested, onSelect, onBack, loadSources = listAppleHealthSources }: {
  categoryId: HealthCategory; label: string; selected?: HealthSourceSelection; requested: boolean;
  onSelect: (source?: HealthSourceSelection) => void; onBack: () => void;
  loadSources?: (id: HealthCategory) => Promise<HealthSourceSelection[]>;
}) {
  const [sources, setSources] = useState<HealthSourceSelection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void (async () => {
      if (!requested) await requestAppleHealthAccess([categoryId]);
      const values = await loadSources(categoryId);
      if (active) setSources(values);
    })().catch(() => { if (active) setError('No se pudieron consultar las fuentes. Revisa los permisos en Salud y usa una compilación de Klini con HealthKit; Expo Go no permite leerlas.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [categoryId, requested, loadSources, attempt]);
  return <View testID="apple-health-source-picker" style={s.content}>
    <Pressable testID="apple-health-source-back" accessibilityRole="button" onPress={onBack} style={s.row}><Icon name="chevronLeft" size={19} color={colors.tealDark} /><Text style={s.link}>Volver a parámetros</Text></Pressable>
    <Text accessibilityRole="header" style={s.title}>Fuente de {label.toLocaleLowerCase('es')}</Text>
    <Text style={s.text}>Elige la fuente que proporcionará este parámetro y su historial. Salud puede identificar una app o un dispositivo; no todos los equipos se distinguen por separado.</Text>
    <SourceChoice label="Automático · Apple Salud" selected={!selected} onPress={() => onSelect()} testID="apple-health-source-automatic" />
    {loading && <Text accessibilityLiveRegion="polite" style={s.text}>Consultando fuentes…</Text>}
    {!loading && !error && !sources.length && <Text testID="apple-health-source-empty" style={s.text}>No hay fuentes accesibles para este parámetro. Comprueba sus datos y permisos en Salud. Esto no confirma si se denegó la lectura.</Text>}
    {!loading && !error && !!selected && !sources.some(source => source.bundleIdentifier === selected.bundleIdentifier) && <Text style={s.text}>La fuente guardada «{selected.name}» no está disponible. Se conservará hasta que elijas otra; no se reemplazará automáticamente.</Text>}
    {sources.map(source => <SourceChoice key={source.bundleIdentifier} label={source.name} detail={source.bundleIdentifier} selected={selected?.bundleIdentifier === source.bundleIdentifier} onPress={() => onSelect(source)} testID={`apple-health-source-${source.bundleIdentifier}`} />)}
    {!!error && <><Text accessibilityRole="alert" style={s.text}>{error}</Text><Pressable testID="apple-health-source-retry" accessibilityRole="button" style={s.row} onPress={() => { setLoading(true); setError(''); setSources([]); setAttempt(value => value + 1); }}><Text style={s.link}>Reintentar</Text></Pressable></>}
    <Text style={s.text}>Los cambios se aplican al guardar la selección. No conecta equipos por Bluetooth ni crea una conexión con el fabricante.</Text>
  </View>;
}

function SourceChoice({ label, detail, selected, onPress, testID }: { label: string; detail?: string; selected: boolean; onPress: () => void; testID: string }) {
  return <Pressable testID={testID} accessibilityRole="radio" accessibilityLabel={detail ? `${label}, ${detail}` : label} aria-checked={selected} accessibilityState={{ checked: selected }} onPress={onPress} style={[s.row, selected && s.selected]}>
    <Icon name={selected ? 'check' : 'watch-outline'} size={20} color={colors.tealDark} /><View style={s.main}><Text style={s.name}>{label}</Text>{!!detail && <Text style={s.detail}>{detail}</Text>}</View>
  </Pressable>;
}
const s = StyleSheet.create({
  content: { gap: 12 }, row: { minHeight: 48, paddingVertical: 10, paddingHorizontal: 8, flexDirection: 'row', gap: 8, alignItems: 'center', borderRadius: 10 },
  selected: { backgroundColor: '#E6F8F5' }, main: { flex: 1, minWidth: 0 }, name: { color: colors.navy, fontSize: 14, lineHeight: 20 },
  detail: { color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: 3 }, title: { color: colors.navy, fontSize: 15, fontWeight: '700' },
  text: { color: colors.muted, fontSize: 12, lineHeight: 18 }, link: { color: colors.tealDark, fontSize: 13 },
});
