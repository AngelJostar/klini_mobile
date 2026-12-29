import React, { useState } from 'react';
import { Image, type ImageSourcePropType, StyleSheet, Text, View } from 'react-native';
import type { DoctorDemoItem } from '../domain/doctorDemo';
import { colors } from './ui';

const photos: Record<string, ImageSourcePropType> = {
  'demo-patient-elena': require('../../assets/patient-elena.png'),
  'demo-patient-mateo': require('../../assets/patient-mateo.png'),
  'demo-patient-lucia': require('../../assets/patient-lucia.png'),
  'demo-patient-diego': require('../../assets/patient-diego.png'),
  'demo-patient-valeria': require('../../assets/patient-valeria.png'),
  'demo-patient-andres': require('../../assets/patient-andres.png'),
};

/** Generated portraits belong only to the six fictitious design fixtures. */
export function patientPortraitSource(id: string): ImageSourcePropType | undefined {
  return Object.hasOwn(photos, id) ? photos[id] : undefined;
}

export default function PatientPortrait({ patient, size = 46 }: {
  patient: Pick<DoctorDemoItem, 'id' | 'initials'>;
  size?: number;
}) {
  const [failedId, setFailedId] = useState<string>();
  const source = patientPortraitSource(patient.id);
  const dimensions = { width: size, height: size, borderRadius: size / 2 };
  return <View testID={`patient-portrait-${patient.id}`} accessible={false} accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants" style={[s.avatar, dimensions]}>
    {source && failedId !== patient.id ? <Image testID={`patient-portrait-image-${patient.id}`} accessible={false}
      source={source} resizeMode="cover" onError={() => setFailedId(patient.id)} style={dimensions} />
      : <Text maxFontSizeMultiplier={1.5} style={[s.initials, { fontSize: size >= 52 ? 18 : 13 }]}>{patient.initials}</Text>}
  </View>;
}

const s = StyleSheet.create({
  avatar: { flexShrink: 0, overflow: 'hidden', backgroundColor: '#DDF3EF', alignItems: 'center', justifyContent: 'center' },
  initials: { color: colors.tealDark, fontWeight: '600' },
});
