import { supabase } from './supabase';
import { cached } from './offline';
import { toIsoDate } from './compilations';

export type ActivityKind =
  | 'wednesday' | 'friday' | 'sunday' | 'special' | 'rehearsal' | 'fast' | 'sport' | 'other';
export type ActivityStatus = 'planned' | 'done' | 'cancelled';
export type AttendanceStatus = 'on_time' | 'late' | 'excused' | 'absent';

export const ACTIVITY_KINDS: { value: ActivityKind; label: string }[] = [
  { value: 'wednesday', label: 'Mercredi' },
  { value: 'friday', label: 'Vendredi' },
  { value: 'sunday', label: 'Dimanche' },
  { value: 'rehearsal', label: 'Répétition' },
  { value: 'special', label: 'Culte spécial' },
  { value: 'fast', label: 'Jeûne / prière' },
  { value: 'sport', label: 'Sport' },
  { value: 'other', label: 'Autre' },
];

export const ATTENDANCE_STATUSES: { value: AttendanceStatus; label: string; short: string }[] = [
  { value: 'on_time', label: 'À l\'heure', short: 'Heure' },
  { value: 'late', label: 'En retard', short: 'Retard' },
  { value: 'excused', label: 'Excusé', short: 'Excusé' },
  { value: 'absent', label: 'Absent', short: 'Absent' },
];

export const STATUS_LABELS: Record<ActivityStatus, string> = {
  planned: 'Prévue',
  done: 'Terminée',
  cancelled: 'Annulée',
};

export function kindLabel(kind: string | null | undefined): string {
  return ACTIVITY_KINDS.find((k) => k.value === kind)?.label ?? 'Activité';
}

export function attendanceLabel(status: string | null | undefined): string {
  return ATTENDANCE_STATUSES.find((s) => s.value === status)?.label ?? 'Non renseigné';
}

export interface Activity {
  id: string;
  title: string;
  kind: ActivityKind;
  activity_date: string;
  start_time: string | null;
  location: string | null;
  notes: string | null;
  status: ActivityStatus;
  lead_id: string | null;
  lead_name: string | null;
  compilation_id: string | null;
}

export interface AttendanceRow {
  member_id: string;
  status: AttendanceStatus;
  points: number;
}

export interface MonthlyScore {
  member_id: string;
  full_name: string;
  points: number;
  on_time: number;
  late: number;
  excused: number;
  absent: number;
}

export interface PointsRule {
  status: AttendanceStatus;
  points: number;
}

const ACTIVITY_SELECT =
  'id, title, kind, activity_date, start_time, location, notes, status, lead_id, compilation_id, lead:profiles!ministry_activities_lead_id_fkey ( full_name )';

interface RawActivity extends Omit<Activity, 'lead_name'> {
  lead: { full_name: string } | { full_name: string }[] | null;
}

function parseActivity(raw: RawActivity): Activity {
  const lead = Array.isArray(raw.lead) ? raw.lead[0] : raw.lead;
  const { lead: _lead, ...rest } = raw;
  return { ...rest, lead_name: lead?.full_name ?? null };
}

function fail(message: string): never {
  const m = message.toLowerCase();
  if (m.includes('could not find') || m.includes('does not exist') || m.includes('relationship')) {
    throw new Error("Le script SQL 012 n'a pas été exécuté dans Supabase.");
  }
  if (/network|fetch|timeout/.test(m)) throw new Error('Connexion impossible. Vérifie ton réseau.');
  throw new Error(message);
}

/** Premier jour du mois (AAAA-MM-01) et jour suivant la fin du mois. */
export function monthBounds(year: number, month0: number): { from: string; to: string; key: string } {
  const from = toIsoDate(new Date(year, month0, 1));
  const to = toIsoDate(new Date(year, month0 + 1, 1));
  return { from, to, key: from };
}

export function monthLabel(year: number, month0: number): string {
  const s = new Date(year, month0, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

async function fetchActivitiesOnline(year: number, month0: number): Promise<Activity[]> {
  const { from, to } = monthBounds(year, month0);
  const { data, error } = await supabase
    .from('ministry_activities')
    .select(ACTIVITY_SELECT)
    .gte('activity_date', from)
    .lt('activity_date', to)
    .order('activity_date')
    .order('created_at');
  if (error) fail(error.message);
  return ((data ?? []) as unknown as RawActivity[]).map(parseActivity);
}

async function fetchActivityOnline(id: string): Promise<Activity> {
  const { data, error } = await supabase
    .from('ministry_activities')
    .select(ACTIVITY_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) fail(error.message);
  if (!data) throw new Error('Activité introuvable.');
  return parseActivity(data as unknown as RawActivity);
}

export interface ActivityInput {
  id: string | null;
  title: string;
  kind: ActivityKind;
  date: string; // AAAA-MM-JJ
  time: string;
  location: string;
  notes: string;
  leadId: string | null;
  status: ActivityStatus;
}

export async function saveActivity(input: ActivityInput): Promise<string> {
  const { data, error } = await supabase.rpc('leader_save_activity', {
    p_id: input.id,
    p_title: input.title,
    p_kind: input.kind,
    p_date: input.date,
    p_time: input.time,
    p_location: input.location,
    p_notes: input.notes,
    p_lead_id: input.leadId,
    p_status: input.status,
  });
  if (error) fail(error.message);
  return data as string;
}

export async function createWeek(dayIso: string): Promise<number> {
  const { data, error } = await supabase.rpc('leader_create_week', { p_day: dayIso });
  if (error) fail(error.message);
  return (data as number) ?? 0;
}

export async function deleteActivity(id: string): Promise<void> {
  const { error } = await supabase.rpc('leader_delete_activity', { p_id: id });
  if (error) fail(error.message);
}

async function fetchAttendanceOnline(activityId: string): Promise<AttendanceRow[]> {
  const { data, error } = await supabase
    .from('ministry_attendance')
    .select('member_id, status, points')
    .eq('activity_id', activityId);
  if (error) fail(error.message);
  return (data ?? []) as AttendanceRow[];
}

export async function markAttendance(
  activityId: string,
  marks: { member_id: string; status: AttendanceStatus | null }[],
): Promise<void> {
  const { error } = await supabase.rpc('leader_mark_attendance', {
    p_activity_id: activityId,
    p_marks: marks,
  });
  if (error) fail(error.message);
}

async function fetchMonthlyScoresOnline(year: number, month0: number): Promise<MonthlyScore[]> {
  const { key } = monthBounds(year, month0);
  const { data, error } = await supabase.rpc('monthly_scores', { p_month: key });
  if (error) fail(error.message);
  return (data ?? []) as MonthlyScore[];
}

export async function fetchPointsRules(): Promise<PointsRule[]> {
  const { data, error } = await supabase.from('points_rules').select('status, points');
  if (error) fail(error.message);
  const rows = (data ?? []) as PointsRule[];
  return ATTENDANCE_STATUSES.map((s) => rows.find((r) => r.status === s.value) ?? { status: s.value, points: 0 });
}

export async function setPointsRule(status: AttendanceStatus, points: number): Promise<void> {
  const { error } = await supabase.rpc('leader_set_points_rule', { p_status: status, p_points: points });
  if (error) fail(error.message);
}

// ---------------------------------------------------------------------
// Liste de chants liee a l'activite + evaluations (etape B)
// ---------------------------------------------------------------------

function failB(message: string): never {
  const m = message.toLowerCase();
  if (m.includes('could not find the function')) {
    throw new Error("Le script SQL 013 n'a pas été exécuté dans Supabase.");
  }
  return fail(message);
}

export async function setActivityCompilation(activityId: string, compilationId: string | null): Promise<void> {
  const { error } = await supabase.rpc('set_activity_compilation', {
    p_activity_id: activityId,
    p_compilation_id: compilationId,
  });
  if (error) failB(error.message);
}

export function fetchActivities(year: number, month0: number): ReturnType<typeof fetchActivitiesOnline> {
  return cached(`activities:${year}-${month0}`, () => fetchActivitiesOnline(year, month0));
}

export function fetchActivity(id: string): ReturnType<typeof fetchActivityOnline> {
  return cached(`activity:${id}`, () => fetchActivityOnline(id));
}

export function fetchAttendance(activityId: string): ReturnType<typeof fetchAttendanceOnline> {
  return cached(`attendance:${activityId}`, () => fetchAttendanceOnline(activityId));
}

export function fetchMonthlyScores(year: number, month0: number): ReturnType<typeof fetchMonthlyScoresOnline> {
  return cached(`scores:${year}-${month0}`, () => fetchMonthlyScoresOnline(year, month0));
}
// ---------------------------------------------------------------------
// Plusieurs listes de chants par activite (script 028)
// ---------------------------------------------------------------------

export interface ActivityList {
  id: string;
  compilation_id: string;
  label: string | null;
  pos: number;
  title: string;
  item_count: number;
  author_name: string | null;
  program_date: string | null;
}

export async function fetchActivityLists(activityId: string): Promise<ActivityList[]> {
  const { data, error } = await supabase.rpc('activity_lists', { p_activity_id: activityId });
  if (error) {
    if (error.message.toLowerCase().includes('could not find the function')) {
      throw new Error("Le script SQL 028 n'a pas été exécuté dans Supabase.");
    }
    fail(error.message);
  }
  return ((data ?? []) as ActivityList[]).map((r) => ({ ...r, item_count: Number(r.item_count ?? 0) }));
}

export async function addActivityList(activityId: string, compilationId: string, label: string): Promise<void> {
  const { error } = await supabase.rpc('add_activity_list', {
    p_activity_id: activityId,
    p_compilation_id: compilationId,
    p_label: label,
  });
  if (error) fail(error.message);
}

export async function removeActivityList(id: string): Promise<void> {
  const { error } = await supabase.rpc('remove_activity_list', { p_id: id });
  if (error) fail(error.message);
}

export async function moveActivityList(id: string, direction: -1 | 1): Promise<void> {
  const { error } = await supabase.rpc('move_activity_list', { p_id: id, p_dir: direction });
  if (error) fail(error.message);
}

export async function renameActivityList(id: string, label: string): Promise<void> {
  const { error } = await supabase.rpc('rename_activity_list', { p_id: id, p_label: label });
  if (error) fail(error.message);
}