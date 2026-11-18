import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../../src/constants/theme';
import {
  ATTENDANCE_STATUSES,
  STATUS_LABELS,
  attendanceLabel,
  deleteActivity,
  fetchActivity,
  fetchAttendance,
  fetchPointsRules,
  kindLabel,
  markAttendance,
  saveActivity,
  type Activity,
  type AttendanceRow,
  type AttendanceStatus,
  type PointsRule,
} from '../../src/lib/activities';
import { formatLongDate } from '../../src/lib/compilations';
import { fetchMembers, type Member } from '../../src/lib/members';
import ActivityExecution from '../../src/components/ActivityExecution';
import { selectIsLeader, useSessionStore } from '../../src/stores/sessionStore';

type Marks = Record<string, AttendanceStatus | null>;

export default function ActivityViewScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const activityId = typeof id === 'string' ? id : '';
  const userId = useSessionStore((s) => s.profile?.id ?? null);
  const isLeader = useSessionStore(selectIsLeader);

  const [activity, setActivity] = useState<Activity | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [rules, setRules] = useState<PointsRule[]>([]);
  const [marks, setMarks] = useState<Marks>({});
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadedOnce = useRef(false);

  const load = useCallback(async () => {
    if (!activityId) return;
    if (!loadedOnce.current) setLoading(true);
    try {
      const [a, att, rl] = await Promise.all([
        fetchActivity(activityId),
        fetchAttendance(activityId),
        fetchPointsRules().catch(() => [] as PointsRule[]),
      ]);
      setActivity(a);
      setAttendance(att);
      setRules(rl);
      if (isLeader) {
        setMembers((await fetchMembers()).filter((m) => m.status === 'active'));
        const next: Marks = {};
        att.forEach((r) => (next[r.member_id] = r.status));
        setMarks(next);
        setDirty(false);
      }
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement impossible.');
    } finally {
      loadedOnce.current = true;
      setLoading(false);
    }
  }, [activityId, isLeader]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const pointsOf = (s: AttendanceStatus) => rules.find((r) => r.status === s)?.points ?? 0;

  const setMark = (memberId: string, status: AttendanceStatus) => {
    setMarks((prev) => ({ ...prev, [memberId]: prev[memberId] === status ? null : status }));
    setDirty(true);
  };

  const allOnTime = () => {
    const next: Marks = { ...marks };
    members.forEach((m) => {
      if (!next[m.id]) next[m.id] = 'on_time';
    });
    setMarks(next);
    setDirty(true);
  };

  const saveMarks = async () => {
    setSaving(true);
    try {
      const payload = members.map((m) => ({ member_id: m.id, status: marks[m.id] ?? null }));
      await markAttendance(activityId, payload);
      if (activity && activity.status === 'planned') {
        await saveActivity({
          id: activity.id,
          title: activity.title,
          kind: activity.kind,
          date: activity.activity_date,
          time: activity.start_time ?? '',
          location: activity.location ?? '',
          notes: activity.notes ?? '',
          leadId: activity.lead_id,
          status: 'done',
        });
      }
      await load();
      Alert.alert('Présences', 'Enregistrées.');
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  };

  const markDone = async () => {
    if (!activity) return;
    try {
      await saveActivity({
        id: activity.id,
        title: activity.title,
        kind: activity.kind,
        date: activity.activity_date,
        time: activity.start_time ?? '',
        location: activity.location ?? '',
        notes: activity.notes ?? '',
        leadId: activity.lead_id,
        status: 'done',
      });
      await load();
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Modification impossible.');
    }
  };

  const confirmDelete = () => {
    Alert.alert('Supprimer', 'Supprimer cette activité ?', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteActivity(activityId);
            router.back();
          } catch (e) {
            Alert.alert('Erreur', e instanceof Error ? e.message : 'Suppression impossible.');
          }
        },
      },
    ]);
  };

  const mine = attendance.find((r) => r.member_id === userId) ?? null;
  const counted = ATTENDANCE_STATUSES.map((s) => ({
    ...s,
    n: Object.values(marks).filter((v) => v === s.value).length,
  }));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top', 'bottom']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md }}>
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
        <Text style={{ color: c.text, fontSize: 20, fontWeight: '800', flex: 1 }} numberOfLines={1}>
          {activity?.title ?? 'Activité'}
        </Text>
        {isLeader && activity ? (
          <>
            <Pressable
              onPress={() => router.push({ pathname: '/activity/edit', params: { id: activityId } })}
              hitSlop={10}
              accessibilityLabel="Modifier"
            >
              <Ionicons name="create-outline" size={24} color={c.primary} />
            </Pressable>
            <Pressable onPress={confirmDelete} hitSlop={10} accessibilityLabel="Supprimer">
              <Ionicons name="trash-outline" size={24} color={c.danger} />
            </Pressable>
          </>
        ) : null}
      </View>

      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={c.primary} />
        </View>
      ) : error || !activity ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, gap: spacing.md }}>
          <Ionicons name="alert-circle-outline" size={40} color={c.danger} />
          <Text style={{ color: c.text, fontSize: 15, textAlign: 'center' }}>{error ?? 'Activité introuvable.'}</Text>
          <Pressable onPress={() => void load()} hitSlop={12}>
            <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700' }}>Réessayer</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={{ padding: spacing.md, paddingTop: 0, gap: spacing.md, paddingBottom: 120 }}>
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
              <Text style={{ color: c.text, fontSize: 16, fontWeight: '700', textTransform: 'capitalize' }}>
                {formatLongDate(activity.activity_date)}
              </Text>
              <Text style={{ color: c.textSecondary, fontSize: 14 }}>
                {kindLabel(activity.kind)} · {STATUS_LABELS[activity.status]}
                {activity.start_time ? ` · ${activity.start_time}` : ''}
              </Text>
              {activity.location ? (
                <Text style={{ color: c.textSecondary, fontSize: 14 }}>Lieu : {activity.location}</Text>
              ) : null}
              {activity.lead_name ? (
                <Text style={{ color: c.text, fontSize: 14, fontWeight: '600' }}>Lead : {activity.lead_name}</Text>
              ) : null}
              {activity.notes ? (
                <Text style={{ color: c.textSecondary, fontSize: 14, marginTop: 4 }}>{activity.notes}</Text>
              ) : null}
            </View>

            <ActivityExecution
              activity={activity}
              userId={userId}
              isLeader={isLeader}
              onChanged={() => void load()}
            />

            {isLeader && activity.status === 'planned' ? (
              <Pressable
                onPress={() => void markDone()}
                accessibilityRole="button"
                style={{
                  height: 48,
                  borderRadius: radius.pill,
                  borderWidth: 1.5,
                  borderColor: c.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: c.primary, fontSize: 15, fontWeight: '800' }}>Marquer comme terminée</Text>
              </Pressable>
            ) : null}

            {!isLeader ? (
              <View
                style={{
                  backgroundColor: c.card,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: c.border,
                  padding: spacing.md,
                  gap: 4,
                }}
              >
                <Text style={{ color: c.textSecondary, fontSize: 13 }}>Ma présence</Text>
                <Text style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>
                  {attendanceLabel(mine?.status)}
                </Text>
                {mine ? (
                  <Text style={{ color: mine.points < 0 ? c.danger : c.primary, fontSize: 14, fontWeight: '700' }}>
                    {mine.points > 0 ? '+' : ''}
                    {mine.points} pt{Math.abs(mine.points) > 1 ? 's' : ''}
                  </Text>
                ) : null}
              </View>
            ) : (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text style={{ color: c.text, fontSize: 18, fontWeight: '800', flex: 1 }}>Présences</Text>
                  <Pressable onPress={allOnTime} hitSlop={10}>
                    <Text style={{ color: c.primary, fontSize: 13, fontWeight: '700' }}>Tous à l'heure</Text>
                  </Pressable>
                </View>
                <Text style={{ color: c.textSecondary, fontSize: 12 }}>
                  {counted.map((s) => `${s.n} ${s.short.toLowerCase()}`).join(' · ')}
                </Text>

                {members.map((m) => {
                  const current = marks[m.id] ?? null;
                  return (
                    <View
                      key={m.id}
                      style={{
                        backgroundColor: c.card,
                        borderRadius: radius.md,
                        borderWidth: 1,
                        borderColor: c.border,
                        padding: spacing.md,
                        gap: spacing.sm,
                      }}
                    >
                      <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }} numberOfLines={1}>
                        {m.full_name}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        {ATTENDANCE_STATUSES.map((s) => {
                          const selected = current === s.value;
                          const pts = pointsOf(s.value);
                          return (
                            <Pressable
                              key={s.value}
                              onPress={() => setMark(m.id, s.value)}
                              accessibilityRole="button"
                              accessibilityState={{ selected }}
                              accessibilityLabel={`${m.full_name} : ${s.label}`}
                              style={{
                                flex: 1,
                                height: 44,
                                borderRadius: radius.md,
                                borderWidth: 1.5,
                                borderColor: selected ? c.primary : c.border,
                                backgroundColor: selected ? c.primary : c.cardElevated,
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Text
                                style={{ color: selected ? c.onPrimary : c.text, fontSize: 12, fontWeight: '800' }}
                                numberOfLines={1}
                              >
                                {s.short}
                              </Text>
                              <Text
                                style={{ color: selected ? c.onPrimary : c.textSecondary, fontSize: 10 }}
                              >
                                {pts > 0 ? '+' : ''}
                                {pts}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  );
                })}
              </>
            )}
          </ScrollView>

          {isLeader ? (
            <View
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                padding: spacing.md,
                borderTopWidth: 1,
                borderTopColor: c.border,
                backgroundColor: c.card,
              }}
            >
              <Pressable
                onPress={() => void saveMarks()}
                disabled={saving || !dirty}
                accessibilityRole="button"
                style={{
                  height: 52,
                  borderRadius: radius.pill,
                  backgroundColor: c.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: saving || !dirty ? 0.5 : 1,
                }}
              >
                {saving ? (
                  <ActivityIndicator color={c.onPrimary} />
                ) : (
                  <Text style={{ color: c.onPrimary, fontSize: 16, fontWeight: '800' }}>
                    Enregistrer les présences
                  </Text>
                )}
              </Pressable>
            </View>
          ) : null}
        </>
      )}
    </SafeAreaView>
  );
}