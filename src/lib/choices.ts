import { supabase } from './supabase';

export interface ChoiceCategory {
  id: string;
  name: string;
  is_active: boolean;
}

export interface ChoiceRhythm {
  id: string;
  name: string;
  color: string | null;
  is_active: boolean;
}

function fail(message: string): never {
  const m = message.toLowerCase();
  if (m.includes('could not find the function')) {
    throw new Error("Le script SQL 011 n'a pas été exécuté dans Supabase.");
  }
  if (/network|fetch|timeout/.test(m)) throw new Error('Connexion impossible. Vérifie ton réseau.');
  throw new Error(message);
}

/** Toutes les categories et tous les rythmes, actifs ou non (leaders). */
export async function fetchAllChoices(): Promise<{ categories: ChoiceCategory[]; rhythms: ChoiceRhythm[] }> {
  const { data, error } = await supabase.rpc('leader_list_choices');
  if (error) fail(error.message);
  const d = (data ?? {}) as { categories?: ChoiceCategory[]; rhythms?: ChoiceRhythm[] };
  return { categories: d.categories ?? [], rhythms: d.rhythms ?? [] };
}

export async function saveCategory(input: { id: string | null; name: string; isActive: boolean }): Promise<void> {
  const { error } = await supabase.rpc('leader_save_category', {
    p_id: input.id,
    p_name: input.name,
    p_active: input.isActive,
  });
  if (error) fail(error.message);
}

export async function saveRhythm(input: {
  id: string | null;
  name: string;
  color: string | null;
  isActive: boolean;
}): Promise<void> {
  const { error } = await supabase.rpc('leader_save_rhythm', {
    p_id: input.id,
    p_name: input.name,
    p_color: input.color,
    p_active: input.isActive,
  });
  if (error) fail(error.message);
}