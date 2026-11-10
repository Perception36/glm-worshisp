import { useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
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
import type { TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSessionStore } from '../../src/stores/sessionStore';
import { radius, spacing, useTheme } from '../../src/constants/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

function Field({
  icon,
  right,
  ...props
}: TextInputProps & { icon: IconName; right?: ReactNode }) {
  const { colors: c } = useTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: c.card,
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: focused ? c.primary : c.border,
        paddingHorizontal: spacing.md,
        height: 56,
        gap: spacing.sm,
      }}
    >
      <Ionicons name={icon} size={20} color={c.textSecondary} />
      <TextInput
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        placeholderTextColor={c.textSecondary}
        autoCapitalize={props.autoCapitalize ?? 'none'}
        autoCorrect={false}
        style={{ flex: 1, color: c.text, fontSize: 16 }}
      />
      {right}
    </View>
  );
}

export default function RegisterScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();

  const register = useSessionStore((s) => s.register);
  const isBusy = useSessionStore((s) => s.isSigningIn);
  const storeError = useSessionStore((s) => s.error);
  const clearError = useSessionStore((s) => s.clearError);

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const error = localError ?? storeError;

  const touch = () => {
    if (localError) setLocalError(null);
    if (storeError) clearError();
  };

  const validate = (): string | null => {
    if (fullName.trim().length < 3) return 'Entre ton nom complet.';
    if (!/^[a-z0-9._]{3,20}$/.test(username.trim().toLowerCase())) {
      return 'Identifiant : 3 à 20 caractères (lettres, chiffres, point ou tiret bas).';
    }
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) {
      return 'Adresse e-mail invalide.';
    }
    if (password.length < 6) return 'Mot de passe : 6 caractères minimum.';
    if (password !== confirm) return 'Les deux mots de passe sont différents.';
    if (!inviteCode.trim()) return "Entre le code d'invitation donné par un responsable.";
    return null;
  };

  const submit = async () => {
    if (isBusy) return;
    const problem = validate();
    if (problem) {
      setLocalError(problem);
      return;
    }
    setLocalError(null);
    setNotice(null);

    const result = await register({ fullName, username, email, password, inviteCode });
    // Si une session est ouverte, la redirection vers l'accueil est automatique.
    if (result.ok && result.message) setNotice(result.message);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: spacing.lg }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ alignItems: 'center', marginBottom: spacing.lg }}>
            <Image
              source={require('../../assets/images/glm-worship-logo-512.png')}
              style={{ width: 96, height: 96 }}
              resizeMode="contain"
              accessibilityLabel="Logo GLM Worship"
            />
            <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', marginTop: spacing.sm }}>
              Créer un compte
            </Text>
            <Text
              style={{
                color: c.textSecondary,
                fontSize: 14,
                marginTop: 4,
                textAlign: 'center',
              }}
            >
              Ton rôle (ministre ou leader) dépend du code d'invitation.
            </Text>
          </View>

          <View style={{ gap: spacing.md }}>
            <Field
              icon="person-outline"
              placeholder="Nom complet"
              value={fullName}
              onChangeText={(t) => {
                setFullName(t);
                touch();
              }}
              autoCapitalize="words"
              autoComplete="name"
            />
            <Field
              icon="at-outline"
              placeholder="Identifiant (ex. jean.mbarga)"
              value={username}
              onChangeText={(t) => {
                setUsername(t);
                touch();
              }}
              autoComplete="username-new"
            />
            <Field
              icon="mail-outline"
              placeholder="E-mail (facultatif)"
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                touch();
              }}
              keyboardType="email-address"
              autoComplete="email"
            />
            <Field
              icon="lock-closed-outline"
              placeholder="Mot de passe (6 caractères min.)"
              value={password}
              onChangeText={(t) => {
                setPassword(t);
                touch();
              }}
              secureTextEntry={!showPassword}
              autoComplete="new-password"
              right={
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
              }
            />
            <Field
              icon="lock-closed-outline"
              placeholder="Confirmer le mot de passe"
              value={confirm}
              onChangeText={(t) => {
                setConfirm(t);
                touch();
              }}
              secureTextEntry={!showPassword}
              autoComplete="new-password"
            />
            <Field
              icon="key-outline"
              placeholder="Code d'invitation"
              value={inviteCode}
              onChangeText={(t) => {
                setInviteCode(t);
                touch();
              }}
              autoCapitalize="characters"
              returnKeyType="go"
              onSubmitEditing={submit}
            />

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

            {notice ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.sm,
                  backgroundColor: c.cardElevated,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  borderLeftWidth: 3,
                  borderLeftColor: c.success,
                }}
              >
                <Ionicons name="checkmark-circle" size={20} color={c.success} />
                <Text style={{ color: c.text, flex: 1, fontSize: 14 }}>{notice}</Text>
              </View>
            ) : null}

            <Pressable
              onPress={submit}
              disabled={isBusy}
              accessibilityRole="button"
              style={({ pressed }) => ({
                opacity: isBusy ? 0.5 : pressed ? 0.85 : 1,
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
                {isBusy ? (
                  <ActivityIndicator color={c.onPrimary} />
                ) : (
                  <Text style={{ color: c.onPrimary, fontSize: 17, fontWeight: '700' }}>
                    Créer mon compte
                  </Text>
                )}
              </LinearGradient>
            </Pressable>
          </View>

          <Pressable
            onPress={() => router.replace('/login')}
            hitSlop={12}
            style={{ marginTop: spacing.lg, alignItems: 'center' }}
          >
            <Text style={{ color: c.textSecondary, fontSize: 14 }}>
              Déjà un compte ?{' '}
              <Text style={{ color: c.primary, fontWeight: '700' }}>Se connecter</Text>
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
