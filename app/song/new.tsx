import { useEffect, useRef, useState } from 'react';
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
import type { TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../../src/constants/theme';
import {
  MAX_AUDIO_BYTES,
  fetchChoices,
  fetchSong,
  findSimilarSongs,
  submitSong,
  updateSong,
  uploadSongAudio,
  type AudioChange,
  type Category,
  type PickedAudio,
  type Rhythm,
  type SectionType,
  type SimilarSong,
  type SongDetail,
  type UploadedAudio,
} from '../../src/lib/songs';
import { rhythmColor } from '../../src/components/SongPills';
import AudioPlayer, { UriPlayer } from '../../src/components/AudioPlayer';
import VoiceRecorder from '../../src/components/VoiceRecorder';
import { selectCanManageLibrary, useSessionStore } from '../../src/stores/sessionStore';

const SECTION_CHOICES: { type: SectionType; label: string }[] = [
  { type: 'verse', label: 'Couplet' },
  { type: 'chorus', label: 'Refrain' },
  { type: 'bridge', label: 'Pont' },
  { type: 'intro', label: 'Intro' },
  { type: 'outro', label: 'Final' },
];

interface DraftSection {
  key: number;
  type: SectionType;
  content: string;
}

// ---------------------------------------------------------------------
// Petits composants (definis ici, hors de l'ecran, pour que les champs
// ne perdent pas le focus a chaque frappe)
// ---------------------------------------------------------------------

function FormField({
  label,
  hint,
  ...props
}: TextInputProps & { label: string; hint?: string }) {
  const { colors: c } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: '700', letterSpacing: 0.4 }}>
        {label.toUpperCase()}
      </Text>
      <TextInput
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        placeholderTextColor={c.textSecondary}
        style={{
          backgroundColor: c.card,
          borderRadius: radius.md,
          borderWidth: 1.5,
          borderColor: focused ? c.primary : c.border,
          paddingHorizontal: spacing.md,
          height: 52,
          color: c.text,
          fontSize: 16,
        }}
      />
      {hint ? <Text style={{ color: c.textSecondary, fontSize: 12 }}>{hint}</Text> : null}
    </View>
  );
}

function Choice({
  label,
  selected,
  onPress,
  dot,
  small,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  dot?: string;
  small?: boolean;
}) {
  const { colors: c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: small ? 32 : 38,
        paddingHorizontal: small ? spacing.sm + 4 : spacing.md,
        borderRadius: radius.pill,
        borderWidth: 1.5,
        borderColor: selected ? c.primary : c.border,
        backgroundColor: selected ? c.primary : c.card,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} /> : null}
      <Text
        style={{
          color: selected ? c.onPrimary : c.text,
          fontSize: small ? 12 : 13,
          fontWeight: '700',
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function SectionTitle({ children }: { children: string }) {
  const { colors: c } = useTheme();
  return (
    <Text style={{ color: c.text, fontSize: 18, fontWeight: '800', marginTop: spacing.sm }}>
      {children}
    </Text>
  );
}

// ---------------------------------------------------------------------
// Ecran
// ---------------------------------------------------------------------

export default function NewSongScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const canManage = useSessionStore(selectCanManageLibrary);

  // Mode modification : l'ecran est ouvert avec ?id=... (route /song/edit)
  const { id: editId } = useLocalSearchParams<{ id?: string }>();
  const isEdit = !!editId;
  const [editing, setEditing] = useState<SongDetail | null>(null);
  const [loadingSong, setLoadingSong] = useState(isEdit);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [keepExisting, setKeepExisting] = useState(true);

  const [categories, setCategories] = useState<Category[]>([]);
  const [rhythms, setRhythms] = useState<Rhythm[]>([]);
  const [choicesError, setChoicesError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [composer, setComposer] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [rhythmIds, setRhythmIds] = useState<string[]>([]);
  const [keySignature, setKeySignature] = useState('');
  const [tempoText, setTempoText] = useState('');

  const nextKey = useRef(2);
  const [sections, setSections] = useState<DraftSection[]>([{ key: 1, type: 'verse', content: '' }]);

  const [similar, setSimilar] = useState<SimilarSong[]>([]);
  const userId = useSessionStore((s) => s.profile?.id ?? null);
  const [audio, setAudio] = useState<PickedAudio | null>(null);
  // fichier deja envoye : evite de le renvoyer si la creation du chant echoue et qu'on reessaie
  const uploadedRef = useRef<{ uri: string; file: UploadedAudio } | null>(null);
  const [phase, setPhase] = useState<'idle' | 'upload' | 'save'>('idle');
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Categories et rythmes disponibles
  useEffect(() => {
    let cancelled = false;
    fetchChoices()
      .then((res) => {
        if (cancelled) return;
        setCategories(res.categories);
        setRhythms(res.rhythms);
      })
      .catch((e) => {
        if (!cancelled) setChoicesError(e instanceof Error ? e.message : 'Chargement impossible.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Mode modification : on charge le chant et on prerempli le formulaire
  useEffect(() => {
    if (!editId) return;
    let cancelled = false;
    setLoadingSong(true);
    fetchSong(editId)
      .then((song) => {
        if (cancelled) return;
        if (!song) {
          setLoadError('Chant introuvable.');
          return;
        }
        setEditing(song);
        setTitle(song.title);
        setArtist(song.artist ?? '');
        setComposer(song.composer ?? '');
        setCategoryId(song.category?.id ?? null);
        setRhythmIds(song.rhythms.map((r) => r.id));
        setKeySignature(song.key_signature ?? '');
        setTempoText(song.tempo ? String(song.tempo) : '');
        const drafts: DraftSection[] = song.sections.map((s, i) => ({
          key: i + 1,
          type: s.section_type,
          content: s.content,
        }));
        nextKey.current = drafts.length + 1;
        if (drafts.length > 0) setSections(drafts);
      })
      .catch((e) => {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : 'Chargement impossible.');
      })
      .finally(() => {
        if (!cancelled) setLoadingSong(false);
      });
    return () => {
      cancelled = true;
    };
  }, [editId]);

  // Detection de doublons : on cherche 0,5 s apres la derniere frappe
  useEffect(() => {
    const q = title.trim();
    if (q.length < 3) {
      setSimilar([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      findSimilarSongs(q)
        .then((res) => {
          if (!cancelled) setSimilar(res.filter((s) => s.id !== editId));
        })
        .catch(() => {
          if (!cancelled) setSimilar([]);
        });
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [title, editId]);

  const toggleRhythm = (id: string) =>
    setRhythmIds((prev) => (prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]));

  const addSection = (type: SectionType) => {
    setSections((prev) => [...prev, { key: nextKey.current++, type, content: '' }]);
  };
  const updateSection = (key: number, patch: Partial<DraftSection>) =>
    setSections((prev) => prev.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  const removeSection = (key: number) =>
    setSections((prev) => (prev.length > 1 ? prev.filter((s) => s.key !== key) : prev));

  const pickAudio = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: 'audio/*',
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const a = res.assets[0];
      if (a.size && a.size > MAX_AUDIO_BYTES) {
        setError('Fichier trop lourd : 30 Mo maximum.');
        return;
      }
      setError(null);
      uploadedRef.current = null;
      setAudio({
        uri: a.uri,
        name: a.name,
        size: a.size ?? null,
        mimeType: a.mimeType ?? null,
      });
    } catch {
      setError('Impossible de choisir ce fichier.');
    }
  };

  const validate = (): string | null => {
    if (recording) return "Arrête l'enregistrement avant d'envoyer.";
    if (title.trim().length < 2) return 'Le titre est obligatoire.';
    if (!categoryId) return 'Choisis une catégorie.';
    const tempo = tempoText.trim();
    if (tempo) {
      const n = Number(tempo);
      if (!Number.isInteger(n) || n < 30 || n > 300) return 'Tempo : un nombre entre 30 et 300.';
    }
    if (!sections.some((s) => s.content.trim())) return 'Écris les paroles dans au moins une section.';
    return null;
  };

  const buildInput = () => ({
    title: title.trim(),
    artist: artist.trim(),
    composer: composer.trim(),
    categoryId,
    language: 'Français',
    keySignature: keySignature.trim(),
    tempo: tempoText.trim() ? Number(tempoText.trim()) : null,
    rhythmIds,
    sections: sections
      .filter((s) => s.content.trim())
      .map((s) => ({ type: s.type, content: s.content.trim() })),
  });

  const submit = async () => {
    if (busy) return;
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      // 1) l'audio d'abord : si l'envoi echoue, aucun chant n'est cree
      let uploaded: UploadedAudio | null = null;
      if (audio) {
        if (!userId) throw new Error('Session expirée. Reconnecte-toi.');
        if (uploadedRef.current?.uri === audio.uri) {
          uploaded = uploadedRef.current.file;
        } else {
          setPhase('upload');
          uploaded = await uploadSongAudio(userId, audio);
          uploadedRef.current = { uri: audio.uri, file: uploaded };
        }
      }

      // Modification d'un chant existant
      if (editId) {
        const change: AudioChange = uploaded
          ? { kind: 'replace', file: uploaded }
          : editing?.audio && !keepExisting
            ? { kind: 'remove' }
            : { kind: 'keep' };
        setPhase('save');
        const newStatus = await updateSong(editId, buildInput(), change);
        if (newStatus === 'pending' && editing?.status === 'rejected') {
          Alert.alert('Chant renvoyé', 'Ton chant corrigé a été renvoyé aux leaders pour validation.');
        }
        if (canManage) router.replace({ pathname: '/song/view', params: { id: editId } });
        else router.replace('/song/proposals');
        return;
      }

      // 2) le chant, avec son audio
      setPhase('save');
      const { id, audioError } = await submitSong({
        title: title.trim(),
        artist: artist.trim(),
        composer: composer.trim(),
        categoryId,
        language: 'Français',
        keySignature: keySignature.trim(),
        tempo: tempoText.trim() ? Number(tempoText.trim()) : null,
        rhythmIds,
        audio: uploaded,
        sections: sections
          .filter((s) => s.content.trim())
          .map((s) => ({ type: s.type, content: s.content.trim() })),
      });
      if (audioError) {
        Alert.alert(
          'Chant enregistré',
          `Mais l'audio n'a pas pu être rattaché : ${audioError}`,
        );
      }
      if (canManage) router.replace({ pathname: '/song/view', params: { id } });
      else router.replace('/song/proposals');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Enregistrement impossible.');
      setPhase('idle');
      setBusy(false);
    }
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/library');
  };

  const principal = rhythms.find((r) => r.id === rhythmIds[0]);

  if (isEdit && (loadingSong || loadError)) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top']}>
        <View style={{ padding: spacing.md }}>
          <Pressable
            onPress={goBack}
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
            <Ionicons name="chevron-back" size={22} color={c.text} />
          </Pressable>
        </View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, gap: spacing.md }}>
          {loadError ? (
            <>
              <Ionicons name="alert-circle-outline" size={40} color={c.danger} />
              <Text style={{ color: c.text, fontSize: 15, textAlign: 'center' }}>{loadError}</Text>
            </>
          ) : (
            <ActivityIndicator size="large" color={c.primary} />
          )}
        </View>
      </SafeAreaView>
    );
  }

  const isRejectedOwner = isEdit && editing?.status === 'rejected' && !canManage;
  const submitLabel = isEdit
    ? canManage
      ? 'Enregistrer les modifications'
      : isRejectedOwner
        ? 'Corriger et renvoyer'
        : 'Enregistrer'
    : canManage
      ? 'Publier le chant'
      : 'Envoyer pour validation';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top']}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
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
        <Text style={{ color: c.text, fontSize: 20, fontWeight: '800' }}>
          {isEdit ? 'Modifier le chant' : canManage ? 'Ajouter un chant' : 'Proposer un chant'}
        </Text>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xl * 2, gap: spacing.md }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Information sur ce qui va se passer */}
          <View
            style={{
              flexDirection: 'row',
              gap: spacing.sm,
              backgroundColor: c.card,
              borderRadius: radius.md,
              borderLeftWidth: 3,
              borderLeftColor: c.accent,
              padding: spacing.md,
            }}
          >
            <Ionicons name="information-circle-outline" size={20} color={c.accentSoft} />
            <Text style={{ color: c.text, flex: 1, fontSize: 14 }}>
              {isRejectedOwner
                ? `Ce chant a été refusé${editing?.review_comment ? ` : « ${editing.review_comment} »` : ''}. Corrige-le puis renvoie-le aux leaders.`
                : isEdit
                  ? canManage
                    ? 'Tes modifications seront enregistrées tout de suite.'
                    : "Tu peux modifier ton chant tant qu'il n'est pas validé."
                  : canManage
                    ? 'En tant que responsable, ton chant sera publié tout de suite.'
                    : 'Ton chant sera envoyé aux leaders. Il apparaîtra dans la bibliothèque une fois validé.'}
            </Text>
          </View>

          {/* Titre et doublons */}
          <FormField
            label="Titre *"
            value={title}
            onChangeText={(t) => {
              setTitle(t);
              if (error) setError(null);
            }}
            placeholder="Titre du chant"
            autoCapitalize="sentences"
            maxLength={120}
          />

          {similar.length > 0 ? (
            <View
              style={{
                backgroundColor: c.cardElevated,
                borderRadius: radius.md,
                borderLeftWidth: 3,
                borderLeftColor: c.primary,
                padding: spacing.md,
                gap: spacing.sm,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Ionicons name="alert-circle-outline" size={20} color={c.primary} />
                <Text style={{ color: c.text, flex: 1, fontSize: 14, fontWeight: '700' }}>
                  Un chant semblable existe peut-être déjà
                </Text>
              </View>
              {similar.map((s) => (
                <Pressable
                  key={s.id}
                  onPress={() => router.push({ pathname: '/song/view', params: { id: s.id } })}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Ionicons name="musical-notes-outline" size={16} color={c.textSecondary} />
                  <Text style={{ color: c.primary, flex: 1, fontSize: 14, fontWeight: '600' }} numberOfLines={1}>
                    {s.title}
                    {s.status === 'pending' ? ' (en attente)' : ''}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={c.textSecondary} />
                </Pressable>
              ))}
              <Text style={{ color: c.textSecondary, fontSize: 12 }}>
                Ouvre-le pour vérifier. Tu peux quand même continuer si c'est un autre chant.
              </Text>
            </View>
          ) : null}

          <FormField
            label="Auteur ou interprète"
            value={artist}
            onChangeText={setArtist}
            placeholder="Facultatif"
            autoCapitalize="words"
          />
          <FormField
            label="Compositeur"
            value={composer}
            onChangeText={setComposer}
            placeholder="Facultatif"
            autoCapitalize="words"
          />

          {/* Categorie */}
          <SectionTitle>Catégorie *</SectionTitle>
          {choicesError ? (
            <Text style={{ color: c.danger, fontSize: 14 }}>{choicesError}</Text>
          ) : categories.length === 0 ? (
            <ActivityIndicator color={c.primary} style={{ alignSelf: 'flex-start' }} />
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {categories.map((cat) => (
                <Choice
                  key={cat.id}
                  label={cat.name}
                  selected={categoryId === cat.id}
                  onPress={() => {
                    setCategoryId(cat.id);
                    if (error) setError(null);
                  }}
                />
              ))}
            </View>
          )}

          {/* Rythmes */}
          <SectionTitle>Rythmes</SectionTitle>
          <Text style={{ color: c.textSecondary, fontSize: 13, marginTop: -spacing.sm }}>
            Tu peux en choisir plusieurs. Le premier que tu touches devient le rythme principal.
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {rhythms.map((r) => (
              <Choice
                key={r.id}
                label={r.name}
                dot={rhythmColor(r, c.accentSoft)}
                selected={rhythmIds.includes(r.id)}
                onPress={() => toggleRhythm(r.id)}
              />
            ))}
          </View>
          {principal && rhythmIds.length > 1 ? (
            <Text style={{ color: c.textSecondary, fontSize: 13 }}>
              Rythme principal : <Text style={{ color: c.text, fontWeight: '700' }}>{principal.name}</Text>
            </Text>
          ) : null}

          {/* Tonalite et tempo */}
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 1 }}>
              <FormField
                label="Tonalité"
                value={keySignature}
                onChangeText={setKeySignature}
                placeholder="ex. Sol"
                autoCapitalize="words"
                maxLength={10}
              />
            </View>
            <View style={{ flex: 1 }}>
              <FormField
                label="Tempo (bpm)"
                value={tempoText}
                onChangeText={(t) => setTempoText(t.replace(/[^0-9]/g, ''))}
                placeholder="ex. 108"
                keyboardType="number-pad"
                maxLength={3}
              />
            </View>
          </View>

          {/* Paroles */}
          <SectionTitle>Paroles *</SectionTitle>
          {sections.map((section, index) => (
            <View
              key={section.key}
              style={{
                backgroundColor: c.card,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: c.border,
                borderLeftWidth: 4,
                borderLeftColor: section.type === 'chorus' ? c.primary : c.accent,
                padding: spacing.md,
                gap: spacing.sm,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: '800' }}>
                  {index + 1}.
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ flex: 1 }}
                  contentContainerStyle={{ gap: 6 }}
                  keyboardShouldPersistTaps="handled"
                >
                  {SECTION_CHOICES.map((choice) => (
                    <Choice
                      key={choice.type}
                      small
                      label={choice.label}
                      selected={section.type === choice.type}
                      onPress={() => updateSection(section.key, { type: choice.type })}
                    />
                  ))}
                </ScrollView>
                {sections.length > 1 ? (
                  <Pressable
                    onPress={() => removeSection(section.key)}
                    hitSlop={12}
                    accessibilityLabel="Supprimer cette section"
                  >
                    <Ionicons name="trash-outline" size={20} color={c.danger} />
                  </Pressable>
                ) : null}
              </View>
              <TextInput
                value={section.content}
                onChangeText={(t) => {
                  updateSection(section.key, { content: t });
                  if (error) setError(null);
                }}
                placeholder="Une ligne par vers"
                placeholderTextColor={c.textSecondary}
                multiline
                textAlignVertical="top"
                style={{
                  minHeight: 110,
                  color: c.text,
                  fontSize: 16,
                  lineHeight: 24,
                  padding: 0,
                }}
              />
            </View>
          ))}

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {(
              [
                ['verse', 'Couplet'],
                ['chorus', 'Refrain'],
                ['bridge', 'Pont'],
              ] as const
            ).map(([type, label]) => (
              <Pressable
                key={type}
                onPress={() => addSection(type)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  height: 38,
                  paddingHorizontal: spacing.md,
                  borderRadius: radius.pill,
                  borderWidth: 1.5,
                  borderStyle: 'dashed',
                  borderColor: c.primary,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Ionicons name="add" size={16} color={c.primary} />
                <Text style={{ color: c.primary, fontSize: 13, fontWeight: '700' }}>{label}</Text>
              </Pressable>
            ))}
          </View>

          {/* Audio (facultatif) */}
          <SectionTitle>Audio</SectionTitle>
          <Text style={{ color: c.textSecondary, fontSize: 13, marginTop: -spacing.sm }}>
            Facultatif. Choisis un fichier audio (30 Mo maximum) ou enregistre un vocal si le chant n'existe nulle part.
          </Text>
          {audio ? (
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
              <Ionicons name="musical-notes" size={22} color={c.primary} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontSize: 14, fontWeight: '700' }} numberOfLines={1}>
                  {audio.name}
                </Text>
                {audio.size ? (
                  <Text style={{ color: c.textSecondary, fontSize: 12, marginTop: 2 }}>
                    {(audio.size / (1024 * 1024)).toFixed(1)} Mo
                  </Text>
                ) : null}
              </View>
              <Pressable
                onPress={() => {
                  setAudio(null);
                  uploadedRef.current = null;
                }}
                disabled={busy}
                hitSlop={12}
                accessibilityLabel="Retirer l'audio"
              >
                <Ionicons name="close-circle" size={24} color={c.textSecondary} />
              </Pressable>
            </View>
          ) : isEdit && editing?.audio && keepExisting ? (
            <View style={{ gap: spacing.sm }}>
              <AudioPlayer path={editing.audio.storage_path} title={editing.audio.title} />
              <Pressable
                onPress={() => setKeepExisting(false)}
                disabled={busy}
                hitSlop={8}
                style={{ alignSelf: 'flex-start' }}
              >
                <Text style={{ color: c.danger, fontSize: 13, fontWeight: '700' }}>
                  Retirer ou remplacer cet audio
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ gap: spacing.sm }}>
              {!recording ? (
                <Pressable
                  onPress={() => void pickAudio()}
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    height: 50,
                    borderRadius: radius.md,
                    borderWidth: 1.5,
                    borderStyle: 'dashed',
                    borderColor: c.primary,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Ionicons name="cloud-upload-outline" size={20} color={c.primary} />
                  <Text style={{ color: c.primary, fontSize: 14, fontWeight: '700' }}>
                    Choisir un fichier audio
                  </Text>
                </Pressable>
              ) : null}
              <VoiceRecorder
                disabled={busy}
                onRecordingChange={setRecording}
                onRecorded={(file) => {
                  uploadedRef.current = null;
                  setError(null);
                  setAudio(file);
                }}
              />
            </View>
          )}

          {/* Ecoute de controle avant l'envoi */}
          {audio ? (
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
              <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 }}>
                ÉCOUTER AVANT D'ENVOYER
              </Text>
              <UriPlayer uri={audio.uri} />
            </View>
          ) : null}

          {error ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                backgroundColor: c.cardElevated,
                borderRadius: radius.md,
                padding: spacing.md,
                borderLeftWidth: 3,
                borderLeftColor: c.danger,
              }}
            >
              <Ionicons name="alert-circle" size={20} color={c.danger} />
              <Text style={{ color: c.text, flex: 1, fontSize: 14 }}>{error}</Text>
            </View>
          ) : null}

          <Pressable
            onPress={() => void submit()}
            disabled={busy || recording}
            accessibilityRole="button"
            style={({ pressed }) => ({
              opacity: busy || recording ? 0.5 : pressed ? 0.85 : 1,
              marginTop: spacing.sm,
            })}
          >
            <LinearGradient
              colors={c.flame}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{
                height: 56,
                borderRadius: radius.pill,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {busy ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <ActivityIndicator color={c.onPrimary} />
                  <Text style={{ color: c.onPrimary, fontSize: 15, fontWeight: '700' }}>
                    {phase === 'upload' ? "Envoi de l'audio…" : 'Enregistrement…'}
                  </Text>
                </View>
              ) : (
                <Text style={{ color: c.onPrimary, fontSize: 17, fontWeight: '700' }}>
                  {submitLabel}
                </Text>
              )}
            </LinearGradient>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}