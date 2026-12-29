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
import { deleteLog, fetchLogs, fetchMyClaims, logProgress, withdrawClaim, type MyClaim, type ProgressLog } from '../src/lib/plans';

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
  const [claims, setClaims] = useState<MyClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!objectiveId) return;
    try {
      const [l, cl] = await Promise.all([
        fetchLogs(objectiveId, memberId),
        memberId ? Promise.resolve([] as MyClaim[]) : fetchMyClaims(objectiveId),
      ]);
      setLogs(l);
      setClaims(cl);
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

  const approvedClaims = claims.filter((x) => x.status === 'approved').reduce((s, x) => s + x.quantity, 0);
  const pendingClaims = claims.filter((x) => x.status === 'pending').reduce((s, x) => s + x.quantity, 0);
  const total = logs.reduce((s, l) => s + l.quantity, 0) + approvedClaims;

  const send = async () => {
    setBusy(true);
    try {
      await logProgress(objectiveId, quantity, note, logDate);
      setQuantity(1);
      setNote('');
      await load();
      Alert.alert('Envoyé', 'Ta déclaration est envoyée. Elle sera comptée quand un leader l\'aura validée.');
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
              validé{total > 1 ? 's' : ''} ce mois-ci
              {pendingClaims > 0 ? ` · ${String(pendingClaims).replace('.', ',')} en attente` : ''}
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
                    Envoyer {quantity} fois pour validation
                  </Text>
                )}
              </Pressable>
              <Text style={{ color: c.textSecondary, fontSize: 12, textAlign: 'center' }}>
                Ce n'est compté qu'après validation par un leader.
              </Text>
            </View>
          )}

          {claims.length > 0 ? (
            <>
              <Text style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>Mes déclarations</Text>
              {claims.map((cl) => {
                const color = cl.status === 'approved' ? c.success : cl.status === 'rejected' ? c.danger : c.textSecondary;
                const label = cl.status === 'approved' ? 'Validée' : cl.status === 'rejected' ? 'Refusée' : 'En attente';
                return (
                  <View
                    key={cl.claim_id}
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
                      <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>
                        +{String(cl.quantity).replace('.', ',')}
                        {cl.claim_date ? ` · ${formatLongDate(cl.claim_date)}` : ''}
                      </Text>
                      {cl.song_title ? <Text style={{ color: c.textSecondary, fontSize: 13 }}>{cl.song_title}</Text> : null}
                      {cl.note ? <Text style={{ color: c.textSecondary, fontSize: 13 }}>{cl.note}</Text> : null}
                      {cl.status === 'rejected' && cl.review_comment ? (
                        <Text style={{ color: c.danger, fontSize: 13 }}>Motif : {cl.review_comment}</Text>
                      ) : null}
                      <Text style={{ color, fontSize: 12, fontWeight: '800' }}>{label}</Text>
                    </View>
                    {cl.status === 'pending' ? (
                      <Pressable
                        onPress={() =>
                          Alert.alert('Retirer', 'Retirer cette déclaration ?', [
                            { text: 'Non', style: 'cancel' },
                            {
                              text: 'Retirer',
                              style: 'destructive',
                              onPress: () => {
                                void withdrawClaim(cl.claim_id)
                                  .then(load)
                                  .catch((e) => Alert.alert('Erreur', e instanceof Error ? e.message : 'Action impossible.'));
                              },
                            },
                          ])
                        }
                        hitSlop={10}
                        accessibilityLabel="Retirer"
                      >
                        <Ionicons name="trash-outline" size={20} color={c.danger} />
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
            </>
          ) : null}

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