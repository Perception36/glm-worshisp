import { useCallback, useRef, useState } from 'react';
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
import {
  addContribution,
  deleteContribution,
  fetchMemberFinance,
  fetchMyLevies,
  levyChoose,
  formatFcfa,
  MONTH_NAMES,
  parseAmount,
  type MemberFinance,
  type MyLevy,
} from '../src/lib/finance';
import { selectIsLeader, useSessionStore } from '../src/stores/sessionStore';

/** Formulaire d'ajout (defini hors de l'ecran pour garder le focus). */
function AddForm({
  year,
  monthIdx,
  onMonthChange,
  amount,
  onAmountChange,
  note,
  onNoteChange,
  hint,
  busy,
  onSubmit,
}: {
  year: number;
  monthIdx: number;
  onMonthChange: (delta: number) => void;
  amount: string;
  onAmountChange: (v: string) => void;
  note: string;
  onNoteChange: (v: string) => void;
  hint: string | null;
  busy: boolean;
  onSubmit: () => void;
}) {
  const { colors: c } = useTheme();
  return (
    <View
      style={{
        backgroundColor: c.card,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: c.border,
        padding: spacing.md,
        gap: spacing.md,
      }}
    >
      <Text style={{ color: c.text, fontSize: 16, fontWeight: '800' }}>Enregistrer une contribution</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable onPress={() => onMonthChange(-1)} hitSlop={12} accessibilityLabel="Mois précédent">
          <Ionicons name="chevron-back" size={24} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 16, fontWeight: '800', flex: 1, textAlign: 'center' }}>
          Pour le mois de {MONTH_NAMES[monthIdx].toLowerCase()} {year}
        </Text>
        <Pressable onPress={() => onMonthChange(1)} hitSlop={12} accessibilityLabel="Mois suivant">
          <Ionicons name="chevron-forward" size={24} color={c.text} />
        </Pressable>
      </View>
      <TextInput
        value={amount}
        onChangeText={onAmountChange}
        keyboardType="number-pad"
        placeholder="Montant en FCFA"
        placeholderTextColor={c.textSecondary}
        style={{
          color: c.text,
          fontSize: 18,
          fontWeight: '700',
          backgroundColor: c.background,
          borderRadius: radius.md,
          borderWidth: 1.5,
          borderColor: c.border,
          padding: spacing.md,
        }}
      />
      {hint ? <Text style={{ color: c.textSecondary, fontSize: 12 }}>{hint}</Text> : null}
      <TextInput
        value={note}
        onChangeText={onNoteChange}
        placeholder="Précision (facultatif) : espèces, mobile money…"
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
        onPress={onSubmit}
        disabled={busy}
        accessibilityRole="button"
        style={{
          height: 50,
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
          <Text style={{ color: c.onPrimary, fontSize: 16, fontWeight: '800' }}>Enregistrer</Text>
        )}
      </Pressable>
    </View>
  );
}

/** Une collecte vue par le ministre : il choisit combien prendre sur son solde. */
function LevyCard({ levy, onChanged }: { levy: MyLevy; onChanged: () => void }) {
  const { colors: c } = useTheme();
  const [value, setValue] = useState(String(levy.requested));
  const [busy, setBusy] = useState(false);
  const maxTake = Math.min(levy.max_from_balance, levy.balance);
  const asked = Number(value.replace(/\s/g, '')) || 0;
  const cashPart = Math.max(levy.share - asked, 0);
  const editable = !levy.closed && !levy.applied;

  const save = async () => {
    if (!/^\d*$/.test(value.replace(/\s/g, ''))) return Alert.alert('Montant', 'Entre un montant en chiffres.');
    setBusy(true);
    try {
      await levyChoose(levy.id, asked);
      onChanged();
      Alert.alert('Enregistré', `Tu prends ${formatFcfa(asked)} sur ton solde. Il restera ${formatFcfa(cashPart)} à donner en main propre. Un leader validera.`);
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Enregistrement impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, padding: spacing.md, gap: spacing.sm }}>
      <Text style={{ color: c.text, fontSize: 16, fontWeight: '800' }}>{levy.title}</Text>
      {levy.description ? <Text style={{ color: c.textSecondary, fontSize: 13 }}>{levy.description}</Text> : null}
      <Text style={{ color: c.text, fontSize: 14 }}>
        Ta part : <Text style={{ fontWeight: '800' }}>{formatFcfa(levy.share)}</Text>
        {levy.due_date ? ` · avant le ${formatLongDate(levy.due_date)}` : ''}
      </Text>
      <Text style={{ color: c.textSecondary, fontSize: 13 }}>
        Tu peux prendre jusqu'à {formatFcfa(levy.max_from_balance)} sur ton solde (solde actuel : {formatFcfa(levy.balance)}). Le reste se donne en main propre.
      </Text>
      {levy.applied ? (
        <Text style={{ color: c.success, fontSize: 13, fontWeight: '700' }}>
          Prélèvement validé : {formatFcfa(levy.taken)} pris sur ton solde.
        </Text>
      ) : null}
      {editable ? (
        <View style={{ gap: spacing.sm }}>
          <TextInput
            value={value}
            onChangeText={setValue}
            keyboardType="number-pad"
            placeholder="Montant pris sur mon solde"
            placeholderTextColor={c.textSecondary}
            style={{ color: c.text, fontSize: 16, fontWeight: '700', backgroundColor: c.background, borderRadius: radius.md, borderWidth: 1.5, borderColor: c.border, padding: spacing.md }}
          />
          <Text style={{ color: c.textSecondary, fontSize: 12 }}>
            {asked > maxTake ? `Maximum possible : ${formatFcfa(maxTake)}. ` : ''}
            Sur ton solde : {formatFcfa(Math.min(asked, maxTake))} · en main propre : {formatFcfa(cashPart)}
          </Text>
          <Pressable
            onPress={() => void save()}
            disabled={busy}
            style={{ height: 44, borderRadius: radius.pill, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.6 : 1 }}
          >
            {busy ? <ActivityIndicator color={c.onPrimary} /> : <Text style={{ color: c.onPrimary, fontWeight: '800' }}>Confirmer mon choix</Text>}
          </Pressable>
        </View>
      ) : null}
      <Text style={{ color: levy.remaining > 0 ? c.danger : c.success, fontSize: 14, fontWeight: '800' }}>
        {levy.remaining > 0
          ? `Couvert : ${formatFcfa(levy.covered)} · reste ${formatFcfa(levy.remaining)}`
          : 'Ta part est entièrement réglée.'}
      </Text>
    </View>
  );
}

/** Mes contributions (ministre) ou celles d'un membre (leader, avec ajout). */
export default function FinanceScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const isLeader = useSessionStore(selectIsLeader);
  const params = useLocalSearchParams<{ member?: string; name?: string; y?: string }>();
  const memberId = typeof params.member === 'string' && params.member ? params.member : null;
  const canEdit = isLeader && memberId !== null;

  const now = new Date();
  const [year, setYear] = useState(Number(params.y) || now.getFullYear());
  const [data, setData] = useState<MemberFinance | null>(null);
  const [levies, setLevies] = useState<MyLevy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadedOnce = useRef(false);

  const [monthIdx, setMonthIdx] = useState(now.getMonth());
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (y: number) => {
      if (!loadedOnce.current) setLoading(true);
      try {
        setData(await fetchMemberFinance(memberId, y));
        if (memberId === null) {
          try { setLevies(await fetchMyLevies()); } catch { setLevies([]); }
        }
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Chargement impossible.');
      } finally {
        loadedOnce.current = true;
        setLoading(false);
      }
    },
    [memberId],
  );

  useFocusEffect(
    useCallback(() => {
      void load(year);
    }, [load, year]),
  );

  const goYear = (delta: number) => {
    const y = year + delta;
    setYear(y);
    loadedOnce.current = false;
    setLoading(true);
    void load(y);
  };

  const monthInfo = data?.months.find((m) => m.month === monthIdx + 1);
  const remainingForMonth = monthInfo ? Math.max(monthInfo.due - monthInfo.paid, 0) : 0;
  const hint =
    monthInfo && monthInfo.due > 0
      ? `Attendu : ${formatFcfa(monthInfo.due)} · déjà reçu : ${formatFcfa(monthInfo.paid)}${remainingForMonth > 0 ? ` · reste ${formatFcfa(remainingForMonth)}` : ''}`
      : null;

  const submit = async () => {
    const value = parseAmount(amount);
    if (!memberId) return;
    if (value === null) return Alert.alert('Montant', 'Entre un montant valide, en chiffres.');
    setBusy(true);
    try {
      const monthIso = toIsoDate(new Date(year, monthIdx, 1));
      await addContribution(memberId, monthIso, value, toIsoDate(new Date()), note);
      setAmount('');
      setNote('');
      await load(year);
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Enregistrement impossible.');
    } finally {
      setBusy(false);
    }
  };

  const remove = (id: string, amountValue: number) =>
    Alert.alert('Supprimer', `Supprimer la contribution de ${formatFcfa(amountValue)} ?`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: () => {
          void deleteContribution(id)
            .then(() => load(year))
            .catch((e) => Alert.alert('Erreur', e instanceof Error ? e.message : 'Suppression impossible.'));
        },
      },
    ]);

  const title = memberId ? (params.name ?? data?.member_name ?? 'Membre') : 'Mes contributions';
  const nowMonthIdx = now.getMonth();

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
            <Text style={{ color: c.text, fontSize: 22, fontWeight: '800', flex: 1 }} numberOfLines={1}>
              {title}
            </Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Pressable onPress={() => goYear(-1)} hitSlop={12} accessibilityLabel="Année précédente">
              <Ionicons name="chevron-back" size={26} color={c.text} />
            </Pressable>
            <Text style={{ color: c.text, fontSize: 18, fontWeight: '800', flex: 1, textAlign: 'center' }}>{year}</Text>
            <Pressable onPress={() => goYear(1)} hitSlop={12} accessibilityLabel="Année suivante">
              <Ionicons name="chevron-forward" size={26} color={c.text} />
            </Pressable>
          </View>

          {loading ? (
            <ActivityIndicator size="large" color={c.primary} style={{ marginTop: spacing.lg }} />
          ) : error || !data ? (
            <View style={{ alignItems: 'center', gap: spacing.md, padding: spacing.lg }}>
              <Ionicons name="alert-circle-outline" size={40} color={c.danger} />
              <Text style={{ color: c.text, fontSize: 15, textAlign: 'center' }}>{error ?? 'Indisponible.'}</Text>
              <Pressable onPress={() => void load(year)} hitSlop={12}>
                <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700' }}>Réessayer</Text>
              </Pressable>
            </View>
          ) : (
            <>
              {/* Resume */}
              <View
                style={{
                  backgroundColor: c.card,
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: c.border,
                  padding: spacing.lg,
                  gap: 4,
                }}
              >
                <Text style={{ color: c.textSecondary, fontSize: 13 }}>Contribué en {year}</Text>
                <Text style={{ color: c.primary, fontSize: 34, fontWeight: '900' }}>{formatFcfa(data.total_paid)}</Text>
                {data.total_due > 0 ? (
                  <>
                    <Text style={{ color: c.textSecondary, fontSize: 13 }}>
                      Attendu jusqu'à ce mois : {formatFcfa(data.total_due)}
                    </Text>
                    <Text
                      style={{
                        color: data.remaining > 0 ? c.danger : c.success,
                        fontSize: 16,
                        fontWeight: '800',
                        marginTop: 4,
                      }}
                    >
                      {data.remaining > 0 ? `Reste à payer : ${formatFcfa(data.remaining)}` : 'À jour, merci !'}
                    </Text>
                  </>
                ) : (
                  <Text style={{ color: c.textSecondary, fontSize: 13 }}>
                    Aucune contribution mensuelle n'est définie pour cette période.
                  </Text>
                )}
              </View>

              {/* Solde et prelevements */}
              <View style={{ backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, padding: spacing.lg, gap: 4 }}>
                <Text style={{ color: c.textSecondary, fontSize: 13 }}>Solde disponible (contributions − prélèvements)</Text>
                <Text style={{ color: data.balance < 0 ? c.danger : c.text, fontSize: 26, fontWeight: '900' }}>{formatFcfa(data.balance)}</Text>
                {data.deductions.length > 0 ? (
                  <View style={{ marginTop: 6, gap: 2 }}>
                    <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: '700' }}>PRÉLÈVEMENTS</Text>
                    {data.deductions.map((d, i) => (
                      <Text key={i} style={{ color: c.text, fontSize: 13 }}>
                        − {formatFcfa(d.amount)} · {d.title}{d.date ? ` (${formatLongDate(d.date.slice(0, 10))})` : ''}
                      </Text>
                    ))}
                  </View>
                ) : null}
              </View>

              {!memberId && levies.length > 0 ? (
                <>
                  <Text style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>Collectes</Text>
                  {levies.map((l) => (
                    <LevyCard key={`${l.id}-${l.requested}-${l.taken}-${l.paid}`} levy={l} onChanged={() => void load(year)} />
                  ))}
                </>
              ) : null}

              {canEdit ? (
                <AddForm
                  year={year}
                  monthIdx={monthIdx}
                  onMonthChange={(d) => setMonthIdx((i) => Math.min(11, Math.max(0, i + d)))}
                  amount={amount}
                  onAmountChange={setAmount}
                  note={note}
                  onNoteChange={setNote}
                  hint={hint}
                  busy={busy}
                  onSubmit={() => void submit()}
                />
              ) : null}

              {/* Mois par mois */}
              <Text style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>Mois par mois</Text>
              {data.months.map((m) => {
                const isFuture = year > now.getFullYear() || (year === now.getFullYear() && m.month - 1 > nowMonthIdx);
                const ok = m.due > 0 ? m.paid >= m.due : m.paid > 0;
                const partial = m.due > 0 && m.paid > 0 && m.paid < m.due;
                const color = isFuture && m.paid === 0 ? c.textSecondary : ok ? c.success : partial ? c.accent : m.due > 0 ? c.danger : c.textSecondary;
                const icon = ok ? 'checkmark-circle' : partial ? 'contrast-outline' : isFuture || m.due === 0 ? 'ellipse-outline' : 'alert-circle';
                return (
                  <View
                    key={m.month}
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
                    <Ionicons name={icon} size={22} color={color} />
                    <Text style={{ color: c.text, fontSize: 15, fontWeight: '700', flex: 1 }}>{MONTH_NAMES[m.month - 1]}</Text>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ color: c.text, fontSize: 14, fontWeight: '800' }}>{formatFcfa(m.paid)}</Text>
                      {m.due > 0 ? (
                        <Text style={{ color: c.textSecondary, fontSize: 12 }}>sur {formatFcfa(m.due)}</Text>
                      ) : null}
                    </View>
                  </View>
                );
              })}

              {/* Historique */}
              <Text style={{ color: c.text, fontSize: 18, fontWeight: '800', marginTop: spacing.sm }}>Historique</Text>
              {data.payments.length === 0 ? (
                <Text style={{ color: c.textSecondary, fontSize: 14 }}>Aucune contribution enregistrée en {year}.</Text>
              ) : (
                data.payments.map((p) => (
                  <View
                    key={p.id}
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
                      <Text style={{ color: c.text, fontSize: 15, fontWeight: '800' }}>{formatFcfa(p.amount)}</Text>
                      <Text style={{ color: c.textSecondary, fontSize: 12 }}>
                        Reçu le {formatLongDate(p.paid_on)} · pour {MONTH_NAMES[Number(p.month_start.slice(5, 7)) - 1].toLowerCase()}
                      </Text>
                      {p.note ? <Text style={{ color: c.textSecondary, fontSize: 12 }}>{p.note}</Text> : null}
                    </View>
                    {canEdit ? (
                      <Pressable onPress={() => remove(p.id, p.amount)} hitSlop={10} accessibilityLabel="Supprimer">
                        <Ionicons name="trash-outline" size={20} color={c.danger} />
                      </Pressable>
                    ) : null}
                  </View>
                ))
              )}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}