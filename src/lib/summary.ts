import { fetchActivities, monthLabel, type Activity } from './activities';
import { fetchGroups, type GroupRow } from './groups';
import { fetchPlan, fetchRanking, fetchReport, type RankingRow } from './plans';

export interface ObjectiveAverage {
  title: string;
  avg: number;
  count: number;
}

export interface MonthlySummary {
  year: number;
  month0: number;
  theme: string | null;
  activitiesDone: number;
  services: number;
  rehearsals: number;
  others: number;
  cancelled: number;
  membersTotal: number;
  membersWithData: number;
  avgRate: number | null;
  attendanceRate: number | null;
  ranking: RankingRow[];
  struggling: RankingRow[];
  objectiveAverages: ObjectiveAverage[];
  groups: GroupRow[];
  bestGroup: GroupRow | null;
}

const SERVICE_KINDS = ['wednesday', 'friday', 'sunday', 'special'];

function mean(values: number[]): number | null {
  return values.length === 0 ? null : Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

/** Rassemble toutes les donnees du mois (leaders). */
export async function buildMonthlySummary(year: number, month0: number): Promise<MonthlySummary> {
  const [activities, ranking, plan, groups] = await Promise.all([
    fetchActivities(year, month0),
    fetchRanking(year, month0),
    fetchPlan(year, month0).catch(() => ({ plan: null, objectives: [] })),
    fetchGroups(year, month0).catch(() => [] as GroupRow[]),
  ]);

  // moyenne de chaque objectif sur tous les membres
  const reports = await Promise.all(
    ranking.map((r) => fetchReport(year, month0, r.member_id).catch(() => null)),
  );
  const byTitle = new Map<string, number[]>();
  reports.forEach((rep) => {
    rep?.objectives.forEach((o) => {
      if (o.pct === null) return;
      const list = byTitle.get(o.title) ?? [];
      list.push(o.pct);
      byTitle.set(o.title, list);
    });
  });
  const objectiveAverages: ObjectiveAverage[] = Array.from(byTitle.entries())
    .map(([title, list]) => ({ title, avg: mean(list) ?? 0, count: list.length }))
    .sort((a, b) => b.avg - a.avg);

  const done = activities.filter((a: Activity) => a.status === 'done');
  const rates = ranking.map((r) => r.rate).filter((r): r is number => r !== null);
  const present = ranking.reduce((s, r) => s + r.on_time + r.late, 0);
  const absent = ranking.reduce((s, r) => s + r.absent, 0);

  return {
    year,
    month0,
    theme: plan.plan?.theme ?? null,
    activitiesDone: done.length,
    services: done.filter((a) => SERVICE_KINDS.includes(a.kind)).length,
    rehearsals: done.filter((a) => a.kind === 'rehearsal').length,
    others: done.filter((a) => !SERVICE_KINDS.includes(a.kind) && a.kind !== 'rehearsal').length,
    cancelled: activities.filter((a) => a.status === 'cancelled').length,
    membersTotal: ranking.length,
    membersWithData: rates.length,
    avgRate: mean(rates),
    attendanceRate: present + absent > 0 ? Math.round((100 * present) / (present + absent)) : null,
    ranking,
    struggling: ranking.filter((r) => r.rate !== null && r.rate < 50),
    objectiveAverages,
    groups,
    bestGroup: groups.length > 0 && groups[0].avg_rate !== null ? groups[0] : null,
  };
}

export interface TextOptions {
  positives: string;
  improvements: string;
  includeRanking: boolean;
  includeStruggling: boolean;
}

function bullets(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.replace(/^[\s•\-–*]+/, '').trim())
    .filter(Boolean);
}

/** Texte pret a coller dans WhatsApp, dans le style des bilans mensuels du ministere. */
export function buildSummaryText(s: MonthlySummary, o: TextOptions): string {
  const lines: string[] = [];
  lines.push(`BILAN DU MOIS DE ${monthLabel(s.year, s.month0).toUpperCase()}`);
  if (s.theme) lines.push(`Thème : ${s.theme}`);
  lines.push('');

  lines.push('1. Réalisations');
  const parts: string[] = [];
  if (s.services > 0) parts.push(`${s.services} culte${s.services > 1 ? 's' : ''}`);
  if (s.rehearsals > 0) parts.push(`${s.rehearsals} répétition${s.rehearsals > 1 ? 's' : ''}`);
  if (s.others > 0) parts.push(`${s.others} autre${s.others > 1 ? 's' : ''} activité${s.others > 1 ? 's' : ''}`);
  lines.push(
    s.activitiesDone > 0
      ? `• ${s.activitiesDone} activité${s.activitiesDone > 1 ? 's' : ''} tenue${s.activitiesDone > 1 ? 's' : ''} (${parts.join(', ')})`
      : '• Aucune activité enregistrée',
  );
  if (s.attendanceRate !== null) lines.push(`• Présence moyenne : ${s.attendanceRate} %`);
  if (s.avgRate !== null) lines.push(`• Taux de réussite moyen des objectifs : ${s.avgRate} %`);
  lines.push('');

  lines.push('2. Points positifs');
  const strong = s.objectiveAverages.filter((x) => x.avg >= 70).slice(0, 3);
  strong.forEach((x) => lines.push(`• ${x.title} : ${x.avg} % en moyenne`));
  bullets(o.positives).forEach((b) => lines.push(`• ${b}`));
  if (strong.length === 0 && bullets(o.positives).length === 0) lines.push('• –');
  lines.push('');

  lines.push('3. Points à améliorer');
  const weak = [...s.objectiveAverages].sort((a, b) => a.avg - b.avg).filter((x) => x.avg < 60).slice(0, 3);
  weak.forEach((x) => lines.push(`• ${x.title} : ${x.avg} % en moyenne`));
  bullets(o.improvements).forEach((b) => lines.push(`• ${b}`));
  if (weak.length === 0 && bullets(o.improvements).length === 0) lines.push('• –');
  if (o.includeStruggling && s.struggling.length > 0) {
    lines.push(`• À encourager : ${s.struggling.map((r) => r.full_name).join(', ')}`);
  }
  lines.push('');

  if (s.groups.length > 0) {
    lines.push('4. Groupes');
    if (s.bestGroup) {
      lines.push(`🏆 Groupe du mois : ${s.bestGroup.name} (${s.bestGroup.avg_rate} %)`);
    }
    s.groups.forEach((g, i) =>
      lines.push(`${i + 1}. ${g.name} : ${g.avg_rate === null ? '–' : `${g.avg_rate} %`}`),
    );
    lines.push('');
  }

  if (o.includeRanking) {
    lines.push(`${s.groups.length > 0 ? '5' : '4'}. Meilleurs ministres`);
    s.ranking
      .filter((r) => r.rate !== null)
      .slice(0, 3)
      .forEach((r, i) => lines.push(`${i + 1}. ${r.full_name} : ${r.rate} % (${r.points} pts)`));
    lines.push('');
  }

  lines.push('Gloire au Seigneur Jésus 🔥');
  return lines.join('\n');
}