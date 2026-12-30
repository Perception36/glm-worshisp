import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import type { ComponentProps } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../../src/constants/theme';
import { fetchHome, type HomeData } from '../../src/lib/home';
import { formatLongDate, programLabel, toIsoDate } from '../../src/lib/compilations';
import { monthLabel } from '../../src/lib/activities';
import { formatValue, logProgress, type MonthReport } from '../../src/lib/plans';
import { isReportObjective } from '../../src/lib/reports';
import { CategoryPill, RhythmPill } from '../../src/components/SongPills';
import { useNotificationStore } from '../../src/stores/notificationStore';
import {
  selectCanManageLibrary,
  selectIsLeader,
  useSessionStore,
} from '../../src/stores/sessionStore';

type IconName = ComponentProps<typeof Ionicons>['name'];

function greeting(): string {
  const h = new Date().getHours();
  return h < 5 || h >= 18 ? 'Bonsoir' : 'Bonjour';
}

function SectionTitle({ children }: { children: string }) {
  const { colors: c } = useTheme();
  return (
    <Text style={{ color: c.text, fontSize: 18, fontWeight: '800', marginTop: spacing.sm }}>
      {children}
    </Text>
  );
}

/** Rappel des objectifs du mois : taux, points et ce qu'il reste a faire. */
function MyMonthCard({
  report,
  isLeader,
  onOpenReport,
  onOpenPlan,
  onOpenMyReport,
  onLogged,
}: {
  report: MonthReport | null;
  isLeader: boolean;
  onOpenReport: () => void;
  onOpenPlan: () => void;
  onOpenMyReport: () => void;
  onLogged: () => void;
}) {
  const { colors: c } = useTheme();
  const [busyId, setBusyId] = useState<string | null>(null);
  const now = new Date();

  if (!report || report.objectives.length === 0) {
    if (!isLeader) return null;
    return (
      <ActionCard
        icon="flag-outline"
        tone="primary"
        title="Aucun objectif pour ce mois"
        hint="Définis le plan du mois pour que les ministres aient du travail à faire."
        onPress={onOpenPlan}
      />
    );
  }

  const todo = report.objectives
    .filter((o) => o.pct === null || o.pct < 100)
    .sort((a, b) => (a.pct ?? -1) - (b.pct ?? -1))
    .slice(0, 4);
  const done = report.objectives.length - report.objectives.filter((o) => o.pct === null || o.pct < 100).length;
  const rate = report.rate;
  const rateColor = rate === null ? c.textSecondary : rate >= 75 ? c.success : rate >= 50 ? c.primary : c.danger;

  const confirmLog = (id: string, title: string) => {
    Alert.alert("J'ai fait", `Envoyer pour validation, 1 fois : « ${title} » ? Un leader devra la valider.`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Envoyer',
        onPress: () => {
          setBusyId(id);
          void logProgress(id, 1, '', toIsoDate(new Date()))
            .then(() => {
              Alert.alert('Envoyé', 'Ta déclaration sera comptée quand un leader l\'aura validée.');
              onLogged();
            })
            .catch((e) => Alert.alert('Envoi impossible', e instanceof Error ? e.message : 'Réessaie.'))
            .finally(() => setBusyId(null));
        },
      },
    ]);
  };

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
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.textSecondary, fontSize: 12 }}>
            Mes objectifs · {monthLabel(now.getFullYear(), now.getMonth())}
          </Text>
          <Text style={{ color: rateColor, fontSize: 34, fontWeight: '900' }}>
            {rate === null ? '–' : `${rate} %`}
          </Text>
          <Text style={{ color: c.textSecondary, fontSize: 12 }}>
            {done}/{report.objectives.length} atteints · {report.points} pt
          </Text>
        </View>
        <Pressable onPress={onOpenReport} hitSlop={10} accessibilityRole="button">
          <Text style={{ color: c.primary, fontSize: 14, fontWeight: '800' }}>Voir tout</Text>
        </Pressable>
      </View>

      {todo.length === 0 ? (
        <Text style={{ color: c.success, fontSize: 14, fontWeight: '700' }}>
          Bravo, tous tes objectifs du mois sont atteints !
        </Text>
      ) : (
        todo.map((o) => (
          <View key={o.id} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Text style={{ color: c.text, fontSize: 14, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                {o.title}
              </Text>
              <Text style={{ color: c.textSecondary, fontSize: 12 }}>
                {o.value === null ? '0' : formatValue(o.kind, o.value)} / {formatValue(o.kind, o.target)}
              </Text>
              {o.kind === 'manual' && isReportObjective(o.title) ? (
                <Pressable
                  onPress={onOpenMyReport}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Rédiger mon bilan mensuel"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    borderRadius: radius.pill,
                    backgroundColor: c.primary,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}
                >
                  <Ionicons name="create-outline" size={14} color={c.onPrimary} />
                  <Text style={{ color: c.onPrimary, fontSize: 12, fontWeight: '800' }}>Rédiger</Text>
                </Pressable>
              ) : o.kind === 'manual' ? (
                <Pressable
                  onPress={() => confirmLog(o.id, o.title)}
                  disabled={busyId === o.id}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`J'ai fait : ${o.title}`}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    borderRadius: radius.pill,
                    backgroundColor: c.primary,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    opacity: busyId === o.id ? 0.6 : 1,
                  }}
                >
                  <Ionicons name="add" size={14} color={c.onPrimary} />
                  <Text style={{ color: c.onPrimary, fontSize: 12, fontWeight: '800' }}>J'ai fait</Text>
                </Pressable>
              ) : null}
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: c.cardElevated, overflow: 'hidden' }}>
              <View
                style={{
                  height: 6,
                  width: `${Math.max(0, Math.min(100, o.pct ?? 0))}%`,
                  backgroundColor: c.primary,
                }}
              />
            </View>
          </View>
        ))
      )}
    </View>
  );
}

/** Carte d'action : quelque chose qui attend l'utilisateur. */
function ActionCard({
  icon,
  title,
  hint,
  tone,
  onPress,
}: {
  icon: IconName;
  title: string;
  hint: string;
  tone: 'primary' | 'danger';
  onPress: () => void;
}) {
  const { colors: c } = useTheme();
  const color = tone === 'danger' ? c.danger : c.primary;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        backgroundColor: c.cardElevated,
        borderRadius: radius.md,
        borderLeftWidth: 4,
        borderLeftColor: color,
        padding: spacing.md,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Ionicons name={icon} size={26} color={color} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.text, fontSize: 15, fontWeight: '800' }}>{title}</Text>
        <Text style={{ color: c.textSecondary, fontSize: 13, marginTop: 2 }}>{hint}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={c.textSecondary} />
    </Pressable>
  );
}

/** Raccourci vers un ecran. */
function Tile({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  const { colors: c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flexBasis: '47%',
        flexGrow: 1,
        alignItems: 'center',
        gap: spacing.sm,
        backgroundColor: c.card,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: c.border,
        paddingVertical: spacing.lg,
        paddingHorizontal: spacing.sm,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          backgroundColor: c.cardElevated,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={24} color={c.primary} />
      </View>
      <Text style={{ color: c.text, fontSize: 14, fontWeight: '700', textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
}

export default function HomeScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const profile = useSessionStore((s) => s.profile);
  const isLeader = useSessionStore(selectIsLeader);
  const canManage = useSessionStore(selectCanManageLibrary);
  const unread = useNotificationStore((s) => s.unread);
  const refreshUnread = useNotificationStore((s) => s.refresh);

  const [data, setData] = useState<HomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadedOnce = useRef(false);

  const userId = profile?.id ?? null;
  const firstName = (profile?.full_name ?? '').trim().split(/\s+/)[0] || 'toi';

  const load = useCallback(
    async (mode: 'first' | 'silent' | 'refresh') => {
      if (!userId) return;
      if (mode === 'first') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      try {
        setData(await fetchHome(userId, canManage));
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Chargement impossible.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId, canManage],
  );

  // a chaque retour sur l'accueil, les chiffres se mettent a jour
  useFocusEffect(
    useCallback(() => {
      void load(loadedOnce.current ? 'silent' : 'first');
      void refreshUnread();
      loadedOnce.current = true;
    }, [load, refreshUnread]),
  );

  const today = new Date().toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xl * 2, gap: spacing.md }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load('refresh')}
            tintColor={c.primary}
            colors={[c.primary]}
            progressBackgroundColor={c.card}
          />
        }
      >
        {/* Salutation */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Image
            source={require('../../assets/images/glm-worship-logo-512.png')}
            style={{ width: 56, height: 56 }}
            resizeMode="contain"
            accessibilityLabel="Logo GLM Worship"
          />
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontSize: 22, fontWeight: '800' }} numberOfLines={1}>
              {greeting()}, {firstName}
            </Text>
            <Text
              style={{ color: c.textSecondary, fontSize: 13, marginTop: 2, textTransform: 'capitalize' }}
            >
              {today}
            </Text>
          </View>
          <Pressable
            onPress={() => router.push('/notifications' as never)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={unread > 0 ? `Notifications, ${unread} non lues` : 'Notifications'}
            style={{
              width: 42,
              height: 42,
              borderRadius: 21,
              backgroundColor: c.cardElevated,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={unread > 0 ? 'notifications' : 'notifications-outline'} size={22} color={c.text} />
            {unread > 0 ? (
              <View
                style={{
                  position: 'absolute',
                  top: -2,
                  right: -2,
                  minWidth: 18,
                  height: 18,
                  borderRadius: 9,
                  paddingHorizontal: 4,
                  backgroundColor: c.danger,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '900' }}>
                  {unread > 99 ? '99+' : unread}
                </Text>
              </View>
            ) : null}
          </Pressable>
          <View
            style={{
              borderRadius: radius.pill,
              backgroundColor: c.cardElevated,
              paddingHorizontal: spacing.md,
              paddingVertical: 4,
            }}
          >
            <Text style={{ color: isLeader ? c.primary : c.accentSoft, fontSize: 11, fontWeight: '800' }}>
              {isLeader ? 'LEADER' : 'MINISTRE'}
            </Text>
          </View>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={c.primary} style={{ marginTop: spacing.xl }} />
        ) : error && !data ? (
          <View style={{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl }}>
            <Ionicons name="alert-circle-outline" size={40} color={c.danger} />
            <Text style={{ color: c.text, fontSize: 15, textAlign: 'center' }}>{error}</Text>
            <Pressable onPress={() => void load('first')} hitSlop={12}>
              <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700' }}>Réessayer</Text>
            </Pressable>
          </View>
        ) : data ? (
          <>
            {/* Rappel des objectifs du mois */}
            <MyMonthCard
              report={data.myMonth}
              isLeader={isLeader}
              onOpenReport={() => router.push('/report')}
              onOpenPlan={() => router.push('/plan')}
              onOpenMyReport={() => router.push('/my-report')}
              onLogged={() => void load('silent')}
            />

            {/* Bilan personnel du mois : toujours accessible */}
            <ActionCard
              icon="document-text-outline"
              tone="primary"
              title="Rédiger mon bilan du mois"
              hint="Fais ton bilan personnel et envoie-le à tes leaders."
              onPress={() => router.push('/my-report')}
            />

            {/* Ce qui attend l'utilisateur */}
            {canManage && data.pendingToReview > 0 ? (
              <ActionCard
                icon="checkmark-done-outline"
                tone="primary"
                title={`${data.pendingToReview} ${plural(data.pendingToReview, 'chant à valider', 'chants à valider')}`}
                hint="Lis les paroles, écoute l'audio, puis valide ou refuse."
                onPress={() => router.push('/song/proposals')}
              />
            ) : null}
            {data.myRejected > 0 ? (
              <ActionCard
                icon="create-outline"
                tone="danger"
                title={`${data.myRejected} ${plural(data.myRejected, 'chant refusé à corriger', 'chants refusés à corriger')}`}
                hint="Lis le motif, corrige, puis renvoie-le aux leaders."
                onPress={() => router.push('/song/proposals')}
              />
            ) : null}
            {data.myPending > 0 ? (
              <ActionCard
                icon="time-outline"
                tone="primary"
                title={`${data.myPending} ${plural(data.myPending, 'chant en attente', 'chants en attente')} de validation`}
                hint="Tes propositions seront bientôt examinées."
                onPress={() => router.push('/song/proposals')}
              />
            ) : null}

            {data.pendingClaims > 0 ? (
              <ActionCard
                icon="ribbon-outline"
                tone="primary"
                title={`${data.pendingClaims} ${plural(data.pendingClaims, 'déclaration à valider', 'déclarations à valider')}`}
                hint="Objectifs et réalisations de groupe en attente."
                onPress={() => router.push('/claims')}
              />
            ) : null}
            {data.toEvaluate.length > 0 ? (
              <ActionCard
                icon="star-outline"
                tone="primary"
                title={`${data.toEvaluate.length} ${plural(data.toEvaluate.length, 'liste à évaluer', 'listes à évaluer')}`}
                hint={`${data.toEvaluate[0].title}${data.toEvaluate[0].author_name ? ` · par ${data.toEvaluate[0].author_name}` : ''}`}
                onPress={() =>
                  router.push({
                    pathname: '/compilation/view',
                    params: { id: data.toEvaluate[0].compilation_id },
                  })
                }
              />
            ) : null}
            {data.latestExecution ? (
              <ActionCard
                icon="ribbon-outline"
                tone="primary"
                title={
                  data.latestExecution.eval_count > 0
                    ? `Ta dernière liste : ${String(data.latestExecution.avg_score).replace('.', ',')}/10`
                    : 'Ta dernière liste : pas encore évaluée'
                }
                hint={
                  data.latestExecution.eval_count > 0
                    ? `${data.latestExecution.eval_count} avis · ${data.latestExecution.suggestion_count} suggestion(s)`
                    : data.latestExecution.title
                }
                onPress={() =>
                  router.push({
                    pathname: '/compilation/view',
                    params: { id: data.latestExecution?.compilation_id ?? '' },
                  })
                }
              />
            ) : null}

            {data.myGroup ? (
              <Pressable
                onPress={() => router.push({ pathname: '/group', params: { id: data.myGroup?.group_id ?? '' } })}
                accessibilityRole="button"
                accessibilityLabel={`Ouvrir mon groupe ${data.myGroup.name}`}
                style={({ pressed }) => ({
                  backgroundColor: c.card,
                  borderRadius: radius.md,
                  borderWidth: 1.5,
                  borderColor: c.primary,
                  padding: spacing.md,
                  gap: 6,
                  opacity: pressed ? 0.9 : 1,
                })}
              >
                <Text style={{ color: c.primary, fontSize: 12, fontWeight: '900', letterSpacing: 0.6 }}>
                  TON GROUPE CE MOIS
                </Text>
                <Text style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>{data.myGroup.name}</Text>
                {data.myGroup.mission ? (
                  <Text style={{ color: c.textSecondary, fontSize: 13 }} numberOfLines={2}>
                    {data.myGroup.mission}
                  </Text>
                ) : null}
                {data.myGroup.objectives.items.length === 0 ? (
                  <Text style={{ color: c.textSecondary, fontSize: 13 }}>Pas encore d'objectif pour ce groupe.</Text>
                ) : (
                  data.myGroup.objectives.items.map((o) => (
                    <Text key={o.id} style={{ color: c.text, fontSize: 14 }}>
                      • {o.title} : {o.value} / {o.target}
                    </Text>
                  ))
                )}
                <Text style={{ color: c.primary, fontSize: 13, fontWeight: '800' }}>
                  Voir et ajouter une réalisation ›
                </Text>
              </Pressable>
            ) : null}

            {/* Prochain programme */}
            <SectionTitle>Prochain programme</SectionTitle>
            {data.nextProgram ? (
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/compilation/view',
                    params: { id: (data.nextProgram as NonNullable<HomeData['nextProgram']>).id },
                  })
                }
                accessibilityRole="button"
                style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}
              >
                <LinearGradient
                  colors={c.flame}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{ borderRadius: radius.lg, padding: spacing.lg, gap: 6 }}
                >
                  <Text style={{ color: c.onPrimary, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 }}>
                    {programLabel(data.nextProgram.program_type).toUpperCase()}
                  </Text>
                  <Text style={{ color: c.onPrimary, fontSize: 22, fontWeight: '900' }} numberOfLines={2}>
                    {data.nextProgram.title}
                  </Text>
                  <Text style={{ color: c.onPrimary, fontSize: 14, textTransform: 'capitalize' }}>
                    {formatLongDate(data.nextProgram.program_date)}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                    <Ionicons name="musical-notes" size={16} color={c.onPrimary} />
                    <Text style={{ color: c.onPrimary, fontSize: 14, fontWeight: '700' }}>
                      {data.nextProgram.item_count}{' '}
                      {plural(data.nextProgram.item_count, 'chant', 'chants')}
                    </Text>
                    {data.nextProgram.author_name && data.nextProgram.created_by !== userId ? (
                      <Text style={{ color: c.onPrimary, fontSize: 13 }}>
                        · par {data.nextProgram.author_name}
                      </Text>
                    ) : null}
                  </View>
                </LinearGradient>
              </Pressable>
            ) : (
              <View
                style={{
                  backgroundColor: c.card,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: c.border,
                  borderStyle: 'dashed',
                  padding: spacing.lg,
                  alignItems: 'center',
                  gap: spacing.sm,
                }}
              >
                <Ionicons name="calendar-outline" size={32} color={c.textSecondary} />
                <Text style={{ color: c.text, fontSize: 15, fontWeight: '700', textAlign: 'center' }}>
                  Aucune liste prévue
                </Text>
                <Pressable onPress={() => router.push('/compilation/edit')} hitSlop={12}>
                  <Text style={{ color: c.primary, fontSize: 14, fontWeight: '700' }}>
                    Préparer une liste
                  </Text>
                </Pressable>
              </View>
            )}

            {/* Raccourcis */}
            <SectionTitle>Raccourcis</SectionTitle>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              <Tile icon="library-outline" label={`Bibliothèque (${data.songCount})`} onPress={() => router.push('/library')} />
              <Tile
                icon="add-circle-outline"
                label={canManage ? 'Ajouter un chant' : 'Proposer un chant'}
                onPress={() => router.push('/song/new')}
              />
              <Tile icon="list-outline" label="Mes listes" onPress={() => router.push('/compilations')} />
              {isLeader ? (
                <Tile icon="people-outline" label="Membres" onPress={() => router.push('/members')} />
              ) : (
                <Tile
                  icon="musical-notes-outline"
                  label="Mes propositions"
                  onPress={() => router.push('/song/proposals')}
                />
              )}
            </View>

            {/* Derniers chants */}
            {data.recent.length > 0 ? (
              <>
                <SectionTitle>Derniers chants ajoutés</SectionTitle>
                {data.recent.map((song) => (
                  <Pressable
                    key={song.id}
                    onPress={() => router.push({ pathname: '/song/view', params: { id: song.id } })}
                    accessibilityRole="button"
                    accessibilityLabel={`Ouvrir ${song.title}`}
                    style={({ pressed }) => ({
                      backgroundColor: c.card,
                      borderRadius: radius.md,
                      borderWidth: 1,
                      borderColor: c.border,
                      padding: spacing.md,
                      gap: spacing.sm,
                      opacity: pressed ? 0.85 : 1,
                    })}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <Text style={{ color: c.text, fontSize: 16, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                        {song.title}
                      </Text>
                      <Ionicons name="chevron-forward" size={20} color={c.textSecondary} />
                    </View>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {song.category ? <CategoryPill category={song.category} /> : null}
                      {song.rhythms.map((r, i) => (
                        <RhythmPill key={r.id} rhythm={r} primary={i === 0 && song.rhythms.length > 1} />
                      ))}
                    </View>
                  </Pressable>
                ))}
              </>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}