import { Stack } from 'expo-router';

/** Patient screens draw their own header, like the doctor ones; the shared password form does not. */
export default function PatientLayout() {
  return <Stack screenOptions={{ headerShown: false }}>
    <Stack.Screen name="patient/change-password" options={{ headerShown: true, title: 'Cambiar contraseña', headerBackTitle: 'Atrás' }} />
  </Stack>;
}
