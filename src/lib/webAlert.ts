/**
 * Sur le web, Alert.alert de React Native ne fait rien. Ce fichier le remplace par les
 * fenetres du navigateur (alert / confirm). Sur Android et iPhone natifs, rien ne change.
 * A importer UNE fois, tout en haut de app/_layout.tsx :  import '../src/lib/webAlert';
 */
import { Alert, Platform, Share } from 'react-native';

type Btn = { text?: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: (value?: string) => void };

if (Platform.OS === 'web' && typeof window !== 'undefined') {
  (Alert as unknown as { alert: (t: string, m?: string, b?: Btn[]) => void }).alert = (
    title: string,
    message?: string,
    buttons?: Btn[],
  ) => {
    const body = [title, message].filter(Boolean).join('\n\n');
    const list = buttons && buttons.length > 0 ? buttons : [{ text: 'OK' }];
    const cancel = list.find((b) => b.style === 'cancel');
    const actions = list.filter((b) => b.style !== 'cancel');

    // Simple message : un seul bouton
    if (list.length === 1) {
      window.alert(body);
      list[0].onPress?.();
      return;
    }
    // Confirmation : une action + annuler
    if (actions.length === 1) {
      const ok = window.confirm(body);
      if (ok) actions[0].onPress?.();
      else cancel?.onPress?.();
      return;
    }
    // Plusieurs choix : on propose chaque action tour a tour
    for (const a of actions) {
      if (window.confirm(`${body}\n\n→ ${a.text ?? 'Continuer'} ?`)) {
        a.onPress?.();
        return;
      }
    }
    cancel?.onPress?.();
  };
}

// Partage : feuille de partage du telephone si elle existe, sinon WhatsApp Web / application WhatsApp
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  (Share as unknown as { share: (c: { message?: string; url?: string; title?: string }) => Promise<{ action: string }> }).share =
    async (content) => {
      const text = [content.message, content.url].filter(Boolean).join('\n');
      const nav = window.navigator as Navigator & { share?: (d: { text?: string; title?: string }) => Promise<void> };
      if (typeof nav.share === 'function') {
        try {
          await nav.share({ text, title: content.title });
          return { action: 'sharedAction' };
        } catch {
          return { action: 'dismissedAction' };
        }
      }
      window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');
      return { action: 'sharedAction' };
    };
}

export {};