import { supabase } from './supabase';
import { monthBounds, monthLabel } from './activities';
import { formatValue, type MonthReport } from './plans';

export interface ReportForm {
  challenges: string;
  actions: string;
  positives: string;
  improvements: string;
  suggestions: string;
  next_objectives: string;
  next_actions: string;
  prayer: string;
}

export const EMPTY_FORM: ReportForm = {
  challenges: '',
  actions: '',
  positives: '',
  improvements: '',
  suggestions: '',
  next_objectives: '',
  next_actions: '',
  prayer: '',
};

export interface MyReport {
  form: ReportForm;
  sent_at: string | null;
}

export interface Attendance {
  on_time: number;
  late: number;
  excused: number;
  absent: number;
}

export interface ReportSource {
  memberName: string;
  year: number;
  month0: number;
  dateLabel: string; // ex : 26/11/2026
  month: MonthReport | null;
  attendance: Attendance | null;
  form: ReportForm;
}

export interface ReportStatusRow {
  member_id: string;
  full_name: string;
  sent_at: string | null;
}

/** Un objectif « rapport » ou « bilan » est coche automatiquement a l'envoi du bilan. */
export function isReportObjective(title: string): boolean {
  return /rapport|bilan/i.test(title);
}

function fail(message: string): never {
  if (message.toLowerCase().includes('could not find the function')) {
    throw new Error("Le script SQL 022 n'est pas encore exécuté dans Supabase.");
  }
  throw new Error(message);
}

export async function fetchMyReport(year: number, month0: number): Promise<MyReport> {
  const { key } = monthBounds(year, month0);
  const { data, error } = await supabase.rpc('my_report', { p_month: key });
  if (error) fail(error.message);
  if (!data) return { form: { ...EMPTY_FORM }, sent_at: null };
  const d = data as Record<string, unknown>;
  const s = (k: string) => (typeof d[k] === 'string' ? (d[k] as string) : '');
  return {
    form: {
      challenges: s('challenges'),
      actions: s('actions'),
      positives: s('positives'),
      improvements: s('improvements'),
      suggestions: s('suggestions'),
      next_objectives: s('next_objectives'),
      next_actions: s('next_actions'),
      prayer: s('prayer'),
    },
    sent_at: typeof d.sent_at === 'string' ? d.sent_at : null,
  };
}

export async function saveMyReport(year: number, month0: number, form: ReportForm): Promise<void> {
  const { key } = monthBounds(year, month0);
  const { error } = await supabase.rpc('save_my_report', {
    p_month: key,
    p_challenges: form.challenges,
    p_actions: form.actions,
    p_positives: form.positives,
    p_improvements: form.improvements,
    p_suggestions: form.suggestions,
    p_next_objectives: form.next_objectives,
    p_next_actions: form.next_actions,
    p_prayer: form.prayer,
  });
  if (error) fail(error.message);
}

/** Marque le bilan comme envoye et coche l'objectif « rapport » du mois. Renvoie le nombre d'objectifs coches. */
export async function markReportSent(year: number, month0: number): Promise<number> {
  const { key } = monthBounds(year, month0);
  const { data, error } = await supabase.rpc('mark_report_sent', { p_month: key });
  if (error) fail(error.message);
  return Number(data ?? 0);
}

export async function fetchReportsStatus(year: number, month0: number): Promise<ReportStatusRow[]> {
  const { key } = monthBounds(year, month0);
  const { data, error } = await supabase.rpc('reports_status', { p_month: key });
  if (error) fail(error.message);
  return (data ?? []) as ReportStatusRow[];
}

// ---------------------------------------------------------------------
// Mise en forme : texte WhatsApp et page PDF (meme structure)
// ---------------------------------------------------------------------

const DASH = '–';
const orDash = (s: string) => (s.trim() ? s.trim() : DASH);

function objectiveLine(o: MonthReport['objectives'][number]): string {
  const done = o.pct !== null && o.pct >= 100;
  const value = o.value === null ? '0' : formatValue(o.kind, o.value);
  const pct = o.pct === null ? '' : ` (${o.pct} %)`;
  return `${done ? '✅' : '•'} ${o.title} : ${value} / ${formatValue(o.kind, o.target)}${pct}`;
}

function attendanceLine(a: Attendance | null): string | null {
  if (!a || a.on_time + a.late + a.excused + a.absent === 0) return null;
  return `Présences : ${a.on_time} à l'heure, ${a.late} en retard, ${a.excused} excusé(s), ${a.absent} absence(s)`;
}

export function buildReportText(s: ReportSource): string {
  const L: string[] = [];
  L.push('*BILAN MENSUEL*');
  L.push("Ministère de louange et d'adoration");
  L.push(`Mois : ${monthLabel(s.year, s.month0)}`);
  L.push(`Nom : ${s.memberName}`);
  L.push(`Date : ${s.dateLabel}`);
  L.push('');

  L.push('*1. RÉALISATIONS DU MOIS*');
  if (s.month?.theme) L.push(`Thème : ${s.month.theme}`);
  if (s.month && s.month.rate !== null) L.push(`Taux de réussite : ${s.month.rate} % · ${s.month.points} point(s)`);
  const att = attendanceLine(s.attendance);
  if (att) L.push(att);
  if (s.month && s.month.objectives.length > 0) s.month.objectives.forEach((o) => L.push(objectiveLine(o)));
  else L.push(DASH);
  L.push('');

  L.push('*2. DÉFIS RENCONTRÉS*');
  L.push(orDash(s.form.challenges));
  L.push('Actions mises en place ou envisagées :');
  L.push(orDash(s.form.actions));
  L.push('');

  L.push('*3. FEEDBACK ET SUGGESTIONS*');
  L.push('Points positifs :');
  L.push(orDash(s.form.positives));
  L.push("Axes d'amélioration :");
  L.push(orDash(s.form.improvements));
  L.push('Suggestions :');
  L.push(orDash(s.form.suggestions));
  L.push('');

  L.push('*4. OBJECTIFS POUR LE MOIS PROCHAIN*');
  L.push('Mes objectifs personnels :');
  L.push(orDash(s.form.next_objectives));
  L.push('Comment y parvenir :');
  L.push(orDash(s.form.next_actions));
  L.push('');

  L.push('*5. PRIÈRE ET ENGAGEMENT*');
  L.push(orDash(s.form.prayer));
  return L.join('\n');
}

function esc(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>');
}

const PDF_STYLE = `
  body { font-family: Helvetica, Arial, sans-serif; color: #2A1B12; padding: 28px 36px; font-size: 13px; line-height: 1.45; }
  h1 { font-size: 22px; margin: 0; color: #A64A08; letter-spacing: 1px; }
  .sub { color: #5C4636; margin: 2px 0 14px; }
  .meta { background: #F6EFE4; border-radius: 6px; padding: 8px 12px; margin-bottom: 14px; }
  .meta b { display: inline-block; min-width: 56px; }
  h2 { font-size: 14px; background: #A64A08; color: #fff; padding: 5px 10px; border-radius: 4px; margin: 16px 0 8px; }
  h3 { font-size: 12px; margin: 8px 0 2px; color: #5C4636; text-transform: uppercase; letter-spacing: .5px; }
  p { margin: 0 0 6px; }
  ul { margin: 4px 0 6px 18px; padding: 0; }
`;

/** Page HTML du bilan (pour l'export PDF). */
export function buildReportHtml(s: ReportSource): string {
  const objs =
    s.month && s.month.objectives.length > 0
      ? `<ul>${s.month.objectives.map((o) => `<li>${esc(objectiveLine(o).replace(/^[✅•]\s*/, ''))}${o.pct !== null && o.pct >= 100 ? ' ✔' : ''}</li>`).join('')}</ul>`
      : `<p>${DASH}</p>`;
  const att = attendanceLine(s.attendance);
  return `<html><head><meta charset="utf-8"/><style>${PDF_STYLE}</style></head><body>
  <h1>BILAN MENSUEL</h1>
  <div class="sub">Ministère de louange et d'adoration</div>
  <div class="meta"><div><b>Mois :</b> ${esc(monthLabel(s.year, s.month0))}</div>
  <div><b>Nom :</b> ${esc(s.memberName)}</div><div><b>Date :</b> ${esc(s.dateLabel)}</div></div>
  <h2>1. Réalisations du mois</h2>
  ${s.month?.theme ? `<p><b>Thème :</b> ${esc(s.month.theme)}</p>` : ''}
  ${s.month && s.month.rate !== null ? `<p><b>Taux de réussite :</b> ${s.month.rate} % &nbsp;·&nbsp; <b>Points :</b> ${s.month.points}</p>` : ''}
  ${att ? `<p>${esc(att)}</p>` : ''}
  ${objs}
  <h2>2. Défis rencontrés</h2>
  <p>${esc(orDash(s.form.challenges))}</p>
  <h3>Actions mises en place ou envisagées</h3><p>${esc(orDash(s.form.actions))}</p>
  <h2>3. Feedback et suggestions</h2>
  <h3>Points positifs</h3><p>${esc(orDash(s.form.positives))}</p>
  <h3>Axes d'amélioration</h3><p>${esc(orDash(s.form.improvements))}</p>
  <h3>Suggestions</h3><p>${esc(orDash(s.form.suggestions))}</p>
  <h2>4. Objectifs pour le mois prochain</h2>
  <h3>Mes objectifs personnels</h3><p>${esc(orDash(s.form.next_objectives))}</p>
  <h3>Comment y parvenir</h3><p>${esc(orDash(s.form.next_actions))}</p>
  <h2>5. Prière et engagement</h2>
  <p>${esc(orDash(s.form.prayer))}</p>
  </body></html>`;
}

/** Page PDF d'un texte simple (bilan du mois des leaders). */
export function buildPlainHtml(title: string, text: string): string {
  const body = esc(text.replace(/\*/g, ''));
  return `<html><head><meta charset="utf-8"/><style>${PDF_STYLE} .t { font-size: 14px; line-height: 1.6; }</style></head><body>
  <h1>${esc(title)}</h1><div class="sub">Ministère de louange et d'adoration</div><div class="t">${body}</div></body></html>`;
}