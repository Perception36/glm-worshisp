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
import { selectIsLeader, useSessionStore } from '../src/stores/sessionStore';

const CONFIRM = 'REMETTRE A ZERO';

/** Remise a zero de l'application : cachee, reservee aux leaders, protegee par un code secret. */
export default function ResetAppScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const isLeader = useSessionStore(selectIsLeader);
  const signOut = useSessionStore((s) => s.signOut);
  const [code, setCode] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      const { error } = await supabase.rpc('leader_reset_app', { p_code: code, p_confirm: confirm.trim() });
      if (error) throw new Error(error.message);
      setCode('');
      setConfirm('');
      await signOut();
      Alert.alert('Terminé', "L'application est remise à zéro. Reconnecte-toi avec ton compte leader.", [
        { text: 'OK', onPress: () => router.replace('/login') },
      ]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Remise à zéro impossible.';
      Alert.alert(
        'Erreur',
        msg.toLowerCase().includes('could not find the function')
          ? "Le script SQL 025 n'est pas encore exécuté dans Supabase."
          : msg,
      );
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    if (confirm.trim() !== CONFIRM) return Alert.alert('Confirmation', `Écris exactement : ${CONFIRM}`);
    if (code.length < 1) return Alert.alert('Code', 'Entre ton code secret.');
    Alert.alert(
      'Dernière confirmation',
      'Tous les comptes (sauf le tien) et toutes les données seront supprimés définitivement. Continuer ?',
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Tout supprimer', style: 'destructive', onPress: () => void run() },
      ],
    );
  };

  const input = {
    color: c.text,
    fontSize: 16,
    backgroundColor: c.background,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: c.border,
    padding: spacing.md,
  } as const;

  if (!isLeader) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: c.textSecondary }}>Réservé aux leaders.</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Pressable
              onPress={() => router.back()}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Retour"
              style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name="arrow-back" size={22} color={c.text} />
            </Pressable>
            <Text style={{ color: c.danger, fontSize: 22, fontWeight: '800', flex: 1 }}>Remise à zéro</Text>
          </View>

          <View style={{ backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1.5, borderColor: c.danger, padding: spacing.md, gap: 6 }}>
            <Text style={{ color: c.text, fontSize: 15, fontWeight: '800' }}>Action irréversible</Text>
            <Text style={{ color: c.text, fontSize: 14 }}>
              Sont supprimés : tous les autres comptes, activités, présences, objectifs, groupes, bilans, listes et évaluations, finances et codes d'invitation.
            </Text>
            <Text style={{ color: c.textSecondary, fontSize: 14 }}>
              Sont conservés : ton compte leader, les chants, les catégories et les rythmes.
            </Text>
          </View>

          <TextInput value={code} onChangeText={setCode} placeholder="Code secret" placeholderTextColor={c.textSecondary} secureTextEntry autoCapitalize="none" autoCorrect={false} style={input} />
          <TextInput value={confirm} onChangeText={setConfirm} placeholder={`Écris : ${CONFIRM}`} placeholderTextColor={c.textSecondary} autoCapitalize="characters" autoCorrect={false} style={input} />

          <Pressable
            onPress={submit}
            disabled={busy}
            accessibilityRole="button"
            style={{ height: 52, borderRadius: radius.pill, backgroundColor: c.danger, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.6 : 1 }}
          >
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontSize: 16, fontWeight: '800' }}>Remettre à zéro</Text>}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}