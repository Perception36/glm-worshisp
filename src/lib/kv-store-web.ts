/**
 * Version web de `expo-sqlite/kv-store` : remplace SQLite (qui exige un fichier .wasm)
 * par le stockage du navigateur. Meme interface que le vrai module.
 * Si le navigateur refuse le stockage, on garde les donnees en memoire.
 */
const memory = new Map<string, string>();

function ls(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const k = '__glm_test__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return localStorage;
  } catch {
    return null;
  }
}

function read(key: string): string | null {
  const s = ls();
  if (s) {
    try {
      return s.getItem(key);
    } catch {
      /* ignore */
    }
  }
  return memory.has(key) ? (memory.get(key) as string) : null;
}

function write(key: string, value: string): void {
  const s = ls();
  if (s) {
    try {
      s.setItem(key, value);
      return;
    } catch {
      /* quota depasse : on retombe sur la memoire */
    }
  }
  memory.set(key, value);
}

function remove(key: string): void {
  const s = ls();
  try {
    s?.removeItem(key);
  } catch {
    /* ignore */
  }
  memory.delete(key);
}

function keys(): string[] {
  const out = new Set<string>(memory.keys());
  const s = ls();
  if (s) {
    try {
      for (let i = 0; i < s.length; i++) {
        const k = s.key(i);
        if (k !== null) out.add(k);
      }
    } catch {
      /* ignore */
    }
  }
  return [...out];
}

function clearAll(): void {
  const s = ls();
  try {
    s?.clear();
  } catch {
    /* ignore */
  }
  memory.clear();
}

const Storage = {
  // Synchrone
  getItemSync: (key: string) => read(key),
  setItemSync: (key: string, value: string) => write(key, value),
  removeItemSync: (key: string) => remove(key),
  clearSync: () => clearAll(),
  getAllKeysSync: () => keys(),
  // Asynchrone (noms "Async")
  getItemAsync: async (key: string) => read(key),
  setItemAsync: async (key: string, value: string) => write(key, value),
  removeItemAsync: async (key: string) => remove(key),
  clearAsync: async () => clearAll(),
  getAllKeysAsync: async () => keys(),
  // Compatible AsyncStorage
  getItem: async (key: string) => read(key),
  setItem: async (key: string, value: string) => write(key, value),
  removeItem: async (key: string) => remove(key),
  clear: async () => clearAll(),
  getAllKeys: async () => keys(),
  multiGet: async (ks: string[]) => ks.map((k) => [k, read(k)] as [string, string | null]),
  multiSet: async (pairs: [string, string][]) => {
    pairs.forEach(([k, v]) => write(k, v));
  },
  multiRemove: async (ks: string[]) => {
    ks.forEach((k) => remove(k));
  },
  close: () => {},
};

export { Storage };
export const AsyncStorage = Storage;
export default Storage;