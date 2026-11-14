import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { radius, spacing, useTheme } from '../constants/theme';
import type { PickedAudio } from '../lib/songs';

/** Duree maximale d'un vocal : environ 10 Mo en qualite normale, bien sous la limite de 30 Mo. */
const MAX_MS = 10 * 60 * 1000;

function formatClock(ms: number): string {
  const s = Math.floor(Math.max(0, ms) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

interface Props {
  /** Appele quand l'enregistrement est termine : le fichier est pret a etre envoye. */
  onRecorded: (file: PickedAudio) => void;
  /** Permet au formulaire de bloquer l'envoi pendant qu'on enregistre. */
  onRecordingChange?: (recording: boolean) => void;
  disabled?: boolean;
}

export default function VoiceRecorder({ onRecorded, onRecordingChange, disabled }: Props) {
  const { colors: c } = useTheme();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder, 250);

  const [recording, setRecording] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Point rouge qui clignote pendant l'enregistrement
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!recording) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.25, duration: 600, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [recording, pulse]);

  const setRec = (value: boolean) => {
    setRecording(value);
    onRecordingChange?.(value);
  };

  const stop = async () => {
    if (!recording) return;
    try {
      await recorder.stop();
      const uri = recorder.uri;
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
      setRec(false);
      if (!uri) {
        setError("L'enregistrement n'a produit aucun fichier. Réessaie.");
        return;
      }
      const ext = /\.([a-z0-9]{2,5})$/i.exec(uri)?.[1]?.toLowerCase() ?? 'm4a';
      onRecorded({
        uri,
        name: `vocal-${stamp()}.${ext}`,
        size: null,
        mimeType: ext === 'm4a' ? 'audio/mp4' : null,
      });
    } catch (e) {
      setRec(false);
      setError(e instanceof Error ? e.message : "Impossible d'arrêter l'enregistrement.");
    }
  };

  const start = async () => {
    if (starting || recording || disabled) return;
    setError(null);
    setStarting(true);
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setError("Autorise l'accès au micro dans les réglages du téléphone pour enregistrer un vocal.");
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRec(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de démarrer l'enregistrement.");
    } finally {
      setStarting(false);
    }
  };

  // Arret automatique a la duree maximale
  useEffect(() => {
    if (recording && state.durationMillis >= MAX_MS) void stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording, state.durationMillis]);

  // Si on quitte l'ecran en plein enregistrement, on coupe le micro
  const recordingRef = useRef(false);
  recordingRef.current = recording;
  useEffect(
    () => () => {
      if (recordingRef.current) {
        void recorder.stop().catch(() => {});
        onRecordingChange?.(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  if (recording) {
    return (
      <View
        style={{
          backgroundColor: c.card,
          borderRadius: radius.md,
          borderWidth: 1.5,
          borderColor: c.danger,
          padding: spacing.md,
          gap: spacing.md,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Animated.View
            style={{
              width: 12,
              height: 12,
              borderRadius: 6,
              backgroundColor: c.danger,
              opacity: pulse,
            }}
          />
          <Text style={{ color: c.text, fontSize: 15, fontWeight: '800' }}>Enregistrement en cours</Text>
          <Text
            style={{
              color: c.text,
              fontSize: 20,
              fontWeight: '900',
              marginLeft: 'auto',
              fontVariant: ['tabular-nums'],
            }}
          >
            {formatClock(state.durationMillis)}
          </Text>
        </View>

        <Pressable
          onPress={() => void stop()}
          accessibilityRole="button"
          accessibilityLabel="Arrêter l'enregistrement"
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            height: 52,
            borderRadius: radius.pill,
            backgroundColor: c.danger,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Ionicons name="stop" size={20} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>Arrêter</Text>
        </Pressable>

        <Text style={{ color: c.textSecondary, fontSize: 12, textAlign: 'center' }}>
          Chante ou joue près du micro. Durée maximale : 10 minutes.
        </Text>
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <Pressable
        onPress={() => void start()}
        disabled={disabled || starting}
        accessibilityRole="button"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          height: 50,
          borderRadius: radius.md,
          borderWidth: 1.5,
          borderColor: c.danger,
          opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
        })}
      >
        {starting ? (
          <ActivityIndicator color={c.danger} />
        ) : (
          <>
            <Ionicons name="mic" size={20} color={c.danger} />
            <Text style={{ color: c.danger, fontSize: 14, fontWeight: '700' }}>
              Enregistrer un vocal
            </Text>
          </>
        )}
      </Pressable>
      {error ? <Text style={{ color: c.danger, fontSize: 13 }}>{error}</Text> : null}
    </View>
  );
}
