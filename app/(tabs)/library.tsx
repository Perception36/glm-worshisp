import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../../src/constants/theme';
import {
  fetchLibrary,
  fetchPendingCount,
  normalizeText,
  type Library,
  type SongListItem,
} from '../../src/lib/songs';
import { CategoryPill, RhythmPill, rhythmColor } from '../../src/components/SongPills';
import { selectCanManageLibrary, useSessionStore } from '../../src/stores/sessionStore';

export default function LibraryScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const canManage = useSessionStore(selectCanManageLibrary);

  const [library, setLibrary] = useState<Library | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const loadedOnce = useRef(false);

  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [rhythmId, setRhythmId] = useState<string | null>(null);

  const load = useCallback(
    async (mode: 'first' | 'silent' | 'refresh') => {
      if (mode === 'first') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      try {
        setLibrary(await fetchLibrary());
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Chargement impossible.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
      // Pastille « a valider » pour les responsables (sans importance si elle echoue)
      if (canManage) {
        try {
          setPendingCount(await fetchPendingCount());
        } catch {
          /* ignore */
        }
      }
    },
    [canManage],
  );

  // A chaque retour sur l'onglet (apres une validation, un ajout...), la liste se met a jour
  useFocusEffect(
    useCallback(() => {
      void load(loadedOnce.current ? 'silent' : 'first');
      loadedOnce.current = true;
    }, [load]),
  );

  const filtered = useMemo(() => {
    if (!library) return [];
    const q = normalizeText(query);
    return library.songs.filter((s) => {
      if (categoryId && s.category?.id !== categoryId) return false;
      if (rhythmId && !s.rhythms.some((r) => r.id === rhythmId)) return false;
      if (!q) return true;
      return normalizeText(s.title).includes(q) || normalizeText(s.artist ?? '').includes(q);
    });
  }, [library, query, categoryId, rhythmId]);

  const hasFilter = query.trim() !== '' || categoryId !== null || rhythmId !== null;

  const resetFilters = () => {
    setQuery('');
    setCategoryId(null);
    setRhythmId(null);
  };

  const openSong = (song: SongListItem) =>
    router.push({ pathname: '/song/view', params: { id: song.id } });

  // -- petits morceaux d'interface ---------------------------------------

  const Chip = ({
    label,
    selected,
    onPress,
    dot,
  }: {
    label: string;
    selected: boolean;
    onPress: () => void;
    dot?: string;
  }) => (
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
      {dot ? (
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} />
      ) : null}
      <Text
        style={{
          color: selected ? c.onPrimary : c.text,
          fontSize: 13,
          fontWeight: '700',
        }}
      >
        {label}
      </Text>
    </Pressable>
  );

  const renderSong = ({ item }: { item: SongListItem }) => (
    <Pressable
      onPress={() => openSong(item)}
      accessibilityRole="button"
      accessibilityLabel={`Ouvrir ${item.title}`}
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
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontSize: 17, fontWeight: '700' }} numberOfLines={1}>
            {item.title}
          </Text>
          {item.artist ? (
            <Text style={{ color: c.textSecondary, fontSize: 13, marginTop: 2 }} numberOfLines={1}>
              {item.artist}
            </Text>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={20} color={c.textSecondary} />
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
        {item.category ? <CategoryPill category={item.category} /> : null}
        {item.rhythms.map((r, i) => (
          <RhythmPill key={r.id} rhythm={r} primary={i === 0 && item.rhythms.length > 1} />
        ))}
        {item.key_signature || item.tempo ? (
          <Text style={{ color: c.textSecondary, fontSize: 12, marginLeft: 2 }}>
            {[item.key_signature, item.tempo ? `${item.tempo} bpm` : null]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );

  // -- rendu -------------------------------------------------------------

  const total = library?.songs.length ?? 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top']}>
      <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.md, gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
          <Text style={{ color: c.text, fontSize: 26, fontWeight: '800' }}>Bibliothèque</Text>
          {library ? (
            <Text style={{ color: c.textSecondary, fontSize: 14 }}>
              {total} chant{total > 1 ? 's' : ''}
            </Text>
          ) : null}
        </View>

        {/* Actions : proposer un chant, voir les propositions */}
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Pressable
            onPress={() => router.push('/song/new')}
            accessibilityRole="button"
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              height: 40,
              paddingHorizontal: spacing.md,
              borderRadius: radius.pill,
              backgroundColor: c.primary,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Ionicons name="add" size={18} color={c.onPrimary} />
            <Text style={{ color: c.onPrimary, fontSize: 14, fontWeight: '800' }}>
              {canManage ? 'Ajouter un chant' : 'Proposer un chant'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/song/proposals')}
            accessibilityRole="button"
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              height: 40,
              paddingHorizontal: spacing.md,
              borderRadius: radius.pill,
              borderWidth: 1.5,
              borderColor: c.border,
              backgroundColor: c.card,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Text style={{ color: c.text, fontSize: 14, fontWeight: '700' }}>
              {canManage ? 'À valider' : 'Mes propositions'}
            </Text>
            {canManage && pendingCount > 0 ? (
              <View
                style={{
                  minWidth: 20,
                  height: 20,
                  borderRadius: 10,
                  paddingHorizontal: 6,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: c.danger,
                }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>{pendingCount}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        {/* Recherche */}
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
            returnKeyType="search"
            style={{ flex: 1, color: c.text, fontSize: 16 }}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={12} accessibilityLabel="Effacer">
              <Ionicons name="close-circle" size={20} color={c.textSecondary} />
            </Pressable>
          ) : null}
        </View>

        {/* Filtres */}
        {library ? (
          <View style={{ gap: spacing.sm }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: spacing.sm }}
              keyboardShouldPersistTaps="handled"
            >
              <Chip
                label="Toutes"
                selected={categoryId === null}
                onPress={() => setCategoryId(null)}
              />
              {library.categories.map((cat) => (
                <Chip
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
              contentContainerStyle={{ gap: spacing.sm }}
              keyboardShouldPersistTaps="handled"
            >
              <Chip
                label="Tous les rythmes"
                selected={rhythmId === null}
                onPress={() => setRhythmId(null)}
              />
              {library.rhythms.map((r) => (
                <Chip
                  key={r.id}
                  label={r.name}
                  dot={rhythmColor(r, c.accentSoft)}
                  selected={rhythmId === r.id}
                  onPress={() => setRhythmId(rhythmId === r.id ? null : r.id)}
                />
              ))}
            </ScrollView>
          </View>
        ) : null}
      </View>

      {/* Contenu */}
      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={c.primary} />
        </View>
      ) : error && !library ? (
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
          <Pressable
            onPress={() => void load('first')}
            style={({ pressed }) => ({
              height: 46,
              paddingHorizontal: spacing.lg,
              borderRadius: radius.pill,
              borderWidth: 1.5,
              borderColor: c.primary,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.7 : 1,
            })}
          >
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
            padding: spacing.md,
            paddingBottom: spacing.xl,
            gap: spacing.sm + 2,
            flexGrow: 1,
          }}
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
              <Text style={{ color: c.text, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>
                {hasFilter ? 'Aucun chant ne correspond' : 'Aucun chant pour le moment'}
              </Text>
              <Text style={{ color: c.textSecondary, fontSize: 14, textAlign: 'center' }}>
                {hasFilter
                  ? 'Essaie un autre mot ou retire un filtre.'
                  : 'Les chants validés apparaîtront ici.'}
              </Text>
              {hasFilter ? (
                <Pressable onPress={resetFilters} hitSlop={12} style={{ marginTop: spacing.sm }}>
                  <Text style={{ color: c.primary, fontSize: 14, fontWeight: '700' }}>
                    Effacer les filtres
                  </Text>
                </Pressable>
              ) : null}
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}
