import { supabase } from './supabase';

export interface RatingSuggestion {
  text: string;
  score: number | null;
  author: string | null;
}

export interface RatingSummary {
  status: 'none' | 'open' | 'closed';
  is_open: boolean;
  is_owner: boolean;
  can_evaluate: boolean;
  can_see_results: boolean;
  average: number | null;
  count: number | null;
  my_score: number | null;
  my_suggestion: string | null;
  suggestions: RatingSuggestion[];
}

export interface PendingRating {
  compilation_id: string;
  title: string;
  program_date: string | null;
  author_name: string | null;
}

export interface LatestRated {
  compilation_id: string;
  title: string;
  program_date: string | null;
  avg_score: number | null;
  eval_count: number;
  suggestion_count: number;
}

function fail(message: string): never {
  const m = message.toLowerCase();
  if (m.includes('could not find the function') || m.includes('eval_status')) {
    throw new Error("Le script SQL 015 n'a pas été exécuté dans Supabase.");
  }
  if (/network|fetch|timeout/.test(m)) throw new Error('Connexion impossible. Vérifie ton réseau.');
  throw new Error(message);
}

export async function fetchRatingSummary(compilationId: string): Promise<RatingSummary> {
  const { data, error } = await supabase.rpc('get_rating_summary', { p_compilation_id: compilationId });
  if (error) fail(error.message);
  return data as RatingSummary;
}

export async function submitRating(compilationId: string, score: number, suggestion: string): Promise<void> {
  const { error } = await supabase.rpc('submit_rating', {
    p_compilation_id: compilationId,
    p_score: score,
    p_suggestion: suggestion,
  });
  if (error) fail(error.message);
}

export async function setEvaluationOpen(compilationId: string, open: boolean): Promise<void> {
  const { error } = await supabase.rpc('leader_set_evaluation', {
    p_compilation_id: compilationId,
    p_open: open,
  });
  if (error) fail(error.message);
}

export async function fetchPendingRatings(): Promise<PendingRating[]> {
  const { data, error } = await supabase.rpc('pending_ratings');
  if (error) fail(error.message);
  return (data ?? []) as PendingRating[];
}

export async function fetchMyLatestRated(): Promise<LatestRated | null> {
  const { data, error } = await supabase.rpc('my_latest_rated');
  if (error) fail(error.message);
  return ((data ?? []) as LatestRated[])[0] ?? null;
}