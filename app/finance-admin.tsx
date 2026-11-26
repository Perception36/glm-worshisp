import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../src/constants/theme';
import { formatLongDate, toIsoDate } from '../src/lib/compilations';
import {
  categoryLabel,
  deleteExpense,
  EXPENSE_CATEGORIES,
  fetchExpenses,
  fetchFinanceOverview,
  formatFcfa,
  MONTH_NAMES,
  parseAmount,
  parseAmountOrZero,
  saveExpense,
  setMonthlyDue,
  setOpeningBalance,
  type Expense,
  type FinanceOverview,
} from '../src/lib/finance';
import { buildPlainHtml } from '../src/lib/reports';
import { exportPdf } from '../src/lib/pdf';
import { selectIsLeader, useSessionStore } from '../src/stores/sessionStore';

function Card({ children }: { children: ReactNode }) {
  const { colors: c } = useTheme();
  return (
    <View
      style={{
        backgroundColor: c.card,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: c.border,
        padding: spacing.md,
        gap: spacing.sm,
      }}
    >
      {children}
    </View>
  );
}

function Line({ label, value, color }: { label: string; value: string; color?: string }) {
  const { colors: c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Text style={{ color: c.text, fontSize: 14, flex: 1 }}>{label}</Text>
      <Text style={{ color: color ?? c.text, fontSize: 14, fontWeight: '800' }}>{value}</Text>
    </View>
  );
}

/** Fenetre pour saisir un montant (contribution mensuelle, solde de depart). */
function AmountModal({
  visible,
  title,
  help,
  initial,
  onClose,
  onSave,
}: {
  visible: boolean;
  title: string;
  help: string;
  initial: string;
  onClose: () => void;
  onSave: (amount: number) => Promise<void>;
}) {
  const { colors: c } = useTheme();
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (visible) {
      setValue(initial);
      setError(null);
    }
  }, [visible, initial]);

  const submit = async () => {
    const n = parseAmountOrZero(value);
    if (n === null) return setError('Entre un montant valide, en chiffres.');
    setBusy(true);
    try {
      await onSave(n);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Enregistrement impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg }}>
        <View
          style={{
            width: '100%',
            maxWidth: 420,
            backgroundColor: c.card,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: c.border,
            padding: spacing.lg,
            gap: spacing.md,
          }}
        >
          <Text style={{ color: c.text, fontSize: 17, fontWeight: '800' }}>{title}</Text>
          <Text style={{ color: c.textSecondary, fontSize: 13 }}>{help}</Text>
          <TextInput
            value={value}
            onChangeText={setValue}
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
          {error ? <Text style={{ color: c.danger, fontSize: 13 }}>{error}</Text> : null}
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <Pressable
              onPress={onClose}
              style={{ flex: 1, height: 48, borderRadius: radius.pill, borderWidth: 1.5, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ color: c.text, fontWeight: '700' }}>Annuler</Text>
            </Pressable>
            <Pressable
              onPress={() => void submit()}
              disabled={busy}
              style={{ flex: 1, height: 48, borderRadius: radius.pill, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.6 : 1 }}
            >
              {busy ? <ActivityIndicator color={c.onPrimary} /> : <Text style={{ color: c.onPrimary, fontWeight: '800' }}>Enregistrer</Text>}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** Fenetre pour ajouter / modifier une depense. */
function ExpenseModal({
  visible,
  expense,
  onClose,
  onSaved,
}: {
  visible: boolean;
  expense: Expense | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { colors: c } = useTheme();
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [category, setCategory] = useState('autre');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setCategory(expense?.category ?? 'autre');
    setLabel(expense?.label ?? '');
    setAmount(expense ? String(expense.amount) : '');
    setDate(expense?.expense_date ?? toIsoDate(new Date()));
    setNote(expense?.note ?? '');
    setError(null);
  }, [visible, expense]);

  const submit = async () => {
    const n = parseAmount(amount);
    if (label.trim().length < 2) return setError('Indique à quoi sert la dépense.');
    if (n === null) return setError('Entre un montant valide, en chiffres.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(date).getTime())) {
      return setError('Date invalide. Format : AAAA-MM-JJ (ex : 2026-11-27).');
    }
    setBusy(true);
    try {
      await saveExpense({ id: expense?.id ?? null, dateIso: date, amount: n, label, note, category });
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Enregistrement impossible.');
    } finally {
      setBusy(false);
    }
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

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg }}>
        <View
          style={{
            width: '100%',
            maxWidth: 420,
            backgroundColor: c.card,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: c.border,
            padding: spacing.lg,
            gap: spacing.md,
          }}
        >
          <Text style={{ color: c.text, fontSize: 17, fontWeight: '800' }}>
            {expense ? 'Modifier la dépense' : 'Nouvelle dépense'}
          </Text>
          <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: '700' }}>MOTIF</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {EXPENSE_CATEGORIES.map((k) => {
              const on = category === k.key;
              return (
                <Pressable
                  key={k.key}
                  onPress={() => setCategory(k.key)}
                  style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1.5, borderColor: on ? c.primary : c.border, backgroundColor: on ? c.primary : 'transparent' }}
                >
                  <Text style={{ color: on ? c.onPrimary : c.text, fontSize: 12, fontWeight: '700' }}>{k.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput value={label} onChangeText={setLabel} placeholder="À quoi sert-elle ? (ex : location de micros)" placeholderTextColor={c.textSecondary} maxLength={120} style={input} />
          <TextInput value={amount} onChangeText={setAmount} keyboardType="number-pad" placeholder="Montant en FCFA" placeholderTextColor={c.textSecondary} style={input} />
          <TextInput value={date} onChangeText={setDate} placeholder="Date : AAAA-MM-JJ" placeholderTextColor={c.textSecondary} maxLength={10} style={input} />
          <TextInput value={note} onChangeText={setNote} placeholder="Précision (facultatif)" placeholderTextColor={c.textSecondary} maxLength={200} style={input} />
          {error ? <Text style={{ color: c.danger, fontSize: 13 }}>{error}</Text> : null}
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <Pressable
              onPress={onClose}
              style={{ flex: 1, height: 48, borderRadius: radius.pill, borderWidth: 1.5, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ color: c.text, fontWeight: '700' }}>Annuler</Text>
            </Pressable>
            <Pressable
              onPress={() => void submit()}
              disabled={busy}
              style={{ flex: 1, height: 48, borderRadius: radius.pill, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.6 : 1 }}
            >
              {busy ? <ActivityIndicator color={c.onPrimary} /> : <Text style={{ color: c.onPrimary, fontWeight: '800' }}>Enregistrer</Text>}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function buildFinanceText(o: FinanceOverview, withMembers: boolean): string {
  const L: string[] = [];
  L.push(`BILAN FINANCIER ${o.year}`);
  L.push('');
  L.push(`Solde actuel de la caisse : ${formatFcfa(o.balance)}`);
  L.push(`Entrées ${o.year} : ${formatFcfa(o.year_income)}`);
  L.push(`Dépenses ${o.year} : ${formatFcfa(o.year_expenses)}`);
  L.push(`Résultat de l'année : ${formatFcfa(o.year_income - o.year_expenses)}`);
  L.push('');
  L.push('Mois par mois (entrées / dépenses) :');
  o.months
    .filter((m) => m.income > 0 || m.expenses > 0)
    .forEach((m) => L.push(`• ${MONTH_NAMES[m.month - 1]} : ${formatFcfa(m.income)} / ${formatFcfa(m.expenses)}`));
  if (o.by_category.length > 0) {
    L.push('');
    L.push('Dépenses par motif :');
    o.by_category.forEach((x) => L.push(`• ${categoryLabel(x.category)} : ${formatFcfa(x.total)}`));
  }
  if (withMembers) {
    L.push('');
    L.push('Contributions par membre :');
    o.members.forEach((m) =>
      L.push(`• ${m.full_name} : ${formatFcfa(m.paid)}${m.due > 0 ? ` sur ${formatFcfa(m.due)} attendus` : ''}`),
    );
  }
  return L.join('\n');
}

export default function FinanceAdminScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const isLeader = useSessionStore(selectIsLeader);
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [overview, setOverview] = useState<FinanceOverview | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadedOnce = useRef(false);

  const [dueOpen, setDueOpen] = useState(false);
  const [openingOpen, setOpeningOpen] = useState(false);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [withMembers, setWithMembers] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  const load = useCallback(async (y: number) => {
    if (!loadedOnce.current) setLoading(true);
    try {
      const [o, e] = await Promise.all([fetchFinanceOverview(y), fetchExpenses(y)]);
      setOverview(o);
      setExpenses(e);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement impossible.');
    } finally {
      loadedOnce.current = true;
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (isLeader) void load(year);
    }, [load, year, isLeader]),
  );

  const goYear = (delta: number) => {
    const y = year + delta;
    setYear(y);
    loadedOnce.current = false;
    setLoading(true);
    void load(y);
  };

  const removeExpense = (e: Expense) =>
    Alert.alert('Supprimer', `Supprimer « ${e.label} » (${formatFcfa(e.amount)}) ?`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: () => {
          void deleteExpense(e.id)
            .then(() => load(year))
            .catch((err) => Alert.alert('Erreur', err instanceof Error ? err.message : 'Suppression impossible.'));
        },
      },
    ]);

  const share = async () => {
    if (!overview) return;
    try {
      await Share.share({ message: buildFinanceText(overview, withMembers) });
    } catch {
      Alert.alert('Partage', 'Impossible de partager le bilan.');
    }
  };

  const pdf = async () => {
    if (!overview) return;
    setPdfBusy(true);
    try {
      await exportPdf(buildPlainHtml(`Bilan financier ${overview.year}`, buildFinanceText(overview, withMembers)), 'Bilan financier');
    } catch (e) {
      Alert.alert('Export impossible', e instanceof Error ? e.message : 'Réessaie.');
    } finally {
      setPdfBusy(false);
    }
  };

  if (!isLeader) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: c.text, fontSize: 16 }}>Réservé aux leaders.</Text>
      </SafeAreaView>
    );
  }

  const sortedMembers = overview
    ? [...overview.members].sort((a, b) => b.remaining - a.remaining || a.full_name.localeCompare(b.full_name))
    : [];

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
              style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name="arrow-back" size={22} color={c.text} />
            </Pressable>
            <Text style={{ color: c.text, fontSize: 22, fontWeight: '800' }}>Finances du ministère</Text>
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
          ) : error || !overview ? (
            <View style={{ alignItems: 'center', gap: spacing.md, padding: spacing.lg }}>
              <Ionicons name="alert-circle-outline" size={40} color={c.danger} />
              <Text style={{ color: c.text, fontSize: 15, textAlign: 'center' }}>{error ?? 'Indisponible.'}</Text>
              <Pressable onPress={() => void load(year)} hitSlop={12}>
                <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700' }}>Réessayer</Text>
              </Pressable>
            </View>
          ) : (
            <>
              {/* Caisse */}
              <View
                style={{
                  backgroundColor: c.card,
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: c.border,
                  padding: spacing.lg,
                  gap: 6,
                }}
              >
                <Text style={{ color: c.textSecondary, fontSize: 13 }}>Dans la caisse actuellement</Text>
                <Text style={{ color: overview.balance < 0 ? c.danger : c.primary, fontSize: 34, fontWeight: '900' }}>
                  {formatFcfa(overview.balance)}
                </Text>
                <Line label={`Entrées ${year}`} value={`+ ${formatFcfa(overview.year_income)}`} color={c.success} />
                <Line label={`Dépenses ${year}`} value={`− ${formatFcfa(overview.year_expenses)}`} color={c.danger} />
                <Line label={`Résultat ${year}`} value={formatFcfa(overview.year_income - overview.year_expenses)} />
                <Text style={{ color: c.textSecondary, fontSize: 12 }}>
                  Solde de départ : {formatFcfa(overview.opening_balance)} · toutes années cumulées
                </Text>
              </View>

              {/* Collectes */}
              <Pressable
                onPress={() => router.push('/levies' as never)}
                accessibilityRole="button"
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, padding: spacing.md }}
              >
                <Ionicons name="wallet-outline" size={24} color={c.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontSize: 16, fontWeight: '800' }}>Collectes et prélèvements</Text>
                  <Text style={{ color: c.textSecondary, fontSize: 12 }}>Créer une collecte, valider les prélèvements et les espèces reçues</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={c.textSecondary} />
              </Pressable>

              {/* Reglages */}
              <Card>
                <Text style={{ color: c.text, fontSize: 16, fontWeight: '800' }}>Réglages</Text>
                <Pressable onPress={() => setDueOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text style={{ color: c.text, fontSize: 14, flex: 1 }}>
                    Contribution mensuelle attendue : <Text style={{ fontWeight: '800' }}>{formatFcfa(overview.monthly_due)}</Text>
                  </Text>
                  <Text style={{ color: c.primary, fontSize: 14, fontWeight: '800' }}>Modifier</Text>
                </Pressable>
                <Pressable onPress={() => setOpeningOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text style={{ color: c.text, fontSize: 14, flex: 1 }}>Solde de départ de la caisse</Text>
                  <Text style={{ color: c.primary, fontSize: 14, fontWeight: '800' }}>Modifier</Text>
                </Pressable>
              </Card>

              {/* Par mois */}
              <Card>
                <Text style={{ color: c.text, fontSize: 16, fontWeight: '800' }}>Mois par mois</Text>
                {overview.months.map((m) => (
                  <View key={m.month} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Text style={{ color: c.text, fontSize: 14, width: 96 }}>{MONTH_NAMES[m.month - 1]}</Text>
                    <Text style={{ color: c.success, fontSize: 13, flex: 1, textAlign: 'right' }}>
                      {m.income > 0 ? `+ ${formatFcfa(m.income)}` : '–'}
                    </Text>
                    <Text style={{ color: c.danger, fontSize: 13, flex: 1, textAlign: 'right' }}>
                      {m.expenses > 0 ? `− ${formatFcfa(m.expenses)}` : '–'}
                    </Text>
                  </View>
                ))}
              </Card>

              {/* Par membre */}
              <Card>
                <Text style={{ color: c.text, fontSize: 16, fontWeight: '800' }}>Contributions par membre</Text>
                <Text style={{ color: c.textSecondary, fontSize: 12 }}>
                  Touche un membre pour voir son détail et enregistrer une contribution.
                </Text>
                {sortedMembers.map((m) => (
                  <Pressable
                    key={m.member_id}
                    onPress={() =>
                      router.push({
                        pathname: '/finance',
                        params: { member: m.member_id, name: m.full_name, y: String(year) },
                      })
                    }
                    style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 4 }}
                  >
                    <Ionicons
                      name={m.due > 0 && m.remaining === 0 ? 'checkmark-circle' : m.remaining > 0 ? 'alert-circle' : 'ellipse-outline'}
                      size={18}
                      color={m.due > 0 && m.remaining === 0 ? c.success : m.remaining > 0 ? c.danger : c.textSecondary}
                    />
                    <Text style={{ color: c.text, fontSize: 14, flex: 1 }} numberOfLines={1}>
                      {m.full_name}
                    </Text>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ color: c.text, fontSize: 13, fontWeight: '800' }}>{formatFcfa(m.paid)}</Text>
                      <Text style={{ color: c.textSecondary, fontSize: 11 }}>solde {formatFcfa(m.balance)}</Text>
                      {m.remaining > 0 ? (
                        <Text style={{ color: c.danger, fontSize: 11 }}>reste {formatFcfa(m.remaining)}</Text>
                      ) : null}
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={c.textSecondary} />
                  </Pressable>
                ))}
                <Line label="Total reçu (contributions de l'année)" value={formatFcfa(sortedMembers.reduce((s, m) => s + m.paid, 0))} />
              </Card>

              {overview.by_category.length > 0 ? (
                <Card>
                  <Text style={{ color: c.text, fontSize: 16, fontWeight: '800' }}>Dépenses par motif {year}</Text>
                  {overview.by_category.map((x) => (
                    <Line key={x.category} label={categoryLabel(x.category)} value={formatFcfa(x.total)} color={c.danger} />
                  ))}
                </Card>
              ) : null}

              {/* Depenses */}
              <Card>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ color: c.text, fontSize: 16, fontWeight: '800', flex: 1 }}>Dépenses {year}</Text>
                  <Pressable
                    onPress={() => {
                      setEditing(null);
                      setExpenseOpen(true);
                    }}
                    accessibilityRole="button"
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: c.primary, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 }}
                  >
                    <Ionicons name="add" size={16} color={c.onPrimary} />
                    <Text style={{ color: c.onPrimary, fontSize: 13, fontWeight: '800' }}>Ajouter</Text>
                  </Pressable>
                </View>
                {expenses.length === 0 ? (
                  <Text style={{ color: c.textSecondary, fontSize: 14 }}>Aucune dépense enregistrée en {year}.</Text>
                ) : (
                  expenses.map((e) => (
                    <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 4 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: c.text, fontSize: 14, fontWeight: '700' }}>{e.label}</Text>
                        <Text style={{ color: c.textSecondary, fontSize: 12 }}>
                          {categoryLabel(e.category)} · {formatLongDate(e.expense_date)}
                          {e.note ? ` · ${e.note}` : ''}
                        </Text>
                      </View>
                      <Text style={{ color: c.danger, fontSize: 14, fontWeight: '800' }}>{formatFcfa(e.amount)}</Text>
                      <Pressable
                        onPress={() => {
                          setEditing(e);
                          setExpenseOpen(true);
                        }}
                        hitSlop={8}
                        accessibilityLabel="Modifier"
                      >
                        <Ionicons name="create-outline" size={18} color={c.primary} />
                      </Pressable>
                      <Pressable onPress={() => removeExpense(e)} hitSlop={8} accessibilityLabel="Supprimer">
                        <Ionicons name="trash-outline" size={18} color={c.danger} />
                      </Pressable>
                    </View>
                  ))
                )}
              </Card>

              {/* Partage */}
              <Card>
                <Text style={{ color: c.text, fontSize: 16, fontWeight: '800' }}>Partager le bilan financier</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                  <Text style={{ color: c.text, fontSize: 14, flex: 1 }}>Inclure le détail par membre</Text>
                  <Switch
                    value={withMembers}
                    onValueChange={setWithMembers}
                    trackColor={{ true: c.primary, false: c.border }}
                    thumbColor={c.text}
                  />
                </View>
                <Text style={{ color: c.textSecondary, fontSize: 12 }}>
                  Par défaut, seuls les totaux sont partagés : les montants de chacun restent confidentiels.
                </Text>
                <Pressable
                  onPress={() => void share()}
                  accessibilityRole="button"
                  style={{ height: 48, borderRadius: radius.pill, backgroundColor: c.primary, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Ionicons name="share-social-outline" size={20} color={c.onPrimary} />
                  <Text style={{ color: c.onPrimary, fontSize: 15, fontWeight: '800' }}>Partager (WhatsApp…)</Text>
                </Pressable>
                <Pressable
                  onPress={() => void pdf()}
                  disabled={pdfBusy}
                  accessibilityRole="button"
                  style={{ height: 48, borderRadius: radius.pill, borderWidth: 1.5, borderColor: c.border, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', opacity: pdfBusy ? 0.6 : 1 }}
                >
                  {pdfBusy ? (
                    <ActivityIndicator color={c.primary} />
                  ) : (
                    <>
                      <Ionicons name="print-outline" size={20} color={c.primary} />
                      <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>Exporter en PDF (imprimer)</Text>
                    </>
                  )}
                </Pressable>
              </Card>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <AmountModal
        visible={dueOpen}
        title="Contribution mensuelle attendue"
        help={`Valable à partir de ${MONTH_NAMES[now.getMonth()].toLowerCase()} ${now.getFullYear()} et pour les mois suivants. Les mois passés ne changent pas. Mets 0 pour ne rien demander.`}
        initial={overview ? String(overview.monthly_due) : ''}
        onClose={() => setDueOpen(false)}
        onSave={async (n) => {
          await setMonthlyDue(toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1)), n);
          await load(year);
        }}
      />
      <AmountModal
        visible={openingOpen}
        title="Solde de départ de la caisse"
        help="Ce qu'il y avait dans la caisse avant de commencer le suivi dans l'application."
        initial={overview ? String(overview.opening_balance) : ''}
        onClose={() => setOpeningOpen(false)}
        onSave={async (n) => {
          await setOpeningBalance(n);
          await load(year);
        }}
      />
      <ExpenseModal
        visible={expenseOpen}
        expense={editing}
        onClose={() => setExpenseOpen(false)}
        onSaved={() => void load(year)}
      />
    </SafeAreaView>
  );
}