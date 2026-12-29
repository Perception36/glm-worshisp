import { create } from 'zustand';
import { fetchUnreadCount } from '../lib/notifications';

interface NotificationState {
  unread: number;
  setUnread: (n: number) => void;
  /** Recompte les notifications non lues (silencieux en cas d'erreur / hors ligne). */
  refresh: () => Promise<void>;
}

export const useNotificationStore = create<NotificationState>((set) => ({
  unread: 0,
  setUnread: (n) => set({ unread: Math.max(0, n) }),
  refresh: async () => {
    try {
      set({ unread: await fetchUnreadCount() });
    } catch {
      /* on garde la valeur precedente */
    }
  },
}));