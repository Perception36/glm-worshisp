import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';
import { Redirect, Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/constants/theme';
import OfflineBanner from '../../src/components/OfflineBanner';
import { selectIsAuthenticated, useSessionStore } from '../../src/stores/sessionStore';

type IconName = ComponentProps<typeof Ionicons>['name'];

function tabIcon(filled: IconName, outline: IconName) {
  return ({
    color,
    size,
    focused,
  }: {
    color: ColorValue;
    size: number;
    focused: boolean;
  }) => (
    <Ionicons
      name={focused ? filled : outline}
      size={size}
      color={color as string}
    />
  );
}

export default function TabsLayout() {
  const { colors } = useTheme();
  const isAuthenticated = useSessionStore(selectIsAuthenticated);

  // Pas connecte : retour a l'ecran de connexion
  if (!isAuthenticated) {
    return <Redirect href="/login" />;
  }

  return (
    <>
    <OfflineBanner />
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Accueil', tabBarIcon: tabIcon('home', 'home-outline') }}
      />
      <Tabs.Screen
        name="library"
        options={{
          title: 'Bibliothèque',
          tabBarIcon: tabIcon('musical-notes', 'musical-notes-outline'),
        }}
      />
      <Tabs.Screen
        name="compilations"
        options={{ title: 'Compilations', tabBarIcon: tabIcon('list', 'list-outline') }}
      />
      <Tabs.Screen
        name="activities"
        options={{ title: 'Activités', tabBarIcon: tabIcon('calendar', 'calendar-outline') }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: 'Mon espace', tabBarIcon: tabIcon('person', 'person-outline') }}
      />
    </Tabs>
    </>
  );
}