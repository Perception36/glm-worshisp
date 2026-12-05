import type { ComponentProps } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { radius, spacing, useTheme } from '../../src/constants/theme';
import {
  selectCanManageLibrary,
  selectIsLeader,
  useSessionStore,
} from '../../src/stores/sessionStore';

type IconName = ComponentProps<typeof Ionicons>['name'];

function initialsOf(name: string | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : '';
  return (first + last).toUpperCase();
}

export default function ProfileScreen() {
  const { colors: c } = useTheme();
  const router = useRouter();
  const profile = useSessionStore((s) => s.profile);
  const isLeader = useSessionStore(selectIsLeader);
  const canManage = useSessionStore(selectCanManageLibrary);
  const signOut = useSessionStore((s) => s.signOut);

  const handleSignOut = async () => {
    await signOut();
    router.replace('/login');
  };

  const Row = ({
    icon,
    label,
    hint,
    onPress,
  }: {
    icon: IconName;
    label: string;
    hint?: string;
    onPress: () => void;
  }) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        backgroundColor: c.card,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: c.border,
        padding: spacing.md,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: c.cardElevated,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={20} color={c.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>{label}</Text>
        {hint ? <Text style={{ color: c.textSecondary, fontSize: 13, marginTop: 2 }}>{hint}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={20} color={c.textSecondary} />
    </Pressable>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl }}>
        <Pressable
          onLongPress={isLeader ? () => router.push('/reset-app' as never) : undefined}
          delayLongPress={3000}
          accessible={false}
        >
          <Text style={{ color: c.text, fontSize: 26, fontWeight: '800' }}>Mon espace</Text>
        </Pressable>

        {/* Carte du membre */}
        <View
          style={{
            alignItems: 'center',
            gap: spacing.sm,
            backgroundColor: c.card,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: c.border,
            padding: spacing.lg,
          }}
        >
          <LinearGradient
            colors={c.flame}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              width: 84,
              height: 84,
              borderRadius: 42,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ color: c.onPrimary, fontSize: 30, fontWeight: '900' }}>
              {initialsOf(profile?.full_name)}
            </Text>
          </LinearGradient>

          <Text style={{ color: c.text, fontSize: 20, fontWeight: '800', textAlign: 'center' }}>
            {profile?.full_name ?? '…'}
          </Text>
          {profile?.username ? (
            <Text style={{ color: c.textSecondary, fontSize: 14 }}>@{profile.username}</Text>
          ) : null}

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
            <View
              style={{
                borderRadius: radius.pill,
                backgroundColor: c.cardElevated,
                paddingHorizontal: spacing.md,
                paddingVertical: 4,
              }}
            >
              <Text style={{ color: isLeader ? c.primary : c.accentSoft, fontSize: 12, fontWeight: '800' }}>
                {isLeader ? 'LEADER' : 'MINISTRE'}
              </Text>
            </View>
            {canManage && !isLeader ? (
              <View
                style={{
                  borderRadius: radius.pill,
                  backgroundColor: c.cardElevated,
                  paddingHorizontal: spacing.md,
                  paddingVertical: 4,
                }}
              >
                <Text style={{ color: c.accentSoft, fontSize: 12, fontWeight: '800' }}>
                  GESTION DE LA BIBLIOTHÈQUE
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Actions */}
        <Row
          icon="musical-notes-outline"
          label={canManage ? 'Propositions de chants' : 'Mes propositions'}
          hint={canManage ? 'Chants à valider et mes envois' : 'Suivre mes chants proposés'}
          onPress={() => router.push('/song/proposals')}
        />
        {isLeader ? (
          <Row
            icon="people-outline"
            label="Membres"
            hint="Inviter, code de réinitialisation du mot de passe"
            onPress={() => router.push('/members')}
          />
        ) : null}

        {isLeader ? (
          <Row
            icon="color-palette-outline"
            label="Catégories et rythmes"
            hint="Ajouter, renommer, colorer, désactiver"
            onPress={() => router.push('/choices')}
          />
        ) : null}
        <Row
          icon="wallet-outline"
          label="Mes contributions"
          hint="Ce que j'ai donné cette année et ce qu'il reste"
          onPress={() => router.push('/finance')}
        />
        {isLeader ? (
          <Row
            icon="cash-outline"
            label="Finances du ministère"
            hint="Caisse, contributions de chacun, dépenses"
            onPress={() => router.push('/finance-admin')}
          />
        ) : null}
        <Row
          icon="key-outline"
          label="Changer le mot de passe"
          hint="Modifier mon mot de passe de connexion"
          onPress={() => router.push('/change-password')}
        />

        <Pressable
          onPress={() => void handleSignOut()}
          accessibilityRole="button"
          style={({ pressed }) => ({
            marginTop: spacing.md,
            height: 52,
            borderRadius: radius.pill,
            borderWidth: 1.5,
            borderColor: c.danger,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Text style={{ color: c.danger, fontSize: 16, fontWeight: '700' }}>Se déconnecter</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}