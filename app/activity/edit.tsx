import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../../src/constants/theme';
import {
  ACTIVITY_KINDS,
  STATUS_LABELS,
  fetchActivity,
  saveActivity,
  type ActivityKind,
  type ActivityStatus,
} from '../../src/lib/activities';
import { isoToFrInput, parseFrDate, toIsoDate } from '../../src/lib/compilations';
import { fetchMembers, type Member } from '../../src/lib/members';
import { selectIsLeader, useSessionStore } from '../../src/stores/sessionStore';

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  multiline,
  keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: KeyboardTypeOptions;
}) {
  const { colors: c } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '700' }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={c.textSecondary}
        multiline={multiline}
        keyboardType={keyboardType}
        style={{
          minHeight: multiline ? 90 : 50,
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

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { colors: c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => ({
        height: 38,
        paddingHorizontal: spacing.md,
        borderRadius: radius.pill,
        borderWidth: 1.5,
        borderColor: selected ? c.primary : c.border,
        backgroundColor: selected ? c.primary : c.card,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Text style={{ color: selected ? c.onPrimary : c.text, fontSize: 13, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

export default function ActivityEditScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const isLeader = useSessionStore(selectIsLeader);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editingId = typeof id === 'string' && id ? id : null;

  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<ActivityKind>('rehearsal');
  const [date, setDate] = useState(isoToFrInput(toIsoDate(new Date())));
  const [time, setTime] = useState('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [leadId, setLeadId] = useState<string | null>(null);
  const [status, setStatus] = useState<ActivityStatus>('planned');
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(!!editingId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setMembers((await fetchMembers()).filter((m) => m.status === 'active'));
        if (editingId) {
          const a = await fetchActivity(editingId);
          setTitle(a.title);
          setKind(a.kind);
          setDate(isoToFrInput(a.activity_date));
          setTime(a.start_time ?? '');
          setLocation(a.location ?? '');
          setNotes(a.notes ?? '');
          setLeadId(a.lead_id);
          setStatus(a.status);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Chargement impossible.');
      } finally {
        setLoading(false);
      }
    })();
  }, [editingId]);

  const pickKind = (k: ActivityKind) => {
    const label = ACTIVITY_KINDS.find((x) => x.value === k)?.label ?? '';
    const previous = ACTIVITY_KINDS.find((x) => x.value === kind)?.label ?? '';
    if (!title.trim() || title === previous) setTitle(label);
    setKind(k);
  };

  const submit = async () => {
    setError(null);
    const iso = parseFrDate(date);
    if (title.trim().length < 2) return setError('Le titre est obligatoire.');
    if (!iso) return setError('Date invalide. Format : JJ/MM/AAAA.');
    if (time.trim() && !/^([01]?\d|2[0-3])(?:[h:]([0-5]\d)?)?$/.test(time.trim())) {
      return setError("Heure invalide. Exemple : 18h30.");
    }
    setBusy(true);
    try {
      const savedId = await saveActivity({
        id: editingId,
        title,
        kind,
        date: iso,
        time,
        location,
        notes,
        leadId,
        status,
      });
      if (editingId) router.back();
      else router.replace({ pathname: '/activity/view', params: { id: savedId } });
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Enregistrement impossible.');
    } finally {
      setBusy(false);
    }
  };

  if (!isLeader) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: c.text, fontSize: 16 }}>Réservé aux leaders.</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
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
            <Text style={{ color: c.text, fontSize: 22, fontWeight: '800' }}>
              {editingId ? "Modifier l'activité" : 'Nouvelle activité'}
            </Text>
          </View>

          {loading ? (
            <ActivityIndicator size="large" color={c.primary} style={{ marginTop: spacing.xl }} />
          ) : (
            <>
              <View style={{ gap: 6 }}>
                <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '700' }}>Type</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  {ACTIVITY_KINDS.map((k) => (
                    <Chip key={k.value} label={k.label} selected={kind === k.value} onPress={() => pickKind(k.value)} />
                  ))}
                </View>
              </View>

              <Field label="Titre" value={title} onChangeText={setTitle} placeholder="Ex : Répétition du mardi" />
              <Field label="Date (JJ/MM/AAAA)" value={date} onChangeText={setDate} keyboardType="numbers-and-punctuation" />
              <Field label="Heure (facultatif)" value={time} onChangeText={setTime} placeholder="Ex : 18h30" />
              <Field label="Lieu (facultatif)" value={location} onChangeText={setLocation} />

              <View style={{ gap: 6 }}>
                <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '700' }}>
                  Lead (conducteur) — facultatif
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  <Chip label="Aucun" selected={leadId === null} onPress={() => setLeadId(null)} />
                  {members.map((m) => (
                    <Chip
                      key={m.id}
                      label={m.full_name}
                      selected={leadId === m.id}
                      onPress={() => setLeadId(leadId === m.id ? null : m.id)}
                    />
                  ))}
                </View>
              </View>

              <View style={{ gap: 6 }}>
                <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '700' }}>État</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  {(Object.keys(STATUS_LABELS) as ActivityStatus[]).map((s) => (
                    <Chip key={s} label={STATUS_LABELS[s]} selected={status === s} onPress={() => setStatus(s)} />
                  ))}
                </View>
              </View>

              <Field label="Notes (facultatif)" value={notes} onChangeText={setNotes} multiline />

              {error ? <Text style={{ color: c.danger, fontSize: 14, fontWeight: '600' }}>{error}</Text> : null}

              <Pressable
                onPress={() => void submit()}
                disabled={busy}
                accessibilityRole="button"
                style={({ pressed }) => ({
                  height: 52,
                  borderRadius: radius.pill,
                  backgroundColor: c.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: busy || pressed ? 0.8 : 1,
                })}
              >
                {busy ? (
                  <ActivityIndicator color={c.onPrimary} />
                ) : (
                  <Text style={{ color: c.onPrimary, fontSize: 16, fontWeight: '800' }}>Enregistrer</Text>
                )}
              </Pressable>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}