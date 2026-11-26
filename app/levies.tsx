import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../src/constants/theme';
import { toIsoDate } from '../src/lib/compilations';
import {
  fetchLevies,
  formatFcfa,
  MONTH_NAMES,
  parseAmount,
  parseAmountOrZero,
  saveLevy,
  type LevySummary,
} from '../src/lib/finance';

/** Champ de saisie (defini hors de l'ecran pour garder le focus). */
function Field({
  value,
  onChange,
  placeholder,
  numeric,
  maxLength,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  numeric?: boolean;
  maxLength?: number;
}) {
  const { colors: c } = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={c.textSecondary}
      keyboardType={numeric ? 'number-pad' : 'default'}
      maxLength={maxLength}
      style={{
        color: c.text,
        fontSize: 16,
        backgroundColor: c.background,
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: c.border,
        padding: spacing.md,
      }}
    />
  );
}

/** Collectes : liste + creation (leaders). */
export default function LeviesScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const [items, setItems] = useState<LevySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadedOnce = useRef(false);

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [share, setShare] = useState('');
  const [cap, setCap] = useState('');
  const [due, setDue] = useState('');
  const [addObjective, setAddObjective] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!loadedOnce.current) setLoading(true);
    try {
      setItems(await fetchLevies());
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
      void load();
    }, [load]),
  );

  const create = async () => {
    const s = parseAmount(share);
    const k = parseAmountOrZero(cap || '0');
    if (title.trim().length < 2) return Alert.alert('Motif', 'Indique le motif de la collecte.');
    if (s === null) return Alert.alert('Part', 'Entre la part par ministre, en chiffres.');
    if (k === null || k > s) return Alert.alert('Plafond', 'Le plafond prélevable doit être entre 0 et la part.');
    if (due && (!/^\d{4}-\d{2}-\d{2}$/.test(due) || Number.isNaN(new Date(due).getTime()))) {
      return Alert.alert('Date', 'Format attendu : AAAA-MM-JJ (ex : 2026-12-15).');
    }
    setBusy(true);
    try {
      await saveLevy({
        title,
        description: desc,
        monthIso: toIsoDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
        share: s,
        cap: k,
        dueIso: due || null,
        addObjective,
      });
      setTitle(''); setDesc(''); setShare(''); setCap(''); setDue('');
      setOpen(false);
      await load();
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Création impossible.');
    } finally {
      setBusy(false);
    }
  };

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
            <Text style={{ color: c.text, fontSize: 22, fontWeight: '800', flex: 1 }}>Collectes</Text>
            <Pressable
              onPress={() => setOpen((v) => !v)}
              accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: c.primary, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8 }}
            >
              <Ionicons name={open ? 'close' : 'add'} size={16} color={c.onPrimary} />
              <Text style={{ color: c.onPrimary, fontSize: 13, fontWeight: '800' }}>{open ? 'Fermer' : 'Nouvelle'}</Text>
            </Pressable>
          </View>

          <Text style={{ color: c.textSecondary, fontSize: 13 }}>
            Quand une dépense survient (ex : tenue à 5 000 FCFA par ministre), crée une collecte : chaque ministre est prévenu, choisit combien prendre sur son solde, et donne le reste en main propre.
          </Text>

          {open ? (
            <View style={{ backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, padding: spacing.md, gap: spacing.md }}>
              <Text style={{ color: c.text, fontSize: 16, fontWeight: '800' }}>Nouvelle collecte</Text>
              <Field value={title} onChange={setTitle} placeholder="Motif (ex : Couture des tenues)" maxLength={100} />
              <Field value={desc} onChange={setDesc} placeholder="Précision (facultatif)" maxLength={300} />
              <Field value={share} onChange={setShare} placeholder="Part par ministre, en FCFA (ex : 5000)" numeric />
              <Field value={cap} onChange={setCap} placeholder="Maximum prélevable sur le solde (ex : 2000)" numeric />
              <Field value={due} onChange={setDue} placeholder="Date limite (AAAA-MM-JJ, facultatif)" maxLength={10} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <Text style={{ color: c.text, fontSize: 14, flex: 1 }}>
                  Ajouter comme objectif de {MONTH_NAMES[new Date().getMonth()].toLowerCase()} (validé selon la somme perçue)
                </Text>
                <Switch value={addObjective} onValueChange={setAddObjective} />
              </View>
              <Pressable
                onPress={() => void create()}
                disabled={busy}
                accessibilityRole="button"
                style={{ height: 50, borderRadius: radius.pill, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.6 : 1 }}
              >
                {busy ? <ActivityIndicator color={c.onPrimary} /> : <Text style={{ color: c.onPrimary, fontSize: 16, fontWeight: '800' }}>Créer la collecte</Text>}
              </Pressable>
            </View>
          ) : null}

          {loading ? (
            <ActivityIndicator size="large" color={c.primary} style={{ marginTop: spacing.lg }} />
          ) : error ? (
            <View style={{ alignItems: 'center', gap: spacing.md, padding: spacing.lg }}>
              <Ionicons name="alert-circle-outline" size={40} color={c.danger} />
              <Text style={{ color: c.text, fontSize: 15, textAlign: 'center' }}>{error}</Text>
              <Pressable onPress={() => void load()} hitSlop={12}>
                <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700' }}>Réessayer</Text>
              </Pressable>
            </View>
          ) : items.length === 0 ? (
            <Text style={{ color: c.textSecondary, fontSize: 14 }}>Aucune collecte pour le moment.</Text>
          ) : (
            items.map((l) => (
              <Pressable
                key={l.id}
                onPress={() => router.push({ pathname: '/levy' as never, params: { id: l.id } } as never)}
                accessibilityRole="button"
                style={{ backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, padding: spacing.md, gap: 4, opacity: l.closed ? 0.7 : 1 }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text style={{ color: c.text, fontSize: 16, fontWeight: '800', flex: 1 }}>{l.title}</Text>
                  {l.closed ? <Text style={{ color: c.textSecondary, fontSize: 12 }}>Fermée</Text> : null}
                  <Ionicons name="chevron-forward" size={18} color={c.textSecondary} />
                </View>
                <Text style={{ color: c.textSecondary, fontSize: 13 }}>
                  {MONTH_NAMES[Number(l.month_start.slice(5, 7)) - 1]} {l.month_start.slice(0, 4)} · part {formatFcfa(l.share)} · max sur solde {formatFcfa(l.max_from_balance)}
                </Text>
                <Text style={{ color: c.text, fontSize: 14, fontWeight: '700' }}>
                  Couvert : {formatFcfa(l.covered)} sur {formatFcfa(l.expected)} · {l.members_done}/{l.members_total} ministres complets
                </Text>
              </Pressable>
            ))
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}