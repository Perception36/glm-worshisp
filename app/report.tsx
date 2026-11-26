import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../src/constants/theme';
import { monthLabel } from '../src/lib/activities';
import {
  fetchHistory,
  fetchReport,
  formatValue,
  type HistoryRow,
  type MonthReport,
} from '../src/lib/plans';
import { isReportObjective } from '../src/lib/reports';

function Bar({ pct, color, track }: { pct: number | null; color: string; track: string }) {
  return (
    <View style={{ height: 10, borderRadius: 5, backgroundColor: track, overflow: 'hidden' }}>
      <View style={{ height: 10, width: `${Math.max(0, Math.min(100, pct ?? 0))}%`, backgroundColor: color }} />
    </View>
  );
}

function shortMonth(iso: string): string {
  const [y, m] = iso.split('-').map(Number);
  const s = new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' });
  return s.replace('.', '');
}

export default function ReportScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ y?: string; m?: string; member?: string }>();
  const memberId = typeof params.member === 'string' && params.member ? params.member : null;
  const now = new Date();
  const [year, setYear] = useState(Number(params.y) || now.getFullYear());
  const [month0, setMonth0] = useState(
    params.m !== undefined && params.m !== '' && !Number.isNaN(Number(params.m)) ? Number(params.m) : now.getMonth(),
  );
  const [report, setReport] = useState<MonthReport | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadedOnce = useRef(false);

  const load = useCallback(
    async (y = year, m = month0) => {
      if (!loadedOnce.current) setLoading(true);
      try {
        const [r, h] = await Promise.all([fetchReport(y, m, memberId), fetchHistory(memberId, 12)]);
        setReport(r);
        setHistory(h);
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Chargement impossible.');
      } finally {
        loadedOnce.current = true;
        setLoading(false);
      }
    },
    [year, month0, memberId],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const goMonth = (delta: number) => {
    const d = new Date(year, month0 + delta, 1);
    setYear(d.getFullYear());
    setMonth0(d.getMonth());
    void load(d.getFullYear(), d.getMonth());
  };

  const rateColor = (r: number | null) => (r === null ? c.textSecondary : r >= 75 ? c.success : r >= 50 ? c.primary : c.danger);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 }}>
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
            {memberId && report?.member_name ? report.member_name : 'Mon bilan'}
          </Text>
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
          <ActivityIndicator size="large" color={c.primary} style={{ marginTop: spacing.lg }} />
        ) : error || !report ? (
          <View style={{ alignItems: 'center', gap: spacing.md, padding: spacing.lg }}>
            <Ionicons name="alert-circle-outline" size={40} color={c.danger} />
            <Text style={{ color: c.text, fontSize: 15, textAlign: 'center' }}>{error ?? 'Bilan indisponible.'}</Text>
            <Pressable onPress={() => void load()} hitSlop={12}>
              <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700' }}>Réessayer</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {/* Resume */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                backgroundColor: c.card,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: c.border,
                padding: spacing.lg,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.textSecondary, fontSize: 13 }}>Taux de réussite</Text>
                <Text style={{ color: rateColor(report.rate), fontSize: 44, fontWeight: '900' }}>
                  {report.rate === null ? '–' : `${report.rate} %`}
                </Text>
                {report.theme ? (
                  <Text style={{ color: c.accentSoft, fontSize: 13 }} numberOfLines={2}>
                    {report.theme}
                  </Text>
                ) : null}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ color: c.textSecondary, fontSize: 13 }}>Points</Text>
                <Text style={{ color: report.points < 0 ? c.danger : c.primary, fontSize: 32, fontWeight: '900' }}>
                  {report.points}
                </Text>
              </View>
            </View>

            {/* Objectifs */}
            <Text style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>Objectifs du mois</Text>
            {report.objectives.length === 0 ? (
              <Text style={{ color: c.textSecondary, fontSize: 14 }}>
                Aucun objectif défini pour ce mois. Les leaders le font dans « Plan du mois ».
              </Text>
            ) : (
              report.objectives.map((o) => (
                <View
                  key={o.id}
                  style={{
                    backgroundColor: c.card,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: c.border,
                    padding: spacing.md,
                    gap: 8,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Text style={{ color: c.text, fontSize: 15, fontWeight: '700', flex: 1 }}>{o.title}</Text>
                    <Text style={{ color: rateColor(o.pct), fontSize: 16, fontWeight: '900' }}>
                      {o.pct === null ? '–' : `${o.pct} %`}
                    </Text>
                  </View>
                  <Bar pct={o.pct} color={rateColor(o.pct)} track={c.cardElevated} />
                  <Text style={{ color: c.textSecondary, fontSize: 12 }}>
                    {o.value === null ? 'Pas encore de donnée' : formatValue(o.kind, o.value)} sur{' '}
                    {formatValue(o.kind, o.target)} · poids {o.weight}
                  </Text>
                  {o.description ? (
                    <Text style={{ color: c.text, fontSize: 13 }}>{o.description}</Text>
                  ) : null}
                  {o.kind === 'manual' && !memberId && isReportObjective(o.title) ? (
                    <Pressable
                      onPress={() => router.push({ pathname: '/my-report', params: { y: String(year), m: String(month0) } })}
                      accessibilityRole="button"
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                    >
                      <Ionicons name="create-outline" size={18} color={c.primary} />
                      <Text style={{ color: c.primary, fontSize: 14, fontWeight: '800' }}>Rédiger et envoyer mon bilan</Text>
                    </Pressable>
                  ) : o.kind === 'manual' ? (
                    <Pressable
                      onPress={() =>
                        router.push({
                          pathname: '/claim',
                          params: {
                            id: o.id,
                            title: o.title,
                            description: o.description ?? '',
                            y: String(year),
                            m: String(month0),
                            ...(memberId ? { member: memberId, memberName: report.member_name ?? '' } : {}),
                          },
                        })
                      }
                      accessibilityRole="button"
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                    >
                      <Ionicons name={memberId ? 'list-outline' : 'add-circle-outline'} size={18} color={c.primary} />
                      <Text style={{ color: c.primary, fontSize: 14, fontWeight: '800' }}>
                        {memberId ? 'Voir ce qu\'il a enregistré' : "J'ai fait ça"}
                        {o.points_per_unit > 0 ? ` (+${o.points_per_unit} pt)` : ''}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ))
            )}

            {/* Historique */}
            <Text style={{ color: c.text, fontSize: 18, fontWeight: '800', marginTop: spacing.sm }}>
              Évolution sur 12 mois
            </Text>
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
              {history.map((h) => (
                <Pressable
                  key={h.month_start}
                  onPress={() => {
                    const [yy, mm] = h.month_start.split('-').map(Number);
                    setYear(yy);
                    setMonth0(mm - 1);
                    void load(yy, mm - 1);
                  }}
                  accessibilityRole="button"
                  style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
                >
                  <Text style={{ color: c.textSecondary, fontSize: 12, width: 54, textTransform: 'capitalize' }}>
                    {shortMonth(h.month_start)}
                  </Text>
                  <View style={{ flex: 1 }}>
                    <Bar pct={h.rate} color={rateColor(h.rate)} track={c.cardElevated} />
                  </View>
                  <Text style={{ color: c.text, fontSize: 12, fontWeight: '700', width: 44, textAlign: 'right' }}>
                    {h.rate === null ? '–' : `${h.rate} %`}
                  </Text>
                  <Text
                    style={{
                      color: h.points < 0 ? c.danger : c.textSecondary,
                      fontSize: 12,
                      width: 44,
                      textAlign: 'right',
                    }}
                  >
                    {h.points} pt
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}