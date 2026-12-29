import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useSessionStore } from '../src/stores/sessionStore';
import { useTheme } from '../src/constants/theme';
import '../src/lib/webAlert';
import { PwaSetup } from '../src/components/PwaSetup';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const theme = useTheme();
  const initialize = useSessionStore((s) => s.initialize);
  const isInitializing = useSessionStore((s) => s.isInitializing);

  // On cache l'ecran de demarrage des le premier affichage :
  // l'ecran de chargement ci-dessous prend le relais.
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  if (isInitializing) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.colors.background,
        }}
      >
        <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  // Les deux groupes d'ecrans existent toujours. C'est chaque groupe
  // (_layout de (auth) et de (tabs)) qui redirige selon l'etat de connexion.
  return (
    <>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.background },
        }}
      >
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
      </Stack>
      <PwaSetup />
    </>
  );
}