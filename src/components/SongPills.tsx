import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius, spacing, useTheme } from '../constants/theme';
import type { Category, Rhythm, SongStatus } from '../lib/songs';

/** Couleur valide (#RRGGBB) ou repli sur la couleur d'accent du theme. */
export function rhythmColor(rhythm: Rhythm, fallback: string): string {
  return rhythm.color && /^#[0-9a-fA-F]{6}$/.test(rhythm.color) ? rhythm.color : fallback;
}

/** Categorie : pastille pleine avec une etiquette. */
export function CategoryPill({ category }: { category: Category }) {
  const { colors: c } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: c.cardElevated,
        borderRadius: radius.pill,
        paddingHorizontal: spacing.sm + 2,
        paddingVertical: 4,
      }}
    >
      <Ionicons name="pricetag" size={12} color={c.accentSoft} />
      <Text style={{ color: c.accentSoft, fontSize: 12, fontWeight: '700' }}>{category.name}</Text>
    </View>
  );
}

/**
 * Rythme : pastille avec contour de la couleur du rythme et une note de musique.
 * `primary` met en avant le rythme principal quand un chant en a plusieurs.
 */
export function RhythmPill({ rhythm, primary = false }: { rhythm: Rhythm; primary?: boolean }) {
  const { colors: c } = useTheme();
  const color = rhythmColor(rhythm, c.accentSoft);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        borderRadius: radius.pill,
        borderWidth: primary ? 1.5 : 1,
        borderColor: primary ? color : `${color}66`,
        backgroundColor: primary ? `${color}33` : `${color}1F`,
        paddingHorizontal: spacing.sm + 2,
        paddingVertical: 4,
      }}
    >
      <Ionicons name="musical-note" size={12} color={color} />
      <Text style={{ color: c.text, fontSize: 12, fontWeight: primary ? '800' : '600' }}>
        {rhythm.name}
      </Text>
    </View>
  );
}

const STATUS_LABELS: Record<SongStatus, string> = {
  pending: 'En attente',
  approved: 'Validé',
  rejected: 'Refusé',
  archived: 'Archivé',
};

/** Etat d'un chant : en attente, valide, refuse ou archive. */
export function StatusBadge({ status }: { status: SongStatus }) {
  const { colors: c } = useTheme();
  const color =
    status === 'approved'
      ? c.success
      : status === 'rejected'
        ? c.danger
        : status === 'pending'
          ? c.primary
          : c.textSecondary;
  return (
    <View
      style={{
        borderRadius: radius.pill,
        backgroundColor: `${color}26`,
        paddingHorizontal: spacing.sm + 2,
        paddingVertical: 3,
      }}
    >
      <Text style={{ color, fontSize: 11, fontWeight: '800' }}>
        {STATUS_LABELS[status].toUpperCase()}
      </Text>
    </View>
  );
}
