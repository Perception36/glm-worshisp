import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../src/constants/theme';
import { monthLabel } from '../src/lib/activities';
import { fetchPendingClaims, reviewClaim, type PendingClaim } from '../src/lib/plans';
import { selectIsLeader, useSessionStore } from '../src/stores/sessionStore';

export default function ClaimsScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const isLeader = useSessionStore(selectIsLeader);
  const [items, setItems] = useState<PendingClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const loadedOnce = useRef(false);

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else if (!loadedOnce.current) setLoading(true);
    try {
      setItems(await fetchPendingClaims());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement impossible.');
    } finally {
      loadedOnce.current = true;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (isLeader) void load();
    }, [load, isLeader]),
  );

  const decide = async (claim: PendingClaim, approve: boolean) => {
    setBusyId(claim.claim_id);
    try {
      await reviewClaim(claim.claim_id, approve, '');
      setItems((prev) => prev.filter((x) => x.claim_id !== claim.claim_id));
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Action impossible.');
      void load();
    } finally {
      setBusyId(null);
    }
  };

  if (!isLeader) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: c.text, fontSize: 16 }}>Réservé aux leaders.</Text>
      </SafeAreaView>
    );
  }

  const monthText = (iso: string) => {
    const [y, m] = iso.split('-').map(Number);
    return monthLabel(y, m - 1);
  };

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
        <Text style={{ color: c.text, fontSize: 22, fontWeight: '800' }}>Déclarations à valider</Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={c.primary} style={{ marginTop: spacing.xl }} />
      ) : error && items.length === 0 ? (
        <View style={{ alignItems: 'center', gap: spacing.md, padding: spacing.lg }}>
          <Ionicons name="alert-circle-outline" size={40} color={c.danger} />
          <Text style={{ color: c.text, fontSize: 15, textAlign: 'center' }}>{error}</Text>
          <Pressable onPress={() => void load()} hitSlop={12}>
            <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700' }}>Réessayer</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(i) => i.claim_id}
          contentContainerStyle={{ padding: spacing.md, paddingTop: 0, gap: spacing.sm + 2, flexGrow: 1 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load(true)}
              tintColor={c.primary}
              colors={[c.primary]}
              progressBackgroundColor={c.card}
            />
          }
          ListEmptyComponent={
            <View style={{ alignItems: 'center', padding: spacing.lg, gap: spacing.sm }}>
              <Ionicons name="checkmark-done-outline" size={44} color={c.textSecondary} />
              <Text style={{ color: c.text, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>
                Rien à valider
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const busy = busyId === item.claim_id;
            return (
              <View
                style={{
                  backgroundColor: c.card,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: c.border,
                  padding: spacing.md,
                  gap: spacing.sm,
                  opacity: busy ? 0.6 : 1,
                }}
              >
                <Text style={{ color: c.text, fontSize: 16, fontWeight: '800' }}>{item.member_name}</Text>
                <Text style={{ color: c.textSecondary, fontSize: 13 }}>
                  {item.objective_title} · {monthText(item.month_start)}
                </Text>
                {item.quantity > 1 || item.claim_date ? (
                  <Text style={{ color: c.text, fontSize: 14, fontWeight: '700' }}>
                    {item.quantity > 1 ? `${String(item.quantity).replace('.', ',')} fois` : '1 fois'}
                    {item.claim_date ? ` · le ${item.claim_date.split('-').reverse().join('/')}` : ''}
                  </Text>
                ) : null}
                {item.song_title ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="musical-notes" size={16} color={c.primary} />
                    <Text style={{ color: c.text, fontSize: 14, fontWeight: '700' }}>{item.song_title}</Text>
                  </View>
                ) : null}
                {item.note ? <Text style={{ color: c.textSecondary, fontSize: 14 }}>{item.note}</Text> : null}
                <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: 4 }}>
                  <Pressable
                    onPress={() => void decide(item, false)}
                    disabled={busy}
                    accessibilityRole="button"
                    style={{
                      flex: 1,
                      height: 46,
                      borderRadius: radius.pill,
                      borderWidth: 1.5,
                      borderColor: c.danger,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ color: c.danger, fontSize: 14, fontWeight: '800' }}>Refuser</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void decide(item, true)}
                    disabled={busy}
                    accessibilityRole="button"
                    style={{
                      flex: 1,
                      height: 46,
                      borderRadius: radius.pill,
                      backgroundColor: c.primary,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ color: c.onPrimary, fontSize: 14, fontWeight: '800' }}>Valider</Text>
                  </Pressable>
                </View>
              </View>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}