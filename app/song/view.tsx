import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../../src/constants/theme';
import { deleteSong, fetchSong, reviewSong, type SectionType, type SongDetail } from '../../src/lib/songs';
import { CategoryPill, RhythmPill, StatusBadge } from '../../src/components/SongPills';
import AudioPlayer from '../../src/components/AudioPlayer';
import { selectCanManageLibrary, selectIsLeader, useSessionStore } from '../../src/stores/sessionStore';

const SECTION_LABELS: Record<SectionType, string> = {
  intro: 'Intro',
  verse: 'Couplet',
  chorus: 'Refrain',
  bridge: 'Pont',
  outro: 'Final',
  other: 'Autre',
};

export default function SongViewScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const canManage = useSessionStore(selectCanManageLibrary);
  const isLeader = useSessionStore(selectIsLeader);
  const userId = useSessionStore((s) => s.profile?.id ?? null);

  const [song, setSong] = useState<SongDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Validation par un responsable de la bibliotheque
  const [rejecting, setRejecting] = useState(false);
  const [comment, setComment] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!id) return;
    if (!silent) setLoading(true);
    try {
      setSong(await fetchSong(id));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement impossible.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  // Au retour sur la fiche (apres une modification par exemple), elle se met a jour sans spinner
  const loadedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      void load(loadedOnce.current);
      loadedOnce.current = true;
    }, [load]),
  );

  const decide = async (decision: 'approve' | 'reject') => {
    if (!song || reviewBusy) return;
    if (decision === 'reject' && comment.trim().length < 3) {
      setReviewError('Explique en quelques mots pourquoi le chant est refusé.');
      return;
    }
    setReviewBusy(true);
    setReviewError(null);
    try {
      await reviewSong(song.id, decision, comment);
      setRejecting(false);
      setComment('');
      await load(true);
    } catch (e) {
      setReviewError(e instanceof Error ? e.message : 'Action impossible.');
    } finally {
      setReviewBusy(false);
    }
  };

  const isOwner = !!song && !!userId && song.proposed_by === userId;
  const canEdit =
    !!song && (canManage || (isOwner && (song.status === 'pending' || song.status === 'rejected')));
  const isRejectedOwner = !!song && isOwner && !canManage && song.status === 'rejected';

  const openEdit = () => {
    if (song) router.push({ pathname: '/song/edit', params: { id: song.id } });
  };

  const confirmDelete = () => {
    if (!song) return;
    Alert.alert(
      'Supprimer ce chant ?',
      `« ${song.title} » disparaîtra de la bibliothèque et des listes de chants. Cette action est définitive.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: () => {
            void deleteSong(song.id)
              .then(() => router.replace('/library'))
              .catch((e) => Alert.alert('Suppression impossible', e instanceof Error ? e.message : 'Réessaie.'));
          },
        },
      ],
    );
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/library');
  };

  // Etiquettes : « Couplet 1 », « Couplet 2 », « Refrain »… (numerote seulement si plusieurs)
  const labelFor = (song: SongDetail, index: number): string => {
    const type = song.sections[index].section_type;
    const base = SECTION_LABELS[type];
    const same = song.sections.filter((s) => s.section_type === type);
    if (same.length < 2) return base;
    const rank = song.sections.slice(0, index + 1).filter((s) => s.section_type === type).length;
    return `${base} ${rank}`;
  };

  const info = song
    ? [
        { label: 'Tonalité', value: song.key_signature },
        { label: 'Tempo', value: song.tempo ? `${song.tempo} bpm` : null },
        { label: 'Langue', value: song.language },
      ].filter((i): i is { label: string; value: string } => !!i.value)
    : [];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top']}>
      {/* Barre du haut */}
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

        {canEdit && !loading && !error ? (
          <Pressable
            onPress={openEdit}
            accessibilityRole="button"
            accessibilityLabel="Modifier le chant"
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

        {isLeader && !loading && !error && song ? (
          <Pressable
            onPress={confirmDelete}
            accessibilityRole="button"
            accessibilityLabel="Supprimer le chant"
            style={({ pressed }) => ({
              marginLeft: canEdit ? spacing.sm : 'auto',
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: c.card,
              borderWidth: 1,
              borderColor: c.danger,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Ionicons name="trash-outline" size={20} color={c.danger} />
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
      ) : !song ? (
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            padding: spacing.lg,
            gap: spacing.sm,
          }}
        >
          <Ionicons name="musical-notes-outline" size={44} color={c.textSecondary} />
          <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>Chant introuvable</Text>
          <Text style={{ color: c.textSecondary, fontSize: 14, textAlign: 'center' }}>
            Il a peut-être été archivé ou n'est pas encore validé.
          </Text>
        </View>
      ) : (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            padding: spacing.md,
            paddingBottom: spacing.xl,
            gap: spacing.md,
          }}
        >
          {/* Etat du chant s'il n'est pas encore (ou plus) dans la bibliotheque */}
          {song.status !== 'approved' ? (
            <View
              style={{
                backgroundColor: c.cardElevated,
                borderRadius: radius.md,
                borderLeftWidth: 3,
                borderLeftColor: song.status === 'rejected' ? c.danger : c.primary,
                padding: spacing.md,
                gap: 6,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <StatusBadge status={song.status} />
                {song.proposer_name ? (
                  <Text style={{ color: c.textSecondary, fontSize: 13, flex: 1 }} numberOfLines={1}>
                    Proposé par {song.proposer_name}
                  </Text>
                ) : null}
              </View>
              {song.status === 'pending' ? (
                <Text style={{ color: c.text, fontSize: 14 }}>
                  Ce chant attend la validation d'un leader. Il n'est pas encore visible des autres membres.
                </Text>
              ) : null}
              {song.status === 'rejected' && song.review_comment ? (
                <Text style={{ color: c.text, fontSize: 14 }}>Motif : {song.review_comment}</Text>
              ) : null}
              {isRejectedOwner ? (
                <Pressable
                  onPress={openEdit}
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    marginTop: spacing.sm,
                    height: 46,
                    borderRadius: radius.pill,
                    backgroundColor: c.primary,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: pressed ? 0.85 : 1,
                  })}
                >
                  <Text style={{ color: c.onPrimary, fontSize: 15, fontWeight: '800' }}>
                    Corriger et renvoyer
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {/* En-tete du chant */}
          <View style={{ gap: spacing.sm }}>
            <Text style={{ color: c.text, fontSize: 28, fontWeight: '800' }}>{song.title}</Text>
            {song.artist || song.composer ? (
              <Text style={{ color: c.textSecondary, fontSize: 14 }}>
                {[song.artist, song.composer && song.composer !== song.artist ? `Compositeur : ${song.composer}` : null]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            ) : null}
            {song.category ? (
              <View style={{ gap: 6 }}>
                <Text style={{ color: c.textSecondary, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 }}>
                  CATÉGORIE
                </Text>
                <View style={{ flexDirection: 'row' }}>
                  <CategoryPill category={song.category} />
                </View>
              </View>
            ) : null}
            {song.rhythms.length > 0 ? (
              <View style={{ gap: 6 }}>
                <Text style={{ color: c.textSecondary, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 }}>
                  {song.rhythms.length > 1 ? 'RYTHMES (LE PREMIER EST LE PRINCIPAL)' : 'RYTHME'}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {song.rhythms.map((r, i) => (
                    <RhythmPill key={r.id} rhythm={r} primary={i === 0 && song.rhythms.length > 1} />
                  ))}
                </View>
              </View>
            ) : null}
          </View>

          {/* Tonalite, tempo, langue */}
          {info.length > 0 ? (
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {info.map((i) => (
                <View
                  key={i.label}
                  style={{
                    flex: 1,
                    backgroundColor: c.card,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: c.border,
                    paddingVertical: spacing.sm + 2,
                    paddingHorizontal: spacing.md,
                  }}
                >
                  <Text style={{ color: c.textSecondary, fontSize: 11, fontWeight: '600' }}>
                    {i.label.toUpperCase()}
                  </Text>
                  <Text style={{ color: c.text, fontSize: 16, fontWeight: '700', marginTop: 2 }}>
                    {i.value}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {/* Audio : lecture avant validation, ou ecoute simple */}
          {song.audio ? (
            <AudioPlayer path={song.audio.storage_path} title={song.audio.title} />
          ) : null}

          {/* Paroles par sections */}
          {song.sections.length === 0 ? (
            <Text style={{ color: c.textSecondary, fontSize: 14, textAlign: 'center', marginTop: spacing.lg }}>
              Les paroles de ce chant ne sont pas encore saisies.
            </Text>
          ) : (
            song.sections.map((section, index) => {
              const isChorus = section.section_type === 'chorus';
              return (
                <View
                  key={section.id}
                  style={{
                    backgroundColor: isChorus ? c.cardElevated : c.card,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: c.border,
                    borderLeftWidth: 4,
                    borderLeftColor: isChorus ? c.primary : c.accent,
                    padding: spacing.md,
                    gap: spacing.sm,
                  }}
                >
                  <Text
                    style={{
                      color: isChorus ? c.primary : c.accentSoft,
                      fontSize: 12,
                      fontWeight: '800',
                      letterSpacing: 0.6,
                    }}
                  >
                    {labelFor(song, index).toUpperCase()}
                  </Text>
                  <Text
                    selectable
                    style={{
                      color: c.text,
                      fontSize: 18,
                      lineHeight: 28,
                      fontWeight: isChorus ? '600' : '400',
                    }}
                  >
                    {section.content}
                  </Text>
                </View>
              );
            })
          )}
        </ScrollView>

        {/* Barre de validation, toujours visible : reservee aux responsables, chant en attente */}
        {canManage && song.status === 'pending' ? (
          <View
            style={{
              backgroundColor: c.card,
              borderTopWidth: 1,
              borderTopColor: c.border,
              paddingHorizontal: spacing.md,
              paddingTop: spacing.md,
              paddingBottom: Math.max(insets.bottom, spacing.sm) + spacing.sm,
              gap: spacing.sm,
            }}
          >
            <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: '700', letterSpacing: 0.5 }}>
              VALIDATION · PROPOSÉ PAR {(song.proposer_name ?? 'UN MEMBRE').toUpperCase()}
            </Text>

            {rejecting ? (
              <TextInput
                value={comment}
                onChangeText={(t) => {
                  setComment(t);
                  if (reviewError) setReviewError(null);
                }}
                placeholder="Motif du refus (obligatoire)"
                placeholderTextColor={c.textSecondary}
                multiline
                textAlignVertical="top"
                autoFocus
                style={{
                  minHeight: 72,
                  maxHeight: 140,
                  backgroundColor: c.background,
                  borderRadius: radius.md,
                  borderWidth: 1.5,
                  borderColor: c.border,
                  padding: spacing.md,
                  color: c.text,
                  fontSize: 15,
                }}
              />
            ) : null}

            {reviewError ? (
              <Text style={{ color: c.danger, fontSize: 14 }}>{reviewError}</Text>
            ) : null}

            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {rejecting ? (
                <>
                  <Pressable
                    onPress={() => {
                      setRejecting(false);
                      setReviewError(null);
                    }}
                    disabled={reviewBusy}
                    style={({ pressed }) => ({
                      flex: 1,
                      height: 50,
                      borderRadius: radius.pill,
                      borderWidth: 1.5,
                      borderColor: c.border,
                      alignItems: 'center',
                      justifyContent: 'center',
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>Annuler</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void decide('reject')}
                    disabled={reviewBusy}
                    style={({ pressed }) => ({
                      flex: 1,
                      height: 50,
                      borderRadius: radius.pill,
                      backgroundColor: c.danger,
                      alignItems: 'center',
                      justifyContent: 'center',
                      opacity: reviewBusy ? 0.5 : pressed ? 0.85 : 1,
                    })}
                  >
                    {reviewBusy ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }}>
                        Confirmer le refus
                      </Text>
                    )}
                  </Pressable>
                </>
              ) : (
                <>
                  <Pressable
                    onPress={() => setRejecting(true)}
                    disabled={reviewBusy}
                    style={({ pressed }) => ({
                      flex: 1,
                      height: 50,
                      borderRadius: radius.pill,
                      borderWidth: 1.5,
                      borderColor: c.danger,
                      alignItems: 'center',
                      justifyContent: 'center',
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <Text style={{ color: c.danger, fontSize: 15, fontWeight: '700' }}>Refuser</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void decide('approve')}
                    disabled={reviewBusy}
                    style={({ pressed }) => ({
                      flex: 1,
                      height: 50,
                      borderRadius: radius.pill,
                      backgroundColor: c.success,
                      alignItems: 'center',
                      justifyContent: 'center',
                      opacity: reviewBusy ? 0.5 : pressed ? 0.85 : 1,
                    })}
                  >
                    {reviewBusy ? (
                      <ActivityIndicator color="#0B1A10" />
                    ) : (
                      <Text style={{ color: '#0B1A10', fontSize: 15, fontWeight: '800' }}>Valider</Text>
                    )}
                  </Pressable>
                </>
              )}
            </View>
          </View>
        ) : null}
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}