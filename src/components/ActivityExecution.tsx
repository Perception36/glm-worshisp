import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../constants/theme';
import {
  addActivityList,
  fetchActivityLists,
  moveActivityList,
  removeActivityList,
  type Activity,
  type ActivityList,
} from '../lib/activities';
import CompilationEvaluation from './CompilationEvaluation';
import { fetchCompilations, formatLongDate, type CompilationSummary } from '../lib/compilations';

interface Props {
  activity: Activity;
  userId: string | null;
  isLeader: boolean;
  /** Appele apres un changement (liste liee) pour recharger l'activite. */
  onChanged: () => void;
}

function Card({ children }: { children: React.ReactNode }) {
  const { colors: c } = useTheme();
  return (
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
      {children}
    </View>
  );
}

/** Choix de la liste de chants de l'activite. */
function ListPicker({
  visible,
  userId,
  isLeader,
  excludeIds,
  onClose,
  onPick,
}: {
  visible: boolean;
  userId: string | null;
  isLeader: boolean;
  excludeIds: string[];
  onClose: () => void;
  onPick: (id: string, label: string) => void;
}) {
  const { colors: c } = useTheme();
  const [label, setLabel] = useState('');
  const [items, setItems] = useState<CompilationSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !userId) return;
    setLabel('');
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchCompilations(userId);
        setItems(isLeader ? [...res.mine, ...res.shared] : res.mine);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Chargement impossible.');
      } finally {
        setLoading(false);
      }
    })();
  }, [visible, userId, isLeader]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top', 'bottom']}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md }}>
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
          <Text style={{ color: c.text, fontSize: 20, fontWeight: '800' }}>Ajouter une liste</Text>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={c.primary} style={{ marginTop: spacing.xl }} />
        ) : error ? (
          <Text style={{ color: c.danger, padding: spacing.lg, textAlign: 'center' }}>{error}</Text>
        ) : (
          <FlatList
            data={items.filter((i) => !excludeIds.includes(i.id))}
            keyExtractor={(i) => i.id}
            contentContainerStyle={{ padding: spacing.md, gap: spacing.sm + 2 }}
            ListHeaderComponent={
              <View style={{ gap: 6, paddingBottom: spacing.sm }}>
                <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '700' }}>
                  Nom de cette liste dans l'activité (facultatif)
                </Text>
                <TextInput
                  value={label}
                  onChangeText={setLabel}
                  placeholder="Ex : Louange 1, Adoration 1…"
                  placeholderTextColor={c.textSecondary}
                  maxLength={60}
                  style={{
                    height: 48,
                    color: c.text,
                    fontSize: 16,
                    backgroundColor: c.card,
                    borderRadius: radius.md,
                    borderWidth: 1.5,
                    borderColor: c.border,
                    paddingHorizontal: spacing.md,
                  }}
                />
                <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '700', marginTop: spacing.sm }}>
                  Touche ensuite la liste à ajouter
                </Text>
              </View>
            }
            ListEmptyComponent={
              <Text style={{ color: c.textSecondary, textAlign: 'center', padding: spacing.lg }}>
                Aucune liste disponible. Crée-en une dans l'onglet Compilations.
              </Text>
            }
            renderItem={({ item }) => {
              const selected = false;
              return (
                <Pressable
                  onPress={() => onPick(item.id, label)}
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    backgroundColor: selected ? c.cardElevated : c.card,
                    borderRadius: radius.md,
                    borderWidth: 1.5,
                    borderColor: selected ? c.primary : c.border,
                    padding: spacing.md,
                    gap: 4,
                    opacity: pressed ? 0.85 : 1,
                  })}
                >
                  <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={{ color: c.textSecondary, fontSize: 13 }}>
                    {item.item_count} chant{item.item_count > 1 ? 's' : ''}
                    {item.program_date ? ` · ${formatLongDate(item.program_date)}` : ''}
                  </Text>
                </Pressable>
              );
            }}
          />
        )}
      </SafeAreaView>
    </Modal>
  );
}

export default function ActivityExecution({ activity, userId, isLeader, onChanged }: Props) {
  const { colors: c } = useTheme();
  const router = useRouter();

  const canLink = isLeader || activity.lead_id === userId;

  const [lists, setLists] = useState<ActivityList[]>([]);
  const [loadingLists, setLoadingLists] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const loadLists = useCallback(async () => {
    try {
      setLists(await fetchActivityLists(activity.id));
      setListError(null);
    } catch (e) {
      setListError(e instanceof Error ? e.message : 'Chargement impossible.');
    } finally {
      setLoadingLists(false);
    }
  }, [activity.id]);

  useEffect(() => {
    void loadLists();
  }, [loadLists]);

  const run = async (action: () => Promise<void>) => {
    try {
      await action();
      await loadLists();
      onChanged();
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Modification impossible.');
    }
  };

  const add = (compilationId: string, label: string) => {
    setPickerOpen(false);
    void run(() => addActivityList(activity.id, compilationId, label));
  };

  const confirmRemove = (l: ActivityList) =>
    Alert.alert('Retirer', `Retirer « ${l.label || l.title} » de cette activité ?`, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Retirer', style: 'destructive', onPress: () => void run(() => removeActivityList(l.id)) },
    ]);

  return (
    <>
      {loadingLists ? (
        <Card>
          <ActivityIndicator color={c.primary} />
        </Card>
      ) : listError ? (
        <Card>
          <Text style={{ color: c.danger, fontSize: 14 }}>{listError}</Text>
        </Card>
      ) : lists.length === 0 ? (
        <Card>
          <Text style={{ color: c.text, fontSize: 17, fontWeight: '800' }}>Listes de chants</Text>
          {canLink ? (
            <>
              <Text style={{ color: c.textSecondary, fontSize: 14 }}>
                Ajoute les listes préparées dans l'application (autant que tu veux) : ce sont elles qui seront évaluées.
              </Text>
              <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
                <Pressable
                  onPress={() => setPickerOpen(true)}
                  accessibilityRole="button"
                  style={{
                    height: 44,
                    paddingHorizontal: spacing.lg,
                    borderRadius: radius.pill,
                    backgroundColor: c.primary,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: c.onPrimary, fontSize: 14, fontWeight: '800' }}>Ajouter une liste</Text>
                </Pressable>
                <Pressable
                  onPress={() => router.push('/compilation/edit')}
                  accessibilityRole="button"
                  style={{
                    height: 44,
                    paddingHorizontal: spacing.lg,
                    borderRadius: radius.pill,
                    borderWidth: 1.5,
                    borderColor: c.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: c.text, fontSize: 14, fontWeight: '700' }}>Nouvelle liste</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <Text style={{ color: c.textSecondary, fontSize: 14 }}>
              Le lead n'a pas encore choisi ses listes de chants.
            </Text>
          )}
        </Card>
      ) : (
        <>
          {lists.map((l, index) => (
            <View key={l.id} style={{ gap: spacing.md }}>
              <Card>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text style={{ color: c.text, fontSize: 17, fontWeight: '800', flex: 1 }} numberOfLines={2}>
                    {l.label || (lists.length > 1 ? `Liste ${index + 1}` : 'Liste de chants')}
                  </Text>
                  {canLink && lists.length > 1 ? (
                    <>
                      <Pressable
                        onPress={() => void run(() => moveActivityList(l.id, -1))}
                        disabled={index === 0}
                        hitSlop={8}
                        accessibilityLabel="Monter"
                        style={{ opacity: index === 0 ? 0.3 : 1 }}
                      >
                        <Ionicons name="chevron-up" size={22} color={c.textSecondary} />
                      </Pressable>
                      <Pressable
                        onPress={() => void run(() => moveActivityList(l.id, 1))}
                        disabled={index === lists.length - 1}
                        hitSlop={8}
                        accessibilityLabel="Descendre"
                        style={{ opacity: index === lists.length - 1 ? 0.3 : 1 }}
                      >
                        <Ionicons name="chevron-down" size={22} color={c.textSecondary} />
                      </Pressable>
                    </>
                  ) : null}
                  {canLink ? (
                    <Pressable onPress={() => confirmRemove(l)} hitSlop={8} accessibilityLabel="Retirer cette liste">
                      <Ionicons name="trash-outline" size={20} color={c.danger} />
                    </Pressable>
                  ) : null}
                </View>
                <Pressable
                  onPress={() => router.push({ pathname: '/compilation/view', params: { id: l.compilation_id } })}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                >
                  <Ionicons name="musical-notes" size={18} color={c.primary} />
                  <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                    {l.title}
                  </Text>
                </Pressable>
                <Text style={{ color: c.textSecondary, fontSize: 13 }}>
                  {l.item_count} chant{l.item_count > 1 ? 's' : ''}
                  {l.author_name ? ` · par ${l.author_name}` : ''}
                </Text>
              </Card>
              <CompilationEvaluation compilationId={l.compilation_id} isLeader={isLeader} />
            </View>
          ))}
          {canLink ? (
            <Pressable
              onPress={() => setPickerOpen(true)}
              accessibilityRole="button"
              style={{
                height: 46,
                borderRadius: radius.pill,
                borderWidth: 1.5,
                borderColor: c.primary,
                flexDirection: 'row',
                gap: 6,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="add" size={20} color={c.primary} />
              <Text style={{ color: c.primary, fontSize: 14, fontWeight: '800' }}>Ajouter une autre liste</Text>
            </Pressable>
          ) : null}
        </>
      )}

      <ListPicker
        visible={pickerOpen}
        userId={userId}
        isLeader={isLeader}
        excludeIds={lists.map((l) => l.compilation_id)}
        onClose={() => setPickerOpen(false)}
        onPick={add}
      />
    </>
  );
}