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
import {
  OBJECTIVE_KINDS,
  applyTemplate,
  deleteObjective,
  fetchPlan,
  formatValue,
  kindInfo,
  previousMonthKey,
  saveObjective,
  savePlan,
  type MonthPlan,
  type ObjectiveKind,
  type ObjectiveRow,
} from '../src/lib/plans';
import { isReportObjective } from '../src/lib/reports';
import { selectIsLeader, useSessionStore } from '../src/stores/sessionStore';

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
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

function ModalShell({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { colors: c } = useTheme();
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
          <Text style={{ color: c.text, fontSize: 20, fontWeight: '800' }}>{title}</Text>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Input({
  label,
  value,
  onChangeText,
  multiline,
  numeric,
  placeholder,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  multiline?: boolean;
  numeric?: boolean;
  placeholder?: string;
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
        placeholder={placeholder}
        placeholderTextColor={c.textSecondary}
        style={{
          minHeight: multiline ? 80 : 50,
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

function ModalButtons({
  onCancel,
  onSave,
  busy,
}: {
  onCancel: () => void;
  onSave: () => void;
  busy: boolean;
}) {
  const { colors: c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      <Pressable
        onPress={onCancel}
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
        onPress={onSave}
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
  );
}

function PlanModal({
  visible,
  plan,
  year,
  month0,
  onClose,
  onSaved,
}: {
  visible: boolean;
  plan: MonthPlan | null;
  year: number;
  month0: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [theme, setTheme] = useState('');
  const [verse, setVerse] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { colors: c } = useTheme();
  const [seen, setSeen] = useState(false);

  if (visible && !seen) {
    setSeen(true);
    setTheme(plan?.theme ?? '');
    setVerse(plan?.verse ?? '');
    setNotes(plan?.notes ?? '');
    setError(null);
  }
  if (!visible && seen) setSeen(false);

  const save = async () => {
    setBusy(true);
    try {
      await savePlan(year, month0, theme, verse, notes);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Enregistrement impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell visible={visible} title="Thème du mois" onClose={onClose}>
      <Input label="Thème" value={theme} onChangeText={setTheme} placeholder="Ex : Servir avec joie" />
      <Input label="Verset d'appui" value={verse} onChangeText={setVerse} placeholder="Ex : Psaumes 100:2" />
      <Input label="Notes (facultatif)" value={notes} onChangeText={setNotes} multiline />
      {error ? <Text style={{ color: c.danger, fontSize: 14, fontWeight: '600' }}>{error}</Text> : null}
      <ModalButtons onCancel={onClose} onSave={() => void save()} busy={busy} />
    </ModalShell>
  );
}

function ObjectiveModal({
  visible,
  objective,
  year,
  month0,
  onClose,
  onSaved,
}: {
  visible: boolean;
  objective: ObjectiveRow | null;
  year: number;
  month0: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { colors: c } = useTheme();
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<ObjectiveKind>('manual');
  const [weight, setWeight] = useState('1');
  const [target, setTarget] = useState('100');
  const [points, setPoints] = useState('0');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seen, setSeen] = useState(false);

  if (visible && !seen) {
    setSeen(true);
    setTitle(objective?.title ?? '');
    setDescription(objective?.description ?? '');
    setKind(objective?.kind ?? 'manual');
    setWeight(String(objective?.weight ?? 1));
    setTarget(String(objective?.target ?? 1));
    setPoints(String(objective?.points_per_unit ?? 0));
    setError(null);
  }
  if (!visible && seen) setSeen(false);

  const pickKind = (k: ObjectiveKind) => {
    setKind(k);
    if (!objective) setTarget(k === 'attendance' || k === 'punctuality' ? '80' : k === 'lead_score' ? '7' : '1');
  };

  const save = async () => {
    setError(null);
    const w = Number(weight.replace(',', '.'));
    const t = Number(target.replace(',', '.'));
    if (title.trim().length < 2) return setError('Le titre est obligatoire.');
    if (!Number.isInteger(w) || w < 1 || w > 10) return setError('Le poids doit être un entier de 1 à 10.');
    if (!(t > 0)) return setError('La cible doit être supérieure à 0.');
    const pts = Number(points.replace(',', '.'));
    if (kind === 'manual' && (!Number.isInteger(pts) || pts < 0 || pts > 20)) {
      return setError('Points par fois : un entier de 0 à 20.');
    }
    setBusy(true);
    try {
      await saveObjective({ id: objective?.id ?? null, year, month0, title, kind, weight: w, target: t, description, points: kind === 'manual' ? pts : 0 });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Enregistrement impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell visible={visible} title={objective ? "Modifier l'objectif" : 'Nouvel objectif'} onClose={onClose}>
      <Input label="Titre" value={title} onChangeText={setTitle} placeholder="Ex : Nouveaux chants appris" />
      <View style={{ gap: 6 }}>
        <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '700' }}>Mesure</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {OBJECTIVE_KINDS.map((k) => (
            <Chip key={k.value} label={k.label} selected={kind === k.value} onPress={() => pickKind(k.value)} />
          ))}
        </View>
        <Text style={{ color: c.textSecondary, fontSize: 12 }}>{kindInfo(kind).hint}</Text>
      </View>
      <Input
        label="Comment l'atteindre (visible par les membres)"
        value={description}
        onChangeText={setDescription}
        multiline
        placeholder="Ex : Chante chaque matin, puis touche « J'ai fait »."
      />
      <Input label="Poids (1 à 10)" value={weight} onChangeText={setWeight} numeric />
      <Input
        label={`Cible${kindInfo(kind).unit ? ` (${kindInfo(kind).unit})` : ''}`}
        value={target}
        onChangeText={setTarget}
        numeric
      />
      {kind === 'manual' ? (
        <Input label="Points gagnés à chaque « J'ai fait » (0 à 20)" value={points} onChangeText={setPoints} numeric />
      ) : null}
      {error ? <Text style={{ color: c.danger, fontSize: 14, fontWeight: '600' }}>{error}</Text> : null}
      <ModalButtons onCancel={onClose} onSave={() => void save()} busy={busy} />
    </ModalShell>
  );
}

export default function PlanScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const isLeader = useSessionStore(selectIsLeader);
  const params = useLocalSearchParams<{ y?: string; m?: string }>();
  const now = new Date();
  const [year, setYear] = useState(Number(params.y) || now.getFullYear());
  const [month0, setMonth0] = useState(
    params.m !== undefined && params.m !== '' && !Number.isNaN(Number(params.m)) ? Number(params.m) : now.getMonth(),
  );
  const [plan, setPlan] = useState<MonthPlan | null>(null);
  const [objectives, setObjectives] = useState<ObjectiveRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [planModal, setPlanModal] = useState(false);
  const [objModal, setObjModal] = useState(false);
  const [editing, setEditing] = useState<ObjectiveRow | null>(null);
  const loadedOnce = useRef(false);

  const load = useCallback(
    async (y = year, m = month0) => {
      if (!loadedOnce.current) setLoading(true);
      try {
        const res = await fetchPlan(y, m);
        setPlan(res.plan);
        setObjectives(res.objectives);
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Chargement impossible.');
      } finally {
        loadedOnce.current = true;
        setLoading(false);
      }
    },
    [year, month0],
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

  const template = async (copy: boolean) => {
    try {
      await applyTemplate(year, month0, copy ? previousMonthKey(year, month0) : null);
      await load();
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Action impossible.');
    }
  };

  const askTemplate = () =>
    Alert.alert('Démarrer le plan', 'Comment veux-tu créer les objectifs de ce mois ?', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Copier le mois précédent', onPress: () => void template(true) },
      { text: 'Modèle par défaut', onPress: () => void template(false) },
    ]);

  const confirmDelete = (o: ObjectiveRow) =>
    Alert.alert('Supprimer', `Supprimer l'objectif « ${o.title} » ?`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteObjective(o.id);
            await load();
          } catch (e) {
            Alert.alert('Erreur', e instanceof Error ? e.message : 'Suppression impossible.');
          }
        },
      },
    ]);

  const totalWeight = objectives.reduce((s, o) => s + o.weight, 0);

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
          <Text style={{ color: c.text, fontSize: 22, fontWeight: '800' }}>Plan du mois</Text>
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
        ) : (
          <>
            {/* Theme */}
            <View
              style={{
                backgroundColor: c.card,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: c.border,
                padding: spacing.md,
                gap: 4,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ color: c.textSecondary, fontSize: 13, flex: 1 }}>Thème du mois</Text>
                {isLeader ? (
                  <Pressable onPress={() => setPlanModal(true)} hitSlop={10} accessibilityLabel="Modifier le thème">
                    <Ionicons name="create-outline" size={20} color={c.primary} />
                  </Pressable>
                ) : null}
              </View>
              <Text style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>
                {plan?.theme || (isLeader ? 'Aucun thème. Touche le crayon.' : 'Pas encore défini')}
              </Text>
              {plan?.verse ? <Text style={{ color: c.accentSoft, fontSize: 14 }}>{plan.verse}</Text> : null}
              {plan?.notes ? (
                <Text style={{ color: c.textSecondary, fontSize: 14, marginTop: 4 }}>{plan.notes}</Text>
              ) : null}
            </View>

            {isLeader ? (
              <Pressable
                onPress={() => router.push('/claims')}
                accessibilityRole="button"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
              >
                <Ionicons name="checkmark-done-outline" size={18} color={c.accentSoft} />
                <Text style={{ color: c.accentSoft, fontSize: 14, fontWeight: '700' }}>
                  Réalisations de groupe à valider
                </Text>
              </Pressable>
            ) : null}

            {/* Objectifs */}
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ color: c.text, fontSize: 18, fontWeight: '800', flex: 1 }}>Objectifs</Text>
              {isLeader && objectives.length > 0 ? (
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

            {objectives.length === 0 ? (
              <View style={{ alignItems: 'center', gap: spacing.sm, padding: spacing.lg }}>
                <Ionicons name="flag-outline" size={40} color={c.textSecondary} />
                <Text style={{ color: c.text, fontSize: 15, fontWeight: '700', textAlign: 'center' }}>
                  Aucun objectif pour ce mois
                </Text>
                {isLeader ? (
                  <Pressable
                    onPress={askTemplate}
                    style={{
                      height: 46,
                      paddingHorizontal: spacing.lg,
                      borderRadius: radius.pill,
                      backgroundColor: c.primary,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ color: c.onPrimary, fontSize: 14, fontWeight: '800' }}>Démarrer le plan</Text>
                  </Pressable>
                ) : (
                  <Text style={{ color: c.textSecondary, fontSize: 14, textAlign: 'center' }}>
                    Les leaders publieront bientôt les objectifs.
                  </Text>
                )}
              </View>
            ) : (
              objectives.map((o) => {
                const info = kindInfo(o.kind);
                const share = totalWeight > 0 ? Math.round((o.weight / totalWeight) * 100) : 0;
                return (
                  <View
                    key={o.id}
                    style={{
                      backgroundColor: c.card,
                      borderRadius: radius.md,
                      borderWidth: 1,
                      borderColor: c.border,
                      padding: spacing.md,
                      gap: 6,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <Text style={{ color: c.text, fontSize: 16, fontWeight: '700', flex: 1 }}>{o.title}</Text>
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
                    <Text style={{ color: c.textSecondary, fontSize: 13 }}>
                      {info.label} · cible {formatValue(o.kind, o.target)} · poids {o.weight} ({share} %)
                      {o.kind === 'manual' && o.points_per_unit > 0 ? ` · ${o.points_per_unit} pt par fois` : ''}
                    </Text>
                    {o.description ? (
                      <Text style={{ color: c.text, fontSize: 14 }}>{o.description}</Text>
                    ) : null}
                    {o.kind === 'manual' && isReportObjective(o.title) ? (
                      <Pressable
                        onPress={() => router.push({ pathname: '/my-report', params: { y: String(year), m: String(month0) } })}
                        accessibilityRole="button"
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}
                      >
                        <Ionicons name="create-outline" size={18} color={c.primary} />
                        <Text style={{ color: c.primary, fontSize: 14, fontWeight: '800' }}>Rédiger et envoyer mon bilan</Text>
                      </Pressable>
                    ) : o.kind === 'manual' ? (
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: '/claim',
                            params: {
                              id: o.id,
                              title: o.title,
                              description: o.description ?? '',
                              y: String(year),
                              m: String(month0),
                            },
                          })
                        }
                        accessibilityRole="button"
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}
                      >
                        <Ionicons name="add-circle-outline" size={18} color={c.primary} />
                        <Text style={{ color: c.primary, fontSize: 14, fontWeight: '800' }}>J'ai fait ça</Text>
                      </Pressable>
                    ) : null}
                    {isLeader && o.kind === 'manual' ? (
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: '/plan-progress',
                            params: { id: o.id, title: o.title, target: String(o.target), y: String(year), m: String(month0) },
                          })
                        }
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}
                      >
                        <Ionicons name="pencil-outline" size={16} color={c.accentSoft} />
                        <Text style={{ color: c.accentSoft, fontSize: 14, fontWeight: '700' }}>
                          Voir et corriger les valeurs des membres
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                );
              })
            )}
          </>
        )}
      </ScrollView>

      <PlanModal
        visible={planModal}
        plan={plan}
        year={year}
        month0={month0}
        onClose={() => setPlanModal(false)}
        onSaved={() => {
          setPlanModal(false);
          void load();
        }}
      />
      <ObjectiveModal
        visible={objModal}
        objective={editing}
        year={year}
        month0={month0}
        onClose={() => setObjModal(false)}
        onSaved={() => {
          setObjModal(false);
          void load();
        }}
      />
    </SafeAreaView>
  );
}