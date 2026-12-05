import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { clearOfflineCache } from '../lib/offline';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

// ---------------------------------------------------------------------
// Types (correspondent a la table public.profiles)
// ---------------------------------------------------------------------

export type MemberRole = 'leader' | 'minister';
export type MemberStatus = 'active' | 'suspended' | 'archived';

export interface Profile {
  id: string;
  full_name: string;
  username: string | null;
  email: string | null;
  phone: string | null;
  avatar_url: string | null;
  role: MemberRole;
  can_manage_library: boolean;
  status: MemberStatus;
  joined_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface RegisterInput {
  fullName: string;
  username: string;
  email: string; // peut etre vide : on fabrique alors identifiant@glm.app
  password: string;
  inviteCode: string;
}

export interface RegisterResult {
  ok: boolean;
  message?: string;
}

export interface ResetInput {
  identifier: string; // identifiant ou e-mail
  code: string; // code de reinitialisation donne par un leader
  newPassword: string;
}

interface SessionState {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  /** true tant que l'etat initial (session stockee) n'est pas connu */
  isInitializing: boolean;
  /** true pendant une connexion en cours */
  isSigningIn: boolean;
  error: string | null;

  initialize: () => Promise<void>;
  signIn: (identifier: string, password: string) => Promise<boolean>;
  register: (input: RegisterInput) => Promise<RegisterResult>;
  resetPassword: (input: ResetInput) => Promise<RegisterResult>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  clearError: () => void;
}

// ---------------------------------------------------------------------
// Cache local du profil (pour demarrer sans connexion Internet)
// ---------------------------------------------------------------------

const PROFILE_CACHE_KEY = 'glm.profile';

async function readCachedProfile(): Promise<Profile | null> {
  try {
    const raw = await SecureStore.getItemAsync(PROFILE_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Profile) : null;
  } catch {
    return null;
  }
}

async function writeCachedProfile(profile: Profile): Promise<void> {
  try {
    await SecureStore.setItemAsync(PROFILE_CACHE_KEY, JSON.stringify(profile));
  } catch {
    // le cache est facultatif : on ignore l'erreur
  }
}

async function clearCachedProfile(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(PROFILE_CACHE_KEY);
  } catch {
    // rien a faire
  }
}

// ---------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------

/**
 * Les membres sans e-mail se connectent avec un identifiant (ex. "jean.mbarga").
 * En interne, Supabase Auth exige un e-mail : on en fabrique un.
 */
const INTERNAL_EMAIL_DOMAIN = 'glm.app';

/**
 * Retrouve l'e-mail de connexion :
 *  - si la saisie contient "@", c'est deja un e-mail ;
 *  - sinon c'est un identifiant : on demande au serveur l'e-mail du membre
 *    (fonction SQL login_email_for), avec repli sur identifiant@glm.app.
 */
async function resolveAuthEmail(identifier: string): Promise<string> {
  const value = identifier.trim().toLowerCase();
  if (value.includes('@')) return value;

  const result = await withTimeout(
    supabase.rpc('login_email_for', { p_identifier: value }),
    8000
  );
  const found = result && !result.error ? (result.data as string | null) : null;
  return found ?? `${value}@${INTERNAL_EMAIL_DOMAIN}`;
}

function frenchAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) {
    return 'Identifiant ou mot de passe incorrect.';
  }
  if (m.includes('email not confirmed')) {
    return "Ce compte n'est pas confirmé. Contacte un responsable.";
  }
  if (m.includes('database error') || m.includes('unexpected_failure')) {
    return 'Erreur du serveur lors de la connexion. Contacte un responsable.';
  }
  if (m.includes('network') || m.includes('fetch')) {
    return 'Pas de connexion Internet. La première connexion nécessite Internet.';
  }
  if (m.includes('too many') || m.includes('rate limit')) {
    return 'Trop de tentatives. Réessaie dans quelques minutes.';
  }
  return 'Connexion impossible. Réessaie.';
}

function frenchRegisterError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('already registered') || m.includes('already been registered')) {
    return 'Cet e-mail est déjà utilisé.';
  }
  if (m.includes('signups not allowed') || m.includes('signup is disabled')) {
    return 'Les inscriptions sont désactivées dans Supabase.';
  }
  if (m.includes('password')) {
    return 'Mot de passe refusé : 6 caractères minimum.';
  }
  if (m.includes('database error')) {
    return "Inscription refusée : code d'invitation ou identifiant invalide.";
  }
  if (m.includes('invalid') && m.includes('email')) {
    return 'Adresse e-mail invalide.';
  }
  if (m.includes('too many') || m.includes('rate limit')) {
    return 'Trop de tentatives. Réessaie dans quelques minutes.';
  }
  if (m.includes('network') || m.includes('fetch')) {
    return "Pas de connexion Internet. L'inscription nécessite Internet.";
  }
  return 'Inscription impossible. Réessaie.';
}

/**
 * Charge le profil depuis le serveur.
 * Si le reseau est indisponible, retombe sur le cache local du meme utilisateur.
 */
async function loadProfile(
  userId: string
): Promise<{ profile: Profile | null; fromServer: boolean }> {
  const result = await withTimeout(
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    8000
  );
  const data = result?.data ?? null;
  const error = result ? result.error : new Error('timeout');

  if (!error && data) {
    const profile = data as Profile;
    await writeCachedProfile(profile);
    return { profile, fromServer: true };
  }

  if (error) {
    const cached = await readCachedProfile();
    if (cached && cached.id === userId) {
      return { profile: cached, fromServer: false };
    }
  }
  return { profile: null, fromServer: false };
}

const EMPTY_AUTH = { session: null, user: null, profile: null } as const;

/** Abandonne une operation reseau trop longue (renvoie null au bout de `ms`). */
function withTimeout<T>(promise: PromiseLike<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    Promise.resolve(promise).then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      }
    );
  });
}

// ---------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------

let authListenerRegistered = false;

export const useSessionStore = create<SessionState>()((set, get) => ({
  session: null,
  user: null,
  profile: null,
  isInitializing: true,
  isSigningIn: false,
  error: null,

  initialize: async () => {
    // Evite d'enregistrer l'ecouteur plusieurs fois
    if (!authListenerRegistered) {
      authListenerRegistered = true;
      supabase.auth.onAuthStateChange((_event, session) => {
        if (!session) {
          // Deconnexion, ou jeton revoque / expire
          void clearCachedProfile();
          set({ ...EMPTY_AUTH });
        } else {
          set({ session, user: session.user });
        }
      });
    }

    try {
      const result = await withTimeout(supabase.auth.getSession(), 8000);
      const session = result?.data.session ?? null;

      if (!session) {
        set({ ...EMPTY_AUTH, isInitializing: false });
        return;
      }

      const { profile, fromServer } = await loadProfile(session.user.id);

      // Compte suspendu ou archive : on ferme la session
      if (fromServer && profile && profile.status !== 'active') {
        await supabase.auth.signOut();
        await clearCachedProfile();
        set({
          ...EMPTY_AUTH,
          isInitializing: false,
          error: "Ton compte n'est pas actif ou ton inscription attend la validation d'un leader.",
        });
        return;
      }

      set({
        session,
        user: session.user,
        profile,
        isInitializing: false,
      });
    } catch {
      set({ ...EMPTY_AUTH, isInitializing: false });
    }
  },

  signIn: async (identifier, password) => {
    set({ isSigningIn: true, error: null });

    const { data, error } = await supabase.auth.signInWithPassword({
      email: await resolveAuthEmail(identifier),
      password,
    });

    if (error) {
      // Visible dans le terminal Expo : aide a trouver la vraie cause
      console.warn('[signIn] echec :', error.status, error.message);
    }

    if (error || !data.session) {
      set({
        isSigningIn: false,
        error: frenchAuthError(error?.message ?? ''),
      });
      return false;
    }

    const { profile, fromServer } = await loadProfile(data.session.user.id);

    if (!profile) {
      console.warn('[signIn] mot de passe OK mais profil introuvable pour', data.session.user.id);
      await supabase.auth.signOut();
      set({
        ...EMPTY_AUTH,
        isSigningIn: false,
        error: 'Profil introuvable. Contacte un responsable.',
      });
      return false;
    }

    if (fromServer && profile.status !== 'active') {
      console.warn('[signIn] compte non actif :', profile.status);
      await supabase.auth.signOut();
      await clearCachedProfile();
      set({
        ...EMPTY_AUTH,
        isSigningIn: false,
        error: "Ton compte n'est pas actif ou ton inscription attend la validation d'un leader.",
      });
      return false;
    }

    console.log('[signIn] connexion reussie, role =', profile.role);
    set({
      session: data.session,
      user: data.session.user,
      profile,
      isSigningIn: false,
      error: null,
    });
    return true;
  },

  register: async ({ fullName, username, email, password, inviteCode }) => {
    set({ isSigningIn: true, error: null });

    const fail = (message: string): RegisterResult => {
      set({ isSigningIn: false, error: message });
      return { ok: false, message };
    };

    const uname = username.trim().toLowerCase();
    const code = inviteCode.trim();

    // 1. Controles rapides cote serveur : identifiant libre, code valide
    const pre = await withTimeout(
      supabase.rpc('register_precheck', { p_username: uname, p_code: code }),
      8000
    );
    const verdict = pre && !pre.error ? (pre.data as string | null) : null;
    if (!verdict) {
      console.warn('[register] register_precheck indisponible :', pre?.error?.message ?? 'timeout');
      return fail("Inscription impossible pour l'instant. Vérifie ta connexion Internet.");
    }
    if (verdict === 'username_taken') return fail('Cet identifiant est déjà utilisé.');
    if (verdict === 'too_many') return fail("Trop d'essais. Réessaie dans quelques minutes.");
    if (verdict === 'bad_code') return fail("Code d'invitation invalide, expiré ou épuisé.");

    // 2. Creation du compte par l'inscription officielle de Supabase
    const authEmail = email.trim() ? email.trim().toLowerCase() : `${uname}@${INTERNAL_EMAIL_DOMAIN}`;
    const { data, error } = await supabase.auth.signUp({
      email: authEmail,
      password,
      options: {
        data: { full_name: fullName.trim(), username: uname, invite_code: code },
      },
    });

    if (error) {
      console.warn('[register] echec :', error.status, error.message);
      return fail(frenchRegisterError(error.message));
    }

    // Confirmation d'e-mail activee dans Supabase : pas de session tout de suite
    if (!data.session) {
      set({ isSigningIn: false });
      return {
        ok: true,
        message: 'Compte créé. Confirme ton adresse e-mail ; un leader doit aussi valider ton inscription avant ta connexion.',
      };
    }

    const { profile } = await loadProfile(data.session.user.id);
    if (profile && profile.status !== 'active') {
      await supabase.auth.signOut();
      await clearCachedProfile();
      set({ ...EMPTY_AUTH, isSigningIn: false, error: null });
      return {
        ok: true,
        message: 'Compte créé. Un leader doit valider ton inscription avant ta première connexion.',
      };
    }
    if (!profile) {
      console.warn('[register] compte cree mais profil introuvable');
      return fail('Compte créé, mais profil introuvable. Contacte un responsable.');
    }

    console.log('[register] inscription reussie, role =', profile.role);
    set({
      session: data.session,
      user: data.session.user,
      profile,
      isSigningIn: false,
      error: null,
    });
    return { ok: true };
  },

  resetPassword: async ({ identifier, code, newPassword }) => {
    set({ isSigningIn: true, error: null });

    const fail = (message: string): RegisterResult => {
      set({ isSigningIn: false, error: message });
      return { ok: false, message };
    };

    const res = await withTimeout(
      supabase.rpc('reset_password_with_code', {
        p_identifier: identifier.trim(),
        p_code: code.trim(),
        p_new_password: newPassword,
      }),
      10000
    );
    const verdict = res && !res.error ? (res.data as string | null) : null;

    if (!verdict) {
      console.warn('[reset] reset_password_with_code indisponible :', res?.error?.message ?? 'timeout');
      return fail("Réinitialisation impossible pour l'instant. Vérifie ta connexion Internet.");
    }
    if (verdict === 'too_many') return fail("Trop d'essais. Réessaie dans quelques minutes.");
    if (verdict === 'weak_password') return fail('Mot de passe trop court : 6 caractères minimum.');
    if (verdict !== 'ok') return fail('Identifiant ou code invalide, ou code expiré.');

    // Mot de passe change : connexion automatique avec le nouveau
    console.log('[reset] mot de passe change');
    const signedIn = await get().signIn(identifier, newPassword);
    return signedIn
      ? { ok: true }
      : { ok: true, message: 'Mot de passe changé. Connecte-toi avec ton nouveau mot de passe.' };
  },

  signOut: async () => {
    // 1. On vide l'etat tout de suite : l'ecran de connexion s'affiche sans attendre le reseau.
    set({ ...EMPTY_AUTH, error: null });
    await clearCachedProfile();
    await clearOfflineCache();

    // 2. Fermeture de la session sur le telephone (scope "local" = ne depend pas d'Internet).
    //    Si le reseau est lent ou coupe, on abandonne apres 5 s au lieu de rester bloque.
    await withTimeout(supabase.auth.signOut({ scope: 'local' }), 5000);
  },

  refreshProfile: async () => {
    const userId = get().user?.id;
    if (!userId) return;
    const { profile } = await loadProfile(userId);
    if (profile) set({ profile });
  },

  clearError: () => set({ error: null }),
}));

// ---------------------------------------------------------------------
// Selecteurs pratiques : const isLeader = useSessionStore(selectIsLeader)
// ---------------------------------------------------------------------

export const selectIsAuthenticated = (s: SessionState) => !!s.session && !!s.profile;
export const selectIsLeader = (s: SessionState) => s.profile?.role === 'leader';
export const selectCanManageLibrary = (s: SessionState) =>
  s.profile?.role === 'leader' || s.profile?.can_manage_library === true;