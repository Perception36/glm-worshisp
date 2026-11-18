import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../src/constants/theme';
import { supabase } from '../src/lib/supabase';

/** Champ mot de passe (defini hors de l'ecran pour garder le focus). */
function PasswordField({
  label,
  value,
  onChangeText,
  visible,
  onToggle,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  visible: boolean;
  onToggle: () => void;
}) {
  const { colors: c } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '700' }}>{label}</Text>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: c.card,
          borderRadius: radius.md,
          borderWidth: 1.5,
          borderColor: c.border,
          paddingHorizontal: spacing.md,
          height: 52,
        }}
      >
        <TextInput
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          style={{ flex: 1, color: c.text, fontSize: 16 }}
        />
        <Pressable onPress={onToggle} hitSlop={12} accessibilityLabel="Afficher ou masquer">
          <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={22} color={c.textSecondary} />
        </Pressable>
      </View>
    </View>
  );
}

export default function ChangePasswordScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (!current) return setError('Entre ton mot de passe actuel.');
    if (next.length < 6) return setError('Nouveau mot de passe : 6 caractères minimum.');
    if (next === current) return setError("Le nouveau mot de passe doit être différent de l'ancien.");
    if (next !== confirm) return setError('La confirmation ne correspond pas.');

    setBusy(true);
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      const email = userData.user?.email;
      if (userError || !email) throw new Error('Session expirée. Reconnecte-toi.');

      // on verifie l'ancien mot de passe avant de changer
      const check = await supabase.auth.signInWithPassword({ email, password: current });
      if (check.error) {
        setError('Mot de passe actuel incorrect.');
        return;
      }

      const { error: updateError } = await supabase.auth.updateUser({ password: next });
      if (updateError) {
        const m = updateError.message.toLowerCase();
        throw new Error(
          m.includes('same') || m.includes('different')
            ? "Le nouveau mot de passe doit être différent de l'ancien."
            : m.includes('weak') || m.includes('short') || m.includes('characters')
              ? 'Mot de passe trop faible. Choisis-en un plus long.'
              : updateError.message,
        );
      }

      Alert.alert('Mot de passe modifié', 'Utilise-le à ta prochaine connexion.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Modification impossible.';
      setError(/network|fetch|timeout/i.test(msg) ? 'Connexion impossible. Vérifie ton réseau.' : msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Pressable
              onPress={() => router.back()}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Retour"
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: c.card,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="arrow-back" size={22} color={c.text} />
            </Pressable>
            <Text style={{ color: c.text, fontSize: 22, fontWeight: '800' }}>Changer le mot de passe</Text>
          </View>

          <PasswordField
            label="Mot de passe actuel"
            value={current}
            onChangeText={setCurrent}
            visible={visible}
            onToggle={() => setVisible((v) => !v)}
          />
          <PasswordField
            label="Nouveau mot de passe"
            value={next}
            onChangeText={setNext}
            visible={visible}
            onToggle={() => setVisible((v) => !v)}
          />
          <PasswordField
            label="Confirmer le nouveau mot de passe"
            value={confirm}
            onChangeText={setConfirm}
            visible={visible}
            onToggle={() => setVisible((v) => !v)}
          />

          {error ? (
            <Text style={{ color: c.danger, fontSize: 14, fontWeight: '600' }}>{error}</Text>
          ) : null}

          <Pressable
            onPress={() => void submit()}
            disabled={busy}
            accessibilityRole="button"
            style={({ pressed }) => ({
              height: 52,
              borderRadius: radius.pill,
              backgroundColor: c.primary,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: busy || pressed ? 0.8 : 1,
              marginTop: spacing.sm,
            })}
          >
            {busy ? (
              <ActivityIndicator color={c.onPrimary} />
            ) : (
              <Text style={{ color: c.onPrimary, fontSize: 16, fontWeight: '800' }}>Enregistrer</Text>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}