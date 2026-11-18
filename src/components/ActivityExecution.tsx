import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../constants/theme';
import { setActivityCompilation, type Activity } from '../lib/activities';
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
  currentId,
  onClose,
  onPick,
}: {
  visible: boolean;
  userId: string | null;
  isLeader: boolean;
  currentId: string | null;
  onClose: () => void;
  onPick: (id: string | null) => void;
}) {
  const { colors: c } = useTheme();
  const [items, setItems] = useState<CompilationSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !userId) return;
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
          <Text style={{ color: c.text, fontSize: 20, fontWeight: '800' }}>Choisir la liste</Text>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={c.primary} style={{ marginTop: spacing.xl }} />
        ) : error ? (
          <Text style={{ color: c.danger, padding: spacing.lg, textAlign: 'center' }}>{error}</Text>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(i) => i.id}
            contentContainerStyle={{ padding: spacing.md, gap: spacing.sm + 2 }}
            ListHeaderComponent={
              currentId ? (
                <Pressable onPress={() => onPick(null)} hitSlop={8} style={{ paddingBottom: spacing.sm }}>
                  <Text style={{ color: c.danger, fontSize: 14, fontWeight: '700' }}>Retirer la liste actuelle</Text>
                </Pressable>
              ) : null
            }
            ListEmptyComponent={
              <Text style={{ color: c.textSecondary, textAlign: 'center', padding: spacing.lg }}>
                Aucune liste. Crée-en une dans l'onglet Compilations.
              </Text>
            }
            renderItem={({ item }) => {
              const selected = item.id === currentId;
              return (
                <Pressable
                  onPress={() => onPick(item.id)}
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
  const hasList = !!activity.compilation_id;

  const [pickerOpen, setPickerOpen] = useState(false);
  const pick = async (id: string | null) => {
    setPickerOpen(false);
    try {
      await setActivityCompilation(activity.id, id);
      onChanged();
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Modification impossible.');
    }
  };

  return (
    <>
      {/* Liste de chants */}
      <Card>
        <Text style={{ color: c.text, fontSize: 17, fontWeight: '800' }}>Liste de chants</Text>
        {hasList ? (
          <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
            <Pressable
              onPress={() =>
                router.push({ pathname: '/compilation/view', params: { id: activity.compilation_id as string } })
              }
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}
            >
              <Ionicons name="musical-notes" size={18} color={c.primary} />
              <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700' }}>Voir la liste</Text>
            </Pressable>
            {canLink ? (
              <Pressable onPress={() => setPickerOpen(true)} hitSlop={10}>
                <Text style={{ color: c.textSecondary, fontSize: 14, fontWeight: '700' }}>Changer</Text>
              </Pressable>
            ) : null}
          </View>
        ) : canLink ? (
          <>
            <Text style={{ color: c.textSecondary, fontSize: 14 }}>
              Choisis la liste préparée dans l'application : c'est elle qui sera évaluée.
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
                <Text style={{ color: c.onPrimary, fontSize: 14, fontWeight: '800' }}>Choisir ma liste</Text>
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
            Le lead n'a pas encore choisi sa liste de chants.
          </Text>
        )}
      </Card>

      {/* Evaluation de la liste liee */}
      {hasList ? (
        <CompilationEvaluation compilationId={activity.compilation_id as string} isLeader={isLeader} />
      ) : null}

      <ListPicker
        visible={pickerOpen}
        userId={userId}
        isLeader={isLeader}
        currentId={activity.compilation_id}
        onClose={() => setPickerOpen(false)}
        onPick={(id) => void pick(id)}
      />
    </>
  );
}