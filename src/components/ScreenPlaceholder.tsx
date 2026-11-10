import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { radius, spacing, useTheme } from '../constants/theme';
import { selectIsLeader, useSessionStore } from '../stores/sessionStore';

const TITLES: Record<string, string> = {
  index: 'Accueil',
  library: 'Bibliothèque',
  compilations: 'Compilations',
  activities: 'Activités',
  profile: 'Mon espace',
};

/** Ecran temporaire : sera remplace module par module. */
export default function ScreenPlaceholder({ name }: { name: string }) {
  const { colors } = useTheme();
  const profile = useSessionStore((s) => s.profile);
  const isLeader = useSessionStore(selectIsLeader);
  const signOut = useSessionStore((s) => s.signOut);
  const router = useRouter();

  const handleSignOut = async () => {
    await signOut();
    // Ceinture et bretelles : on envoie explicitement vers l'ecran de connexion
    router.replace('/login');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View style={{ flex: 1, padding: spacing.lg, justifyContent: 'center', gap: spacing.md }}>
        <Text style={{ color: colors.text, fontSize: 26, fontWeight: '800' }}>
          {TITLES[name] ?? name}
        </Text>

        <Text style={{ color: colors.textSecondary, fontSize: 15 }}>
          Connecté en tant que {profile?.full_name ?? '…'}
          {isLeader ? ' (leader)' : ' (ministre)'}
        </Text>
        <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
          Cet écran sera construit prochainement.
        </Text>

        {name === 'profile' ? (
          <Pressable
            onPress={() => void handleSignOut()}
            style={({ pressed }) => ({
              marginTop: spacing.md,
              height: 52,
              borderRadius: radius.pill,
              borderWidth: 1.5,
              borderColor: colors.danger,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text style={{ color: colors.danger, fontSize: 16, fontWeight: '700' }}>
              Se déconnecter
            </Text>
          </Pressable>
        ) : null}
      </View>
    </SafeAreaView>
  );
}
