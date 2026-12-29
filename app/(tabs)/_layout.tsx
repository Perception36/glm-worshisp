import { useEffect } from 'react';
import type { ComponentProps } from 'react';
import { AppState, type ColorValue } from 'react-native';
import { Redirect, Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/constants/theme';
import OfflineBanner from '../../src/components/OfflineBanner';
import { selectIsAuthenticated, useSessionStore } from '../../src/stores/sessionStore';
import { useNotificationStore } from '../../src/stores/notificationStore';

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
  const unread = useNotificationStore((s) => s.unread);
  const refreshUnread = useNotificationStore((s) => s.refresh);

  // Compteur de notifications : au demarrage, toutes les 30 s, et au retour dans l'application
  useEffect(() => {
    if (!isAuthenticated) return;
    void refreshUnread();
    const timer = setInterval(() => void refreshUnread(), 30000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshUnread();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [isAuthenticated, refreshUnread]);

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
        options={{
          title: 'Accueil',
          tabBarIcon: tabIcon('home', 'home-outline'),
          tabBarBadge: unread > 0 ? (unread > 99 ? '99+' : unread) : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.danger, color: '#FFFFFF', fontSize: 10 },
        }}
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