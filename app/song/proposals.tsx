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
  fetchMyProposals,
  fetchPendingSongs,
  type ProposalItem,
} from '../../src/lib/songs';
import { CategoryPill, RhythmPill, StatusBadge } from '../../src/components/SongPills';
import { selectCanManageLibrary, useSessionStore } from '../../src/stores/sessionStore';

type Tab = 'pending' | 'mine';

export default function ProposalsScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const canManage = useSessionStore(selectCanManageLibrary);
  const userId = useSessionStore((s) => s.profile?.id ?? null);

  const [tab, setTab] = useState<Tab>(canManage ? 'pending' : 'mine');
  const [pending, setPending] = useState<ProposalItem[]>([]);
  const [mine, setMine] = useState<ProposalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadedOnce = useRef(false);

  const load = useCallback(
    async (mode: 'first' | 'silent' | 'refresh') => {
      if (mode === 'first') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      try {
        const [pendingList, mineList] = await Promise.all([
          canManage ? fetchPendingSongs() : Promise.resolve([] as ProposalItem[]),
          userId ? fetchMyProposals(userId) : Promise.resolve([] as ProposalItem[]),
        ]);
        setPending(pendingList);
        setMine(mineList);
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Chargement impossible.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [canManage, userId],
  );

  // A chaque retour sur l'ecran (par ex. apres une validation), la liste se remet a jour
  useFocusEffect(
    useCallback(() => {
      void load(loadedOnce.current ? 'silent' : 'first');
      loadedOnce.current = true;
    }, [load]),
  );

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/library');
  };

  const data = tab === 'pending' ? pending : mine;

  const renderItem = ({ item }: { item: ProposalItem }) => (
    <Pressable
      onPress={() => router.push({ pathname: '/song/view', params: { id: item.id } })}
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
          {tab === 'pending' && item.proposer_name ? (
            <Text style={{ color: c.textSecondary, fontSize: 13, marginTop: 2 }} numberOfLines={1}>
              Proposé par {item.proposer_name}
            </Text>
          ) : null}
        </View>
        <StatusBadge status={item.status} />
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {item.category ? <CategoryPill category={item.category} /> : null}
        {item.rhythms.map((r, i) => (
          <RhythmPill key={r.id} rhythm={r} primary={i === 0 && item.rhythms.length > 1} />
        ))}
      </View>

      {item.status === 'rejected' && item.review_comment ? (
        <View
          style={{
            backgroundColor: c.cardElevated,
            borderRadius: radius.sm,
            borderLeftWidth: 3,
            borderLeftColor: c.danger,
            padding: spacing.sm + 2,
          }}
        >
          <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: '700' }}>MOTIF DU REFUS</Text>
          <Text style={{ color: c.text, fontSize: 14, marginTop: 2 }}>{item.review_comment}</Text>
        </View>
      ) : null}
    </Pressable>
  );

  const TabButton = ({ id, label, count }: { id: Tab; label: string; count?: number }) => {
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
        {count ? (
          <View
            style={{
              minWidth: 20,
              height: 20,
              borderRadius: 10,
              paddingHorizontal: 6,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: selected ? c.onPrimary : c.primary,
            }}
          >
            <Text style={{ color: selected ? c.primary : c.onPrimary, fontSize: 12, fontWeight: '800' }}>
              {count}
            </Text>
          </View>
        ) : null}
      </Pressable>
    );
  };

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
          {canManage ? 'Propositions' : 'Mes propositions'}
        </Text>
      </View>

      {canManage ? (
        <View
          style={{
            flexDirection: 'row',
            marginHorizontal: spacing.md,
            marginBottom: spacing.sm,
            padding: 4,
            borderRadius: radius.pill,
            backgroundColor: c.card,
            borderWidth: 1,
            borderColor: c.border,
          }}
        >
          <TabButton id="pending" label="À valider" count={pending.length} />
          <TabButton id="mine" label="Mes propositions" />
        </View>
      ) : null}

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
              <Ionicons
                name={tab === 'pending' ? 'checkmark-done-outline' : 'musical-notes-outline'}
                size={44}
                color={c.textSecondary}
              />
              <Text style={{ color: c.text, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>
                {tab === 'pending' ? 'Rien à valider' : "Tu n'as encore rien proposé"}
              </Text>
              <Text style={{ color: c.textSecondary, fontSize: 14, textAlign: 'center' }}>
                {tab === 'pending'
                  ? 'Les chants proposés par les ministres apparaîtront ici.'
                  : 'Depuis la bibliothèque, touche « Proposer un chant ».'}
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}
