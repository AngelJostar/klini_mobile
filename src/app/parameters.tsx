import { Redirect, router } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { PopupTransitionProvider } from '@/features/body-parameters/components/PopupTransition';
import BodyParametersScreen from '@/features/body-parameters/screens/BodyParametersScreen';
import { AppProvider, useAppStore } from '@/features/body-parameters/state/store';
import { useAuth } from '@/providers/auth-provider';

function ParametersContent() {
  const { ready } = useAppStore();
  if (!ready) return <View style={styles.loading}><ActivityIndicator color="#00AAA5" /><Text>Cargando parámetros</Text></View>;
  return <SafeAreaView style={styles.container}>
    <Text style={styles.notice}>Se guardan solo en este teléfono; tu médico no los ve.</Text>
    <PopupTransitionProvider>
      <BodyParametersScreen onClose={() => { if (router.canGoBack()) router.back(); else router.replace('/'); }} />
    </PopupTransitionProvider>
  </SafeAreaView>;
}

export default function ParametersRoute() {
  const { user } = useAuth();
  if (!user) return <Redirect href="/sign-in" />;
  return <SafeAreaProvider><AppProvider key={user.id} owner={{ id: `klini-user-${user.id}`, name: user.name }}><ParametersContent /></AppProvider></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: '#FFFFFF' },
  notice: { paddingTop: 8, paddingHorizontal: 16, paddingBottom: 8, fontSize: 11, color: '#526771', textAlign: 'center' },
});
