import { useCallback, useState } from 'react';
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
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../src/constants/theme';
import { formatLongDate, toIsoDate } from '../src/lib/compilations';
import { deleteLog, fetchLogs, logProgress, type ProgressLog } from '../src/lib/plans';

/** Enregistrer ce que j'ai fait sur un objectif (ou, pour un leader, relire les enregistrements d'un membre). */
export default function ProgressLogScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{
    id?: string;
    title?: string;
    description?: string;
    y?: string;
    m?: string;
    member?: string;
    memberName?: string;
  }>();
  const objectiveId = typeof params.id === 'string' ? params.id : '';
  const memberId = typeof params.member === 'string' && params.member ? params.member : null;
  const readOnly = memberId !== null; // un leader qui consulte un membre

  const now = new Date();
  const year = Number(params.y) || now.getFullYear();
  const month0 = params.m !== undefined && params.m !== '' && !Number.isNaN(Number(params.m)) ? Number(params.m) : now.getMonth();
  const monthStart = new Date(year, month0, 1);
  const isCurrent = year === now.getFullYear() && month0 === now.getMonth();
  const isFuture = monthStart.getTime() > new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  // mois en cours : aujourd'hui ; mois passe : dernier jour du mois
  const logDate = isCurrent ? toIsoDate(now) : toIsoDate(new Date(year, month0 + 1, 0));

  const [logs, setLogs] = useState<ProgressLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!objectiveId) return;
    try {
      setLogs(await fetchLogs(objectiveId, memberId));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement impossible.');
    } finally {
      setLoading(false);
    }
  }, [objectiveId, memberId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const total = logs.reduce((s, l) => s + l.quantity, 0);

  const send = async () => {
    setBusy(true);
    try {
      await logProgress(objectiveId, quantity, note, logDate);
      setQuantity(1);
      setNote('');
      await load();
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Enregistrement impossible.');
    } finally {
      setBusy(false);
    }
  };

  const remove = (log: ProgressLog) =>
    Alert.alert('Supprimer', 'Supprimer cet enregistrement ?', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: () => {
          void deleteLog(log.log_id)
            .then(load)
            .catch((e) => Alert.alert('Erreur', e instanceof Error ? e.message : 'Suppression impossible.'));
        },
      },
    ]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 }}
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
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontSize: 20, fontWeight: '800' }} numberOfLines={2}>
                {params.title ?? 'Objectif'}
              </Text>
              {readOnly && params.memberName ? (
                <Text style={{ color: c.textSecondary, fontSize: 13 }}>{params.memberName}</Text>
              ) : null}
            </View>
          </View>

          {params.description ? (
            <Text style={{ color: c.text, fontSize: 14 }}>{params.description}</Text>
          ) : null}

          <View
            style={{
              backgroundColor: c.card,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: c.border,
              padding: spacing.md,
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
            }}
          >
            <Text style={{ color: c.primary, fontSize: 34, fontWeight: '900' }}>
              {String(total).replace('.', ',')}
            </Text>
            <Text style={{ color: c.textSecondary, fontSize: 14, flex: 1 }}>
              enregistré{total > 1 ? 's' : ''} ce mois-ci
            </Text>
          </View>

          {readOnly ? null : isFuture ? (
            <Text style={{ color: c.textSecondary, fontSize: 14 }}>
              Ce mois n'a pas encore commencé : tu pourras enregistrer à partir du 1er.
            </Text>
          ) : (
            <View
              style={{
                backgroundColor: c.card,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: c.border,
                padding: spacing.md,
                gap: spacing.md,
              }}
            >
              <Text style={{ color: c.text, fontSize: 16, fontWeight: '800' }}>J'ai fait…</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.lg }}>
                <Pressable
                  onPress={() => setQuantity((q) => Math.max(1, q - 1))}
                  hitSlop={10}
                  accessibilityLabel="Moins"
                  style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.cardElevated, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Ionicons name="remove" size={22} color={c.text} />
                </Pressable>
                <Text style={{ color: c.text, fontSize: 32, fontWeight: '900', minWidth: 48, textAlign: 'center' }}>
                  {quantity}
                </Text>
                <Pressable
                  onPress={() => setQuantity((q) => Math.min(20, q + 1))}
                  hitSlop={10}
                  accessibilityLabel="Plus"
                  style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.cardElevated, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Ionicons name="add" size={22} color={c.text} />
                </Pressable>
              </View>
              <Text style={{ color: c.textSecondary, fontSize: 12, textAlign: 'center' }}>
                Date : {formatLongDate(logDate)}
              </Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="Précision (facultatif) : nom du chant, détail…"
                placeholderTextColor={c.textSecondary}
                maxLength={200}
                style={{
                  color: c.text,
                  fontSize: 15,
                  backgroundColor: c.background,
                  borderRadius: radius.md,
                  borderWidth: 1.5,
                  borderColor: c.border,
                  padding: spacing.md,
                }}
              />
              <Pressable
                onPress={() => void send()}
                disabled={busy}
                accessibilityRole="button"
                style={{
                  height: 52,
                  borderRadius: radius.pill,
                  backgroundColor: c.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: busy ? 0.6 : 1,
                }}
              >
                {busy ? (
                  <ActivityIndicator color={c.onPrimary} />
                ) : (
                  <Text style={{ color: c.onPrimary, fontSize: 16, fontWeight: '800' }}>
                    Enregistrer {quantity} fois
                  </Text>
                )}
              </Pressable>
              <Text style={{ color: c.textSecondary, fontSize: 12, textAlign: 'center' }}>
                C'est pris en compte tout de suite. Un leader peut corriger en cas d'erreur.
              </Text>
            </View>
          )}

          <Text style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>Historique</Text>
          {loading ? (
            <ActivityIndicator color={c.primary} />
          ) : error ? (
            <Text style={{ color: c.danger, fontSize: 14 }}>{error}</Text>
          ) : logs.length === 0 ? (
            <Text style={{ color: c.textSecondary, fontSize: 14 }}>Rien d'enregistré pour le moment.</Text>
          ) : (
            logs.map((l) => (
              <View
                key={l.log_id}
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
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>
                    +{String(l.quantity).replace('.', ',')} · {formatLongDate(l.log_date)}
                  </Text>
                  {l.note ? <Text style={{ color: c.textSecondary, fontSize: 13 }}>{l.note}</Text> : null}
                </View>
                <Pressable onPress={() => remove(l)} hitSlop={10} accessibilityLabel="Supprimer">
                  <Ionicons name="trash-outline" size={20} color={c.danger} />
                </Pressable>
              </View>
            ))
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}