import { useEffect, useState } from 'react';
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../src/constants/theme';
import { fetchMembers, type Member } from '../src/lib/members';
import { fetchLogsSummary, fetchProgress, setProgress, type LogSummary } from '../src/lib/plans';
import { selectIsLeader, useSessionStore } from '../src/stores/sessionStore';

/** Ligne membre (definie hors de l'ecran pour garder le focus du champ). */
function MemberRow({
  name,
  value,
  onChange,
  logged,
  onOpenLogs,
}: {
  name: string;
  value: string;
  onChange: (v: string) => void;
  logged: LogSummary | undefined;
  onOpenLogs: () => void;
}) {
  const { colors: c } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        backgroundColor: c.card,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: c.border,
        padding: spacing.md,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }} numberOfLines={1}>
          {name}
        </Text>
        <Pressable onPress={onOpenLogs} hitSlop={8} accessibilityRole="button">
          <Text style={{ color: c.accentSoft, fontSize: 12, fontWeight: '700' }}>
            {logged ? `Enregistré par lui : ${String(logged.total).replace('.', ',')} (voir)` : 'Rien enregistré (voir)'}
          </Text>
        </Pressable>
      </View>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        placeholder="–"
        placeholderTextColor={c.textSecondary}
        accessibilityLabel={`Valeur pour ${name}`}
        style={{
          width: 84,
          height: 44,
          textAlign: 'center',
          color: c.text,
          fontSize: 17,
          fontWeight: '800',
          backgroundColor: c.background,
          borderRadius: radius.md,
          borderWidth: 1.5,
          borderColor: c.border,
        }}
      />
    </View>
  );
}

export default function PlanProgressScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const isLeader = useSessionStore(selectIsLeader);
  const { id, title, target, y, m: monthParam } = useLocalSearchParams<{ id?: string; title?: string; target?: string; y?: string; m?: string }>();
  const objectiveId = typeof id === 'string' ? id : '';

  const [members, setMembers] = useState<Member[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [logged, setLogged] = useState<Record<string, LogSummary>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!objectiveId || !isLeader) return;
    void (async () => {
      try {
        const [mem, p, l] = await Promise.all([fetchMembers(), fetchProgress(objectiveId), fetchLogsSummary(objectiveId)]);
        setMembers(mem.filter((x) => x.status === 'active'));
        setLogged(l);
        const v: Record<string, string> = {};
        Object.entries(p).forEach(([k, n]) => (v[k] = String(n)));
        setValues(v);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Chargement impossible.');
      } finally {
        setLoading(false);
      }
    })();
  }, [objectiveId, isLeader]);

  const save = async () => {
    const marks: { member_id: string; value: number | null }[] = [];
    for (const m of members) {
      const raw = (values[m.id] ?? '').trim().replace(',', '.');
      if (raw === '') {
        marks.push({ member_id: m.id, value: null });
        continue;
      }
      const n = Number(raw);
      if (Number.isNaN(n) || n < 0) {
        Alert.alert('Valeur invalide', `Vérifie la valeur de ${m.full_name}.`);
        return;
      }
      marks.push({ member_id: m.id, value: n });
    }
    setSaving(true);
    try {
      await setProgress(objectiveId, marks);
      Alert.alert('Enregistré', 'Les valeurs ont été enregistrées.', [{ text: 'OK', onPress: () => router.back() }]);
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  };

  if (!isLeader) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: c.text, fontSize: 16 }}>Réservé aux leaders.</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md }}>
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
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontSize: 18, fontWeight: '800' }} numberOfLines={2}>
              {title ?? 'Objectif'}
            </Text>
            <Text style={{ color: c.textSecondary, fontSize: 13 }}>
              Cible : {target ?? '–'} · ta valeur s'ajoute à ce que le ministre a enregistré
            </Text>
          </View>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={c.primary} style={{ marginTop: spacing.xl }} />
        ) : error ? (
          <Text style={{ color: c.danger, textAlign: 'center', padding: spacing.lg }}>{error}</Text>
        ) : (
          <>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: spacing.md, paddingTop: 0, gap: spacing.sm + 2, paddingBottom: 120 }}
            >
              {members.map((m) => (
                <MemberRow
                  key={m.id}
                  name={m.full_name}
                  value={values[m.id] ?? ''}
                  onChange={(v) => setValues((prev) => ({ ...prev, [m.id]: v }))}
                  logged={logged[m.id]}
                  onOpenLogs={() =>
                    router.push({
                      pathname: '/claim',
                      params: {
                        id: objectiveId,
                        title: title ?? '',
                        y: y ?? '',
                        m: monthParam ?? '',
                        member: m.id,
                        memberName: m.full_name,
                      },
                    })
                  }
                />
              ))}
            </ScrollView>
            <View
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                padding: spacing.md,
                borderTopWidth: 1,
                borderTopColor: c.border,
                backgroundColor: c.card,
              }}
            >
              <Pressable
                onPress={() => void save()}
                disabled={saving}
                accessibilityRole="button"
                style={{
                  height: 52,
                  borderRadius: radius.pill,
                  backgroundColor: c.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: saving ? 0.6 : 1,
                }}
              >
                {saving ? (
                  <ActivityIndicator color={c.onPrimary} />
                ) : (
                  <Text style={{ color: c.onPrimary, fontSize: 16, fontWeight: '800' }}>Enregistrer</Text>
                )}
              </Pressable>
            </View>
          </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}