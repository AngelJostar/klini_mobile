import { Stack } from 'expo-router';

/** Doctor screens draw their own header in the hospital flow style; the shared password form does not. */
export default function DoctorLayout() {
  return <Stack screenOptions={{ headerShown: false }}>
    <Stack.Screen name="doctor/change-password" options={{ headerShown: true, title: 'Cambiar contraseña', headerBackTitle: 'Atrás' }} />
  </Stack>;
}
