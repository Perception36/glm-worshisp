import { supabase } from './supabase';

export interface FinanceMonth {
  month: number; // 1 a 12
  due: number;
  paid: number;
}

export interface Payment {
  id: string;
  month_start: string;
  amount: number;
  paid_on: string;
  note: string | null;
}

export interface MemberFinance {
  member_id: string;
  member_name: string;
  year: number;
  months: FinanceMonth[];
  payments: Payment[];
  total_paid: number;
  total_due: number;
  remaining: number;
  balance: number;
  deductions: { title: string; amount: number; date: string | null }[];
}

export interface MemberTotal {
  member_id: string;
  full_name: string;
  paid: number;
  due: number;
  remaining: number;
  balance: number;
}

export interface CashMonth {
  month: number;
  income: number;
  expenses: number;
}

export interface FinanceOverview {
  year: number;
  opening_balance: number;
  balance: number;
  year_income: number;
  year_expenses: number;
  monthly_due: number;
  months: CashMonth[];
  members: MemberTotal[];
  by_category: { category: string; total: number }[];
}

export interface Expense {
  id: string;
  expense_date: string;
  amount: number;
  label: string;
  note: string | null;
  category: string;
}

/** 5000 -> « 5 000 FCFA » */
export function formatFcfa(n: number): string {
  const s = Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${s} FCFA`;
}

/** Lit un montant saisi (espaces et virgules tolerés). Renvoie null si invalide. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/[\s  ]/g, '');
  if (!/^\d+$/.test(clean)) return null;
  const n = Number(clean);
  return n > 0 && n <= 100000000 ? n : null;
}

function fail(message: string): never {
  const m = message.toLowerCase();
  if (m.includes('could not find the function') || m.includes('does not exist')) {
    throw new Error("Le script SQL 024 n'est pas encore exécuté dans Supabase.");
  }
  throw new Error(message);
}

const num = (v: unknown) => Number(v ?? 0);

export async function fetchMemberFinance(memberId: string | null, year: number): Promise<MemberFinance> {
  const { data, error } = await supabase.rpc('member_finance', { p_member: memberId, p_year: year });
  if (error) fail(error.message);
  const d = data as MemberFinance;
  return {
    ...d,
    total_paid: num(d.total_paid),
    total_due: num(d.total_due),
    remaining: num(d.remaining),
    months: (d.months ?? []).map((m) => ({ month: m.month, due: num(m.due), paid: num(m.paid) })),
    payments: (d.payments ?? []).map((p) => ({ ...p, amount: num(p.amount) })),
    balance: num(d.balance),
    deductions: (d.deductions ?? []).map((x) => ({ ...x, amount: num(x.amount) })),
  };
}

export async function fetchFinanceOverview(year: number): Promise<FinanceOverview> {
  const { data, error } = await supabase.rpc('finance_overview', { p_year: year });
  if (error) fail(error.message);
  const d = data as FinanceOverview;
  return {
    ...d,
    opening_balance: num(d.opening_balance),
    balance: num(d.balance),
    year_income: num(d.year_income),
    year_expenses: num(d.year_expenses),
    monthly_due: num(d.monthly_due),
    months: (d.months ?? []).map((m) => ({ month: m.month, income: num(m.income), expenses: num(m.expenses) })),
    members: (d.members ?? []).map((m) => ({
      ...m,
      paid: num(m.paid),
      due: num(m.due),
      remaining: num(m.remaining),
      balance: num(m.balance),
    })),
    by_category: (d.by_category ?? []).map((x) => ({ category: x.category, total: num(x.total) })),
  };
}

export async function fetchExpenses(year: number): Promise<Expense[]> {
  const { data, error } = await supabase.rpc('list_expenses', { p_year: year });
  if (error) fail(error.message);
  return ((data ?? []) as Expense[]).map((e) => ({ ...e, amount: num(e.amount) }));
}

export async function addContribution(
  memberId: string,
  monthIso: string,
  amount: number,
  paidOnIso: string,
  note: string,
): Promise<void> {
  const { error } = await supabase.rpc('leader_add_contribution', {
    p_member: memberId,
    p_month: monthIso,
    p_amount: amount,
    p_paid_on: paidOnIso,
    p_note: note,
  });
  if (error) fail(error.message);
}

export async function deleteContribution(id: string): Promise<void> {
  const { error } = await supabase.rpc('leader_delete_contribution', { p_id: id });
  if (error) fail(error.message);
}

export async function saveExpense(input: {
  id: string | null;
  dateIso: string;
  amount: number;
  label: string;
  note: string;
  category: string;
}): Promise<void> {
  const { error } = await supabase.rpc('leader_save_expense', {
    p_id: input.id,
    p_date: input.dateIso,
    p_amount: input.amount,
    p_label: input.label,
    p_note: input.note,
    p_category: input.category,
  });
  if (error) fail(error.message);
}

export async function deleteExpense(id: string): Promise<void> {
  const { error } = await supabase.rpc('leader_delete_expense', { p_id: id });
  if (error) fail(error.message);
}

export async function setMonthlyDue(monthIso: string, amount: number): Promise<void> {
  const { error } = await supabase.rpc('leader_set_monthly_due', { p_month: monthIso, p_amount: amount });
  if (error) fail(error.message);
}

export async function setOpeningBalance(amount: number): Promise<void> {
  const { error } = await supabase.rpc('leader_set_opening_balance', { p_amount: amount });
  if (error) fail(error.message);
}

/** Comme parseAmount, mais 0 est accepte (contribution mensuelle, solde de depart). */
export function parseAmountOrZero(text: string): number | null {
  const clean = text.replace(/[\s  ]/g, '');
  if (clean === '0') return 0;
  return parseAmount(clean);
}

export const MONTH_NAMES = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
];

export const EXPENSE_CATEGORIES: { key: string; label: string }[] = [
  { key: 'formateur', label: 'Formateur' },
  { key: 'deplacement', label: 'Déplacement des instrumentistes' },
  { key: 'instrument', label: "Achat d'instrument" },
  { key: 'visite', label: 'Visite à un bien-aimé' },
  { key: 'don', label: 'Don' },
  { key: 'sortie', label: 'Sortie' },
  { key: 'tenue', label: 'Couture de tenue' },
  { key: 'action_graces', label: 'Action de grâce' },
  { key: 'autre', label: 'Autre' },
];

export function categoryLabel(key: string): string {
  return EXPENSE_CATEGORIES.find((x) => x.key === key)?.label ?? 'Autre';
}

// ---------------- Collectes (prelevements) ----------------

export interface MyLevy {
  id: string;
  title: string;
  description: string | null;
  month_start: string;
  share: number;
  max_from_balance: number;
  due_date: string | null;
  closed: boolean;
  requested: number;
  taken: number;
  applied: boolean;
  paid: number;
  covered: number;
  remaining: number;
  balance: number;
}

export interface LevySummary {
  id: string;
  title: string;
  month_start: string;
  share: number;
  max_from_balance: number;
  closed: boolean;
  expected: number;
  covered: number;
  members_total: number;
  members_done: number;
}

export interface LevyMemberRow {
  member_id: string;
  full_name: string;
  requested: number;
  applied: boolean;
  taken: number;
  covered: number;
  remaining: number;
  balance: number;
  payments: { id: string; amount: number; paid_on: string; note: string | null }[];
}

export interface LevyDetail {
  id: string;
  title: string;
  description: string | null;
  month_start: string;
  share: number;
  max_from_balance: number;
  due_date: string | null;
  closed: boolean;
  has_objective: boolean;
  members: LevyMemberRow[];
}

export async function fetchMyLevies(): Promise<MyLevy[]> {
  const { data, error } = await supabase.rpc('my_levies');
  if (error) fail(error.message);
  return ((data ?? []) as MyLevy[]).map((l) => ({
    ...l,
    share: num(l.share), max_from_balance: num(l.max_from_balance), requested: num(l.requested),
    taken: num(l.taken), paid: num(l.paid), covered: num(l.covered), remaining: num(l.remaining), balance: num(l.balance),
  }));
}

export async function levyChoose(levyId: string, amount: number): Promise<void> {
  const { error } = await supabase.rpc('levy_choose', { p_levy: levyId, p_amount: amount });
  if (error) fail(error.message);
}

export async function fetchLevies(): Promise<LevySummary[]> {
  const { data, error } = await supabase.rpc('levies_list');
  if (error) fail(error.message);
  return ((data ?? []) as LevySummary[]).map((l) => ({
    ...l,
    share: num(l.share), max_from_balance: num(l.max_from_balance), expected: num(l.expected), covered: num(l.covered),
  }));
}

export async function fetchLevyDetail(levyId: string): Promise<LevyDetail> {
  const { data, error } = await supabase.rpc('levy_detail', { p_levy: levyId });
  if (error) fail(error.message);
  const d = data as LevyDetail;
  return {
    ...d,
    share: num(d.share), max_from_balance: num(d.max_from_balance),
    members: (d.members ?? []).map((m) => ({
      ...m,
      requested: num(m.requested), taken: num(m.taken), covered: num(m.covered),
      remaining: num(m.remaining), balance: num(m.balance),
      payments: (m.payments ?? []).map((p) => ({ ...p, amount: num(p.amount) })),
    })),
  };
}

export async function saveLevy(input: {
  title: string; description: string; monthIso: string; share: number; cap: number;
  dueIso: string | null; addObjective: boolean;
}): Promise<void> {
  const { error } = await supabase.rpc('leader_save_levy', {
    p_title: input.title, p_description: input.description, p_month: input.monthIso,
    p_share: input.share, p_cap: input.cap, p_due: input.dueIso, p_add_objective: input.addObjective,
  });
  if (error) fail(error.message);
}

export async function validateLevy(levyId: string, memberId: string, deduction: number | null, cash: number, note: string): Promise<void> {
  const { error } = await supabase.rpc('leader_levy_validate', {
    p_levy: levyId, p_member: memberId, p_deduction: deduction, p_cash: cash, p_note: note,
  });
  if (error) fail(error.message);
}

export async function cancelDeduction(levyId: string, memberId: string): Promise<void> {
  const { error } = await supabase.rpc('leader_levy_cancel_deduction', { p_levy: levyId, p_member: memberId });
  if (error) fail(error.message);
}

export async function deleteLevyPayment(id: string): Promise<void> {
  const { error } = await supabase.rpc('leader_levy_delete_payment', { p_payment: id });
  if (error) fail(error.message);
}

export async function setLevyClosed(levyId: string, closed: boolean): Promise<void> {
  const { error } = await supabase.rpc('leader_set_levy_closed', { p_id: levyId, p_closed: closed });
  if (error) fail(error.message);
}

export async function deleteLevy(levyId: string): Promise<void> {
  const { error } = await supabase.rpc('leader_delete_levy', { p_id: levyId });
  if (error) fail(error.message);
}