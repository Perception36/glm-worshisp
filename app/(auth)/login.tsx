import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSessionStore } from '../../src/stores/sessionStore';
import { radius, spacing, useTheme } from '../../src/constants/theme';

export default function LoginScreen() {
  const theme = useTheme();
  const c = theme.colors;
  const router = useRouter();

  const signIn = useSessionStore((s) => s.signIn);
  const isSigningIn = useSessionStore((s) => s.isSigningIn);
  const error = useSessionStore((s) => s.error);
  const clearError = useSessionStore((s) => s.clearError);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [identifierFocused, setIdentifierFocused] = useState(false);

  const canSubmit = identifier.trim().length > 0 && password.length > 0 && !isSigningIn;

  const submit = async () => {
    if (!canSubmit) return;
    // En cas de succes, la redirection est automatique (Stack.Protected)
    await signIn(identifier, password);
  };

  const inputBox = (focused: boolean) => ({
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    backgroundColor: c.card,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: focused ? c.primary : c.border,
    paddingHorizontal: spacing.md,
    height: 56,
    gap: spacing.sm,
  });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            padding: spacing.lg,
          }}
          keyboardShouldPersistTaps="handled"
        >
          {/* En-tete : marque */}
          <View style={{ alignItems: 'center', marginBottom: spacing.xl }}>
            <Image
              source={require('../../assets/images/glm-worship-logo-512.png')}
              style={{ width: 150, height: 150 }}
              resizeMode="contain"
              accessibilityLabel="Logo GLM Worship"
            />

            <Text
              style={{
                color: c.text,
                fontSize: 30,
                fontWeight: '800',
                marginTop: spacing.md,
              }}
            >
              GLM Worship
            </Text>
            <Text
              style={{
                color: c.textSecondary,
                fontSize: 14,
                marginTop: 4,
                textAlign: 'center',
              }}
            >
              Ministère de Louange et d'Adoration
            </Text>
          </View>

          {/* Formulaire */}
          <View style={{ gap: spacing.md }}>
            <View style={inputBox(identifierFocused)}>
              <Ionicons name="person-outline" size={20} color={c.textSecondary} />
              <TextInput
                value={identifier}
                onChangeText={(t) => {
                  setIdentifier(t);
                  if (error) clearError();
                }}
                onFocus={() => setIdentifierFocused(true)}
                onBlur={() => setIdentifierFocused(false)}
                placeholder="Identifiant ou e-mail"
                placeholderTextColor={c.textSecondary}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username"
                keyboardType="email-address"
                returnKeyType="next"
                style={{ flex: 1, color: c.text, fontSize: 16 }}
              />
            </View>

            <View style={inputBox(passwordFocused)}>
              <Ionicons name="lock-closed-outline" size={20} color={c.textSecondary} />
              <TextInput
                value={password}
                onChangeText={(t) => {
                  setPassword(t);
                  if (error) clearError();
                }}
                onFocus={() => setPasswordFocused(true)}
                onBlur={() => setPasswordFocused(false)}
                placeholder="Mot de passe"
                placeholderTextColor={c.textSecondary}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="password"
                returnKeyType="go"
                onSubmitEditing={submit}
                style={{ flex: 1, color: c.text, fontSize: 16 }}
              />
              <Pressable
                onPress={() => setShowPassword((v) => !v)}
                hitSlop={12}
                accessibilityLabel={
                  showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
                }
              >
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={c.textSecondary}
                />
              </Pressable>
            </View>

            <Pressable
              onPress={() => router.push('/forgot')}
              hitSlop={12}
              style={{ alignSelf: 'flex-end' }}
            >
              <Text style={{ color: c.primary, fontSize: 14, fontWeight: '600' }}>
                Mot de passe oublié ?
              </Text>
            </Pressable>

            {error ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.sm,
                  backgroundColor: c.cardElevated,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  borderLeftWidth: 3,
                  borderLeftColor: c.danger,
                }}
              >
                <Ionicons name="alert-circle" size={20} color={c.danger} />
                <Text style={{ color: c.text, flex: 1, fontSize: 14 }}>{error}</Text>
              </View>
            ) : null}

            {/* Bouton en degrade de flamme */}
            <Pressable
              onPress={submit}
              disabled={!canSubmit}
              accessibilityRole="button"
              style={({ pressed }) => ({
                opacity: !canSubmit ? 0.5 : pressed ? 0.85 : 1,
                marginTop: spacing.sm,
              })}
            >
              <LinearGradient
                colors={c.flame}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{
                  height: 56,
                  borderRadius: radius.pill,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {isSigningIn ? (
                  <ActivityIndicator color={c.onPrimary} />
                ) : (
                  <Text style={{ color: c.onPrimary, fontSize: 17, fontWeight: '700' }}>
                    Se connecter
                  </Text>
                )}
              </LinearGradient>
            </Pressable>
          </View>

          <Pressable
            onPress={() => router.push('/register')}
            hitSlop={12}
            style={{ marginTop: spacing.xl, alignItems: 'center' }}
          >
            <Text style={{ color: c.textSecondary, fontSize: 14 }}>
              Pas encore de compte ?{' '}
              <Text style={{ color: c.primary, fontWeight: '700' }}>Créer un compte</Text>
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
