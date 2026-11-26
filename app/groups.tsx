import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../src/constants/theme';
import { monthLabel } from '../src/lib/activities';
import { copyPreviousGroups, deleteGroup, fetchGroups, saveGroup, type GroupRow } from '../src/lib/groups';
import { fetchMembers, type Member } from '../src/lib/members';
import { selectIsLeader, useSessionStore } from '../src/stores/sessionStore';

function Chip({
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
      style={{
        height: 38,
        paddingHorizontal: spacing.md,
        borderRadius: radius.pill,
        borderWidth: 1.5,
        borderColor: selected ? c.primary : c.border,
        backgroundColor: selected ? c.primary : c.card,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: selected ? c.onPrimary : c.text, fontSize: 13, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

function GroupModal({
  visible,
  group,
  members,
  year,
  month0,
  onClose,
  onSaved,
}: {
  visible: boolean;
  group: GroupRow | null;
  members: Member[];
  year: number;
  month0: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { colors: c } = useTheme();
  const [name, setName] = useState('');
  const [mission, setMission] = useState('');
  const [responsible, setResponsible] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seen, setSeen] = useState(false);

  if (visible && !seen) {
    setSeen(true);
    setName(group?.name ?? '');
    setMission(group?.mission ?? '');
    setResponsible(group?.responsible_id ?? null);
    setSelected(group?.members.map((m) => m.id) ?? []);
    setError(null);
  }
  if (!visible && seen) setSeen(false);

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const save = async () => {
    setError(null);
    if (name.trim().length < 2) return setError('Le nom du groupe est obligatoire.');
    setBusy(true);
    try {
      const ids = responsible && !selected.includes(responsible) ? [...selected, responsible] : selected;
      await saveGroup({
        id: group?.group_id ?? null,
        year,
        month0,
        name,
        mission,
        responsibleId: responsible,
        memberIds: ids,
      });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Enregistrement impossible.');
    } finally {
      setBusy(false);
    }
  };

  const inputStyle = {
    color: c.text,
    fontSize: 16,
    backgroundColor: c.card,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: c.border,
    paddingHorizontal: spacing.md,
  } as const;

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
            maxHeight: '92%',
          }}
        >
          <Text style={{ color: c.text, fontSize: 20, fontWeight: '800' }}>
            {group ? 'Modifier le groupe' : 'Nouveau groupe'}
          </Text>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
            <View style={{ gap: 6 }}>
              <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '700' }}>Nom</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Ex : Groupe Louange (Technique)"
                placeholderTextColor={c.textSecondary}
                style={{ ...inputStyle, height: 50 }}
              />
            </View>
            <View style={{ gap: 6 }}>
              <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '700' }}>Mission (facultatif)</Text>
              <TextInput
                value={mission}
                onChangeText={setMission}
                placeholder="Ex : Choisir les chants spéciaux et travailler les vocalises"
                placeholderTextColor={c.textSecondary}
                multiline
                style={{ ...inputStyle, minHeight: 80, paddingVertical: spacing.sm, textAlignVertical: 'top' }}
              />
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '700' }}>Responsable</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                <Chip label="Aucun" selected={responsible === null} onPress={() => setResponsible(null)} />
                {members.map((m) => (
                  <Chip
                    key={m.id}
                    label={m.full_name}
                    selected={responsible === m.id}
                    onPress={() => setResponsible(responsible === m.id ? null : m.id)}
                  />
                ))}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '700' }}>
                Membres ({selected.length})
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {members.map((m) => (
                  <Chip
                    key={m.id}
                    label={m.full_name}
                    selected={selected.includes(m.id) || responsible === m.id}
                    onPress={() => toggle(m.id)}
                  />
                ))}
              </View>
              <Text style={{ color: c.textSecondary, fontSize: 12 }}>
                Un membre ajouté ici quitte son ancien groupe de ce mois.
              </Text>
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
                onPress={() => void save()}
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
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export default function GroupsScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const isLeader = useSessionStore(selectIsLeader);
  const params = useLocalSearchParams<{ y?: string; m?: string }>();
  const now = new Date();
  const [year, setYear] = useState(Number(params.y) || now.getFullYear());
  const [month0, setMonth0] = useState(
    params.m !== undefined && params.m !== '' && !Number.isNaN(Number(params.m)) ? Number(params.m) : now.getMonth(),
  );
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<GroupRow | null>(null);
  const loadedOnce = useRef(false);

  const load = useCallback(
    async (y = year, m = month0) => {
      if (!loadedOnce.current) setLoading(true);
      try {
        const [g, mem] = await Promise.all([
          fetchGroups(y, m),
          isLeader ? fetchMembers() : Promise.resolve([] as Member[]),
        ]);
        setGroups(g);
        setMembers(mem.filter((x) => x.status === 'active'));
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Chargement impossible.');
      } finally {
        loadedOnce.current = true;
        setLoading(false);
      }
    },
    [year, month0, isLeader],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const goMonth = (delta: number) => {
    const d = new Date(year, month0 + delta, 1);
    setYear(d.getFullYear());
    setMonth0(d.getMonth());
    setLoading(true);
    void load(d.getFullYear(), d.getMonth());
  };

  const copyPrev = async () => {
    try {
      const n = await copyPreviousGroups(year, month0);
      Alert.alert('Groupes', n > 0 ? `${n} groupe(s) copié(s).` : 'Aucun groupe le mois précédent.');
      await load();
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Copie impossible.');
    }
  };

  const confirmDelete = (g: GroupRow) =>
    Alert.alert('Supprimer', `Supprimer le groupe « ${g.name} » ?`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteGroup(g.group_id);
            await load();
          } catch (e) {
            Alert.alert('Erreur', e instanceof Error ? e.message : 'Suppression impossible.');
          }
        },
      },
    ]);

  const best = groups.length > 0 && groups[0].avg_rate !== null ? groups[0].group_id : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 }}>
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
          <Text style={{ color: c.text, fontSize: 22, fontWeight: '800', flex: 1 }}>Groupes</Text>
          {isLeader && groups.length > 0 ? (
            <Pressable
              onPress={() => {
                setEditing(null);
                setModal(true);
              }}
              hitSlop={10}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
            >
              <Ionicons name="add" size={20} color={c.primary} />
              <Text style={{ color: c.primary, fontSize: 14, fontWeight: '700' }}>Ajouter</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Pressable onPress={() => goMonth(-1)} hitSlop={12} accessibilityLabel="Mois précédent">
            <Ionicons name="chevron-back" size={26} color={c.text} />
          </Pressable>
          <Text style={{ color: c.text, fontSize: 18, fontWeight: '800', flex: 1, textAlign: 'center' }}>
            {monthLabel(year, month0)}
          </Text>
          <Pressable onPress={() => goMonth(1)} hitSlop={12} accessibilityLabel="Mois suivant">
            <Ionicons name="chevron-forward" size={26} color={c.text} />
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={c.primary} style={{ marginTop: spacing.lg }} />
        ) : error ? (
          <View style={{ alignItems: 'center', gap: spacing.md, padding: spacing.lg }}>
            <Ionicons name="alert-circle-outline" size={40} color={c.danger} />
            <Text style={{ color: c.text, fontSize: 15, textAlign: 'center' }}>{error}</Text>
            <Pressable onPress={() => void load()} hitSlop={12}>
              <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700' }}>Réessayer</Text>
            </Pressable>
          </View>
        ) : groups.length === 0 ? (
          <View style={{ alignItems: 'center', gap: spacing.sm, padding: spacing.lg }}>
            <Ionicons name="people-outline" size={40} color={c.textSecondary} />
            <Text style={{ color: c.text, fontSize: 15, fontWeight: '700', textAlign: 'center' }}>
              Aucun groupe pour ce mois
            </Text>
            {isLeader ? (
              <View style={{ gap: spacing.sm, alignSelf: 'stretch' }}>
                <Pressable
                  onPress={() => {
                    setEditing(null);
                    setModal(true);
                  }}
                  style={{
                    height: 46,
                    borderRadius: radius.pill,
                    backgroundColor: c.primary,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: c.onPrimary, fontSize: 14, fontWeight: '800' }}>Créer un groupe</Text>
                </Pressable>
                <Pressable
                  onPress={() => void copyPrev()}
                  style={{
                    height: 46,
                    borderRadius: radius.pill,
                    borderWidth: 1.5,
                    borderColor: c.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: c.text, fontSize: 14, fontWeight: '700' }}>Copier le mois précédent</Text>
                </Pressable>
              </View>
            ) : (
              <Text style={{ color: c.textSecondary, fontSize: 14, textAlign: 'center' }}>
                Les leaders publieront bientôt les groupes.
              </Text>
            )}
          </View>
        ) : (
          groups.map((g, i) => {
            const isBest = g.group_id === best;
            return (
              <Pressable
                key={g.group_id}
                onPress={() => router.push({ pathname: '/group', params: { id: g.group_id } })}
                accessibilityRole="button"
                accessibilityLabel={`Ouvrir le groupe ${g.name}`}
                style={({ pressed }) => ({
                  backgroundColor: c.card,
                  borderRadius: radius.md,
                  borderWidth: isBest ? 2 : 1,
                  borderColor: isBest ? c.primary : c.border,
                  padding: spacing.md,
                  gap: spacing.sm,
                  opacity: pressed ? 0.9 : 1,
                })}
              >
                {isBest ? (
                  <Text style={{ color: c.primary, fontSize: 12, fontWeight: '900', letterSpacing: 0.6 }}>
                    🏆 GROUPE DU MOIS (EN TÊTE)
                  </Text>
                ) : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text style={{ color: c.textSecondary, fontSize: 16, fontWeight: '800' }}>{i + 1}</Text>
                  <Text style={{ color: c.text, fontSize: 17, fontWeight: '800', flex: 1 }}>{g.name}</Text>
                  {isLeader ? (
                    <>
                      <Pressable
                        onPress={() => {
                          setEditing(g);
                          setModal(true);
                        }}
                        hitSlop={8}
                        accessibilityLabel="Modifier"
                      >
                        <Ionicons name="create-outline" size={20} color={c.primary} />
                      </Pressable>
                      <Pressable onPress={() => confirmDelete(g)} hitSlop={8} accessibilityLabel="Supprimer">
                        <Ionicons name="trash-outline" size={20} color={c.danger} />
                      </Pressable>
                    </>
                  ) : null}
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.md }}>
                  <Text style={{ color: c.primary, fontSize: 28, fontWeight: '900' }}>
                    {g.avg_rate === null ? '–' : `${g.avg_rate} %`}
                  </Text>
                  <Text style={{ color: c.textSecondary, fontSize: 13 }}>
                    score du groupe · {g.avg_points === null ? '–' : g.avg_points} pt en moyenne · {g.member_count}{' '}
                    membre{g.member_count > 1 ? 's' : ''}
                  </Text>
                </View>

                {g.mission ? <Text style={{ color: c.text, fontSize: 14 }}>{g.mission}</Text> : null}
                {g.responsible_name ? (
                  <Text style={{ color: c.accentSoft, fontSize: 13, fontWeight: '700' }}>
                    Responsable : {g.responsible_name}
                  </Text>
                ) : null}
                <Text style={{ color: c.textSecondary, fontSize: 12 }}>
                  Objectifs du groupe : {g.objectives_rate === null ? '–' : `${g.objectives_rate} %`} · Moyenne
                  individuelle : {g.indiv_rate === null ? '–' : `${g.indiv_rate} %`}
                </Text>
                <Text style={{ color: c.textSecondary, fontSize: 13 }}>
                  {g.members.map((m) => m.name).join(' · ') || 'Aucun membre'}
                </Text>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      <GroupModal
        visible={modal}
        group={editing}
        members={members}
        year={year}
        month0={month0}
        onClose={() => setModal(false)}
        onSaved={() => {
          setModal(false);
          void load();
        }}
      />
    </SafeAreaView>
  );
}