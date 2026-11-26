import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../src/constants/theme';
import {
  ATTENDANCE_STATUSES,
  fetchPointsRules,
  monthLabel,
  setPointsRule,
  type PointsRule,
} from '../src/lib/activities';
import { fetchRanking, type RankingRow } from '../src/lib/plans';
import { selectIsLeader, useSessionStore } from '../src/stores/sessionStore';

export default function ScoresScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const isLeader = useSessionStore(selectIsLeader);
  const params = useLocalSearchParams<{ y?: string; m?: string }>();
  const now = new Date();
  const [year, setYear] = useState(Number(params.y) || now.getFullYear());
  const [month0, setMonth0] = useState(
    params.m !== undefined && params.m !== '' && !Number.isNaN(Number(params.m)) ? Number(params.m) : now.getMonth(),
  );
  const [scores, setScores] = useState<RankingRow[]>([]);
  const [rules, setRules] = useState<PointsRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadedOnce = useRef(false);

  const load = useCallback(
    async (y = year, m = month0) => {
      if (!loadedOnce.current) setLoading(true);
      try {
        const [s, r] = await Promise.all([fetchRanking(y, m), fetchPointsRules()]);
        setScores(s);
        setRules(r);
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
    void load(d.getFullYear(), d.getMonth());
  };

  const changeRule = async (rule: PointsRule, delta: number) => {
    const next = rule.points + delta;
    if (next < -20 || next > 20) return;
    setRules((prev) => prev.map((r) => (r.status === rule.status ? { ...r, points: next } : r)));
    try {
      await setPointsRule(rule.status, next);
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Modification impossible.');
      void load();
    }
  };

  if (!isLeader) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: c.text, fontSize: 16 }}>Réservé aux leaders.</Text>
      </SafeAreaView>
    );
  }

  const medal = (i: number) => (i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}`);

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
          <Text style={{ color: c.text, fontSize: 22, fontWeight: '800' }}>Classement</Text>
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
        ) : error ? (
          <View style={{ alignItems: 'center', gap: spacing.md, padding: spacing.lg }}>
            <Ionicons name="alert-circle-outline" size={40} color={c.danger} />
            <Text style={{ color: c.text, fontSize: 15, textAlign: 'center' }}>{error}</Text>
            <Pressable onPress={() => void load()} hitSlop={12}>
              <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700' }}>Réessayer</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {scores.map((s, i) => (
              <Pressable
                key={s.member_id}
                onPress={() =>
                  router.push({
                    pathname: '/report',
                    params: { y: String(year), m: String(month0), member: s.member_id },
                  })
                }
                accessibilityRole="button"
                accessibilityLabel={`Bilan de ${s.full_name}`}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  backgroundColor: c.card,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: c.border,
                  padding: spacing.md,
                  opacity: pressed ? 0.85 : 1,
                })}
              >
                <Text style={{ color: c.textSecondary, fontSize: 18, fontWeight: '800', width: 34, textAlign: 'center' }}>
                  {medal(i)}
                </Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }} numberOfLines={1}>
                    {s.full_name}
                  </Text>
                  <Text style={{ color: c.textSecondary, fontSize: 12, marginTop: 2 }}>
                    {s.on_time} à l'heure · {s.late} retard · {s.excused} excusé · {s.absent} absence
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ color: c.primary, fontSize: 18, fontWeight: '900' }}>
                    {s.rate === null ? '–' : `${s.rate} %`}
                  </Text>
                  <Text style={{ color: s.points < 0 ? c.danger : c.textSecondary, fontSize: 12 }}>
                    {s.points} pt
                  </Text>
                </View>
              </Pressable>
            ))}
            {scores.length === 0 ? (
              <Text style={{ color: c.textSecondary, fontSize: 15, textAlign: 'center', padding: spacing.lg }}>
                Aucune donnée pour ce mois.
              </Text>
            ) : null}

            <Text style={{ color: c.text, fontSize: 18, fontWeight: '800', marginTop: spacing.md }}>
              Grille de points
            </Text>
            <Text style={{ color: c.textSecondary, fontSize: 12 }}>
              Un changement s'applique aux prochaines présences enregistrées, pas à celles déjà faites.
            </Text>
            {rules.map((r) => {
              const label = ATTENDANCE_STATUSES.find((s) => s.value === r.status)?.label ?? r.status;
              return (
                <View
                  key={r.status}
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
                  <Text style={{ color: c.text, fontSize: 15, fontWeight: '700', flex: 1 }}>{label}</Text>
                  <Pressable
                    onPress={() => void changeRule(r, -1)}
                    hitSlop={8}
                    accessibilityLabel={`Moins pour ${label}`}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 20,
                      backgroundColor: c.cardElevated,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="remove" size={20} color={c.text} />
                  </Pressable>
                  <Text style={{ color: c.text, fontSize: 18, fontWeight: '800', minWidth: 36, textAlign: 'center' }}>
                    {r.points > 0 ? '+' : ''}
                    {r.points}
                  </Text>
                  <Pressable
                    onPress={() => void changeRule(r, 1)}
                    hitSlop={8}
                    accessibilityLabel={`Plus pour ${label}`}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 20,
                      backgroundColor: c.cardElevated,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="add" size={20} color={c.text} />
                  </Pressable>
                </View>
              );
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}