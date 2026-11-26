import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../src/constants/theme';
import { fetchMonthlyScores, monthLabel } from '../src/lib/activities';
import { exportPdf } from '../src/lib/pdf';
import { fetchReport, formatValue, type MonthReport } from '../src/lib/plans';
import {
  buildReportHtml,
  buildReportText,
  EMPTY_FORM,
  fetchMyReport,
  markReportSent,
  saveMyReport,
  type Attendance,
  type ReportForm,
} from '../src/lib/reports';
import { useSessionStore } from '../src/stores/sessionStore';

function Section({ number, title, children }: { number: string; title: string; children: ReactNode }) {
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
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: 14,
            backgroundColor: c.primary,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ color: c.onPrimary, fontWeight: '900', fontSize: 14 }}>{number}</Text>
        </View>
        <Text style={{ color: c.text, fontSize: 16, fontWeight: '800', flex: 1 }}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
}) {
  const { colors: c } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '700' }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={c.textSecondary}
        multiline
        maxLength={3000}
        style={{
          minHeight: 84,
          color: c.text,
          fontSize: 15,
          backgroundColor: c.background,
          borderRadius: radius.md,
          borderWidth: 1.5,
          borderColor: c.border,
          padding: spacing.md,
          textAlignVertical: 'top',
        }}
      />
    </View>
  );
}

function todayLabel(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export default function MyReportScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const profile = useSessionStore((s) => s.profile);
  const params = useLocalSearchParams<{ y?: string; m?: string }>();
  const now = new Date();
  const [year, setYear] = useState(Number(params.y) || now.getFullYear());
  const [month0, setMonth0] = useState(
    params.m !== undefined && params.m !== '' && !Number.isNaN(Number(params.m)) ? Number(params.m) : now.getMonth(),
  );

  const [month, setMonth] = useState<MonthReport | null>(null);
  const [attendance, setAttendance] = useState<Attendance | null>(null);
  const [form, setForm] = useState<ReportForm>({ ...EMPTY_FORM });
  const [sentAt, setSentAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'send' | 'pdf' | 'mark' | null>(null);
  const [dirty, setDirty] = useState(false);
  const [savedHint, setSavedHint] = useState(false);
  const formRef = useRef(form);
  formRef.current = form;

  const load = useCallback(
    async (y: number, m: number) => {
      setLoading(true);
      try {
        const [rep, scores, mine] = await Promise.all([
          fetchReport(y, m, null).catch(() => null),
          fetchMonthlyScores(y, m).catch(() => []),
          fetchMyReport(y, m),
        ]);
        setMonth(rep);
        const me = scores.find((s) => s.member_id === profile?.id);
        setAttendance(me ? { on_time: me.on_time, late: me.late, excused: me.excused, absent: me.absent } : null);
        setForm(mine.form);
        setSentAt(mine.sent_at);
        setDirty(false);
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Chargement impossible.');
      } finally {
        setLoading(false);
      }
    },
    [profile?.id],
  );

  useEffect(() => {
    void load(year, month0);
  }, [load, year, month0]);

  // enregistrement automatique du brouillon
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => {
      void saveMyReport(year, month0, formRef.current)
        .then(() => {
          setDirty(false);
          setSavedHint(true);
          setTimeout(() => setSavedHint(false), 1800);
        })
        .catch(() => {});
    }, 1500);
    return () => clearTimeout(t);
  }, [form, dirty, year, month0]);

  const update = (key: keyof ReportForm) => (v: string) => {
    setForm((f) => ({ ...f, [key]: v }));
    setDirty(true);
  };

  const goMonth = async (delta: number) => {
    if (dirty) {
      try {
        await saveMyReport(year, month0, formRef.current);
      } catch {
        // le brouillon sera perdu : on avertit
        Alert.alert('Brouillon non enregistré', 'Vérifie ta connexion avant de changer de mois.');
        return;
      }
    }
    const d = new Date(year, month0 + delta, 1);
    setYear(d.getFullYear());
    setMonth0(d.getMonth());
  };

  const source = () => ({
    memberName: profile?.full_name ?? '',
    year,
    month0,
    dateLabel: todayLabel(),
    month,
    attendance,
    form: formRef.current,
  });

  const confirmSent = async () => {
    setBusy('mark');
    try {
      const n = await markReportSent(year, month0);
      setSentAt(new Date().toISOString());
      Alert.alert(
        'Bilan envoyé',
        n > 0
          ? "L'objectif « rapport de fin de mois » est coché automatiquement."
          : 'Ton bilan est marqué comme envoyé.',
      );
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Action impossible.');
    } finally {
      setBusy(null);
    }
  };

  const send = async () => {
    setBusy('send');
    try {
      await saveMyReport(year, month0, formRef.current);
      setDirty(false);
      const result = await Share.share({ message: buildReportText(source()) });
      if (result.action === Share.dismissedAction) return;
      Alert.alert('Bilan envoyé ?', "Confirme que tu l'as bien envoyé : l'objectif « rapport » sera coché automatiquement.", [
        { text: 'Pas encore', style: 'cancel' },
        { text: "Oui, c'est envoyé", onPress: () => void confirmSent() },
      ]);
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : "Envoi impossible.");
    } finally {
      setBusy(null);
    }
  };

  const pdf = async () => {
    setBusy('pdf');
    try {
      await exportPdf(buildReportHtml(source()), 'Bilan mensuel');
    } catch (e) {
      Alert.alert('Export impossible', e instanceof Error ? e.message : 'Réessaie.');
    } finally {
      setBusy(null);
    }
  };

  const sentLabel = sentAt
    ? `Envoyé le ${new Date(sentAt).toLocaleDateString('fr-FR')}`
    : null;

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
              <Text style={{ color: c.text, fontSize: 22, fontWeight: '800' }}>Mon bilan mensuel</Text>
              <Text style={{ color: c.textSecondary, fontSize: 12 }}>
                {savedHint ? 'Brouillon enregistré' : dirty ? 'Modifications en cours…' : (sentLabel ?? 'Brouillon enregistré automatiquement')}
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Pressable onPress={() => void goMonth(-1)} hitSlop={12} accessibilityLabel="Mois précédent">
              <Ionicons name="chevron-back" size={26} color={c.text} />
            </Pressable>
            <Text style={{ color: c.text, fontSize: 18, fontWeight: '800', flex: 1, textAlign: 'center' }}>
              {monthLabel(year, month0)}
            </Text>
            <Pressable onPress={() => void goMonth(1)} hitSlop={12} accessibilityLabel="Mois suivant">
              <Ionicons name="chevron-forward" size={26} color={c.text} />
            </Pressable>
          </View>

          {loading ? (
            <ActivityIndicator size="large" color={c.primary} style={{ marginTop: spacing.lg }} />
          ) : error ? (
            <View style={{ alignItems: 'center', gap: spacing.md, padding: spacing.lg }}>
              <Ionicons name="alert-circle-outline" size={40} color={c.danger} />
              <Text style={{ color: c.text, fontSize: 15, textAlign: 'center' }}>{error}</Text>
              <Pressable onPress={() => void load(year, month0)} hitSlop={12}>
                <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700' }}>Réessayer</Text>
              </Pressable>
            </View>
          ) : (
            <>
              {/* En-tete : rempli automatiquement */}
              <View
                style={{
                  backgroundColor: c.card,
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: c.border,
                  padding: spacing.md,
                  gap: 2,
                }}
              >
                <Text style={{ color: c.primary, fontSize: 13, fontWeight: '800', letterSpacing: 1 }}>BILAN MENSUEL</Text>
                <Text style={{ color: c.textSecondary, fontSize: 13 }}>Ministère de louange et d'adoration</Text>
                <Text style={{ color: c.text, fontSize: 15, marginTop: 6 }}>
                  <Text style={{ fontWeight: '800' }}>Mois : </Text>
                  {monthLabel(year, month0)}
                </Text>
                <Text style={{ color: c.text, fontSize: 15 }}>
                  <Text style={{ fontWeight: '800' }}>Nom : </Text>
                  {profile?.full_name ?? ''}
                </Text>
                <Text style={{ color: c.text, fontSize: 15 }}>
                  <Text style={{ fontWeight: '800' }}>Date : </Text>
                  {todayLabel()}
                </Text>
              </View>

              {/* 1. Realisations : automatique */}
              <Section number="1" title="Réalisations du mois (automatique)">
                {month && month.objectives.length > 0 ? (
                  <>
                    <Text style={{ color: c.text, fontSize: 14 }}>
                      Taux de réussite : <Text style={{ fontWeight: '800' }}>{month.rate === null ? '–' : `${month.rate} %`}</Text>
                      {'  ·  '}Points : <Text style={{ fontWeight: '800' }}>{month.points}</Text>
                    </Text>
                    {attendance && attendance.on_time + attendance.late + attendance.excused + attendance.absent > 0 ? (
                      <Text style={{ color: c.textSecondary, fontSize: 13 }}>
                        Présences : {attendance.on_time} à l'heure, {attendance.late} en retard, {attendance.excused} excusé(s), {attendance.absent} absence(s)
                      </Text>
                    ) : null}
                    {month.objectives.map((o) => (
                      <Text key={o.id} style={{ color: c.text, fontSize: 14 }}>
                        {o.pct !== null && o.pct >= 100 ? '✅' : '•'} {o.title} :{' '}
                        {o.value === null ? '0' : formatValue(o.kind, o.value)} / {formatValue(o.kind, o.target)}
                        {o.pct === null ? '' : ` (${o.pct} %)`}
                      </Text>
                    ))}
                  </>
                ) : (
                  <Text style={{ color: c.textSecondary, fontSize: 14 }}>
                    Aucun objectif défini pour ce mois. Cette partie se remplit automatiquement.
                  </Text>
                )}
              </Section>

              <Section number="2" title="Défis rencontrés">
                <Field label="Les défis du mois" value={form.challenges} onChangeText={update('challenges')} placeholder="Ex : difficulté à être disponible en semaine…" />
                <Field label="Actions mises en place ou envisagées" value={form.actions} onChangeText={update('actions')} placeholder="Ce que tu as fait ou prévois de faire pour les surmonter" />
              </Section>

              <Section number="3" title="Feedback et suggestions">
                <Field label="Points positifs" value={form.positives} onChangeText={update('positives')} placeholder="Ce qui s'est bien passé ce mois-ci" />
                <Field label="Axes d'amélioration" value={form.improvements} onChangeText={update('improvements')} placeholder="Ce qui peut être amélioré" />
                <Field label="Suggestions pour le mois à venir" value={form.suggestions} onChangeText={update('suggestions')} placeholder="Tes idées pour le ministère" />
              </Section>

              <Section number="4" title="Objectifs pour le mois prochain">
                <Field label="Mes objectifs personnels" value={form.next_objectives} onChangeText={update('next_objectives')} placeholder="Ce que tu veux atteindre le mois prochain" />
                <Field label="Comment y parvenir" value={form.next_actions} onChangeText={update('next_actions')} placeholder="En quelques lignes : tes actions concrètes" />
              </Section>

              <Section number="5" title="Prière et engagement">
                <Field label="Sujets de prière" value={form.prayer} onChangeText={update('prayer')} placeholder="Tes sujets de prière et ton engagement" />
              </Section>

              <Pressable
                onPress={() => void send()}
                disabled={busy !== null}
                accessibilityRole="button"
                style={{
                  height: 54,
                  borderRadius: radius.pill,
                  backgroundColor: c.primary,
                  flexDirection: 'row',
                  gap: 8,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: busy !== null ? 0.6 : 1,
                }}
              >
                {busy === 'send' ? (
                  <ActivityIndicator color={c.onPrimary} />
                ) : (
                  <>
                    <Ionicons name="logo-whatsapp" size={22} color={c.onPrimary} />
                    <Text style={{ color: c.onPrimary, fontSize: 16, fontWeight: '800' }}>
                      Envoyer mon bilan (WhatsApp…)
                    </Text>
                  </>
                )}
              </Pressable>

              <Pressable
                onPress={() => void pdf()}
                disabled={busy !== null}
                accessibilityRole="button"
                style={{
                  height: 50,
                  borderRadius: radius.pill,
                  borderWidth: 1.5,
                  borderColor: c.border,
                  flexDirection: 'row',
                  gap: 8,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: busy !== null ? 0.6 : 1,
                }}
              >
                {busy === 'pdf' ? (
                  <ActivityIndicator color={c.primary} />
                ) : (
                  <>
                    <Ionicons name="document-outline" size={20} color={c.primary} />
                    <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>Exporter en PDF</Text>
                  </>
                )}
              </Pressable>

              <Pressable onPress={() => void confirmSent()} disabled={busy !== null} hitSlop={10} style={{ alignItems: 'center' }}>
                <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '700' }}>
                  {sentAt ? 'Marquer à nouveau comme envoyé' : "J'ai déjà envoyé mon bilan autrement"}
                </Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}