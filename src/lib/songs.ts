import { supabase } from './supabase';

// ---------------------------------------------------------------------
// Types (correspondent aux tables songs, categories, rhythms, song_sections)
// ---------------------------------------------------------------------

export type SectionType = 'intro' | 'verse' | 'chorus' | 'bridge' | 'outro' | 'other';

export interface Category {
  id: string;
  name: string;
}

export interface Rhythm {
  id: string;
  name: string;
  color: string | null;
}

export interface SongListItem {
  id: string;
  title: string;
  artist: string | null;
  key_signature: string | null;
  tempo: number | null;
  category: Category | null;
  /** Le rythme principal vient en premier. */
  rhythms: Rhythm[];
}

export interface SongSection {
  id: string;
  section_type: SectionType;
  content: string;
  position: number;
}

export type SongStatus = 'pending' | 'approved' | 'rejected' | 'archived';

export interface SongDetail extends SongListItem {
  composer: string | null;
  language: string | null;
  sections: SongSection[];
  status: SongStatus;
  review_comment: string | null;
  proposer_name: string | null;
}

/** Un chant dans les listes de propositions (en attente, refuse, valide). */
export interface ProposalItem extends SongListItem {
  status: SongStatus;
  review_comment: string | null;
  proposer_name: string | null;
  created_at: string;
}

export interface SimilarSong {
  id: string;
  title: string;
  status: SongStatus;
  similarity: number;
}

export interface SongInput {
  title: string;
  artist: string;
  composer: string;
  categoryId: string | null;
  language: string;
  keySignature: string;
  tempo: number | null;
  /** Le premier est le rythme principal. */
  rhythmIds: string[];
  sections: { type: SectionType; content: string }[];
}

export interface Library {
  songs: SongListItem[];
  categories: Category[];
  rhythms: Rhythm[];
}

// ---------------------------------------------------------------------
// Utilitaires
// ---------------------------------------------------------------------

/** PostgREST renvoie un objet ou un tableau selon la relation : on uniformise. */
function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

interface RawSongRhythm {
  is_primary: boolean;
  rhythm: Rhythm | Rhythm[] | null;
}

function rhythmsOf(links: RawSongRhythm[] | null | undefined): Rhythm[] {
  return [...(links ?? [])]
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary))
    .map((l) => one(l.rhythm))
    .filter((r): r is Rhythm => r !== null);
}

function friendlyError(message: string): Error {
  if (/color/i.test(message)) {
    return new Error(
      "La colonne « color » des rythmes manque. Exécute le script 006_seed_songs.sql dans Supabase.",
    );
  }
  if (/network|fetch|timeout/i.test(message)) {
    return new Error('Connexion impossible. Vérifie ton réseau puis réessaie.');
  }
  return new Error(message);
}

/** Minuscules et sans accents : « Éternel » correspond à « eternel ». */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

// ---------------------------------------------------------------------
// Lecture
// ---------------------------------------------------------------------

const LIST_SELECT = `
  id, title, artist, key_signature, tempo,
  category:categories ( id, name ),
  song_rhythms ( is_primary, rhythm:rhythms ( id, name, color ) )
`;

interface RawSong {
  id: string;
  title: string;
  artist: string | null;
  key_signature: string | null;
  tempo: number | null;
  category: Category | Category[] | null;
  song_rhythms: RawSongRhythm[] | null;
}

function toListItem(raw: RawSong): SongListItem {
  return {
    id: raw.id,
    title: raw.title,
    artist: raw.artist,
    key_signature: raw.key_signature,
    tempo: raw.tempo,
    category: one(raw.category),
    rhythms: rhythmsOf(raw.song_rhythms),
  };
}

/** Chants valides + listes de categories et de rythmes pour les filtres. */
export async function fetchLibrary(): Promise<Library> {
  const [songsRes, catRes, rhyRes] = await Promise.all([
    supabase
      .from('songs')
      .select(LIST_SELECT)
      .eq('status', 'approved')
      .is('deleted_at', null)
      .order('title'),
    supabase.from('categories').select('id, name').eq('is_active', true).order('name'),
    supabase.from('rhythms').select('id, name, color').eq('is_active', true).order('name'),
  ]);

  const failure = songsRes.error ?? catRes.error ?? rhyRes.error;
  if (failure) throw friendlyError(failure.message);

  return {
    songs: ((songsRes.data ?? []) as unknown as RawSong[]).map(toListItem),
    categories: (catRes.data ?? []) as Category[],
    rhythms: (rhyRes.data ?? []) as Rhythm[],
  };
}

/** Un chant avec ses paroles par sections. Renvoie null s'il n'existe pas (ou n'est pas visible). */
export async function fetchSong(id: string): Promise<SongDetail | null> {
  const { data, error } = await supabase
    .from('songs')
    .select(
      `${LIST_SELECT}, composer, language, status, review_comment,
       proposer:profiles!songs_proposed_by_fkey ( full_name ),
       song_sections ( id, section_type, content, position )`,
    )
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) throw friendlyError(error.message);
  if (!data) return null;

  const raw = data as unknown as RawSong & {
    composer: string | null;
    language: string | null;
    status: SongStatus;
    review_comment: string | null;
    proposer: { full_name: string } | { full_name: string }[] | null;
    song_sections: SongSection[] | null;
  };

  return {
    ...toListItem(raw),
    composer: raw.composer,
    language: raw.language,
    status: raw.status,
    review_comment: raw.review_comment,
    proposer_name: one(raw.proposer)?.full_name ?? null,
    sections: [...(raw.song_sections ?? [])].sort((a, b) => a.position - b.position),
  };
}

// ---------------------------------------------------------------------
// Propositions, doublons, validation
// ---------------------------------------------------------------------

/** Chants au titre proche d'un chant existant (valide ou en attente). */
export async function findSimilarSongs(title: string): Promise<SimilarSong[]> {
  const { data, error } = await supabase.rpc('find_similar_songs', { p_title: title });
  if (error) throw friendlyError(error.message);
  return (data ?? []) as SimilarSong[];
}

/**
 * Enregistre un chant. Un ministre l'envoie en attente de validation,
 * un leader le publie directement. Renvoie l'identifiant du chant.
 */
export async function submitSong(input: SongInput): Promise<string> {
  const { data, error } = await supabase.rpc('submit_song', {
    p_title: input.title,
    p_artist: input.artist,
    p_composer: input.composer,
    p_category_id: input.categoryId,
    p_language: input.language,
    p_key: input.keySignature,
    p_tempo: input.tempo,
    p_rhythm_ids: input.rhythmIds,
    p_sections: input.sections,
  });
  if (error) throw friendlyError(error.message);
  return data as string;
}

/** Un gestionnaire valide ou refuse un chant en attente. Le refus demande un motif. */
export async function reviewSong(
  songId: string,
  decision: 'approve' | 'reject',
  comment?: string,
): Promise<void> {
  const { error } = await supabase.rpc('review_song', {
    p_song_id: songId,
    p_decision: decision,
    p_comment: comment ?? null,
  });
  if (error) throw friendlyError(error.message);
}

const PROPOSAL_SELECT = `
  ${LIST_SELECT}, status, review_comment, created_at,
  proposer:profiles!songs_proposed_by_fkey ( full_name )
`;

type RawProposal = RawSong & {
  status: SongStatus;
  review_comment: string | null;
  created_at: string;
  proposer: { full_name: string } | { full_name: string }[] | null;
};

function toProposal(raw: RawProposal): ProposalItem {
  return {
    ...toListItem(raw),
    status: raw.status,
    review_comment: raw.review_comment,
    created_at: raw.created_at,
    proposer_name: one(raw.proposer)?.full_name ?? null,
  };
}

/** Chants en attente de validation (visibles par les gestionnaires). */
export async function fetchPendingSongs(): Promise<ProposalItem[]> {
  const { data, error } = await supabase
    .from('songs')
    .select(PROPOSAL_SELECT)
    .eq('status', 'pending')
    .is('deleted_at', null)
    .order('created_at', { ascending: true });
  if (error) throw friendlyError(error.message);
  return ((data ?? []) as unknown as RawProposal[]).map(toProposal);
}

/** Les chants proposes par l'utilisateur, quel que soit leur statut. */
export async function fetchMyProposals(userId: string): Promise<ProposalItem[]> {
  const { data, error } = await supabase
    .from('songs')
    .select(PROPOSAL_SELECT)
    .eq('proposed_by', userId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });
  if (error) throw friendlyError(error.message);
  return ((data ?? []) as unknown as RawProposal[]).map(toProposal);
}

/** Nombre de chants en attente (pastille pour les gestionnaires). */
export async function fetchPendingCount(): Promise<number> {
  const { count, error } = await supabase
    .from('songs')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending')
    .is('deleted_at', null);
  if (error) throw friendlyError(error.message);
  return count ?? 0;
}

/** Categories et rythmes actifs, pour les formulaires. */
export async function fetchChoices(): Promise<{ categories: Category[]; rhythms: Rhythm[] }> {
  const [catRes, rhyRes] = await Promise.all([
    supabase.from('categories').select('id, name').eq('is_active', true).order('name'),
    supabase.from('rhythms').select('id, name, color').eq('is_active', true).order('name'),
  ]);
  const failure = catRes.error ?? rhyRes.error;
  if (failure) throw friendlyError(failure.message);
  return {
    categories: (catRes.data ?? []) as Category[],
    rhythms: (rhyRes.data ?? []) as Rhythm[],
  };
}
