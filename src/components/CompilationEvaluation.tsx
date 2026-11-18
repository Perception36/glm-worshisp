import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, TextInput, View } from 'react-native';
import { radius, spacing, useTheme } from '../constants/theme';
import {
  fetchRatingSummary,
  setEvaluationOpen,
  submitRating,
  type RatingSummary,
} from '../lib/ratings';

function fmt(n: number | null): string {
  return n === null ? '–' : String(n).replace('.', ',');
}

/**
 * Evaluation d'une liste de chants :
 *  - le leader ouvre / cloture l'evaluation
 *  - les membres (sauf l'auteur) notent de 1 a 10 + suggestion
 *  - l'auteur et les leaders voient la moyenne et les suggestions
 */
export default function CompilationEvaluation({
  compilationId,
  isLeader,
}: {
  compilationId: string;
  isLeader: boolean;
}) {
  const { colors: c } = useTheme();
  const [summary, setSummary] = useState<RatingSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [score, setScore] = useState<number | null>(null);
  const [suggestion, setSuggestion] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const s = await fetchRatingSummary(compilationId);
      setSummary(s);
      setScore(s.my_score);
      setSuggestion(s.my_suggestion ?? '');
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement impossible.');
    } finally {
      setLoading(false);
    }
  }, [compilationId]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleEvaluation = async (open: boolean) => {
    setBusy(true);
    try {
      await setEvaluationOpen(compilationId, open);
      await load();
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Modification impossible.');
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    if (score === null) {
      Alert.alert('Note', 'Choisis une note de 1 à 10.');
      return;
    }
    setBusy(true);
    try {
      await submitRating(compilationId, score, suggestion);
      await load();
      Alert.alert('Merci', 'Ton évaluation est enregistrée.');
    } catch (e) {
      Alert.alert('Erreur', e instanceof Error ? e.message : 'Envoi impossible.');
    } finally {
      setBusy(false);
    }
  };

  // Rien a montrer : pas d'evaluation et personne pour l'ouvrir
  if (!loading && !error && summary && summary.status === 'none' && !isLeader) return null;

  const Button = ({
    label,
    onPress,
    primary,
  }: {
    label: string;
    onPress: () => void;
    primary?: boolean;
  }) => (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      style={({ pressed }) => ({
        height: 48,
        borderRadius: radius.pill,
        backgroundColor: primary ? c.primary : 'transparent',
        borderWidth: primary ? 0 : 1.5,
        borderColor: c.border,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: busy ? 0.6 : pressed ? 0.85 : 1,
      })}
    >
      {busy && primary ? (
        <ActivityIndicator color={c.onPrimary} />
      ) : (
        <Text style={{ color: primary ? c.onPrimary : c.text, fontSize: 15, fontWeight: '800' }}>{label}</Text>
      )}
    </Pressable>
  );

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
      <Text style={{ color: c.text, fontSize: 17, fontWeight: '800' }}>Évaluation de la liste</Text>

      {loading ? (
        <ActivityIndicator color={c.primary} />
      ) : error ? (
        <Text style={{ color: c.danger, fontSize: 14 }}>{error}</Text>
      ) : summary ? (
        <>
          {/* Etat */}
          {summary.status === 'none' ? (
            <Text style={{ color: c.textSecondary, fontSize: 14 }}>
              Pas encore ouverte. Quand la liste a été exécutée, ouvre l'évaluation : les membres pourront la noter.
            </Text>
          ) : summary.is_open ? (
            <Text style={{ color: c.success, fontSize: 13, fontWeight: '700' }}>
              Évaluation ouverte (7 jours)
            </Text>
          ) : (
            <Text style={{ color: c.textSecondary, fontSize: 13 }}>Évaluation terminée.</Text>
          )}

          {/* Resultats : auteur et leaders */}
          {summary.can_see_results ? (
            (summary.count ?? 0) > 0 ? (
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <Text style={{ color: c.primary, fontSize: 34, fontWeight: '900' }}>{fmt(summary.average)}</Text>
                <Text style={{ color: c.textSecondary, fontSize: 15 }}>/ 10 · {summary.count} avis</Text>
              </View>
            ) : summary.status !== 'none' ? (
              <Text style={{ color: c.textSecondary, fontSize: 14 }}>Aucun avis pour l'instant.</Text>
            ) : null
          ) : null}

          {/* Note */}
          {summary.can_evaluate ? (
            <View style={{ gap: spacing.sm }}>
              <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '700' }}>
                {summary.my_score ? 'Ta note (modifiable)' : 'Ta note'}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => {
                  const selected = score === n;
                  return (
                    <Pressable
                      key={n}
                      onPress={() => setScore(n)}
                      accessibilityRole="button"
                      accessibilityLabel={`Note ${n}`}
                      accessibilityState={{ selected }}
                      style={{
                        width: 46,
                        height: 46,
                        borderRadius: 23,
                        borderWidth: 1.5,
                        borderColor: selected ? c.primary : c.border,
                        backgroundColor: selected ? c.primary : c.cardElevated,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text style={{ color: selected ? c.onPrimary : c.text, fontSize: 16, fontWeight: '800' }}>
                        {n}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput
                value={suggestion}
                onChangeText={setSuggestion}
                placeholder="Suggestion d'amélioration (facultatif)"
                placeholderTextColor={c.textSecondary}
                multiline
                maxLength={500}
                style={{
                  minHeight: 80,
                  color: c.text,
                  fontSize: 15,
                  backgroundColor: c.background,
                  borderRadius: radius.md,
                  borderWidth: 1.5,
                  borderColor: c.border,
                  padding: spacing.md,
                  textAlignVertical: 'top',
                }}
              />
              <Button
                primary
                label={summary.my_score ? 'Modifier mon évaluation' : 'Envoyer mon évaluation'}
                onPress={() => void send()}
              />
            </View>
          ) : summary.is_owner && summary.status !== 'none' && summary.is_open ? (
            <Text style={{ color: c.textSecondary, fontSize: 13 }}>
              C'est ta liste : les autres membres la notent. Tu verras ici la moyenne et leurs suggestions.
            </Text>
          ) : null}

          {/* Suggestions (auteur et leaders) */}
          {summary.suggestions.length > 0 ? (
            <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
              <Text style={{ color: c.text, fontSize: 15, fontWeight: '800' }}>Suggestions d'amélioration</Text>
              {summary.suggestions.map((s, i) => (
                <View
                  key={i}
                  style={{ backgroundColor: c.cardElevated, borderRadius: radius.md, padding: spacing.md, gap: 4 }}
                >
                  <Text style={{ color: c.text, fontSize: 14 }}>{s.text}</Text>
                  {s.author ? (
                    <Text style={{ color: c.textSecondary, fontSize: 12 }}>
                      {s.author}
                      {s.score ? ` · ${s.score}/10` : ''}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}

          {/* Boutons leader */}
          {isLeader ? (
            summary.is_open ? (
              <Button label="Clôturer l'évaluation" onPress={() => void toggleEvaluation(false)} />
            ) : (
              <Button
                primary
                label={summary.status === 'none' ? "Ouvrir l'évaluation" : "Rouvrir l'évaluation"}
                onPress={() => void toggleEvaluation(true)}
              />
            )
          ) : null}
        </>
      ) : null}
    </View>
  );
}