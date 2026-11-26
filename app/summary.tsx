import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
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
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../src/constants/theme';
import { monthLabel } from '../src/lib/activities';
import { buildMonthlySummary, buildSummaryText, type MonthlySummary } from '../src/lib/summary';
import { exportPdf } from '../src/lib/pdf';
import { buildPlainHtml, fetchReportsStatus, type ReportStatusRow } from '../src/lib/reports';
import { selectIsLeader, useSessionStore } from '../src/stores/sessionStore';

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  const { colors: c } = useTheme();
  return (
    <View
      style={{
        flexBasis: '47%',
        flexGrow: 1,
        backgroundColor: c.card,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: c.border,
        padding: spacing.md,
        gap: 2,
      }}
    >
      <Text style={{ color: c.textSecondary, fontSize: 12 }}>{label}</Text>
      <Text style={{ color: c.primary, fontSize: 26, fontWeight: '900' }}>{value}</Text>
      {hint ? <Text style={{ color: c.textSecondary, fontSize: 12 }}>{hint}</Text> : null}
    </View>
  );
}

function NotesField({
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
        style={{
          minHeight: 80,
          color: c.text,
          fontSize: 15,
          backgroundColor: c.card,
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

export default function SummaryScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const isLeader = useSessionStore(selectIsLeader);
  const params = useLocalSearchParams<{ y?: string; m?: string }>();
  const now = new Date();
  const [year, setYear] = useState(Number(params.y) || now.getFullYear());
  const [month0, setMonth0] = useState(
    params.m !== undefined && params.m !== '' && !Number.isNaN(Number(params.m)) ? Number(params.m) : now.getMonth(),
  );
  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [reportsStatus, setReportsStatus] = useState<ReportStatusRow[] | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [positives, setPositives] = useState('');
  const [improvements, setImprovements] = useState('');
  const [includeRanking, setIncludeRanking] = useState(false);
  const [includeStruggling, setIncludeStruggling] = useState(false);
  const loadedOnce = useRef(false);

  const load = useCallback(
    async (y = year, m = month0) => {
      if (!loadedOnce.current) setLoading(true);
      try {
        setSummary(await buildMonthlySummary(y, m));
        setReportsStatus(await fetchReportsStatus(y, m).catch(() => null));
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Chargement impossible.');
      } finally {
        loadedOnce.current = true;
        setLoading(false);
      }
    },
    [year, month0],
  );

  useFocusEffect(
    useCallback(() => {
      if (isLeader) void load();
    }, [load, isLeader]),
  );

  const goMonth = (delta: number) => {
    const d = new Date(year, month0 + delta, 1);
    setYear(d.getFullYear());
    setMonth0(d.getMonth());
    loadedOnce.current = false;
    setLoading(true);
    void load(d.getFullYear(), d.getMonth());
  };

  const text = summary
    ? buildSummaryText(summary, { positives, improvements, includeRanking, includeStruggling })
    : '';

  const share = async () => {
    try {
      await Share.share({ message: text });
    } catch {
      Alert.alert('Partage', 'Impossible de partager le bilan.');
    }
  };

  const exportSummaryPdf = async () => {
    setPdfBusy(true);
    try {
      await exportPdf(buildPlainHtml(`Bilan du mois de ${monthLabel(year, month0)}`, text), 'Bilan du mois');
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
            <Text style={{ color: c.text, fontSize: 22, fontWeight: '800' }}>Bilan du mois</Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Pressable onPress={() => goMonth(-1)} hitSlop={12} accessibilityLabel="Mois précédent">
              <Ionicons name="chevron-back" size={26} color={c.text} />
            </Pressable>
            <Text style={{ color: c.text, fontSize: 18, fontWeight: '800', flex: 1, textAlign: 'center' }}>
              {monthLabel(year, month0)}
            </Text>
            <Pressable onPress={() => goMonth(1)} hitSlop={12} accessibilityLabel="Mois suivant">
              <Ionicons name="chevron-forward" size={26} color={c.text} />
            </Pressable>
          </View>

          {loading ? (
            <View style={{ alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg }}>
              <ActivityIndicator size="large" color={c.primary} />
              <Text style={{ color: c.textSecondary, fontSize: 13 }}>Calcul du bilan…</Text>
            </View>
          ) : error || !summary ? (
            <View style={{ alignItems: 'center', gap: spacing.md, padding: spacing.lg }}>
              <Ionicons name="alert-circle-outline" size={40} color={c.danger} />
              <Text style={{ color: c.text, fontSize: 15, textAlign: 'center' }}>{error ?? 'Bilan indisponible.'}</Text>
              <Pressable onPress={() => void load()} hitSlop={12}>
                <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700' }}>Réessayer</Text>
              </Pressable>
            </View>
          ) : (
            <>
              {/* Tableau de bord */}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                <Stat
                  label="Taux de réussite moyen"
                  value={summary.avgRate === null ? '–' : `${summary.avgRate} %`}
                  hint={`${summary.membersWithData} / ${summary.membersTotal} membres avec données`}
                />
                <Stat
                  label="Présence moyenne"
                  value={summary.attendanceRate === null ? '–' : `${summary.attendanceRate} %`}
                />
                <Stat
                  label="Activités tenues"
                  value={String(summary.activitiesDone)}
                  hint={`${summary.services} culte(s) · ${summary.rehearsals} répétition(s)`}
                />
                <Stat
                  label="Groupe en tête"
                  value={summary.bestGroup ? summary.bestGroup.name : '–'}
                  hint={summary.bestGroup ? `${summary.bestGroup.avg_rate} %` : undefined}
                />
              </View>

              {summary.objectiveAverages.length > 0 ? (
                <View
                  style={{
                    backgroundColor: c.card,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: c.border,
                    padding: spacing.md,
                    gap: spacing.sm,
                  }}
                >
                  <Text style={{ color: c.text, fontSize: 16, fontWeight: '800' }}>Objectifs : moyenne des membres</Text>
                  {summary.objectiveAverages.map((o) => (
                    <View key={o.title} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <Text style={{ color: c.text, fontSize: 14, flex: 1 }} numberOfLines={2}>
                        {o.title}
                      </Text>
                      <Text
                        style={{
                          color: o.avg >= 70 ? c.success : o.avg >= 50 ? c.primary : c.danger,
                          fontSize: 15,
                          fontWeight: '900',
                        }}
                      >
                        {o.avg} %
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}

              {summary.struggling.length > 0 ? (
                <View
                  style={{
                    backgroundColor: c.card,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: c.border,
                    padding: spacing.md,
                    gap: 6,
                  }}
                >
                  <Text style={{ color: c.text, fontSize: 16, fontWeight: '800' }}>À encourager (moins de 50 %)</Text>
                  {summary.struggling.map((r) => (
                    <Pressable
                      key={r.member_id}
                      onPress={() =>
                        router.push({
                          pathname: '/report',
                          params: { y: String(year), m: String(month0), member: r.member_id },
                        })
                      }
                      style={{ flexDirection: 'row', alignItems: 'center' }}
                    >
                      <Text style={{ color: c.text, fontSize: 14, flex: 1 }}>{r.full_name}</Text>
                      <Text style={{ color: c.danger, fontSize: 14, fontWeight: '800' }}>{r.rate} %</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {reportsStatus ? (
                <View
                  style={{
                    backgroundColor: c.card,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: c.border,
                    padding: spacing.md,
                    gap: 6,
                  }}
                >
                  <Text style={{ color: c.text, fontSize: 16, fontWeight: '800' }}>
                    Bilans mensuels reçus : {reportsStatus.filter((r) => r.sent_at).length} / {reportsStatus.length}
                  </Text>
                  {reportsStatus.map((r) => (
                    <View key={r.member_id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <Ionicons
                        name={r.sent_at ? 'checkmark-circle' : 'ellipse-outline'}
                        size={18}
                        color={r.sent_at ? c.success : c.textSecondary}
                      />
                      <Text style={{ color: c.text, fontSize: 14, flex: 1 }}>{r.full_name}</Text>
                      <Text style={{ color: c.textSecondary, fontSize: 12 }}>
                        {r.sent_at ? new Date(r.sent_at).toLocaleDateString('fr-FR') : 'pas encore'}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}

              {/* Texte a partager */}
              <Text style={{ color: c.text, fontSize: 18, fontWeight: '800', marginTop: spacing.sm }}>
                Texte à partager
              </Text>
              <NotesField
                label="Points positifs à ajouter (un par ligne)"
                value={positives}
                onChangeText={setPositives}
                placeholder="Ex : Bonne ambiance pendant le culte spécial"
              />
              <NotesField
                label="Points à améliorer à ajouter (un par ligne)"
                value={improvements}
                onChangeText={setImprovements}
                placeholder="Ex : Envoi des rapports"
              />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <Text style={{ color: c.text, fontSize: 14, flex: 1 }}>Inclure les 3 meilleurs ministres</Text>
                <Switch
                  value={includeRanking}
                  onValueChange={setIncludeRanking}
                  trackColor={{ true: c.primary, false: c.border }}
                  thumbColor={c.text}
                />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <Text style={{ color: c.text, fontSize: 14, flex: 1 }}>Nommer les membres à encourager</Text>
                <Switch
                  value={includeStruggling}
                  onValueChange={setIncludeStruggling}
                  trackColor={{ true: c.primary, false: c.border }}
                  thumbColor={c.text}
                />
              </View>

              <View
                style={{
                  backgroundColor: c.card,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: c.border,
                  padding: spacing.md,
                }}
              >
                <Text selectable style={{ color: c.text, fontSize: 14, lineHeight: 21 }}>
                  {text}
                </Text>
              </View>

              <Pressable
                onPress={() => void share()}
                accessibilityRole="button"
                style={{
                  height: 52,
                  borderRadius: radius.pill,
                  backgroundColor: c.primary,
                  flexDirection: 'row',
                  gap: 8,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="share-social-outline" size={20} color={c.onPrimary} />
                <Text style={{ color: c.onPrimary, fontSize: 16, fontWeight: '800' }}>Partager (WhatsApp…)</Text>
              </Pressable>

              <Pressable
                onPress={() => void exportSummaryPdf()}
                disabled={pdfBusy}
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
                  opacity: pdfBusy ? 0.6 : 1,
                }}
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
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}