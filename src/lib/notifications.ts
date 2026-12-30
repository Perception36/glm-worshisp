import { supabase } from './supabase';

export interface AppNotification {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

function fail(message: string): never {
  if (/could not find the function/i.test(message)) {
    throw new Error("Le script SQL 029 n'a pas été exécuté dans Supabase.");
  }
  if (/network|fetch|timeout/i.test(message)) throw new Error('Connexion impossible. Vérifie ton réseau.');
  throw new Error(message);
}

export async function fetchNotifications(limit = 50): Promise<AppNotification[]> {
  const { data, error } = await supabase.rpc('my_notifications', { p_limit: limit });
  if (error) fail(error.message);
  return (data ?? []) as AppNotification[];
}

export async function fetchUnreadCount(): Promise<number> {
  const { data, error } = await supabase.rpc('unread_notifications_count');
  if (error) fail(error.message);
  return Number(data ?? 0);
}

/** ids = null : tout marquer comme lu. */
export async function markNotificationsRead(ids: string[] | null): Promise<void> {
  const { error } = await supabase.rpc('mark_notifications_read', { p_ids: ids });
  if (error) fail(error.message);
}