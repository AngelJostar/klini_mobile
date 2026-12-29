import { StyleSheet, Text, View } from 'react-native';
import { clinicalTypeGroup, clinicalTypeLabel } from '../domain/clinicalRecordTypes';
import type { ClinicalRecord } from '../domain/types';

const typeColors = {
  Consulta: '#81A36D',
  Receta: '#C77A53',
  Medicamento: '#CEA867',
  Estudio: '#7EA7C4',
  'Parámetro corporal': '#54B8AD',
  Vacuna: '#A893BC',
  Procedimiento: '#D17E99',
  Hospitalización: '#A68A76',
  // Other categories can still appear in previously saved records.
  Documento: '#98A5B0',
  'Nota de evolución': '#A0A486',
  Nota: '#AC9E8E',
  Alergia: '#CA9282',
  Antecedente: '#879B94',
} satisfies Record<ReturnType<typeof clinicalTypeGroup>, string>;

export default function ClinicalTypeLabel({ type, selector = false }: {
  type: ClinicalRecord['type'];
  selector?: boolean;
}) {
  const backgroundColor = typeColors[clinicalTypeGroup(type)];
  return <View style={[styles.row, selector && styles.selector]}>
    <View testID="record-type-dot" accessible={false} style={[styles.dot, selector && styles.selectorDot, { backgroundColor }]} />
    <Text style={[styles.label, selector && styles.selectorLabel]}>{clinicalTypeLabel(type)}</Text>
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 3, flexShrink: 1 },
  selector: { gap: 8, marginTop: 0 },
  dot: { width: 9, height: 9, borderRadius: 5, flexShrink: 0 },
  selectorDot: { width: 10, height: 10 },
  label: { flexShrink: 1, color: '#20252A', fontSize: 13, lineHeight: 18 },
  selectorLabel: { fontSize: 15, lineHeight: 22 },
});
