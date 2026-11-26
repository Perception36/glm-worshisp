import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { spacing, useTheme } from '../constants/theme';
import { useOfflineStore } from '../lib/offline';

function when(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} à ${p(d.getHours())}h${p(d.getMinutes())}`;
}

/** Bandeau affiche quand les donnees viennent de la copie locale. */
export default function OfflineBanner() {
  const { colors: c } = useTheme();
  const insets = useSafeAreaInsets();
  const staleSince = useOfflineStore((s) => s.staleSince);
  if (staleSince === null) return null;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        backgroundColor: c.cardElevated,
        borderBottomWidth: 1,
        borderBottomColor: c.border,
        paddingHorizontal: spacing.md,
        paddingBottom: 6,
        paddingTop: insets.top + 6,
      }}
    >
      <Ionicons name="cloud-offline-outline" size={16} color={c.accent} />
      <Text style={{ color: c.textSecondary, fontSize: 12, flex: 1 }}>
        Hors-ligne : données du {when(staleSince)}. Les modifications nécessitent Internet.
      </Text>
    </View>
  );
}