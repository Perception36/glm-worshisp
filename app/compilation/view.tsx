import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Share,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../../src/constants/theme';
import {
  deleteCompilation,
  fetchCompilation,
  formatLongDate,
  programLabel,
  setCompilationShared,
  type CompilationDetail,
} from '../../src/lib/compilations';
import { CategoryPill, RhythmPill } from '../../src/components/SongPills';
import CompilationEvaluation from '../../src/components/CompilationEvaluation';
import { selectIsLeader, useSessionStore } from '../../src/stores/sessionStore';

function buildShareText(comp: CompilationDetail): string {
  const lines: string[] = [`GLM Worship · ${comp.title}`];
  const when = [programLabel(comp.program_type), formatLongDate(comp.program_date)]
    .filter(Boolean)
    .join(' · ');
  if (when) lines.push(when);
  if (comp.description) lines.push(comp.description);
  lines.push('');
  comp.items.forEach((item, i) => {
    const detail = [item.song.rhythms[0]?.name, item.song.key_signature].filter(Boolean).join(', ');
    lines.push(`${i + 1}. ${item.song.title}${detail ? ` (${detail})` : ''}`);
  });
  return lines.join('\n');
}

export default function CompilationViewScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = useSessionStore((s) => s.profile?.id ?? null);
  const isLeader = useSessionStore(selectIsLeader);

  const [comp, setComp] = useState<CompilationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (silent: boolean) => {
      if (!id) return;
      if (!silent) setLoading(true);
      try {
        setComp(await fetchCompilation(id));
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Chargement impossible.');
      } finally {
        setLoading(false);
      }
    },
    [id],
  );

  // au retour sur l'ecran (apres une modification), la liste se met a jour sans spinner
  const loadedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      void load(loadedOnce.current);
      loadedOnce.current = true;
    }, [load]),
  );

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/compilations');
  };

  const isOwner = !!comp && comp.created_by === userId;

  const share = async () => {
    if (!comp) return;
    try {
      await Share.share({ message: buildShareText(comp) });
    } catch {
      /* fenetre de partage fermee : rien a faire */
    }
  };

  const toggleShared = async (value: boolean) => {
    if (!comp || busy) return;
    setBusy(true);
    setActionError(null);
    try {
      await setCompilationShared(comp.id, value);
      setComp({ ...comp, is_shared: value });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Action impossible.');
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = () => {
    if (!comp) return;
    Alert.alert('Supprimer cette liste ?', `« ${comp.title} » sera supprimée. Les chants restent dans la bibliothèque.`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await deleteCompilation(comp.id);
            router.replace('/compilations');
          } catch (e) {
            setActionError(e instanceof Error ? e.message : 'Suppression impossible.');
            setBusy(false);
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top']}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
        }}
      >
        <Pressable
          onPress={goBack}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Retour"
          style={({ pressed }) => ({
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: c.card,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Ionicons name="chevron-back" size={22} color={c.text} />
        </Pressable>

        {isOwner && comp ? (
          <Pressable
            onPress={() => router.push({ pathname: '/compilation/edit', params: { id: comp.id } })}
            accessibilityRole="button"
            accessibilityLabel="Modifier la liste"
            style={({ pressed }) => ({
              marginLeft: 'auto',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              height: 40,
              paddingHorizontal: spacing.md,
              borderRadius: radius.pill,
              backgroundColor: c.card,
              borderWidth: 1,
              borderColor: c.border,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Ionicons name="create-outline" size={18} color={c.primary} />
            <Text style={{ color: c.text, fontSize: 14, fontWeight: '700' }}>Modifier</Text>
          </Pressable>
        ) : null}
      </View>

      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={c.primary} />
        </View>
      ) : error ? (
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            padding: spacing.lg,
            gap: spacing.md,
          }}
        >
          <Ionicons name="alert-circle-outline" size={40} color={c.danger} />
          <Text style={{ color: c.text, fontSize: 15, textAlign: 'center' }}>{error}</Text>
          <Pressable onPress={() => void load(false)} hitSlop={12}>
            <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700' }}>Réessayer</Text>
          </Pressable>
        </View>
      ) : !comp ? (
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            padding: spacing.lg,
            gap: spacing.sm,
          }}
        >
          <Ionicons name="list-outline" size={44} color={c.textSecondary} />
          <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>Liste introuvable</Text>
          <Text style={{ color: c.textSecondary, fontSize: 14, textAlign: 'center' }}>
            Elle a peut-être été supprimée ou n'est plus partagée.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xl * 2, gap: spacing.md }}
        >
          {/* En-tete */}
          <View style={{ gap: spacing.sm }}>
            <Text style={{ color: c.text, fontSize: 28, fontWeight: '800' }}>{comp.title}</Text>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
              <View
                style={{
                  borderRadius: radius.pill,
                  backgroundColor: c.cardElevated,
                  paddingHorizontal: spacing.sm + 2,
                  paddingVertical: 4,
                }}
              >
                <Text style={{ color: c.primary, fontSize: 12, fontWeight: '800' }}>
                  {programLabel(comp.program_type).toUpperCase()}
                </Text>
              </View>
              {comp.is_shared ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    borderRadius: radius.pill,
                    backgroundColor: c.cardElevated,
                    paddingHorizontal: spacing.sm + 2,
                    paddingVertical: 4,
                  }}
                >
                  <Ionicons name="people" size={12} color={c.accentSoft} />
                  <Text style={{ color: c.accentSoft, fontSize: 12, fontWeight: '800' }}>PARTAGÉE</Text>
                </View>
              ) : null}
            </View>

            {comp.program_date ? (
              <Text style={{ color: c.text, fontSize: 15, textTransform: 'capitalize' }}>
                {formatLongDate(comp.program_date)}
              </Text>
            ) : null}
            {!isOwner && comp.author_name ? (
              <Text style={{ color: c.textSecondary, fontSize: 13 }}>Par {comp.author_name}</Text>
            ) : null}
            {comp.description ? (
              <Text style={{ color: c.textSecondary, fontSize: 14 }}>{comp.description}</Text>
            ) : null}
          </View>

          {/* Envoyer la liste */}
          <Pressable
            onPress={() => void share()}
            accessibilityRole="button"
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              height: 50,
              borderRadius: radius.pill,
              backgroundColor: c.primary,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Ionicons name="share-social-outline" size={20} color={c.onPrimary} />
            <Text style={{ color: c.onPrimary, fontSize: 15, fontWeight: '800' }}>
              Envoyer la liste (WhatsApp…)
            </Text>
          </Pressable>

          {/* Chants dans l'ordre */}
          <Text style={{ color: c.text, fontSize: 18, fontWeight: '800', marginTop: spacing.sm }}>
            {`${comp.items.length} chant${comp.items.length > 1 ? 's' : ''}`}
          </Text>

          {comp.items.length === 0 ? (
            <Text style={{ color: c.textSecondary, fontSize: 14 }}>Cette liste est vide.</Text>
          ) : (
            comp.items.map((item, index) => (
              <Pressable
                key={item.id}
                onPress={() => router.push({ pathname: '/song/view', params: { id: item.song.id } })}
                accessibilityRole="button"
                accessibilityLabel={`Ouvrir ${item.song.title}`}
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
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: c.cardElevated,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: c.primary, fontSize: 15, fontWeight: '800' }}>{index + 1}</Text>
                </View>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }} numberOfLines={1}>
                    {item.song.title}
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                    {item.song.category ? <CategoryPill category={item.song.category} /> : null}
                    {item.song.rhythms.map((r, i) => (
                      <RhythmPill key={r.id} rhythm={r} primary={i === 0 && item.song.rhythms.length > 1} />
                    ))}
                    {item.song.key_signature || item.song.tempo ? (
                      <Text style={{ color: c.textSecondary, fontSize: 12 }}>
                        {[item.song.key_signature, item.song.tempo ? `${item.song.tempo} bpm` : null]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    ) : null}
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={20} color={c.textSecondary} />
              </Pressable>
            ))
          )}

          {/* Evaluation */}
          <CompilationEvaluation compilationId={comp.id} isLeader={isLeader} />

          {/* Reglages du proprietaire */}
          {isOwner ? (
            <View style={{ gap: spacing.md, marginTop: spacing.md }}>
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
                <Ionicons name="people-outline" size={22} color={c.accentSoft} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>
                    Partager avec les membres
                  </Text>
                  <Text style={{ color: c.textSecondary, fontSize: 12, marginTop: 2 }}>
                    {comp.is_shared
                      ? 'Tous les membres peuvent voir cette liste.'
                      : 'Seul toi (et les leaders) la voyez.'}
                  </Text>
                </View>
                <Switch
                  value={comp.is_shared}
                  onValueChange={(v) => void toggleShared(v)}
                  disabled={busy}
                  trackColor={{ false: c.border, true: c.primary }}
                  thumbColor="#FFFFFF"
                />
              </View>

              {actionError ? <Text style={{ color: c.danger, fontSize: 14 }}>{actionError}</Text> : null}

              <Pressable
                onPress={confirmDelete}
                disabled={busy}
                accessibilityRole="button"
                style={({ pressed }) => ({
                  height: 48,
                  borderRadius: radius.pill,
                  borderWidth: 1.5,
                  borderColor: c.danger,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: busy ? 0.5 : pressed ? 0.7 : 1,
                })}
              >
                <Text style={{ color: c.danger, fontSize: 15, fontWeight: '700' }}>Supprimer la liste</Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}