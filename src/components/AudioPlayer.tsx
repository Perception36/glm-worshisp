import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, PanResponder, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { radius, spacing, useTheme } from '../constants/theme';
import { getAudioUrl } from '../lib/songs';

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

// ---------------------------------------------------------------------
// Lecteur proprement dit : s'affiche quand le lien temporaire est pret
// ---------------------------------------------------------------------

/** Lecteur pour une adresse deja prete (lien temporaire ou fichier local). */
export function UriPlayer({ uri }: { uri: string }) {
  const { colors: c } = useTheme();
  const player = useAudioPlayer(uri, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);

  // fraction (0 a 1) pendant que le doigt deplace la barre
  const [scrub, setScrub] = useState<number | null>(null);

  const playerRef = useRef(player);
  const durationRef = useRef(0);
  const widthRef = useRef(0);
  const startXRef = useRef(0);
  const scrubRef = useRef<number | null>(null);

  const duration = status.duration > 0 ? status.duration : 0;
  playerRef.current = player;
  durationRef.current = duration;

  useEffect(() => {
    // le son doit aussi sortir quand le telephone est en mode silencieux
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }, []);

  const fractionAt = (x: number) =>
    widthRef.current > 0 ? clamp01(x / widthRef.current) : 0;

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        startXRef.current = e.nativeEvent.locationX;
        scrubRef.current = fractionAt(startXRef.current);
        setScrub(scrubRef.current);
      },
      onPanResponderMove: (_e, g) => {
        scrubRef.current = fractionAt(startXRef.current + g.dx);
        setScrub(scrubRef.current);
      },
      onPanResponderRelease: () => {
        const f = scrubRef.current;
        if (f !== null && durationRef.current > 0) {
          void playerRef.current.seekTo(f * durationRef.current);
        }
        scrubRef.current = null;
        setScrub(null);
      },
      onPanResponderTerminate: () => {
        scrubRef.current = null;
        setScrub(null);
      },
    }),
  ).current;

  const toggle = async () => {
    if (status.playing) {
      player.pause();
      return;
    }
    // fin du morceau : on repart du debut
    if (duration > 0 && status.currentTime >= duration - 0.25) {
      await player.seekTo(0);
    }
    player.play();
  };

  const fraction = scrub ?? (duration > 0 ? clamp01(status.currentTime / duration) : 0);
  const shownTime = scrub !== null ? scrub * duration : status.currentTime;
  const loading = !status.isLoaded;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <Pressable
        onPress={() => void toggle()}
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel={status.playing ? 'Pause' : 'Lecture'}
        style={({ pressed }) => ({
          width: 52,
          height: 52,
          borderRadius: 26,
          backgroundColor: c.primary,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.85 : 1,
        })}
      >
        {loading ? (
          <ActivityIndicator color={c.onPrimary} />
        ) : (
          <Ionicons
            name={status.playing ? 'pause' : 'play'}
            size={26}
            color={c.onPrimary}
            style={status.playing ? undefined : { marginLeft: 3 }}
          />
        )}
      </Pressable>

      <View style={{ flex: 1 }}>
        {/* Barre de progression : toucher ou faire glisser pour se deplacer */}
        <View
          {...pan.panHandlers}
          onLayout={(e) => {
            widthRef.current = e.nativeEvent.layout.width;
          }}
          style={{ height: 32, justifyContent: 'center' }}
        >
          <View
            pointerEvents="none"
            style={{
              height: 6,
              borderRadius: 3,
              backgroundColor: c.border,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                width: `${fraction * 100}%`,
                height: '100%',
                backgroundColor: c.primary,
              }}
            />
          </View>
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: `${fraction * 100}%`,
              marginLeft: -8,
              width: 16,
              height: 16,
              borderRadius: 8,
              backgroundColor: c.primary,
              borderWidth: 2,
              borderColor: c.card,
            }}
          />
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: '600' }}>
            {formatTime(shownTime)}
          </Text>
          <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: '600' }}>
            {duration > 0 ? formatTime(duration) : '--:--'}
          </Text>
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------
// Carte « Audio » : demande le lien temporaire puis affiche le lecteur
// ---------------------------------------------------------------------

export default function AudioPlayer({ path, title }: { path: string; title?: string | null }) {
  const { colors: c } = useTheme();
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setUrl(null);
    setError(null);
    getAudioUrl(path)
      .then((u) => {
        if (!cancelled) setUrl(u);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Impossible de charger l'audio.");
      });
    return () => {
      cancelled = true;
    };
  }, [path, attempt]);

  return (
    <View
      style={{
        backgroundColor: c.card,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: c.border,
        padding: spacing.md,
        gap: spacing.md,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Ionicons name="headset-outline" size={18} color={c.accentSoft} />
        <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 }}>
          AUDIO
        </Text>
        {title ? (
          <Text style={{ color: c.textSecondary, fontSize: 12, flex: 1 }} numberOfLines={1}>
            · {title}
          </Text>
        ) : null}
      </View>

      {error ? (
        <View style={{ alignItems: 'center', gap: spacing.sm }}>
          <Text style={{ color: c.danger, fontSize: 14, textAlign: 'center' }}>{error}</Text>
          <Pressable onPress={() => setAttempt((n) => n + 1)} hitSlop={12}>
            <Text style={{ color: c.primary, fontSize: 14, fontWeight: '700' }}>Réessayer</Text>
          </Pressable>
        </View>
      ) : url ? (
        <UriPlayer uri={url} />
      ) : (
        <ActivityIndicator color={c.primary} style={{ alignSelf: 'center', paddingVertical: 10 }} />
      )}
    </View>
  );
}
