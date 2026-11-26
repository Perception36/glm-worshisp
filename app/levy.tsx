import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../src/constants/theme';
import { formatLongDate } from '../src/lib/compilations';
import {
  cancelDeduction,
  deleteLevy,
  deleteLevyPayment,
  fetchLevyDetail,
  formatFcfa,
  parseAmount,
  setLevyClosed,
  validateLevy,
  type LevyDetail,
  type LevyMemberRow,
} from '../src/lib/finance';

/** Ligne d'un ministre : validation du prelevement et des especes. */
function MemberRow({ levy, row, onChanged }: { levy: LevyDetail; row: LevyMemberRow; onChanged: () => void }) {
  const { colors: c } = useTheme();
  const maxTake = Math.min(levy.max_from_balance, levy.share);
  const [deduction, setDeduction] = useState(String(Math.min(row.requested, maxTake, Math.max(row.balance, 0))));
  const [cash, setCash] = useState('');
  const [busy, setBusy] = useState(false);
  const done = row.remaining === 0;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      setCash('');
      onChanged();
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Action impossible.');
    } finally {
      setBusy(false);
    }
  };

  const validate = () => {
    const d = row.applied ? null : Number(deduction.replace(/\s/g, '')) || 0;
    const cashValue = cash.trim() === '' ? 0 : parseAmount(cash);
    if (cashValue === null) return Alert.alert('Espèces', 'Entre un montant en chiffres.');
    if (!row.applied && d === 0 && cashValue === 0) {
      return Alert.alert('Rien à valider', 'Entre un prélèvement ou un montant reçu en espèces.');
    }
    if (row.applied && cashValue === 0) return Alert.alert('Espèces', 'Entre le montant reçu en espèces.');
    void run(() => validateLevy(levy.id, row.member_id, d, cashValue, ''));
  };

  return (
    <View style={{ backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: done ? c.success : c.border, padding: spacing.md, gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Ionicons name={done ? 'checkmark-circle' : row.covered > 0 ? 'contrast-outline' : 'ellipse-outline'} size={22} color={done ? c.success : c.textSecondary} />
        <Text style={{ color: c.text, fontSize: 15, fontWeight: '800', flex: 1 }}>{row.full_name}</Text>
        <Text style={{ color: done ? c.success : c.danger, fontSize: 13, fontWeight: '800' }}>
          {done ? 'Complet' : `reste ${formatFcfa(row.remaining)}`}
        </Text>
      </View>
      <Text style={{ color: c.textSecondary, fontSize: 12 }}>
        Solde : {formatFcfa(row.balance)} · couvert {formatFcfa(row.covered)} sur {formatFcfa(levy.share)}
        {!row.applied && row.requested > 0 ? ` · souhaite prendre ${formatFcfa(row.requested)} sur son solde` : ''}
      </Text>
      {row.applied ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text style={{ color: c.text, fontSize: 13, flex: 1 }}>Prélevé sur le solde : {formatFcfa(row.taken)}</Text>
          <Pressable
            onPress={() =>
              Alert.alert('Annuler le prélèvement', `Rendre ${formatFcfa(row.taken)} au solde de ${row.full_name} ?`, [
                { text: 'Non', style: 'cancel' },
                { text: 'Annuler le prélèvement', style: 'destructive', onPress: () => void run(() => cancelDeduction(levy.id, row.member_id)) },
              ])
            }
            hitSlop={8}
          >
            <Text style={{ color: c.danger, fontSize: 12, fontWeight: '700' }}>Annuler</Text>
          </Pressable>
        </View>
      ) : (
        <View style={{ gap: 4 }}>
          <Text style={{ color: c.textSecondary, fontSize: 12 }}>Prélèvement sur le solde (max {formatFcfa(Math.min(maxTake, Math.max(row.balance, 0)))})</Text>
          <TextInput
            value={deduction}
            onChangeText={setDeduction}
            keyboardType="number-pad"
            style={{ color: c.text, fontSize: 15, fontWeight: '700', backgroundColor: c.background, borderRadius: radius.md, borderWidth: 1.5, borderColor: c.border, padding: spacing.sm }}
          />
        </View>
      )}
      {row.payments.map((p) => (
        <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text style={{ color: c.text, fontSize: 13, flex: 1 }}>
            Espèces : {formatFcfa(p.amount)} · {formatLongDate(p.paid_on)}
          </Text>
          <Pressable
            onPress={() =>
              Alert.alert('Supprimer', `Supprimer l'encaissement de ${formatFcfa(p.amount)} ?`, [
                { text: 'Annuler', style: 'cancel' },
                { text: 'Supprimer', style: 'destructive', onPress: () => void run(() => deleteLevyPayment(p.id)) },
              ])
            }
            hitSlop={8}
          >
            <Ionicons name="trash-outline" size={18} color={c.danger} />
          </Pressable>
        </View>
      ))}
      {!done ? (
        <View style={{ gap: spacing.sm }}>
          <TextInput
            value={cash}
            onChangeText={setCash}
            keyboardType="number-pad"
            placeholder="Reçu en main propre (FCFA)"
            placeholderTextColor={c.textSecondary}
            style={{ color: c.text, fontSize: 15, backgroundColor: c.background, borderRadius: radius.md, borderWidth: 1.5, borderColor: c.border, padding: spacing.sm }}
          />
          <Pressable
            onPress={validate}
            disabled={busy}
            style={{ height: 44, borderRadius: radius.pill, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.6 : 1 }}
          >
            {busy ? <ActivityIndicator color={c.onPrimary} /> : <Text style={{ color: c.onPrimary, fontWeight: '800' }}>Valider pour {row.full_name.split(' ')[0]}</Text>}
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

export default function LevyScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [data, setData] = useState<LevyDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadedOnce = useRef(false);

  const load = useCallback(async () => {
    if (typeof id !== 'string') return;
    if (!loadedOnce.current) setLoading(true);
    try {
      setData(await fetchLevyDetail(id));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement impossible.');
    } finally {
      loadedOnce.current = true;
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const toggleClosed = () => {
    if (!data) return;
    void setLevyClosed(data.id, !data.closed)
      .then(load)
      .catch((e) => Alert.alert('Erreur', e instanceof Error ? e.message : 'Action impossible.'));
  };

  const remove = () => {
    if (!data) return;
    Alert.alert('Supprimer la collecte', `Supprimer « ${data.title} » ?`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: () => {
          void deleteLevy(data.id)
            .then(() => router.back())
            .catch((e) => Alert.alert('Erreur', e instanceof Error ? e.message : 'Suppression impossible.'));
        },
      },
    ]);
  };

  const covered = data ? data.members.reduce((s, m) => s + m.covered, 0) : 0;
  const expected = data ? data.share * data.members.length : 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top', 'bottom']}>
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
          <Text style={{ color: c.text, fontSize: 20, fontWeight: '800', flex: 1 }} numberOfLines={2}>
            {data?.title ?? 'Collecte'}
          </Text>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={c.primary} style={{ marginTop: spacing.lg }} />
        ) : error || !data ? (
          <View style={{ alignItems: 'center', gap: spacing.md, padding: spacing.lg }}>
            <Ionicons name="alert-circle-outline" size={40} color={c.danger} />
            <Text style={{ color: c.text, fontSize: 15, textAlign: 'center' }}>{error ?? 'Indisponible.'}</Text>
            <Pressable onPress={() => void load()} hitSlop={12}>
              <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700' }}>Réessayer</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={{ backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, padding: spacing.lg, gap: 4 }}>
              {data.description ? <Text style={{ color: c.textSecondary, fontSize: 13 }}>{data.description}</Text> : null}
              <Text style={{ color: c.textSecondary, fontSize: 13 }}>
                Part par ministre : {formatFcfa(data.share)} · max sur solde : {formatFcfa(data.max_from_balance)}
                {data.due_date ? ` · avant le ${formatLongDate(data.due_date)}` : ''}
              </Text>
              <Text style={{ color: c.primary, fontSize: 26, fontWeight: '900' }}>{formatFcfa(covered)}</Text>
              <Text style={{ color: c.textSecondary, fontSize: 13 }}>couverts sur {formatFcfa(expected)}</Text>
              {data.has_objective ? (
                <Text style={{ color: c.textSecondary, fontSize: 12 }}>
                  Objectif du mois lié : le taux de chaque ministre suit la somme couverte.
                </Text>
              ) : null}
              <View style={{ flexDirection: 'row', gap: spacing.lg, marginTop: 6 }}>
                <Pressable onPress={toggleClosed} hitSlop={8}>
                  <Text style={{ color: c.primary, fontSize: 14, fontWeight: '700' }}>{data.closed ? 'Rouvrir' : 'Fermer la collecte'}</Text>
                </Pressable>
                <Pressable onPress={remove} hitSlop={8}>
                  <Text style={{ color: c.danger, fontSize: 14, fontWeight: '700' }}>Supprimer</Text>
                </Pressable>
              </View>
            </View>
            {data.members.map((m) => (
              <MemberRow
                key={`${m.member_id}-${m.covered}-${m.applied}`}
                levy={data}
                row={m}
                onChanged={() => void load()}
              />
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}