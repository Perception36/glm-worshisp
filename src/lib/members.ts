import { supabase } from './supabase';

export interface Member {
  id: string;
  full_name: string;
  username: string | null;
  role: 'leader' | 'minister';
  can_manage_library: boolean;
  status: 'active' | 'suspended' | 'archived';
  pending: boolean;
}

export interface InviteCode {
  code: string;
  role: 'leader' | 'minister';
  max_uses: number | null;
  expires_at: string | null;
}

/** Tous les membres (visibles par les membres actifs). */
export async function fetchMembers(): Promise<Member[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, username, role, can_manage_library, status, pending')
    .order('full_name');
  if (error) throw new Error(error.message);
  const list = (data ?? []) as Member[];
  return list.sort((a, b) => Number(!!b.pending) - Number(!!a.pending));
}

/** Code de reinitialisation du mot de passe d'un membre (leaders seulement, valable 60 min). */
export async function createResetCode(memberId: string): Promise<string> {
  const { data, error } = await supabase.rpc('leader_new_reset_code', { p_member_id: memberId });
  if (error) throw new Error(error.message);
  return data as string;
}

/** Code d'invitation pour un nouveau membre (leaders seulement). */
export async function createInviteCode(kind: 'minister' | 'leader'): Promise<InviteCode> {
  const { data, error } = await supabase.rpc('leader_new_invite_code', { p_kind: kind });
  if (error) throw new Error(error.message);
  return data as InviteCode;
}

/** Retire (archive), suspend ou reactive un membre ; son historique est garde (leaders). */
export async function setMemberStatus(
  memberId: string,
  status: 'active' | 'suspended' | 'archived',
): Promise<void> {
  const { error } = await supabase.rpc('leader_set_member_status', { p_member_id: memberId, p_status: status });
  if (error) throw new Error(error.message);
}

/** Supprime definitivement un membre (leaders). Refuse s'il a un historique protege. */
export async function deleteMember(memberId: string): Promise<void> {
  const { error } = await supabase.rpc('leader_delete_member', { p_member_id: memberId });
  if (error) throw new Error(error.message);
}

/** Accepte ou refuse une inscription en attente (leaders). Un refus supprime le compte. */
export async function reviewSignup(memberId: string, accept: boolean): Promise<void> {
  const { error } = await supabase.rpc('leader_review_signup', { p_member_id: memberId, p_accept: accept });
  if (error) throw new Error(error.message);
}