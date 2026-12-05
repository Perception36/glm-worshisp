import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  Share,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../src/constants/theme';
import {
  createInviteCode,
  createResetCode,
  deleteMember,
  fetchMembers,
  reviewSignup,
  setMemberStatus,
  type Member,
} from '../src/lib/members';
import { selectIsLeader, useSessionStore } from '../src/stores/sessionStore';

interface CodeResult {
  title: string;
  code: string;
  note: string;
  shareMessage: string;
}

/** Message clair pour l'utilisateur ; les erreurs techniques de Supabase sont traduites. */
function explain(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/schema cache|could not find the function|does not exist/i.test(msg)) {
    return "La fonction n'existe pas encore dans Supabase. Exécute le script 008_leader_tools.sql dans le SQL Editor, attends une minute, puis réessaie.";
  }
  if (/réservé aux leaders|permission denied|not authorized/i.test(msg)) {
    return 'Seul un leader peut créer ce code.';
  }
  if (/network|fetch|timeout/i.test(msg)) {
    return 'Connexion impossible. Vérifie ton réseau puis réessaie.';
  }
  return msg;
}

function formatDate(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
}

export default function MembersScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const isLeader = useSessionStore(selectIsLeader);
  const myId = useSessionStore((st) => st.profile?.id);

  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [result, setResult] = useState<CodeResult | null>(null);

  const load = useCallback(async (mode: 'first' | 'refresh') => {
    if (mode === 'first') setLoading(true);
    else setRefreshing(true);
    try {
      setMembers(await fetchMembers());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement impossible.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (isLeader) void load('first');
    else setLoading(false);
  }, [isLeader, load]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/profile');
  };

  const runAction = async (key: string, action: () => Promise<void>) => {
    setBusyKey(key);
    setActionError(null);
    try {
      await action();
      await load('refresh');
    } catch (e) {
      const message = explain(e);
      setActionError(message);
      Alert.alert('Action impossible', message);
    } finally {
      setBusyKey(null);
    }
  };

  const confirmDeleteMember = (member: Member) =>
    Alert.alert(
      'Supprimer définitivement ?',
      `Le compte de ${member.full_name} sera effacé. S'il a un historique (présences, notes, chants), la suppression sera refusée : il faudra alors le retirer du ministère.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: () => void runAction(`manage-${member.id}`, () => deleteMember(member.id)),
        },
      ],
    );

  const manageMember = (member: Member) => {
    const key = `manage-${member.id}`;
    if (member.status === 'active') {
      Alert.alert(member.full_name, 'Que veux-tu faire ?', [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Retirer du ministère',
          onPress: () => void runAction(key, () => setMemberStatus(member.id, 'archived')),
        },
        { text: 'Supprimer définitivement', style: 'destructive', onPress: () => confirmDeleteMember(member) },
      ]);
    } else {
      Alert.alert(member.full_name, 'Compte retiré. Que veux-tu faire ?', [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Réactiver', onPress: () => void runAction(key, () => setMemberStatus(member.id, 'active')) },
        { text: 'Supprimer définitivement', style: 'destructive', onPress: () => confirmDeleteMember(member) },
      ]);
    }
  };

  const makeResetCode = async (member: Member) => {
    if (busyKey) return;
    setBusyKey(`reset-${member.id}`);
    setActionError(null);
    try {
      const code = await createResetCode(member.id);
      const firstName = member.full_name.split(' ')[0];
      setResult({
        title: `Code pour ${member.full_name}`,
        code,
        note: 'Valable 60 minutes, une seule fois. Envoie-le à ce membre en message privé.',
        shareMessage:
          `Bonjour ${firstName}, voici ton code de réinitialisation GLM Worship : ${code}\n` +
          `Il est valable 60 minutes. Dans l'application : « Mot de passe oublié ? », ` +
          `puis entre ton identifiant, ce code et ton nouveau mot de passe.`,
      });
    } catch (e) {
      const message = explain(e);
      setActionError(message);
      Alert.alert('Impossible de créer le code', message);
    } finally {
      setBusyKey(null);
    }
  };

  const makeInviteCode = async (kind: 'minister' | 'leader') => {
    if (busyKey) return;
    setBusyKey(`invite-${kind}`);
    setActionError(null);
    try {
      const invite = await createInviteCode(kind);
      const until = formatDate(invite.expires_at);
      const isMinister = kind === 'minister';
      setResult({
        title: isMinister ? "Code d'invitation (ministre)" : "Code d'invitation (leader)",
        code: invite.code,
        note: isMinister
          ? `Valable jusqu'au ${until}, pour ${invite.max_uses ?? 'plusieurs'} personnes. Tu peux le poster dans le groupe WhatsApp.`
          : `Valable jusqu'au ${until}, pour UNE seule personne. À donner en message privé, jamais dans un groupe.`,
        shareMessage:
          `Rejoins GLM Worship ! Installe l'application, touche « Créer un compte » ` +
          `et entre ce code d'invitation : ${invite.code}\n` +
          (until ? `Il est valable jusqu'au ${until}.` : ''),
      });
    } catch (e) {
      const message = explain(e);
      setActionError(message);
      Alert.alert('Impossible de créer le code', message);
    } finally {
      setBusyKey(null);
    }
  };

  const share = async () => {
    if (!result) return;
    try {
      await Share.share({ message: result.shareMessage });
    } catch {
      /* fenetre de partage fermee : rien a faire */
    }
  };

  const BigButton = ({
    label,
    icon,
    onPress,
    busy,
    outline,
  }: {
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    onPress: () => void;
    busy: boolean;
    outline?: boolean;
  }) => (
    <Pressable
      onPress={onPress}
      disabled={busyKey !== null}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        height: 48,
        borderRadius: radius.pill,
        borderWidth: outline ? 1.5 : 0,
        borderColor: c.primary,
        backgroundColor: outline ? 'transparent' : c.primary,
        opacity: busyKey !== null && !busy ? 0.5 : pressed ? 0.85 : 1,
      })}
    >
      {busy ? (
        <ActivityIndicator color={outline ? c.primary : c.onPrimary} />
      ) : (
        <>
          <Ionicons name={icon} size={18} color={outline ? c.primary : c.onPrimary} />
          <Text style={{ color: outline ? c.primary : c.onPrimary, fontSize: 14, fontWeight: '800' }}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );

  const renderMember = ({ item }: { item: Member }) => {
    const active = item.status === 'active';
    const key = `reset-${item.id}`;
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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }} numberOfLines={1}>
              {item.full_name}
            </Text>
            {item.username ? (
              <Text style={{ color: c.textSecondary, fontSize: 13 }} numberOfLines={1}>
                @{item.username}
              </Text>
            ) : null}
          </View>
          <View
            style={{
              borderRadius: radius.pill,
              backgroundColor: c.cardElevated,
              paddingHorizontal: spacing.sm + 2,
              paddingVertical: 3,
            }}
          >
            <Text
              style={{
                color: item.role === 'leader' ? c.primary : c.accentSoft,
                fontSize: 11,
                fontWeight: '800',
              }}
            >
              {item.role === 'leader' ? 'LEADER' : 'MINISTRE'}
            </Text>
          </View>
        </View>

        {item.pending ? (
          <View style={{ gap: spacing.sm }}>
            <Text style={{ color: c.accent, fontSize: 12, fontWeight: '800' }}>
              INSCRIPTION EN ATTENTE — elle ne peut pas encore se connecter
            </Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Pressable
                onPress={() => void runAction(`review-${item.id}`, () => reviewSignup(item.id, true))}
                disabled={busyKey !== null}
                accessibilityRole="button"
                style={{ flex: 1, height: 42, borderRadius: radius.pill, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', opacity: busyKey !== null ? 0.5 : 1 }}
              >
                <Text style={{ color: c.onPrimary, fontSize: 14, fontWeight: '800' }}>Accepter</Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  Alert.alert('Refuser cette inscription ?', `Le compte de ${item.full_name} sera supprimé.`, [
                    { text: 'Annuler', style: 'cancel' },
                    {
                      text: 'Refuser',
                      style: 'destructive',
                      onPress: () => void runAction(`review-${item.id}`, () => reviewSignup(item.id, false)),
                    },
                  ])
                }
                disabled={busyKey !== null}
                accessibilityRole="button"
                style={{ flex: 1, height: 42, borderRadius: radius.pill, borderWidth: 1.5, borderColor: c.danger, alignItems: 'center', justifyContent: 'center', opacity: busyKey !== null ? 0.5 : 1 }}
              >
                <Text style={{ color: c.danger, fontSize: 14, fontWeight: '800' }}>Refuser</Text>
              </Pressable>
            </View>
          </View>
        ) : !active ? (
          <Text style={{ color: c.danger, fontSize: 12, fontWeight: '700' }}>
            {item.status === 'suspended' ? 'COMPTE SUSPENDU' : 'COMPTE ARCHIVÉ'}
          </Text>
        ) : (
          <Pressable
            onPress={() => void makeResetCode(item)}
            disabled={busyKey !== null}
            accessibilityRole="button"
            accessibilityLabel={`Code de réinitialisation pour ${item.full_name}`}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              alignSelf: 'flex-start',
              height: 38,
              paddingHorizontal: spacing.md,
              borderRadius: radius.pill,
              borderWidth: 1.5,
              borderColor: c.border,
              opacity: busyKey !== null && busyKey !== key ? 0.5 : pressed ? 0.7 : 1,
            })}
          >
            {busyKey === key ? (
              <ActivityIndicator size="small" color={c.primary} />
            ) : (
              <Ionicons name="key-outline" size={16} color={c.primary} />
            )}
            <Text style={{ color: c.text, fontSize: 13, fontWeight: '700' }}>
              Code de réinitialisation
            </Text>
          </Pressable>
        )}

        {item.id !== myId && !item.pending ? (
          <Pressable
            onPress={() => manageMember(item)}
            disabled={busyKey !== null}
            accessibilityRole="button"
            accessibilityLabel={`Gérer ${item.full_name}`}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              alignSelf: 'flex-start',
              height: 38,
              paddingHorizontal: spacing.md,
              borderRadius: radius.pill,
              borderWidth: 1.5,
              borderColor: c.border,
              opacity: busyKey !== null ? 0.5 : pressed ? 0.7 : 1,
            })}
          >
            <Ionicons name="ellipsis-horizontal-circle-outline" size={16} color={c.primary} />
            <Text style={{ color: c.text, fontSize: 13, fontWeight: '700' }}>Gérer</Text>
          </Pressable>
        ) : null}
      </View>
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
        <Text style={{ color: c.text, fontSize: 20, fontWeight: '800' }}>Membres</Text>
      </View>

      {!isLeader ? (
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            padding: spacing.lg,
            gap: spacing.sm,
          }}
        >
          <Ionicons name="lock-closed-outline" size={44} color={c.textSecondary} />
          <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>Réservé aux leaders</Text>
        </View>
      ) : loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={c.primary} />
        </View>
      ) : error && members.length === 0 ? (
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
          data={members}
          keyExtractor={(m) => m.id}
          renderItem={renderMember}
          contentContainerStyle={{
            padding: spacing.md,
            paddingBottom: spacing.xl,
            gap: spacing.sm + 2,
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
          ListHeaderComponent={
            <View style={{ gap: spacing.sm, marginBottom: spacing.sm }}>
              <Text style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>
                Inviter un membre
              </Text>
              <Text style={{ color: c.textSecondary, fontSize: 13 }}>
                Crée un code, puis envoie-le par WhatsApp. Le nouveau membre l'entre dans « Créer un compte ».
              </Text>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <BigButton
                  label="Code ministre"
                  icon="person-add-outline"
                  onPress={() => void makeInviteCode('minister')}
                  busy={busyKey === 'invite-minister'}
                />
                <BigButton
                  label="Code leader"
                  icon="shield-checkmark-outline"
                  onPress={() => void makeInviteCode('leader')}
                  busy={busyKey === 'invite-leader'}
                  outline
                />
              </View>
              {actionError ? (
                <Text style={{ color: c.danger, fontSize: 14 }}>{actionError}</Text>
              ) : null}
              <Text style={{ color: c.text, fontSize: 18, fontWeight: '800', marginTop: spacing.md }}>
                {members.length} membre{members.length > 1 ? 's' : ''}
              </Text>
            </View>
          }
        />
      )}

      {/* Resultat : le code a envoyer */}
      <Modal
        visible={result !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setResult(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.65)',
            alignItems: 'center',
            justifyContent: 'center',
            padding: spacing.lg,
          }}
        >
          <View
            style={{
              width: '100%',
              maxWidth: 420,
              backgroundColor: c.card,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: c.border,
              padding: spacing.lg,
              gap: spacing.md,
            }}
          >
            <Text style={{ color: c.text, fontSize: 17, fontWeight: '800' }}>{result?.title}</Text>

            <View
              style={{
                backgroundColor: c.background,
                borderRadius: radius.md,
                borderWidth: 1.5,
                borderColor: c.primary,
                paddingVertical: spacing.md,
                alignItems: 'center',
              }}
            >
              <Text
                selectable
                style={{ color: c.primary, fontSize: 34, fontWeight: '900', letterSpacing: 6 }}
              >
                {result?.code}
              </Text>
            </View>

            <Text style={{ color: c.textSecondary, fontSize: 13 }}>{result?.note}</Text>

            <Pressable
              onPress={() => void share()}
              accessibilityRole="button"
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                height: 50,
                borderRadius: radius.pill,
                backgroundColor: c.primary,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Ionicons name="share-social-outline" size={20} color={c.onPrimary} />
              <Text style={{ color: c.onPrimary, fontSize: 15, fontWeight: '800' }}>
                Envoyer (WhatsApp…)
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setResult(null)}
              hitSlop={12}
              style={{ alignItems: 'center', paddingVertical: 4 }}
            >
              <Text style={{ color: c.textSecondary, fontSize: 14, fontWeight: '700' }}>Fermer</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}