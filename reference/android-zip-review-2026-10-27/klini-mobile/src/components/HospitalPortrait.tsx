import React from 'react';
import { Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import type { DemoHospital } from '../domain/demoHospitals';

const logos: Record<DemoHospital['logoKey'], ImageSourcePropType> = {
  angeles: require('../../assets/hospitals/angeles.png'),
  'medica-sur': require('../../assets/hospitals/medica-sur.png'),
  abc: require('../../assets/hospitals/abc.png'),
  espanol: require('../../assets/hospitals/espanol.png'),
};

/** Resolve only the existing local official-logo assets. */
export function hospitalPortraitSource(logoKey: DemoHospital['logoKey']): ImageSourcePropType | undefined {
  return Object.hasOwn(logos, logoKey) ? logos[logoKey] : undefined;
}

export default function HospitalPortrait({ hospital, size = 42 }: { hospital: DemoHospital; size?: number }) {
  return <View style={[s.frame, { width: size, height: size, borderRadius: size / 2 }]}>
    <Image
      source={hospitalPortraitSource(hospital.logoKey)}
      accessibilityLabel={`Logotipo de ${hospital.name}`}
      resizeMode="contain"
      style={{ width: size * .8, height: size * .8 }}
    />
  </View>;
}

const s = StyleSheet.create({
  frame: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5EFF1', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
