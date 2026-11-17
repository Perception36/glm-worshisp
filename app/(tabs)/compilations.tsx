import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
  fetchCompilations,
  formatLongDate,
  programLabel,
  type CompilationSummary,
} from '../../src/lib/compilations';
import { useSessionStore } from '../../src/stores/sessionStore';

type Tab = 'mine' | 'shared';

export default function CompilationsScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const userId = useSessionStore((s) => s.profile?.id ?? null);

  const [tab, setTab] = useState<Tab>('mine');
  const [mine, setMine] = useState<CompilationSummary[]>([]);
  const [shared, setShared] = useState<CompilationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadedOnce = useRef(false);

  const load = useCallback(
    async (mode: 'first' | 'silent' | 'refresh') => {
      if (!userId) return;
      if (mode === 'first') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      try {
        const res = await fetchCompilations(userId);
        setMine(res.mine);
        setShared(res.shared);
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Chargement impossible.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId],
  );

  // a chaque retour sur l'onglet, les listes se mettent a jour
  useFocusEffect(
    useCallback(() => {
      void load(loadedOnce.current ? 'silent' : 'first');
      loadedOnce.current = true;
    }, [load]),
  );

  const data = tab === 'mine' ? mine : shared;

  const renderItem = ({ item }: { item: CompilationSummary }) => (
    <Pressable
      onPress={() => router.push({ pathname: '/compilation/view', params: { id: item.id } })}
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
          {item.program_date ? (
            <Text
              style={{ color: c.textSecondary, fontSize: 13, marginTop: 2, textTransform: 'capitalize' }}
              numberOfLines={1}
            >
              {formatLongDate(item.program_date)}
            </Text>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={20} color={c.textSecondary} />
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
        <View
          style={{
            borderRadius: radius.pill,
            backgroundColor: c.cardElevated,
            paddingHorizontal: spacing.sm + 2,
            paddingVertical: 4,
          }}
        >
          <Text style={{ color: c.primary, fontSize: 11, fontWeight: '800' }}>
            {programLabel(item.program_type).toUpperCase()}
          </Text>
        </View>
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
          <Ionicons name="musical-notes" size={12} color={c.accentSoft} />
          <Text style={{ color: c.accentSoft, fontSize: 11, fontWeight: '800' }}>
            {item.item_count} CHANT{item.item_count > 1 ? 'S' : ''}
          </Text>
        </View>
        {tab === 'mine' && item.is_shared ? (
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
            <Text style={{ color: c.accentSoft, fontSize: 11, fontWeight: '800' }}>PARTAGÉE</Text>
          </View>
        ) : null}
        {tab === 'shared' && item.author_name ? (
          <Text style={{ color: c.textSecondary, fontSize: 12 }}>Par {item.author_name}</Text>
        ) : null}
      </View>
    </Pressable>
  );

  const TabButton = ({ id, label, count }: { id: Tab; label: string; count: number }) => {
    const selected = tab === id;
    return (
      <Pressable
        onPress={() => setTab(id)}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        style={({ pressed }) => ({
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          height: 42,
          borderRadius: radius.pill,
          backgroundColor: selected ? c.primary : 'transparent',
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Text style={{ color: selected ? c.onPrimary : c.text, fontSize: 14, fontWeight: '700' }}>
          {label}
        </Text>
        {count > 0 ? (
          <View
            style={{
              minWidth: 20,
              height: 20,
              borderRadius: 10,
              paddingHorizontal: 6,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: selected ? c.onPrimary : c.cardElevated,
            }}
          >
            <Text style={{ color: selected ? c.primary : c.text, fontSize: 12, fontWeight: '800' }}>
              {count}
            </Text>
          </View>
        ) : null}
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top']}>
      <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.md, gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ color: c.text, fontSize: 26, fontWeight: '800', flex: 1 }}>Compilations</Text>
          <Pressable
            onPress={() => router.push('/compilation/edit')}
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
            <Text style={{ color: c.onPrimary, fontSize: 14, fontWeight: '800' }}>Nouvelle liste</Text>
          </Pressable>
        </View>

        <View
          style={{
            flexDirection: 'row',
            padding: 4,
            borderRadius: radius.pill,
            backgroundColor: c.card,
            borderWidth: 1,
            borderColor: c.border,
          }}
        >
          <TabButton id="mine" label="Mes listes" count={mine.length} />
          <TabButton id="shared" label="Partagées" count={shared.length} />
        </View>
      </View>

      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={c.primary} />
        </View>
      ) : error && data.length === 0 ? (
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
          <Pressable onPress={() => void load('first')} hitSlop={12}>
            <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700' }}>Réessayer</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={data}
          keyExtractor={(s) => s.id}
          renderItem={renderItem}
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
              <Ionicons name="list-outline" size={44} color={c.textSecondary} />
              <Text style={{ color: c.text, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>
                {tab === 'mine' ? "Tu n'as pas encore de liste" : 'Aucune liste partagée'}
              </Text>
              <Text style={{ color: c.textSecondary, fontSize: 14, textAlign: 'center' }}>
                {tab === 'mine'
                  ? 'Touche « Nouvelle liste » pour préparer les chants d\'un culte.'
                  : 'Les listes que les autres membres partagent apparaîtront ici.'}
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}