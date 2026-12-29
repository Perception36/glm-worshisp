import { useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { radius, spacing, useTheme } from '../constants/theme';

const DISMISS_KEY = 'glm_pwa_dismissed';

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return window.matchMedia?.('(display-mode: standalone)').matches === true || nav.standalone === true;
}

function isIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
}

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

function addTag(tag: string, attrs: Record<string, string>): void {
  const sel = tag + Object.entries(attrs).filter(([k]) => k === 'rel' || k === 'name').map(([k, v]) => `[${k}="${v}"]`).join('');
  if (document.head.querySelector(sel)) return;
  const el = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  document.head.appendChild(el);
}

/** Web uniquement : installation sur l'ecran d'accueil, icone, mise en page centree. A placer dans app/_layout.tsx. */
export function PwaSetup() {
  const { colors: c } = useTheme();
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [iosHint, setIosHint] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;

    addTag('link', { rel: 'manifest', href: '/manifest.json' });
    addTag('link', { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' });
    addTag('meta', { name: 'theme-color', content: '#14121A' });
    addTag('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' });
    addTag('meta', { name: 'mobile-web-app-capable', content: 'yes' });
    addTag('meta', { name: 'apple-mobile-web-app-title', content: 'GLM Worship' });
    addTag('meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'default' });

    // Mise en page : colonne centree de 760 px max sur grand ecran
    if (!document.getElementById('glm-pwa-style')) {
      const st = document.createElement('style');
      st.id = 'glm-pwa-style';
      st.textContent =
        'html,body{height:100%;background:#0d0b12}@media (prefers-color-scheme: light){html,body{background:#e8e4ee}}' +
        '#root{max-width:760px;margin:0 auto;height:100%;box-shadow:0 0 0 1px rgba(128,128,128,.18)}';
      document.head.appendChild(st);
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    if (isStandalone() || readDismissed()) return;
    setHidden(false);
    if (isIos()) setIosHint(true);

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallEvent);
      setHidden(false);
    };
    const onInstalled = () => setHidden(true);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (Platform.OS !== 'web' || hidden || (!installEvent && !iosHint)) return null;

  const close = () => {
    setHidden(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* ignore */
    }
  };

  const install = async () => {
    if (!installEvent) return;
    try {
      await installEvent.prompt();
      await installEvent.userChoice;
    } catch {
      /* ignore */
    }
    setInstallEvent(null);
    setHidden(true);
  };

  return (
    <View
      style={{
        position: 'absolute',
        left: spacing.md,
        right: spacing.md,
        bottom: spacing.md,
        zIndex: 1000,
        backgroundColor: c.card,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: c.border,
        padding: spacing.md,
        gap: spacing.sm,
      }}
    >
      <Text style={{ color: c.text, fontSize: 15, fontWeight: '800' }}>Installe GLM Worship</Text>
      {installEvent ? (
        <Text style={{ color: c.textSecondary, fontSize: 13 }}>
          Ajoute l'application à ton écran d'accueil pour l'ouvrir comme une vraie application.
        </Text>
      ) : (
        <Text style={{ color: c.textSecondary, fontSize: 13 }}>
          Sur iPhone : touche le bouton Partager de Safari, puis « Sur l'écran d'accueil ».
        </Text>
      )}
      <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
        {installEvent ? (
          <Pressable
            onPress={() => void install()}
            accessibilityRole="button"
            style={{ backgroundColor: c.primary, borderRadius: radius.pill, paddingHorizontal: 18, paddingVertical: 10 }}
          >
            <Text style={{ color: c.onPrimary, fontSize: 14, fontWeight: '800' }}>Installer</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={close} hitSlop={10} accessibilityRole="button">
          <Text style={{ color: c.textSecondary, fontSize: 14, fontWeight: '700' }}>Plus tard</Text>
        </Pressable>
      </View>
    </View>
  );
}