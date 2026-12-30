import { useCallback, useRef, useState } from 'react';
import type { ComponentProps } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../src/constants/theme';
import { fetchNotifications, markNotificationsRead, type AppNotification } from '../src/lib/notifications';
import { useNotificationStore } from '../src/stores/notificationStore';

type IconName = ComponentProps<typeof Ionicons>['name'];

const ICONS: Record<string, IconName> = {
  activity: 'calendar-outline',
  list: 'musical-notes-outline',
  objective: 'flag-outline',
  claim: 'ribbon-outline',
  claim_result: 'checkmark-circle-outline',
  signup: 'person-add-outline',
  lead: 'mic-outline',
};

function ago(iso: string): string {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "à l'instant";
  if (m < 60) return `il y a ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `il y a ${d} j`;
  return new Date(iso).toLocaleDateString('fr-FR');
}

export default function NotificationsScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const setUnread = useNotificationStore((s) => s.setUnread);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadedOnce = useRef(false);

  const load = useCallback(
    async (refresh = false) => {
      if (refresh) setRefreshing(true);
      else if (!loadedOnce.current) setLoading(true);
      try {
        const list = await fetchNotifications(80);
        setItems(list);
        setUnread(list.filter((n) => !n.is_read).length);
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Chargement impossible.');
      } finally {
        loadedOnce.current = true;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [setUnread],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const unreadCount = items.filter((n) => !n.is_read).length;

  const markAll = async () => {
    try {
      await markNotificationsRead(null);
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnread(0);
    } catch {
      void load();
    }
  };

  const open = async (n: AppNotification) => {
    if (!n.is_read) {
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
      setUnread(unreadCount - 1);
      void markNotificationsRead([n.id]).catch(() => undefined);
    }
    if (n.link) router.push(n.link as never);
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
        <Text style={{ color: c.text, fontSize: 22, fontWeight: '800', flex: 1 }}>Notifications</Text>
        {unreadCount > 0 ? (
          <Pressable onPress={() => void markAll()} hitSlop={10} accessibilityRole="button">
            <Text style={{ color: c.primary, fontSize: 13, fontWeight: '800' }}>Tout marquer comme lu</Text>
          </Pressable>
        ) : null}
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
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ padding: spacing.md, paddingTop: 0, gap: spacing.sm, flexGrow: 1 }}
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
              <Ionicons name="notifications-off-outline" size={44} color={c.textSecondary} />
              <Text style={{ color: c.text, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>
                Aucune notification
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => void open(item)}
              accessibilityRole="button"
              style={({ pressed }) => ({
                flexDirection: 'row',
                gap: spacing.md,
                alignItems: 'center',
                backgroundColor: item.is_read ? c.card : c.cardElevated,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: item.is_read ? c.border : c.primary,
                padding: spacing.md,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Ionicons name={ICONS[item.kind] ?? 'notifications-outline'} size={24} color={c.primary} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: c.text, fontSize: 15, fontWeight: item.is_read ? '600' : '800' }}>
                  {item.title}
                </Text>
                {item.body ? (
                  <Text style={{ color: c.textSecondary, fontSize: 13 }} numberOfLines={3}>
                    {item.body}
                  </Text>
                ) : null}
                <Text style={{ color: c.textSecondary, fontSize: 11 }}>{ago(item.created_at)}</Text>
              </View>
              {!item.is_read ? (
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.danger }} />
              ) : null}
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}