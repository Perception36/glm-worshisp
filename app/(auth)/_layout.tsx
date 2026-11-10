import { Redirect, Stack } from 'expo-router';
import { selectIsAuthenticated, useSessionStore } from '../../src/stores/sessionStore';

export default function AuthLayout() {
  const isAuthenticated = useSessionStore(selectIsAuthenticated);

  if (isAuthenticated) {
    return <Redirect href="/" />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}