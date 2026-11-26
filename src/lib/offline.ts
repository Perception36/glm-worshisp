import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';

/**
 * Cache de lecture hors-ligne.
 * Principe : on essaie le reseau ; si ca marche on garde une copie locale (SQLite) ;
 * si le reseau est coupe, on renvoie la derniere copie. Les ecritures restent en ligne.
 */

const PREFIX = 'glm.cache.';

interface Stored<T> {
  at: number;
  data: T;
}

interface OfflineState {
  /** Date (ms) de la copie affichee quand les donnees viennent du cache, sinon null. */
  staleSince: number | null;
  setStale: (at: number | null) => void;
}

export const useOfflineStore = create<OfflineState>((set) => ({
  staleSince: null,
  setStale: (at) => set({ staleSince: at }),
}));

export function isNetworkError(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e ?? '');
  return /network|fetch|timeout|timed out|offline|internet|connexion|connection|abort/i.test(msg);
}

async function readStored<T>(key: string): Promise<Stored<T> | null> {
  try {
    const raw = await Storage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as Stored<T>) : null;
  } catch {
    return null;
  }
}

async function writeStored<T>(key: string, data: T): Promise<void> {
  try {
    await Storage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), data } satisfies Stored<T>));
  } catch {
    // le cache est facultatif
  }
}

/**
 * Lit les donnees en ligne et garde une copie ; hors-ligne, renvoie la copie.
 * Les erreurs qui ne viennent pas du reseau (droits, bug...) sont relancees telles quelles.
 */
export async function cached<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  try {
    const data = await fetcher();
    void writeStored(key, data);
    useOfflineStore.getState().setStale(null);
    return data;
  } catch (e) {
    if (!isNetworkError(e)) throw e;
    const stored = await readStored<T>(key);
    if (!stored) {
      throw new Error('Pas de connexion et aucune copie locale. Ouvre cet écran une fois avec Internet.');
    }
    const current = useOfflineStore.getState().staleSince;
    if (current === null || stored.at < current) useOfflineStore.getState().setStale(stored.at);
    return stored.data;
  }
}

/** A appeler a la deconnexion : efface les copies locales du compte. */
export async function clearOfflineCache(): Promise<void> {
  try {
    await Storage.clear();
  } catch {
    // rien a faire
  }
  useOfflineStore.getState().setStale(null);
}