import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../src/constants/theme';
import {
  fetchAllChoices,
  saveCategory,
  saveRhythm,
  type ChoiceCategory,
  type ChoiceRhythm,
} from '../src/lib/choices';
import { selectIsLeader, useSessionStore } from '../src/stores/sessionStore';

type Tab = 'categories' | 'rhythms';

const PALETTE = [
  '#F58220', '#E8431B', '#FFC93C', '#4ADE80', '#2DD4BF', '#38BDF8',
  '#6366F1', '#B879C6', '#F472B6', '#A9A1B8',
];

/** Fenetre d'ajout / modification (definie hors de l'ecran pour garder le focus). */
function EditModal({
  visible,
  tab,
  initial,
  onClose,
  onSaved,
}: {
  visible: boolean;
  tab: Tab;
  initial: ChoiceCategory | ChoiceRhythm | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { colors: c } = useTheme();
  const [name, setName] = useState('');
  const [color, setColor] = useState<string | null>(null);
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastKey, setLastKey] = useState('');

  // on repart des valeurs de l'element a chaque ouverture
  const key = `${visible}-${initial?.id ?? 'new'}-${tab}`;
  if (visible && key !== lastKey) {
    setLastKey(key);
    setName(initial?.name ?? '');
    setColor(initial && 'color' in initial ? initial.color : null);
    setActive(initial?.is_active ?? true);
    setError(null);
  }
  if (!visible && lastKey !== '') setLastKey('');

  const submit = async () => {
    setError(null);
    if (name.trim().length < 2) return setError('Le nom doit avoir au moins 2 caractères.');
    setBusy(true);
    try {
      if (tab === 'categories') {
        await saveCategory({ id: initial?.id ?? null, name, isActive: active });
      } else {
        await saveRhythm({ id: initial?.id ?? null, name, color, isActive: active });
      }
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Enregistrement impossible.');
    } finally {
      setBusy(false);
    }
  };

  const label = tab === 'categories' ? 'catégorie' : 'rythme';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={{
            backgroundColor: c.background,
            borderTopLeftRadius: radius.lg,
            borderTopRightRadius: radius.lg,
            padding: spacing.lg,
            gap: spacing.md,
          }}
        >
          <Text style={{ color: c.text, fontSize: 20, fontWeight: '800' }}>
            {initial ? `Modifier la ${label}` : `Nouvelle ${label}`}
          </Text>

          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Nom"
            placeholderTextColor={c.textSecondary}
            maxLength={40}
            style={{
              height: 52,
              color: c.text,
              fontSize: 16,
              backgroundColor: c.card,
              borderRadius: radius.md,
              borderWidth: 1.5,
              borderColor: c.border,
              paddingHorizontal: spacing.md,
            }}
          />

          {tab === 'rhythms' ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '700' }}>Couleur</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {PALETTE.map((p) => (
                  <Pressable
                    key={p}
                    onPress={() => setColor(p)}
                    accessibilityRole="button"
                    accessibilityLabel={`Couleur ${p}`}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      backgroundColor: p,
                      borderWidth: color === p ? 3 : 0,
                      borderColor: c.text,
                    }}
                  />
                ))}
              </View>
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>Active</Text>
              <Text style={{ color: c.textSecondary, fontSize: 12 }}>
                Une {label} désactivée n'est plus proposée, mais les chants gardent leur valeur.
              </Text>
            </View>
            <Switch
              value={active}
              onValueChange={setActive}
              trackColor={{ true: c.primary, false: c.border }}
              thumbColor={c.text}
            />
          </View>

          {error ? <Text style={{ color: c.danger, fontSize: 14, fontWeight: '600' }}>{error}</Text> : null}

          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Pressable
              onPress={onClose}
              style={{
                flex: 1,
                height: 50,
                borderRadius: radius.pill,
                borderWidth: 1.5,
                borderColor: c.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>Annuler</Text>
            </Pressable>
            <Pressable
              onPress={() => void submit()}
              disabled={busy}
              style={{
                flex: 1,
                height: 50,
                borderRadius: radius.pill,
                backgroundColor: c.primary,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: busy ? 0.7 : 1,
              }}
            >
              {busy ? (
                <ActivityIndicator color={c.onPrimary} />
              ) : (
                <Text style={{ color: c.onPrimary, fontSize: 15, fontWeight: '800' }}>Enregistrer</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export default function ChoicesScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const isLeader = useSessionStore(selectIsLeader);

  const [tab, setTab] = useState<Tab>('categories');
  const [categories, setCategories] = useState<ChoiceCategory[]>([]);
  const [rhythms, setRhythms] = useState<ChoiceRhythm[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ChoiceCategory | ChoiceRhythm | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const loadedOnce = useRef(false);

  const load = useCallback(async (mode: 'first' | 'refresh') => {
    if (mode === 'first' && !loadedOnce.current) setLoading(true);
    if (mode === 'refresh') setRefreshing(true);
    try {
      const res = await fetchAllChoices();
      setCategories(res.categories);
      setRhythms(res.rhythms);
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
      if (isLeader) void load('first');
    }, [load, isLeader]),
  );

  const openEditor = (item: ChoiceCategory | ChoiceRhythm | null) => {
    setEditing(item);
    setModalOpen(true);
  };

  const toggleActive = async (item: ChoiceCategory | ChoiceRhythm) => {
    try {
      if (tab === 'categories') {
        await saveCategory({ id: item.id, name: item.name, isActive: !item.is_active });
      } else {
        const r = item as ChoiceRhythm;
        await saveRhythm({ id: r.id, name: r.name, color: r.color, isActive: !r.is_active });
      }
      await load('first');
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Modification impossible.');
    }
  };

  if (!isLeader) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: c.text, fontSize: 16 }}>Réservé aux leaders.</Text>
      </SafeAreaView>
    );
  }

  const data: (ChoiceCategory | ChoiceRhythm)[] = tab === 'categories' ? categories : rhythms;

  const renderItem = ({ item }: { item: ChoiceCategory | ChoiceRhythm }) => {
    const color = 'color' in item ? item.color : null;
    return (
      <Pressable
        onPress={() => openEditor(item)}
        accessibilityRole="button"
        accessibilityLabel={`Modifier ${item.name}`}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          backgroundColor: c.card,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: c.border,
          padding: spacing.md,
          opacity: pressed ? 0.85 : item.is_active ? 1 : 0.55,
        })}
      >
        {tab === 'rhythms' ? (
          <View
            style={{
              width: 18,
              height: 18,
              borderRadius: 9,
              backgroundColor: color ?? c.accentSoft,
            }}
          />
        ) : (
          <Ionicons name="pricetag-outline" size={20} color={c.primary} />
        )}
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }} numberOfLines={1}>
            {item.name}
          </Text>
          {!item.is_active ? (
            <Text style={{ color: c.textSecondary, fontSize: 12 }}>Désactivé</Text>
          ) : null}
        </View>
        <Switch
          value={item.is_active}
          onValueChange={() => void toggleActive(item)}
          trackColor={{ true: c.primary, false: c.border }}
          thumbColor={c.text}
        />
      </Pressable>
    );
  };

  const TabButton = ({ id, label }: { id: Tab; label: string }) => {
    const selected = tab === id;
    return (
      <Pressable
        onPress={() => setTab(id)}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        style={{
          flex: 1,
          height: 42,
          borderRadius: radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: selected ? c.primary : 'transparent',
        }}
      >
        <Text style={{ color: selected ? c.onPrimary : c.text, fontSize: 14, fontWeight: '700' }}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top', 'bottom']}>
      <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.md, gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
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
          <Text style={{ color: c.text, fontSize: 22, fontWeight: '800', flex: 1 }}>Catégories et rythmes</Text>
          <Pressable
            onPress={() => openEditor(null)}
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
            <Text style={{ color: c.onPrimary, fontSize: 14, fontWeight: '800' }}>Ajouter</Text>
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
          <TabButton id="categories" label={`Catégories (${categories.length})`} />
          <TabButton id="rhythms" label={`Rythmes (${rhythms.length})`} />
        </View>
      </View>

      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={c.primary} />
        </View>
      ) : error && data.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, gap: spacing.md }}>
          <Ionicons name="alert-circle-outline" size={40} color={c.danger} />
          <Text style={{ color: c.text, fontSize: 15, textAlign: 'center' }}>{error}</Text>
          <Pressable onPress={() => void load('first')} hitSlop={12}>
            <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700' }}>Réessayer</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={data}
          keyExtractor={(i) => i.id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.sm + 2 }}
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
            <Text style={{ color: c.textSecondary, fontSize: 15, textAlign: 'center', padding: spacing.lg }}>
              Rien pour l'instant. Touche « Ajouter ».
            </Text>
          }
        />
      )}

      <EditModal
        visible={modalOpen}
        tab={tab}
        initial={editing}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          setModalOpen(false);
          void load('first');
        }}
      />
    </SafeAreaView>
  );
}