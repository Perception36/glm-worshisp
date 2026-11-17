import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../../src/constants/theme';
import {
  PROGRAM_TYPES,
  fetchCompilation,
  formatLongDate,
  isoToFrInput,
  nextWeekday,
  parseFrDate,
  saveCompilation,
  weekdayOf,
  type ProgramType,
} from '../../src/lib/compilations';
import type { SongListItem } from '../../src/lib/songs';
import SongPickerModal from '../../src/components/SongPickerModal';
import { useSessionStore } from '../../src/stores/sessionStore';

// ---------------------------------------------------------------------
// Composants definis hors de l'ecran pour que les champs gardent le focus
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
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors: c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => ({
        height: 38,
        paddingHorizontal: spacing.md,
        borderRadius: radius.pill,
        borderWidth: 1.5,
        borderColor: selected ? c.primary : c.border,
        backgroundColor: selected ? c.primary : c.card,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Text style={{ color: selected ? c.onPrimary : c.text, fontSize: 13, fontWeight: '700' }}>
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
// Ecran : creer ou modifier une liste (?id=... pour modifier)
// ---------------------------------------------------------------------

export default function CompilationEditScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const { id: editId } = useLocalSearchParams<{ id?: string }>();
  const isEdit = !!editId;
  const userId = useSessionStore((s) => s.profile?.id ?? null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [programType, setProgramType] = useState<ProgramType>('sunday');
  // nouvelle liste : on propose directement le prochain dimanche
  const [dateText, setDateText] = useState(() => (editId ? '' : isoToFrInput(nextWeekday(0))));
  const [isShared, setIsShared] = useState(false);
  const [items, setItems] = useState<SongListItem[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);

  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // derniere date proposee automatiquement : on ne l'ecrase pas si l'utilisateur l'a changee
  const suggestedRef = useRef<string>(editId ? '' : isoToFrInput(nextWeekday(0)));

  useEffect(() => {
    if (!editId) return;
    let cancelled = false;
    setLoading(true);
    fetchCompilation(editId)
      .then((comp) => {
        if (cancelled) return;
        if (!comp) {
          setLoadError('Liste introuvable.');
          return;
        }
        if (comp.created_by !== userId) {
          setLoadError('Tu ne peux modifier que tes propres listes.');
          return;
        }
        setTitle(comp.title);
        setDescription(comp.description ?? '');
        setProgramType(comp.program_type === 'worship' ? 'sunday' : comp.program_type);
        setDateText(isoToFrInput(comp.program_date));
        setIsShared(comp.is_shared);
        setItems(comp.items.map((i) => i.song));
      })
      .catch((e) => {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : 'Chargement impossible.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [editId, userId]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/compilations');
  };

  const changeType = (type: ProgramType) => {
    setProgramType(type);
    if (error) setError(null);
    // on met a jour la date proposee, sauf si l'utilisateur a saisi la sienne
    const day = weekdayOf(type);
    if (day !== null && (dateText.trim() === '' || dateText === suggestedRef.current)) {
      const next = isoToFrInput(nextWeekday(day));
      suggestedRef.current = next;
      setDateText(next);
    }
  };

  const move = (index: number, direction: -1 | 1) => {
    setItems((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });
  };

  const removeAt = (index: number) => setItems((prev) => prev.filter((_, i) => i !== index));

  const onPicked = (ids: string[], library: SongListItem[]) => {
    const known = new Map<string, SongListItem>();
    for (const s of library) known.set(s.id, s);
    for (const s of items) known.set(s.id, s);
    setItems(ids.map((id) => known.get(id)).filter((s): s is SongListItem => !!s));
    setPickerOpen(false);
    if (error) setError(null);
  };

  const validate = (): { ok: true; date: string | null } | { ok: false; message: string } => {
    if (title.trim().length < 2) return { ok: false, message: 'Donne un titre à la liste.' };
    let date: string | null = null;
    if (dateText.trim()) {
      date = parseFrDate(dateText);
      if (!date) return { ok: false, message: 'Date invalide. Écris-la ainsi : 22/11/2026.' };
    }
    if (items.length === 0) return { ok: false, message: 'Ajoute au moins un chant.' };
    return { ok: true, date };
  };

  const submit = async () => {
    if (busy) return;
    const check = validate();
    if (!check.ok) {
      setError(check.message);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const id = await saveCompilation({
        id: editId ?? null,
        title: title.trim(),
        description: description.trim(),
        programDate: check.date,
        programType,
        isShared,
        songIds: items.map((s) => s.id),
      });
      router.replace({ pathname: '/compilation/view', params: { id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Enregistrement impossible.');
      setBusy(false);
    }
  };

  const header = (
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
        {isEdit ? 'Modifier la liste' : 'Nouvelle liste'}
      </Text>
    </View>
  );

  if (isEdit && (loading || loadError)) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top']}>
        {header}
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            padding: spacing.lg,
            gap: spacing.md,
          }}
        >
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

  const day = weekdayOf(programType);
  const parsedDate = parseFrDate(dateText);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top']}>
      {header}

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xl * 2, gap: spacing.md }}
          keyboardShouldPersistTaps="handled"
        >
          <FormField
            label="Titre *"
            value={title}
            onChangeText={(t) => {
              setTitle(t);
              if (error) setError(null);
            }}
            placeholder="ex. Culte du dimanche"
            autoCapitalize="sentences"
            maxLength={100}
          />

          <SectionTitle>Programme</SectionTitle>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {PROGRAM_TYPES.map((p) => (
              <Choice
                key={p.value}
                label={p.label}
                selected={programType === p.value}
                onPress={() => changeType(p.value)}
              />
            ))}
          </View>

          <FormField
            label="Date"
            value={dateText}
            onChangeText={(t) => {
              setDateText(t);
              if (error) setError(null);
            }}
            placeholder="JJ/MM/AAAA"
            keyboardType="numbers-and-punctuation"
            maxLength={10}
            hint={
              parsedDate
                ? formatLongDate(parsedDate)
                : dateText.trim()
                  ? 'Écris la date ainsi : 22/11/2026'
                  : 'Facultatif'
            }
          />
          {day !== null ? (
            <Pressable
              onPress={() => {
                const next = isoToFrInput(nextWeekday(day));
                suggestedRef.current = next;
                setDateText(next);
              }}
              hitSlop={8}
              style={{ alignSelf: 'flex-start', marginTop: -spacing.sm }}
            >
              <Text style={{ color: c.primary, fontSize: 13, fontWeight: '700' }}>
                Proposer le prochain {PROGRAM_TYPES.find((p) => p.value === programType)?.label.toLowerCase()}
              </Text>
            </Pressable>
          ) : null}

          <FormField
            label="Note"
            value={description}
            onChangeText={setDescription}
            placeholder="Facultatif (thème, consigne…)"
            autoCapitalize="sentences"
            maxLength={200}
          />

          {/* Chants */}
          <SectionTitle>{`Chants (${items.length})`}</SectionTitle>
          {items.length === 0 ? (
            <Text style={{ color: c.textSecondary, fontSize: 14 }}>
              Aucun chant pour l'instant. Touche « Ajouter des chants » pour les choisir.
            </Text>
          ) : (
            items.map((song, index) => (
              <View
                key={song.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.sm,
                  backgroundColor: c.card,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: c.border,
                  paddingVertical: spacing.sm + 2,
                  paddingHorizontal: spacing.md,
                }}
              >
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    backgroundColor: c.cardElevated,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: c.primary, fontSize: 13, fontWeight: '800' }}>{index + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }} numberOfLines={1}>
                    {song.title}
                  </Text>
                  <Text style={{ color: c.textSecondary, fontSize: 12 }} numberOfLines={1}>
                    {[song.category?.name, song.rhythms[0]?.name].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Pressable
                  onPress={() => move(index, -1)}
                  disabled={index === 0}
                  hitSlop={8}
                  accessibilityLabel="Monter"
                  style={{ opacity: index === 0 ? 0.25 : 1, padding: 4 }}
                >
                  <Ionicons name="chevron-up" size={22} color={c.text} />
                </Pressable>
                <Pressable
                  onPress={() => move(index, 1)}
                  disabled={index === items.length - 1}
                  hitSlop={8}
                  accessibilityLabel="Descendre"
                  style={{ opacity: index === items.length - 1 ? 0.25 : 1, padding: 4 }}
                >
                  <Ionicons name="chevron-down" size={22} color={c.text} />
                </Pressable>
                <Pressable
                  onPress={() => removeAt(index)}
                  hitSlop={8}
                  accessibilityLabel="Retirer ce chant"
                  style={{ padding: 4 }}
                >
                  <Ionicons name="trash-outline" size={20} color={c.danger} />
                </Pressable>
              </View>
            ))
          )}

          <Pressable
            onPress={() => setPickerOpen(true)}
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
            <Ionicons name="add" size={20} color={c.primary} />
            <Text style={{ color: c.primary, fontSize: 14, fontWeight: '700' }}>Ajouter des chants</Text>
          </Pressable>

          {/* Partage */}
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
              marginTop: spacing.sm,
            }}
          >
            <Ionicons name="people-outline" size={22} color={c.accentSoft} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>
                Partager avec les membres
              </Text>
              <Text style={{ color: c.textSecondary, fontSize: 12, marginTop: 2 }}>
                {isShared
                  ? 'Tous les membres pourront voir cette liste.'
                  : 'Seul toi (et les leaders) la voyez.'}
              </Text>
            </View>
            <Switch
              value={isShared}
              onValueChange={setIsShared}
              trackColor={{ false: c.border, true: c.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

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
            disabled={busy}
            accessibilityRole="button"
            style={({ pressed }) => ({
              opacity: busy ? 0.5 : pressed ? 0.85 : 1,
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
                <ActivityIndicator color={c.onPrimary} />
              ) : (
                <Text style={{ color: c.onPrimary, fontSize: 17, fontWeight: '700' }}>
                  {isEdit ? 'Enregistrer la liste' : 'Créer la liste'}
                </Text>
              )}
            </LinearGradient>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      <SongPickerModal
        visible={pickerOpen}
        selectedIds={items.map((s) => s.id)}
        onClose={() => setPickerOpen(false)}
        onConfirm={onPicked}
      />
    </SafeAreaView>
  );
}