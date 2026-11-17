import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { radius, spacing, useTheme } from '../constants/theme';
import {
  fetchLibrary,
  normalizeText,
  type Category,
  type Rhythm,
  type SongListItem,
} from '../lib/songs';
import { CategoryPill, RhythmPill, rhythmColor } from './SongPills';

function FilterChip({
  label,
  selected,
  onPress,
  dot,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  dot?: string;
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
        height: 36,
        paddingHorizontal: spacing.md,
        borderRadius: radius.pill,
        borderWidth: 1.5,
        borderColor: selected ? c.primary : c.border,
        backgroundColor: selected ? c.primary : c.card,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} /> : null}
      <Text style={{ color: selected ? c.onPrimary : c.text, fontSize: 13, fontWeight: '700' }}>
        {label}
      </Text>
    </Pressable>
  );
}

interface Props {
  visible: boolean;
  /** Chants deja dans la liste (dans l'ordre). */
  selectedIds: string[];
  onClose: () => void;
  /**
   * Nouvelle liste d'identifiants (les chants gardes dans leur ordre, puis les nouveaux),
   * et les chants de la bibliotheque pour retrouver leurs titres.
   */
  onConfirm: (ids: string[], library: SongListItem[]) => void;
}

/** Fenetre de choix des chants (parmi les chants valides de la bibliotheque). */
export default function SongPickerModal({ visible, selectedIds, onClose, onConfirm }: Props) {
  const { colors: c } = useTheme();

  const [songs, setSongs] = useState<SongListItem[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [rhythms, setRhythms] = useState<Rhythm[]>([]);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [rhythmId, setRhythmId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  // ordre des touches : les anciens d'abord (leur ordre), puis les nouveaux dans l'ordre choisi
  const [chosen, setChosen] = useState<string[]>([]);

  // a chaque ouverture : on repart de la selection actuelle
  useEffect(() => {
    if (!visible) return;
    setChosen(selectedIds);
    setQuery('');
    setCategoryId(null);
    setRhythmId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const lib = await fetchLibrary();
      setSongs(lib.songs);
      setCategories(lib.categories);
      setRhythms(lib.rhythms);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement impossible.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible && songs === null && !loading) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const filtered = useMemo(() => {
    const q = normalizeText(query);
    return (songs ?? []).filter((s) => {
      if (categoryId && s.category?.id !== categoryId) return false;
      if (rhythmId && !s.rhythms.some((r) => r.id === rhythmId)) return false;
      if (!q) return true;
      return normalizeText(s.title).includes(q) || normalizeText(s.artist ?? '').includes(q);
    });
  }, [songs, query, categoryId, rhythmId]);

  const hasFilter = query.trim() !== '' || categoryId !== null || rhythmId !== null;
  const resetFilters = () => {
    setQuery('');
    setCategoryId(null);
    setRhythmId(null);
  };

  const toggle = (id: string) =>
    setChosen((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const renderSong = ({ item }: { item: SongListItem }) => {
    const selected = chosen.includes(item.id);
    return (
      <Pressable
        onPress={() => toggle(item.id)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected }}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          backgroundColor: selected ? c.cardElevated : c.card,
          borderRadius: radius.md,
          borderWidth: 1.5,
          borderColor: selected ? c.primary : c.border,
          padding: spacing.md,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <Ionicons
          name={selected ? 'checkbox' : 'square-outline'}
          size={24}
          color={selected ? c.primary : c.textSecondary}
        />
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }} numberOfLines={1}>
            {item.title}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {item.category ? <CategoryPill category={item.category} /> : null}
            {item.rhythms.map((r, i) => (
              <RhythmPill key={r.id} rhythm={r} primary={i === 0 && item.rhythms.length > 1} />
            ))}
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top', 'bottom']}>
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
            onPress={onClose}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Fermer"
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: c.card,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="close" size={22} color={c.text} />
          </Pressable>
          <Text style={{ color: c.text, fontSize: 20, fontWeight: '800' }}>Choisir des chants</Text>
        </View>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            backgroundColor: c.card,
            borderRadius: radius.md,
            borderWidth: 1.5,
            borderColor: c.border,
            paddingHorizontal: spacing.md,
            height: 50,
            marginHorizontal: spacing.md,
            marginBottom: spacing.sm,
          }}
        >
          <Ionicons name="search-outline" size={20} color={c.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Rechercher un chant"
            placeholderTextColor={c.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            style={{ flex: 1, color: c.text, fontSize: 16 }}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={12} accessibilityLabel="Effacer">
              <Ionicons name="close-circle" size={20} color={c.textSecondary} />
            </Pressable>
          ) : null}
        </View>

        {songs ? (
          <View style={{ gap: spacing.sm, marginBottom: spacing.sm }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.md }}
              keyboardShouldPersistTaps="handled"
            >
              <FilterChip
                label="Toutes"
                selected={categoryId === null}
                onPress={() => setCategoryId(null)}
              />
              {categories.map((cat) => (
                <FilterChip
                  key={cat.id}
                  label={cat.name}
                  selected={categoryId === cat.id}
                  onPress={() => setCategoryId(categoryId === cat.id ? null : cat.id)}
                />
              ))}
            </ScrollView>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.md }}
              keyboardShouldPersistTaps="handled"
            >
              <FilterChip
                label="Tous les rythmes"
                selected={rhythmId === null}
                onPress={() => setRhythmId(null)}
              />
              {rhythms.map((r) => (
                <FilterChip
                  key={r.id}
                  label={r.name}
                  dot={rhythmColor(r, c.accentSoft)}
                  selected={rhythmId === r.id}
                  onPress={() => setRhythmId(rhythmId === r.id ? null : r.id)}
                />
              ))}
            </ScrollView>

            <Text style={{ color: c.textSecondary, fontSize: 12, paddingHorizontal: spacing.md }}>
              {filtered.length} chant{filtered.length > 1 ? 's' : ''}
              {hasFilter ? ' trouvé' + (filtered.length > 1 ? 's' : '') : ''}
            </Text>
          </View>
        ) : null}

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
            <Pressable onPress={() => void load()} hitSlop={12}>
              <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700' }}>Réessayer</Text>
            </Pressable>
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(s) => s.id}
            renderItem={renderSong}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: spacing.md,
              paddingBottom: spacing.md,
              gap: spacing.sm + 2,
              flexGrow: 1,
            }}
            ListEmptyComponent={
              <View
                style={{
                  flex: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: spacing.lg,
                  gap: spacing.sm,
                }}
              >
                <Text style={{ color: c.textSecondary, fontSize: 15, textAlign: 'center' }}>
                  {hasFilter ? 'Aucun chant ne correspond.' : 'Aucun chant validé dans la bibliothèque.'}
                </Text>
                {hasFilter ? (
                  <Pressable onPress={resetFilters} hitSlop={12}>
                    <Text style={{ color: c.primary, fontSize: 14, fontWeight: '700' }}>
                      Effacer les filtres
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            }
          />
        )}

        <View
          style={{
            padding: spacing.md,
            borderTopWidth: 1,
            borderTopColor: c.border,
            backgroundColor: c.card,
          }}
        >
          <Pressable
            onPress={() => onConfirm(chosen, songs ?? [])}
            accessibilityRole="button"
            style={({ pressed }) => ({
              height: 52,
              borderRadius: radius.pill,
              backgroundColor: c.primary,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Text style={{ color: c.onPrimary, fontSize: 16, fontWeight: '800' }}>
              Terminer · {chosen.length} chant{chosen.length > 1 ? 's' : ''}
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}