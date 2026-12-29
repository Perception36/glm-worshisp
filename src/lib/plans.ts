import { supabase } from './supabase';
import { cached } from './offline';
import { toIsoDate } from './compilations';

export type ObjectiveKind = 'attendance' | 'punctuality' | 'lead_score' | 'evaluations_given' | 'manual';

export const OBJECTIVE_KINDS: { value: ObjectiveKind; label: string; unit: string; hint: string }[] = [
  { value: 'attendance', label: 'Présence', unit: '%', hint: 'Calculé : présents / (présents + absents non excusés)' },
  { value: 'punctuality', label: 'Ponctualité', unit: '%', hint: 'Calculé : présences à l\'heure parmi les présences' },
  { value: 'lead_score', label: 'Note de mes listes', unit: '/10', hint: 'Calculé : moyenne des notes reçues par ses listes' },
  { value: 'evaluations_given', label: 'Évaluations données', unit: '', hint: 'Calculé : nombre d\'évaluations envoyées' },
  { value: 'manual', label: 'Fait par le ministre', unit: '', hint: 'Le ministre déclare « J\'ai fait » ; un leader doit valider avant que ce soit compté' },
];

export function kindInfo(kind: string) {
  return OBJECTIVE_KINDS.find((k) => k.value === kind) ?? OBJECTIVE_KINDS[4];
}

export interface ObjectiveRow {
  id: string;
  month_start: string;
  title: string;
  kind: ObjectiveKind;
  weight: number;
  target: number;
  description: string | null;
  points_per_unit: number;
}

export interface MonthPlan {
  month_start: string;
  theme: string | null;
  verse: string | null;
  notes: string | null;
}

export interface ReportObjective {
  id: string;
  title: string;
  kind: ObjectiveKind;
  weight: number;
  target: number;
  value: number | null;
  pct: number | null;
  description: string | null;
  logged: number;
  points_per_unit: number;
}

export interface MonthReport {
  month: string;
  rate: number | null;
  points: number;
  theme: string | null;
  has_plan: boolean;
  member_name: string | null;
  objectives: ReportObjective[];
}

export interface RankingRow {
  member_id: string;
  full_name: string;
  points: number;
  on_time: number;
  late: number;
  excused: number;
  absent: number;
  rate: number | null;
}

export interface HistoryRow {
  month_start: string;
  points: number;
  rate: number | null;
  theme: string | null;
}

function fail(message: string): never {
  const m = message.toLowerCase();
  if (m.includes('could not find') || m.includes('does not exist') || m.includes('relationship')) {
    throw new Error("Les scripts SQL 016 à 020 doivent être exécutés dans Supabase.");
  }
  if (/network|fetch|timeout/.test(m)) throw new Error('Connexion impossible. Vérifie ton réseau.');
  throw new Error(message);
}

export function monthKey(year: number, month0: number): string {
  return toIsoDate(new Date(year, month0, 1));
}

export function previousMonthKey(year: number, month0: number): string {
  return toIsoDate(new Date(year, month0 - 1, 1));
}

export function formatValue(kind: ObjectiveKind, value: number | null): string {
  if (value === null) return '–';
  const v = String(Math.round(value * 10) / 10).replace('.', ',');
  const unit = kindInfo(kind).unit;
  return unit ? `${v}${unit === '%' ? ' %' : unit}` : v;
}

async function fetchPlanOnline(year: number, month0: number): Promise<{ plan: MonthPlan | null; objectives: ObjectiveRow[] }> {
  const key = monthKey(year, month0);
  const [p, o] = await Promise.all([
    supabase.from('monthly_plans').select('month_start, theme, verse, notes').eq('month_start', key).maybeSingle(),
    supabase
      .from('monthly_objectives')
      .select('id, month_start, title, kind, weight, target, description, points_per_unit')
      .eq('month_start', key)
      .order('sort_order')
      .order('created_at'),
  ]);
  if (p.error) fail(p.error.message);
  if (o.error) fail(o.error.message);
  return {
    plan: (p.data as MonthPlan | null) ?? null,
    objectives: ((o.data ?? []) as ObjectiveRow[]).map((r) => ({ ...r, target: Number(r.target) })),
  };
}

export async function savePlan(year: number, month0: number, theme: string, verse: string, notes: string): Promise<void> {
  const { error } = await supabase.rpc('leader_save_plan', {
    p_month: monthKey(year, month0),
    p_theme: theme,
    p_verse: verse,
    p_notes: notes,
  });
  if (error) fail(error.message);
}

export async function saveObjective(input: {
  id: string | null;
  year: number;
  month0: number;
  title: string;
  kind: ObjectiveKind;
  weight: number;
  target: number;
  description: string;
  points: number;
}): Promise<void> {
  const { error } = await supabase.rpc('leader_save_objective', {
    p_id: input.id,
    p_month: monthKey(input.year, input.month0),
    p_title: input.title,
    p_kind: input.kind,
    p_weight: input.weight,
    p_target: input.target,
    p_description: input.description,
    p_points: input.points,
  });
  if (error) fail(error.message);
}

export async function deleteObjective(id: string): Promise<void> {
  const { error } = await supabase.rpc('leader_delete_objective', { p_id: id });
  if (error) fail(error.message);
}

/** from = AAAA-MM-01 d'un autre mois a copier, ou null pour le modele par defaut. */
export async function applyTemplate(year: number, month0: number, from: string | null): Promise<number> {
  const { data, error } = await supabase.rpc('leader_apply_template', {
    p_month: monthKey(year, month0),
    p_from: from,
  });
  if (error) fail(error.message);
  return (data as number) ?? 0;
}

export async function fetchProgress(objectiveId: string): Promise<Record<string, number>> {
  const { data, error } = await supabase
    .from('objective_progress')
    .select('member_id, value')
    .eq('objective_id', objectiveId);
  if (error) fail(error.message);
  const out: Record<string, number> = {};
  ((data ?? []) as { member_id: string; value: number }[]).forEach((r) => (out[r.member_id] = Number(r.value)));
  return out;
}

export async function setProgress(
  objectiveId: string,
  marks: { member_id: string; value: number | null }[],
): Promise<void> {
  const { error } = await supabase.rpc('leader_set_progress', { p_objective_id: objectiveId, p_marks: marks });
  if (error) fail(error.message);
}

async function fetchReportOnline(year: number, month0: number, memberId: string | null): Promise<MonthReport> {
  const { data, error } = await supabase.rpc('get_month_report', {
    p_month: monthKey(year, month0),
    p_member: memberId,
  });
  if (error) fail(error.message);
  const r = data as MonthReport;
  return { ...r, objectives: r.objectives ?? [] };
}

async function fetchRankingOnline(year: number, month0: number): Promise<RankingRow[]> {
  const { data, error } = await supabase.rpc('month_ranking', { p_month: monthKey(year, month0) });
  if (error) fail(error.message);
  const rows = ((data ?? []) as RankingRow[]).map((r) => ({ ...r, rate: r.rate === null ? null : Number(r.rate) }));
  return rows.sort(
    (a, b) => (b.rate ?? -1) - (a.rate ?? -1) || b.points - a.points || a.full_name.localeCompare(b.full_name),
  );
}

async function fetchHistoryOnline(memberId: string | null, months = 12): Promise<HistoryRow[]> {
  const { data, error } = await supabase.rpc('get_member_history', { p_member: memberId, p_months: months });
  if (error) fail(error.message);
  return ((data ?? []) as HistoryRow[]).map((r) => ({ ...r, rate: r.rate === null ? null : Number(r.rate) }));
}

// ---------------------------------------------------------------------
// Declarations des ministres (script 017)
// ---------------------------------------------------------------------

export interface MyClaim {
  claim_id: string;
  status: 'pending' | 'approved' | 'rejected';
  song_title: string | null;
  note: string | null;
  review_comment: string | null;
  created_at: string;
  quantity: number;
  claim_date: string | null;
}

export interface PendingClaim {
  claim_id: string;
  member_name: string;
  objective_title: string;
  month_start: string;
  song_title: string | null;
  note: string | null;
  created_at: string;
  quantity: number;
  claim_date: string | null;
}

export async function submitClaim(objectiveId: string, songId: string | null, note: string): Promise<void> {
  const { error } = await supabase.rpc('submit_claim', {
    p_objective_id: objectiveId,
    p_song_id: songId,
    p_note: note,
  });
  if (error) fail(error.message);
}

export async function fetchMyClaims(objectiveId: string): Promise<MyClaim[]> {
  const { data, error } = await supabase.rpc('my_claims', { p_objective_id: objectiveId });
  if (error) fail(error.message);
  return ((data ?? []) as MyClaim[]).map((x) => ({ ...x, quantity: Number(x.quantity ?? 1) }));
}

export async function withdrawClaim(claimId: string): Promise<void> {
  const { error } = await supabase.rpc('withdraw_claim', { p_claim_id: claimId });
  if (error) fail(error.message);
}

export async function fetchPendingClaims(): Promise<PendingClaim[]> {
  const { data, error } = await supabase.rpc('pending_claims');
  if (error) fail(error.message);
  return ((data ?? []) as PendingClaim[]).map((x) => ({ ...x, quantity: Number(x.quantity ?? 1) }));
}

export async function reviewClaim(claimId: string, approve: boolean, comment: string): Promise<void> {
  const { error } = await supabase.rpc('review_claim', {
    p_claim_id: claimId,
    p_approve: approve,
    p_comment: comment,
  });
  if (error) fail(error.message);
}

export function fetchPlan(year: number, month0: number): ReturnType<typeof fetchPlanOnline> {
  return cached(`plan:${year}-${month0}`, () => fetchPlanOnline(year, month0));
}

export function fetchReport(year: number, month0: number, memberId: string | null): ReturnType<typeof fetchReportOnline> {
  return cached(`report:${year}-${month0}:${memberId ?? 'me'}`, () => fetchReportOnline(year, month0, memberId));
}

export function fetchRanking(year: number, month0: number): ReturnType<typeof fetchRankingOnline> {
  return cached(`ranking:${year}-${month0}`, () => fetchRankingOnline(year, month0));
}

export function fetchHistory(memberId: string | null, months = 12): ReturnType<typeof fetchHistoryOnline> {
  return cached(`history:${memberId ?? 'me'}:${months}`, () => fetchHistoryOnline(memberId, months));
}

// ---------------------------------------------------------------------
// « J'ai fait » : le ministre enregistre lui-meme (script 020)
// ---------------------------------------------------------------------

export interface ProgressLog {
  log_id: string;
  log_date: string;
  quantity: number;
  note: string | null;
  created_at: string;
}

export interface LogSummary {
  member_id: string;
  total: number;
  entries: number;
}

export async function logProgress(
  objectiveId: string,
  quantity: number,
  note: string,
  dateIso: string,
): Promise<void> {
  const { error } = await supabase.rpc('log_progress', {
    p_objective_id: objectiveId,
    p_quantity: quantity,
    p_note: note,
    p_date: dateIso,
  });
  if (error) fail(error.message);
}

export async function fetchLogs(objectiveId: string, memberId: string | null): Promise<ProgressLog[]> {
  const { data, error } = await supabase.rpc('objective_logs_of', {
    p_objective_id: objectiveId,
    p_member: memberId,
  });
  if (error) fail(error.message);
  return ((data ?? []) as ProgressLog[]).map((l) => ({ ...l, quantity: Number(l.quantity) }));
}

export async function deleteLog(logId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_log', { p_log_id: logId });
  if (error) fail(error.message);
}

export async function fetchLogsSummary(objectiveId: string): Promise<Record<string, LogSummary>> {
  const { data, error } = await supabase.rpc('objective_logs_summary', { p_objective_id: objectiveId });
  if (error) fail(error.message);
  const out: Record<string, LogSummary> = {};
  ((data ?? []) as LogSummary[]).forEach((r) => (out[r.member_id] = { ...r, total: Number(r.total) }));
  return out;
}