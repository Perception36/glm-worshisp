import { supabase } from './supabase';
import { cached } from './offline';
import { SONG_ROW_SELECT, fetchPendingCount, parseSongRow, type SongListItem } from './songs';
import { fetchCompilations, toIsoDate, type CompilationSummary } from './compilations';
import { fetchPendingClaims, fetchReport, type MonthReport, type PendingClaim } from './plans';
import { fetchMyGroup, fetchPendingAchievements, type MyGroup, type PendingAchievement } from './groups';
import {
  fetchMyLatestRated,
  fetchPendingRatings,
  type LatestRated,
  type PendingRating,
} from './ratings';

export interface HomeData {
  /** Chants valides dans la bibliotheque. */
  songCount: number;
  /** Chants en attente de validation (0 si l'utilisateur n'est pas responsable). */
  pendingToReview: number;
  /** Mes chants proposes qui attendent une validation. */
  myPending: number;
  /** Mes chants refuses, a corriger. */
  myRejected: number;
  /** Prochaine liste prevue (la mienne ou une liste partagee). */
  nextProgram: CompilationSummary | null;
  /** Les derniers chants valides. */
  recent: SongListItem[];
  /** Executions de listes que je peux encore evaluer. */
  toEvaluate: PendingRating[];
  /** Ma derniere liste executee en tant que lead, avec sa note. */
  latestExecution: LatestRated | null;
  /** Declarations d'objectifs a valider (leaders). */
  pendingClaims: number;
  /** Mon groupe du mois avec la progression de ses objectifs. */
  myGroup: MyGroup | null;
  /** Mon bilan du mois en cours : taux, points, objectifs. */
  myMonth: MonthReport | null;
}

/** Lance une requete ; en cas d'echec, renvoie la valeur de repli et le signale. */
async function safe<T>(
  promise: PromiseLike<T>,
  fallback: T,
  failures: string[],
): Promise<T> {
  try {
    return await promise;
  } catch (e) {
    failures.push(e instanceof Error ? e.message : String(e));
    return fallback;
  }
}

/**
 * Tout ce qu'il faut pour l'accueil. Si une partie echoue, le reste s'affiche quand meme ;
 * l'erreur n'est levee que si TOUT a echoue (par exemple pas de reseau).
 */
async function fetchHomeOnline(userId: string, canManage: boolean): Promise<HomeData> {
  const failures: string[] = [];

  const countQuery = async (): Promise<number> => {
    const { count, error } = await supabase
      .from('songs')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'approved')
      .is('deleted_at', null);
    if (error) throw new Error(error.message);
    return count ?? 0;
  };

  const mineQuery = async (): Promise<{ pending: number; rejected: number }> => {
    const { data, error } = await supabase
      .from('songs')
      .select('status')
      .eq('proposed_by', userId)
      .in('status', ['pending', 'rejected'])
      .is('deleted_at', null);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as { status: string }[];
    return {
      pending: rows.filter((r) => r.status === 'pending').length,
      rejected: rows.filter((r) => r.status === 'rejected').length,
    };
  };

  const recentQuery = async (): Promise<SongListItem[]> => {
    const { data, error } = await supabase
      .from('songs')
      .select(SONG_ROW_SELECT)
      .eq('status', 'approved')
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(5);
    if (error) throw new Error(error.message);
    return ((data ?? []) as unknown[]).map(parseSongRow);
  };

  const programQuery = async (): Promise<CompilationSummary | null> => {
    const { mine, shared } = await fetchCompilations(userId);
    const today = toIsoDate(new Date());
    const upcoming = [...mine, ...shared]
      .filter((c) => c.program_date !== null && c.program_date >= today)
      .sort((a, b) => (a.program_date as string).localeCompare(b.program_date as string));
    return upcoming[0] ?? null;
  };

  const [songCount, pendingToReview, mine, nextProgram, recent, toEvaluate, latestExecution, claims, achievements, myGroup, myMonth] = await Promise.all([
    safe(countQuery(), 0, failures),
    canManage ? safe(fetchPendingCount(), 0, failures) : Promise.resolve(0),
    safe(mineQuery(), { pending: 0, rejected: 0 }, failures),
    safe(programQuery(), null as CompilationSummary | null, failures),
    safe(recentQuery(), [] as SongListItem[], failures),
    safe(fetchPendingRatings(), [] as PendingRating[], failures),
    safe(fetchMyLatestRated(), null as LatestRated | null, failures),
    safe(fetchPendingClaims(), [] as PendingClaim[], failures),
    safe(fetchPendingAchievements(), [] as PendingAchievement[], failures),
    safe(fetchMyGroup(new Date().getFullYear(), new Date().getMonth()), null as MyGroup | null, failures),
    safe(fetchReport(new Date().getFullYear(), new Date().getMonth(), null), null as MonthReport | null, failures),
  ]);

  const total = canManage ? 11 : 10;
  if (failures.length >= total) {
    const message = failures[0];
    throw new Error(
      /network|fetch|timeout/i.test(message)
        ? 'Connexion impossible. Vérifie ton réseau puis réessaie.'
        : message,
    );
  }

  return {
    songCount,
    pendingToReview,
    myPending: mine.pending,
    myRejected: mine.rejected,
    nextProgram,
    recent,
    toEvaluate,
    latestExecution,
    pendingClaims: claims.length + achievements.length,
    myGroup,
    myMonth,
  };
}

export function fetchHome(userId: string, canManage: boolean): ReturnType<typeof fetchHomeOnline> {
  return cached(`home:${userId}`, () => fetchHomeOnline(userId, canManage));
}