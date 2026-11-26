import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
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
import {
  deleteGroupObjective,
  fetchGroupDetail,
  saveGroupObjective,
  submitAchievement,
  withdrawAchievement,
  type GroupDetail,
  type GroupObjective,
  type MyAchievement,
} from '../src/lib/groups';
import { selectIsLeader, useSessionStore } from '../src/stores/sessionStore';

const STATUS_TEXT: Record<MyAchievement['status'], string> = {
  pending: 'EN ATTENTE',
  approved: 'VALIDÉE',
  rejected: 'REFUSÉE',
};

function Bar({ pct, color, track }: { pct: number; color: string; track: string }) {
  return (
    <View style={{ height: 10, borderRadius: 5, backgroundColor: track, overflow: 'hidden' }}>
      <View style={{ height: 10, width: `${Math.max(0, Math.min(100, pct))}%`, backgroundColor: color }} />
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  multiline,
  numeric,
  placeholder,
  autoCapitalize,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  multiline?: boolean;
  numeric?: boolean;
  placeholder?: string;
  autoCapitalize?: 'none' | 'sentences';
}) {
  const { colors: c } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '700' }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        multiline={multiline}
        keyboardType={numeric ? 'decimal-pad' : 'default'}
        autoCapitalize={autoCapitalize}
        placeholder={placeholder}
        placeholderTextColor={c.textSecondary}
        style={{
          minHeight: multiline ? 76 : 50,
          color: c.text,
          fontSize: 16,
          backgroundColor: c.card,
          borderRadius: radius.md,
          borderWidth: 1.5,
          borderColor: c.border,
          paddingHorizontal: spacing.md,
          paddingVertical: multiline ? spacing.sm : 0,
          textAlignVertical: multiline ? 'top' : 'center',
        }}
      />
    </View>
  );
}

/** Ajout / modification d'un objectif de groupe (leaders). */
function ObjectiveModal({
  visible,
  groupId,
  objective,
  onClose,
  onSaved,
}: {
  visible: boolean;
  groupId: string;
  objective: GroupObjective | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { colors: c } = useTheme();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [target, setTarget] = useState('1');
  const [weight, setWeight] = useState('1');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seen, setSeen] = useState(false);

  if (visible && !seen) {
    setSeen(true);
    setTitle(objective?.title ?? '');
    setDescription(objective?.description ?? '');
    setTarget(String(objective?.target ?? 1));
    setWeight(String(objective?.weight ?? 1));
    setError(null);
  }
  if (!visible && seen) setSeen(false);

  const save = async () => {
    setError(null);
    const t = Number(target.replace(',', '.'));
    const w = Number(weight.replace(',', '.'));
    if (title.trim().length < 2) return setError('Le titre est obligatoire.');
    if (!(t > 0)) return setError('La cible doit être supérieure à 0.');
    if (!Number.isInteger(w) || w < 1 || w > 10) return setError('Le poids doit être un entier de 1 à 10.');
    setBusy(true);
    try {
      await saveGroupObjective({ id: objective?.id ?? null, groupId, title, description, target: t, weight: w });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Enregistrement impossible.');
    } finally {
      setBusy(false);
    }
  };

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
            maxHeight: '90%',
          }}
        >
          <Text style={{ color: c.text, fontSize: 20, fontWeight: '800' }}>
            {objective ? "Modifier l'objectif" : 'Nouvel objectif du groupe'}
          </Text>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
            <Field label="Titre" value={title} onChangeText={setTitle} placeholder="Ex : Publier des vidéos TikTok" />
            <Field
              label="Détail (facultatif)"
              value={description}
              onChangeText={setDescription}
              multiline
              placeholder="Ex : Capsules de 30 s à 1 min, moments forts de louange"
            />
            <Field label="Cible (nombre à réaliser)" value={target} onChangeText={setTarget} numeric />
            <Field label="Poids (1 à 10)" value={weight} onChangeText={setWeight} numeric />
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

/** Formulaire « Ajouter une realisation » (membres du groupe). */
function AchievementForm({
  objectives,
  onSent,
}: {
  objectives: GroupObjective[];
  onSent: () => void;
}) {
  const { colors: c } = useTheme();
  const [objectiveId, setObjectiveId] = useState<string | null>(objectives[0]?.id ?? null);
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);

  const selected = objectiveId ?? objectives[0]?.id ?? null;

  const send = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await submitAchievement(selected, quantity, note, link);
      setQuantity(1);
      setNote('');
      setLink('');
      onSent();
      Alert.alert('Envoyé', 'Le responsable du groupe ou un leader va valider.');
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Envoi impossible.');
    } finally {
      setBusy(false);
    }
  };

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
      <Text style={{ color: c.text, fontSize: 16, fontWeight: '800' }}>Ajouter une réalisation</Text>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {objectives.map((o) => {
          const isSel = o.id === selected;
          return (
            <Pressable
              key={o.id}
              onPress={() => setObjectiveId(o.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: isSel }}
              style={{
                paddingHorizontal: spacing.md,
                height: 38,
                borderRadius: radius.pill,
                borderWidth: 1.5,
                borderColor: isSel ? c.primary : c.border,
                backgroundColor: isSel ? c.primary : c.cardElevated,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: isSel ? c.onPrimary : c.text, fontSize: 13, fontWeight: '700' }}>{o.title}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Text style={{ color: c.textSecondary, fontSize: 14, flex: 1 }}>Quantité réalisée</Text>
        <Pressable
          onPress={() => setQuantity((q) => Math.max(1, q - 1))}
          hitSlop={8}
          accessibilityLabel="Moins"
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: c.cardElevated,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="remove" size={20} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 18, fontWeight: '800', minWidth: 30, textAlign: 'center' }}>
          {quantity}
        </Text>
        <Pressable
          onPress={() => setQuantity((q) => Math.min(100, q + 1))}
          hitSlop={8}
          accessibilityLabel="Plus"
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: c.cardElevated,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="add" size={20} color={c.text} />
        </Pressable>
      </View>

      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder="Note (facultatif)"
        placeholderTextColor={c.textSecondary}
        maxLength={300}
        style={{
          height: 48,
          color: c.text,
          fontSize: 15,
          backgroundColor: c.background,
          borderRadius: radius.md,
          borderWidth: 1.5,
          borderColor: c.border,
          paddingHorizontal: spacing.md,
        }}
      />
      <TextInput
        value={link}
        onChangeText={setLink}
        placeholder="Lien, par exemple de la vidéo (facultatif)"
        placeholderTextColor={c.textSecondary}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        maxLength={300}
        style={{
          height: 48,
          color: c.text,
          fontSize: 15,
          backgroundColor: c.background,
          borderRadius: radius.md,
          borderWidth: 1.5,
          borderColor: c.border,
          paddingHorizontal: spacing.md,
        }}
      />

      <Pressable
        onPress={() => void send()}
        disabled={busy || !selected}
        accessibilityRole="button"
        style={{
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
          <Text style={{ color: c.onPrimary, fontSize: 15, fontWeight: '800' }}>Envoyer</Text>
        )}
      </Pressable>
    </View>
  );
}

export default function GroupScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const isLeader = useSessionStore(selectIsLeader);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const groupId = typeof id === 'string' ? id : '';

  const [detail, setDetail] = useState<GroupDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [objModal, setObjModal] = useState(false);
  const [editing, setEditing] = useState<GroupObjective | null>(null);
  const loadedOnce = useRef(false);

  const load = useCallback(async () => {
    if (!groupId) return;
    if (!loadedOnce.current) setLoading(true);
    try {
      setDetail(await fetchGroupDetail(groupId));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement impossible.');
    } finally {
      loadedOnce.current = true;
      setLoading(false);
    }
  }, [groupId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const confirmDelete = (o: GroupObjective) =>
    Alert.alert('Supprimer', `Supprimer l'objectif « ${o.title} » ?`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteGroupObjective(o.id);
            await load();
          } catch (e) {
            Alert.alert('Erreur', e instanceof Error ? e.message : 'Suppression impossible.');
          }
        },
      },
    ]);

  const withdraw = (a: MyAchievement) =>
    Alert.alert('Retirer', 'Retirer cette réalisation ?', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Retirer',
        style: 'destructive',
        onPress: async () => {
          try {
            await withdrawAchievement(a.id);
            await load();
          } catch (e) {
            Alert.alert('Erreur', e instanceof Error ? e.message : 'Action impossible.');
          }
        },
      },
    ]);

  const openLink = (url: string) => {
    void Linking.openURL(url).catch(() => Alert.alert('Lien', "Impossible d'ouvrir ce lien."));
  };

  const rateColor = (r: number) => (r >= 75 ? c.success : r >= 50 ? c.primary : c.danger);
  const statusColor = (s: MyAchievement['status']) => (s === 'approved' ? c.success : s === 'rejected' ? c.danger : c.accentSoft);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top', 'bottom']}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 }}
      >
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
          <Text style={{ color: c.text, fontSize: 22, fontWeight: '800', flex: 1 }} numberOfLines={2}>
            {detail?.name ?? 'Groupe'}
          </Text>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={c.primary} style={{ marginTop: spacing.lg }} />
        ) : error || !detail ? (
          <View style={{ alignItems: 'center', gap: spacing.md, padding: spacing.lg }}>
            <Ionicons name="alert-circle-outline" size={40} color={c.danger} />
            <Text style={{ color: c.text, fontSize: 15, textAlign: 'center' }}>{error ?? 'Groupe introuvable.'}</Text>
            <Pressable onPress={() => void load()} hitSlop={12}>
              <Text style={{ color: c.primary, fontSize: 15, fontWeight: '700' }}>Réessayer</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {/* Presentation */}
            <View
              style={{
                backgroundColor: c.card,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: c.border,
                padding: spacing.md,
                gap: 6,
              }}
            >
              {detail.is_member ? (
                <Text style={{ color: c.primary, fontSize: 12, fontWeight: '900', letterSpacing: 0.6 }}>
                  TU ES DANS CE GROUPE
                </Text>
              ) : null}
              {detail.mission ? (
                <Text style={{ color: c.text, fontSize: 15 }}>{detail.mission}</Text>
              ) : (
                <Text style={{ color: c.textSecondary, fontSize: 14 }}>Pas de mission décrite.</Text>
              )}
              {detail.responsible_name ? (
                <Text style={{ color: c.accentSoft, fontSize: 13, fontWeight: '700' }}>
                  Responsable : {detail.responsible_name}
                </Text>
              ) : null}
              <Text style={{ color: c.textSecondary, fontSize: 13 }}>
                {detail.members.map((m) => m.name).join(' · ') || 'Aucun membre'}
              </Text>
              {detail.can_review ? (
                <Pressable
                  onPress={() => router.push('/claims')}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}
                >
                  <Ionicons name="checkmark-done-outline" size={18} color={c.accentSoft} />
                  <Text style={{ color: c.accentSoft, fontSize: 14, fontWeight: '700' }}>
                    Réalisations à valider
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {/* Objectifs */}
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ color: c.text, fontSize: 18, fontWeight: '800', flex: 1 }}>Objectifs du groupe</Text>
              {isLeader ? (
                <Pressable
                  onPress={() => {
                    setEditing(null);
                    setObjModal(true);
                  }}
                  hitSlop={10}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                >
                  <Ionicons name="add" size={20} color={c.primary} />
                  <Text style={{ color: c.primary, fontSize: 14, fontWeight: '700' }}>Ajouter</Text>
                </Pressable>
              ) : null}
            </View>

            {detail.objectives.items.length === 0 ? (
              <Text style={{ color: c.textSecondary, fontSize: 14 }}>
                {isLeader
                  ? 'Aucun objectif. Touche « Ajouter » (ex. Publier 2 vidéos TikTok).'
                  : "Les leaders n'ont pas encore défini d'objectifs pour ce groupe."}
              </Text>
            ) : (
              detail.objectives.items.map((o) => (
                <View
                  key={o.id}
                  style={{
                    backgroundColor: c.card,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: c.border,
                    padding: spacing.md,
                    gap: 8,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Text style={{ color: c.text, fontSize: 16, fontWeight: '700', flex: 1 }}>{o.title}</Text>
                    <Text style={{ color: rateColor(o.pct), fontSize: 16, fontWeight: '900' }}>{o.pct} %</Text>
                    {isLeader ? (
                      <>
                        <Pressable
                          onPress={() => {
                            setEditing(o);
                            setObjModal(true);
                          }}
                          hitSlop={8}
                          accessibilityLabel="Modifier"
                        >
                          <Ionicons name="create-outline" size={20} color={c.primary} />
                        </Pressable>
                        <Pressable onPress={() => confirmDelete(o)} hitSlop={8} accessibilityLabel="Supprimer">
                          <Ionicons name="trash-outline" size={20} color={c.danger} />
                        </Pressable>
                      </>
                    ) : null}
                  </View>
                  <Bar pct={o.pct} color={rateColor(o.pct)} track={c.cardElevated} />
                  <Text style={{ color: c.textSecondary, fontSize: 12 }}>
                    {o.value} sur {o.target} réalisé{o.value > 1 ? 's' : ''} · poids {o.weight}
                    {o.pending > 0 ? ` · ${o.pending} en attente de validation` : ''}
                  </Text>
                  {o.description ? <Text style={{ color: c.text, fontSize: 13 }}>{o.description}</Text> : null}
                </View>
              ))
            )}

            {/* Ajouter une realisation */}
            {detail.is_member && detail.objectives.items.length > 0 ? (
              <AchievementForm objectives={detail.objectives.items} onSent={() => void load()} />
            ) : null}

            {/* Mes realisations */}
            {detail.mine.length > 0 ? (
              <>
                <Text style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>Mes réalisations</Text>
                {detail.mine.map((a) => (
                  <View
                    key={a.id}
                    style={{
                      backgroundColor: c.card,
                      borderRadius: radius.md,
                      borderWidth: 1,
                      borderColor: c.border,
                      padding: spacing.md,
                      gap: 4,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <Text style={{ color: c.text, fontSize: 15, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                        {a.objective} × {a.quantity}
                      </Text>
                      <Text style={{ color: statusColor(a.status), fontSize: 12, fontWeight: '800' }}>
                        {STATUS_TEXT[a.status]}
                      </Text>
                    </View>
                    {a.note ? <Text style={{ color: c.textSecondary, fontSize: 13 }}>{a.note}</Text> : null}
                    {a.link ? (
                      <Pressable onPress={() => openLink(a.link as string)} hitSlop={6}>
                        <Text style={{ color: c.primary, fontSize: 13 }} numberOfLines={1}>
                          {a.link}
                        </Text>
                      </Pressable>
                    ) : null}
                    {a.review_comment ? (
                      <Text style={{ color: c.text, fontSize: 13 }}>Retour : {a.review_comment}</Text>
                    ) : null}
                    {a.status === 'pending' ? (
                      <Pressable onPress={() => withdraw(a)} hitSlop={8}>
                        <Text style={{ color: c.danger, fontSize: 13, fontWeight: '700' }}>Retirer</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ))}
              </>
            ) : null}

            {/* Realisations validees du groupe */}
            {detail.recent.length > 0 ? (
              <>
                <Text style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>Réalisations validées</Text>
                {detail.recent.map((r, i) => (
                  <View
                    key={i}
                    style={{
                      backgroundColor: c.card,
                      borderRadius: radius.md,
                      borderWidth: 1,
                      borderColor: c.border,
                      padding: spacing.md,
                      gap: 4,
                    }}
                  >
                    <Text style={{ color: c.text, fontSize: 14, fontWeight: '700' }}>
                      {r.member} · {r.objective} × {r.quantity}
                    </Text>
                    {r.note ? <Text style={{ color: c.textSecondary, fontSize: 13 }}>{r.note}</Text> : null}
                    {r.link ? (
                      <Pressable onPress={() => openLink(r.link as string)} hitSlop={6}>
                        <Text style={{ color: c.primary, fontSize: 13 }} numberOfLines={1}>
                          {r.link}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                ))}
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      <ObjectiveModal
        visible={objModal}
        groupId={groupId}
        objective={editing}
        onClose={() => setObjModal(false)}
        onSaved={() => {
          setObjModal(false);
          void load();
        }}
      />
    </SafeAreaView>
  );
}