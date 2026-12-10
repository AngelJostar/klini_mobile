import React from 'react';
import { Image, ImageSourcePropType } from 'react-native';
import { Avatar } from './ui';
import type { Doctor } from '../domain/types';
const photos: Record<string, ImageSourcePropType> = {
  'doctor-elena': require('../../assets/doctor-elena.png'),
  'doctor-ana': require('../../assets/doctor-ana.png'),
  'doctor-daniel': require('../../assets/doctor-daniel.png'),
  'doctor-lucia': require('../../assets/doctor-lucia.png'),
  'doctor-mateo': require('../../assets/doctor-mateo.png'),
};
export function doctorPortraitSource(id: string): ImageSourcePropType | undefined {
  return Object.hasOwn(photos, id) ? photos[id] : undefined;
}
export default function DoctorPortrait({ doctor, size = 48 }: { doctor: Doctor; size?: number }) {
  const source = doctorPortraitSource(doctor.id);
  return source ? (
    <Image
      source={source}
      style={{ width: size, height: size, borderRadius: size / 2 }}
    />
  ) : (
    <Avatar doctor={doctor} size={size} />
  );
}
