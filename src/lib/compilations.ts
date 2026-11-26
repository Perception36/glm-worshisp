import { supabase } from './supabase';
import { cached } from './offline';
import { SONG_ROW_SELECT, parseSongRow, type SongListItem } from './songs';

// ---------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------

export type ProgramType = 'wednesday' | 'friday' | 'sunday' | 'special' | 'rehearsal' | 'worship';

export const PROGRAM_TYPES: { value: ProgramType; label: string }[] = [
  { value: 'wednesday', label: 'Mercredi' },
  { value: 'friday', label: 'Vendredi' },
  { value: 'sunday', label: 'Dimanche' },
  { value: 'special', label: 'Spécial' },
  { value: 'rehearsal', label: 'Répétition' },
];

export function programLabel(type: string | null | undefined): string {
  if (type === 'worship') return 'Culte';
  return PROGRAM_TYPES.find((p) => p.value === type)?.label ?? 'Culte';
}

export interface CompilationSummary {
  id: string;
  title: string;
  description: string | null;
  program_date: string | null; // AAAA-MM-JJ
  program_type: ProgramType;
  is_shared: boolean;
  created_by: string;
  author_name: string | null;
  item_count: number;
}

export interface CompilationItem {
  id: string;
  position: number;
  song: SongListItem;
}

export interface CompilationDetail extends CompilationSummary {
  items: CompilationItem[];
}

export interface CompilationInput {
  id: string | null; // null = nouvelle liste
  title: string;
  description: string;
  programDate: string | null; // AAAA-MM-JJ
  programType: ProgramType;
  isShared: boolean;
  songIds: string[]; // dans l'ordre
}

// ---------------------------------------------------------------------
// Dates en francais (saisie JJ/MM/AAAA, stockage AAAA-MM-JJ)
// ---------------------------------------------------------------------

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** « 22/11/2026 » ou « 22-11-2026 » vers « 2026-11-22 ». Renvoie null si la date n'existe pas. */
export function parseFrDate(text: string): string | null {
  const m = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/.exec(text.trim());
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
  return toIsoDate(d);
}

/** « 2026-11-22 » vers « 22/11/2026 » (pour le champ de saisie). */
export function isoToFrInput(iso: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** « 2026-11-22 » vers « dimanche 22 novembre 2026 ». */
export function formatLongDate(iso: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/** Prochain jour de la semaine (0 = dimanche, 3 = mercredi, 5 = vendredi), aujourd'hui compris. */
export function nextWeekday(dayOfWeek: number, from: Date = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  d.setDate(d.getDate() + ((dayOfWeek - d.getDay() + 7) % 7));
  return toIsoDate(d);
}

/** Jour de la semaine propose pour chaque type de programme (null = pas de jour fixe). */
export function weekdayOf(type: ProgramType): number | null {
  if (type === 'wednesday') return 3;
  if (type === 'friday') return 5;
  if (type === 'sunday') return 0;
  return null;
}

// ---------------------------------------------------------------------
// Lecture
// ---------------------------------------------------------------------

interface RawSummary {
  id: string;
  title: string;
  description: string | null;
  program_date: string | null;
  program_type: ProgramType;
  is_shared: boolean;
  created_by: string;
  author: { full_name: string } | { full_name: string }[] | null;
  compilation_items: { count: number }[] | null;
}

const SUMMARY_SELECT = `
  id, title, description, program_date, program_type, is_shared, created_by,
  author:profiles!created_by ( full_name ),
  compilation_items ( count )
`;

function toSummary(raw: RawSummary): CompilationSummary {
  const author = Array.isArray(raw.author) ? raw.author[0] : raw.author;
  return {
    id: raw.id,
    title: raw.title,
    description: raw.description,
    program_date: raw.program_date,
    program_type: raw.program_type,
    is_shared: raw.is_shared,
    created_by: raw.created_by,
    author_name: author?.full_name ?? null,
    item_count: raw.compilation_items?.[0]?.count ?? 0,
  };
}

function fail(message: string): Error {
  if (/network|fetch|timeout/i.test(message)) {
    return new Error('Connexion impossible. Vérifie ton réseau puis réessaie.');
  }
  if (/schema cache|could not find the function/i.test(message)) {
    return new Error(
      "La fonction n'existe pas encore dans Supabase. Exécute le script 010_compilations.sql dans le SQL Editor.",
    );
  }
  return new Error(message);
}

/** Les listes de l'utilisateur et celles que les autres ont partagees. */
async function fetchCompilationsOnline(
  userId: string,
): Promise<{ mine: CompilationSummary[]; shared: CompilationSummary[] }> {
  const [mineRes, sharedRes] = await Promise.all([
    supabase
      .from('compilations')
      .select(SUMMARY_SELECT)
      .eq('created_by', userId)
      .is('deleted_at', null)
      .order('program_date', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('compilations')
      .select(SUMMARY_SELECT)
      .eq('is_shared', true)
      .neq('created_by', userId)
      .is('deleted_at', null)
      .order('program_date', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false }),
  ]);

  const failure = mineRes.error ?? sharedRes.error;
  if (failure) throw fail(failure.message);

  return {
    mine: ((mineRes.data ?? []) as unknown as RawSummary[]).map(toSummary),
    shared: ((sharedRes.data ?? []) as unknown as RawSummary[]).map(toSummary),
  };
}

/** Une liste avec ses chants dans l'ordre. Renvoie null si elle n'existe pas ou n'est pas visible. */
async function fetchCompilationOnline(id: string): Promise<CompilationDetail | null> {
  const { data, error } = await supabase
    .from('compilations')
    .select(
      `${SUMMARY_SELECT.replace('compilation_items ( count )', '')}
       compilation_items ( id, position, song:songs ( ${SONG_ROW_SELECT} ) )`,
    )
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) throw fail(error.message);
  if (!data) return null;

  const raw = data as unknown as Omit<RawSummary, 'compilation_items'> & {
    compilation_items:
      | { id: string; position: number; song: unknown | unknown[] | null }[]
      | null;
  };

  const items: CompilationItem[] = [];
  for (const item of [...(raw.compilation_items ?? [])].sort((a, b) => a.position - b.position)) {
    const songRaw = Array.isArray(item.song) ? item.song[0] : item.song;
    // un chant devenu invisible (supprime, non valide) est simplement ignore
    if (!songRaw) continue;
    items.push({ id: item.id, position: item.position, song: parseSongRow(songRaw) });
  }

  return {
    ...toSummary({ ...raw, compilation_items: [{ count: items.length }] }),
    items,
  };
}

// ---------------------------------------------------------------------
// Ecriture
// ---------------------------------------------------------------------

/** Cree ou modifie une liste (avec ses chants, dans l'ordre). Renvoie son identifiant. */
export async function saveCompilation(input: CompilationInput): Promise<string> {
  const { data, error } = await supabase.rpc('save_compilation', {
    p_id: input.id,
    p_title: input.title,
    p_description: input.description,
    p_program_date: input.programDate,
    p_program_type: input.programType,
    p_is_shared: input.isShared,
    p_song_ids: input.songIds,
  });
  if (error) throw fail(error.message);
  return data as string;
}

/** Partager ou ne plus partager une liste. */
export async function setCompilationShared(id: string, shared: boolean): Promise<void> {
  const { error } = await supabase.from('compilations').update({ is_shared: shared }).eq('id', id);
  if (error) throw fail(error.message);
}

/** Supprime une liste (elle est masquee, pas effacee de la base). */
export async function deleteCompilation(id: string): Promise<void> {
  const { error } = await supabase
    .from('compilations')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw fail(error.message);
}

export function fetchCompilations(userId: string): ReturnType<typeof fetchCompilationsOnline> {
  return cached(`compilations:${userId}`, () => fetchCompilationsOnline(userId));
}

export function fetchCompilation(id: string): ReturnType<typeof fetchCompilationOnline> {
  return cached(`compilation:${id}`, () => fetchCompilationOnline(id));
}