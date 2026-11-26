import { supabase } from './supabase';
import { monthKey, previousMonthKey } from './plans';

export interface GroupMember {
  id: string;
  name: string;
}

export interface GroupRow {
  group_id: string;
  name: string;
  mission: string | null;
  responsible_id: string | null;
  responsible_name: string | null;
  member_count: number;
  /** Score du groupe : 60 % objectifs du groupe + 40 % moyenne individuelle. */
  avg_rate: number | null;
  indiv_rate: number | null;
  objectives_rate: number | null;
  avg_points: number | null;
  members: GroupMember[];
}

function fail(message: string): never {
  const m = message.toLowerCase();
  if (m.includes('could not find') || m.includes('does not exist')) {
    throw new Error("Les scripts SQL 018 et 019 doivent être exécutés dans Supabase.");
  }
  if (/network|fetch|timeout/.test(m)) throw new Error('Connexion impossible. Vérifie ton réseau.');
  throw new Error(message);
}

/** Groupes du mois, tries du meilleur taux au plus faible. */
export async function fetchGroups(year: number, month0: number): Promise<GroupRow[]> {
  const { data, error } = await supabase.rpc('group_ranking', { p_month: monthKey(year, month0) });
  if (error) fail(error.message);
  const rows = ((data ?? []) as GroupRow[]).map((g) => ({
    ...g,
    avg_rate: g.avg_rate === null ? null : Number(g.avg_rate),
    indiv_rate: g.indiv_rate === null ? null : Number(g.indiv_rate),
    objectives_rate: g.objectives_rate === null ? null : Number(g.objectives_rate),
    avg_points: g.avg_points === null ? null : Number(g.avg_points),
    members: g.members ?? [],
  }));
  return rows.sort(
    (a, b) => (b.avg_rate ?? -1) - (a.avg_rate ?? -1) || (b.avg_points ?? 0) - (a.avg_points ?? 0),
  );
}

export async function saveGroup(input: {
  id: string | null;
  year: number;
  month0: number;
  name: string;
  mission: string;
  responsibleId: string | null;
  memberIds: string[];
}): Promise<void> {
  const { data, error } = await supabase.rpc('leader_save_group', {
    p_id: input.id,
    p_month: monthKey(input.year, input.month0),
    p_name: input.name,
    p_mission: input.mission,
    p_responsible: input.responsibleId,
  });
  if (error) fail(error.message);
  const groupId = data as string;
  const res = await supabase.rpc('leader_set_group_members', {
    p_group_id: groupId,
    p_members: input.memberIds,
  });
  if (res.error) fail(res.error.message);
}

export async function deleteGroup(id: string): Promise<void> {
  const { error } = await supabase.rpc('leader_delete_group', { p_id: id });
  if (error) fail(error.message);
}

export async function copyPreviousGroups(year: number, month0: number): Promise<number> {
  const { data, error } = await supabase.rpc('leader_copy_groups', {
    p_to: monthKey(year, month0),
    p_from: previousMonthKey(year, month0),
  });
  if (error) fail(error.message);
  return (data as number) ?? 0;
}

// ---------------------------------------------------------------------
// Objectifs de groupe et realisations (script 019)
// ---------------------------------------------------------------------

export interface GroupObjective {
  id: string;
  title: string;
  description: string | null;
  target: number;
  weight: number;
  value: number;
  pct: number;
  pending: number;
}

export interface GroupObjectivesReport {
  rate: number | null;
  items: GroupObjective[];
}

export interface RecentAchievement {
  member: string;
  objective: string;
  quantity: number;
  note: string | null;
  link: string | null;
}

export interface MyAchievement {
  id: string;
  objective: string;
  quantity: number;
  note: string | null;
  link: string | null;
  status: 'pending' | 'approved' | 'rejected';
  review_comment: string | null;
}

export interface GroupDetail {
  group_id: string;
  name: string;
  mission: string | null;
  month_start: string;
  responsible_id: string | null;
  responsible_name: string | null;
  members: GroupMember[];
  is_member: boolean;
  can_review: boolean;
  objectives: GroupObjectivesReport;
  recent: RecentAchievement[];
  mine: MyAchievement[];
}

export interface MyGroup {
  group_id: string;
  name: string;
  mission: string | null;
  responsible_name: string | null;
  is_responsible: boolean;
  objectives: GroupObjectivesReport;
}

export interface PendingAchievement {
  achievement_id: string;
  member_name: string;
  group_name: string;
  objective_title: string;
  quantity: number;
  note: string | null;
  link: string | null;
  month_start: string;
  created_at: string;
}

function normalizeReport(r: GroupObjectivesReport | null | undefined): GroupObjectivesReport {
  return {
    rate: r?.rate === null || r?.rate === undefined ? null : Number(r.rate),
    items: (r?.items ?? []).map((i) => ({
      ...i,
      target: Number(i.target),
      value: Number(i.value),
      pct: Number(i.pct),
    })),
  };
}

export async function fetchGroupDetail(groupId: string): Promise<GroupDetail> {
  const { data, error } = await supabase.rpc('get_group_detail', { p_group_id: groupId });
  if (error) fail(error.message);
  const d = data as GroupDetail;
  return { ...d, objectives: normalizeReport(d.objectives), recent: d.recent ?? [], mine: d.mine ?? [] };
}

export async function fetchMyGroup(year: number, month0: number): Promise<MyGroup | null> {
  const { data, error } = await supabase.rpc('my_group', { p_month: monthKey(year, month0) });
  if (error) fail(error.message);
  if (!data) return null;
  const d = data as MyGroup;
  return { ...d, objectives: normalizeReport(d.objectives) };
}

export async function saveGroupObjective(input: {
  id: string | null;
  groupId: string;
  title: string;
  description: string;
  target: number;
  weight: number;
}): Promise<void> {
  const { error } = await supabase.rpc('leader_save_group_objective', {
    p_id: input.id,
    p_group_id: input.groupId,
    p_title: input.title,
    p_description: input.description,
    p_target: input.target,
    p_weight: input.weight,
  });
  if (error) fail(error.message);
}

export async function deleteGroupObjective(id: string): Promise<void> {
  const { error } = await supabase.rpc('leader_delete_group_objective', { p_id: id });
  if (error) fail(error.message);
}

export async function submitAchievement(
  objectiveId: string,
  quantity: number,
  note: string,
  link: string,
): Promise<void> {
  const { error } = await supabase.rpc('submit_achievement', {
    p_objective_id: objectiveId,
    p_quantity: quantity,
    p_note: note,
    p_link: link,
  });
  if (error) fail(error.message);
}

export async function withdrawAchievement(id: string): Promise<void> {
  const { error } = await supabase.rpc('withdraw_achievement', { p_id: id });
  if (error) fail(error.message);
}

export async function reviewAchievement(id: string, approve: boolean, comment: string): Promise<void> {
  const { error } = await supabase.rpc('review_achievement', { p_id: id, p_approve: approve, p_comment: comment });
  if (error) fail(error.message);
}

export async function fetchPendingAchievements(): Promise<PendingAchievement[]> {
  const { data, error } = await supabase.rpc('pending_achievements');
  if (error) fail(error.message);
  return (data ?? []) as PendingAchievement[];
}