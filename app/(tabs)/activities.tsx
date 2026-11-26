import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../../src/constants/theme';
import {
  STATUS_LABELS,
  createWeek,
  fetchActivities,
  fetchMonthlyScores,
  kindLabel,
  monthLabel,
  type Activity,
  type MonthlyScore,
} from '../../src/lib/activities';
import { toIsoDate } from '../../src/lib/compilations';
import { selectIsLeader, useSessionStore } from '../../src/stores/sessionStore';

function dayParts(iso: string): { day: string; weekday: string } {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return {
    day: String(d),
    weekday: date.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', ''),
  };
}

export default function ActivitiesScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const userId = useSessionStore((s) => s.profile?.id ?? null);
  const isLeader = useSessionStore(selectIsLeader);

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month0, setMonth0] = useState(now.getMonth());
  const [activities, setActivities] = useState<Activity[]>([]);
  const [myScore, setMyScore] = useState<MonthlyScore | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadedOnce = useRef(false);

  const load = useCallback(
    async (mode: 'first' | 'silent' | 'refresh', y = year, m = month0) => {
      if (mode === 'first') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      try {
        const [acts, scores] = await Promise.all([
          fetchActivities(y, m),
          fetchMonthlyScores(y, m).catch(() => [] as MonthlyScore[]),
        ]);
        setActivities(acts);
        setMyScore(scores.find((s) => s.member_id === userId) ?? null);
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Chargement impossible.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [year, month0, userId],
  );

  useFocusEffect(
    useCallback(() => {
      void load(loadedOnce.current ? 'silent' : 'first');
      loadedOnce.current = true;
    }, [load]),
  );

  const goMonth = (delta: number) => {
    const d = new Date(year, month0 + delta, 1);
    setYear(d.getFullYear());
    setMonth0(d.getMonth());
    void load('first', d.getFullYear(), d.getMonth());
  };

  const addWeek = () => {
    const base = new Date(year, month0, 1);
    const today = new Date();
    const ref = today.getFullYear() === year && today.getMonth() === month0 ? today : base;
    Alert.alert(
      'Créer la semaine',
      'Ajouter le mercredi, le vendredi et le dimanche de la semaine en cours dans ce mois ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Créer',
          onPress: async () => {
            try {
              const n = await createWeek(toIsoDate(ref));
              Alert.alert('Semaine', n > 0 ? `${n} activité(s) créée(s).` : 'Cette semaine existe déjà.');
              void load('silent');
            } catch (e) {
              Alert.alert('Erreur', e instanceof Error ? e.message : 'Création impossible.');
            }
          },
        },
      ],
    );
  };

  const renderItem = ({ item }: { item: Activity }) => {
    const { day, weekday } = dayParts(item.activity_date);
    const cancelled = item.status === 'cancelled';
    return (
      <Pressable
        onPress={() => router.push({ pathname: '/activity/view', params: { id: item.id } })}
        accessibilityRole="button"
        accessibilityLabel={`Ouvrir ${item.title}`}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          backgroundColor: c.card,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: c.border,
          padding: spacing.md,
          opacity: pressed ? 0.85 : cancelled ? 0.55 : 1,
        })}
      >
        <View
          style={{
            width: 54,
            height: 58,
            borderRadius: radius.md,
            backgroundColor: c.cardElevated,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ color: c.primary, fontSize: 22, fontWeight: '900' }}>{day}</Text>
          <Text style={{ color: c.textSecondary, fontSize: 12, textTransform: 'capitalize' }}>{weekday}</Text>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={{ color: c.textSecondary, fontSize: 13 }} numberOfLines={1}>
            {kindLabel(item.kind)}
            {item.start_time ? ` · ${item.start_time}` : ''}
            {item.lead_name ? ` · Lead : ${item.lead_name}` : ''}
          </Text>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <View
              style={{
                borderRadius: radius.pill,
                backgroundColor: c.cardElevated,
                paddingHorizontal: 8,
                paddingVertical: 2,
              }}
            >
              <Text
                style={{
                  color: item.status === 'done' ? c.success : cancelled ? c.danger : c.accentSoft,
                  fontSize: 11,
                  fontWeight: '800',
                }}
              >
                {STATUS_LABELS[item.status].toUpperCase()}
              </Text>
            </View>
            {item.compilation_id ? (
              <Ionicons name="musical-notes" size={14} color={c.accentSoft} />
            ) : null}
          </View>
        </View>
        <Ionicons name="chevron-forward" size={20} color={c.textSecondary} />
      </Pressable>
    );
  };

  const ActionButton = ({
    icon,
    label,
    onPress,
  }: {
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    onPress: () => void;
  }) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: 40,
        paddingHorizontal: spacing.md,
        borderRadius: radius.pill,
        backgroundColor: c.cardElevated,
        borderWidth: 1,
        borderColor: c.border,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Ionicons name={icon} size={18} color={c.primary} />
      <Text style={{ color: c.text, fontSize: 13, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );

  const header = (
    <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable onPress={() => goMonth(-1)} hitSlop={12} accessibilityLabel="Mois précédent">
          <Ionicons name="chevron-back" size={26} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 20, fontWeight: '800', flex: 1, textAlign: 'center' }}>
          {monthLabel(year, month0)}
        </Text>
        <Pressable onPress={() => goMonth(1)} hitSlop={12} accessibilityLabel="Mois suivant">
          <Ionicons name="chevron-forward" size={26} color={c.text} />
        </Pressable>
      </View>

      <View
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
          <Text style={{ color: c.textSecondary, fontSize: 13 }}>Mon score du mois</Text>
          <Text style={{ color: c.textSecondary, fontSize: 12, marginTop: 2 }}>
            {myScore
              ? `${myScore.on_time} à l'heure · ${myScore.late} retard · ${myScore.absent} absence`
              : 'Aucune présence enregistrée'}
          </Text>
        </View>
        <Text style={{ color: c.primary, fontSize: 30, fontWeight: '900' }}>
          {myScore ? myScore.points : 0}
          <Text style={{ fontSize: 14, fontWeight: '700' }}> pts</Text>
        </Text>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <ActionButton
          icon="flag-outline"
          label="Plan du mois"
          onPress={() => router.push({ pathname: '/plan', params: { y: String(year), m: String(month0) } })}
        />
        <ActionButton
          icon="stats-chart-outline"
          label="Mon bilan"
          onPress={() => router.push({ pathname: '/report', params: { y: String(year), m: String(month0) } })}
        />
        <ActionButton
          icon="people-outline"
          label="Groupes"
          onPress={() => router.push({ pathname: '/groups', params: { y: String(year), m: String(month0) } })}
        />
      </View>

      {isLeader ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <ActionButton icon="add" label="Nouvelle activité" onPress={() => router.push('/activity/edit')} />
          <ActionButton icon="calendar-outline" label="Créer la semaine" onPress={addWeek} />
          <ActionButton
            icon="document-text-outline"
            label="Bilan du mois"
            onPress={() => router.push({ pathname: '/summary', params: { y: String(year), m: String(month0) } })}
          />
          <ActionButton
            icon="trophy-outline"
            label="Classement"
            onPress={() => router.push({ pathname: '/scores', params: { y: String(year), m: String(month0) } })}
          />
        </View>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top']}>
      <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.md }}>
        <Text style={{ color: c.text, fontSize: 26, fontWeight: '800' }}>Activités</Text>
      </View>

      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={c.primary} />
        </View>
      ) : error && activities.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, gap: spacing.md }}>
          <Ionicons name="alert-circle-outline" size={40} color={c.danger} />
          <Text style={{ color: c.text, fontSize: 15, textAlign: 'center' }}>{error}</Text>
          <Pressable onPress={() => void load('first')} hitSlop={12}>
            <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700' }}>Réessayer</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={activities}
          keyExtractor={(a) => a.id}
          renderItem={renderItem}
          ListHeaderComponent={header}
          contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.sm + 2, flexGrow: 1 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load('refresh')}
              tintColor={c.primary}
              colors={[c.primary]}
              progressBackgroundColor={c.card}
            />
          }
          ListEmptyComponent={
            <View style={{ alignItems: 'center', padding: spacing.lg, gap: spacing.sm }}>
              <Ionicons name="calendar-outline" size={44} color={c.textSecondary} />
              <Text style={{ color: c.text, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>
                Aucune activité ce mois-ci
              </Text>
              <Text style={{ color: c.textSecondary, fontSize: 14, textAlign: 'center' }}>
                {isLeader
                  ? 'Touche « Créer la semaine » ou « Nouvelle activité ».'
                  : 'Les leaders ajouteront bientôt les activités.'}
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}