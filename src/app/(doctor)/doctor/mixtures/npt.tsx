import { Redirect, useLocalSearchParams } from 'expo-router';

// Preserve old deep links without allowing the obsolete NPT submission route in the app.
export default function LegacyNptScreen() {
  const { patientId } = useLocalSearchParams<{ patientId?: string }>();
  return <Redirect href={{ pathname: '/doctor/uci', params: { service: 'npt', ...(patientId ? { patientId } : {}) } }} />;
}
