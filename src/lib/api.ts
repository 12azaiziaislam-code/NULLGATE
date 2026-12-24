export interface PublicCountryStat {
  country_code: string;
  country_name: string;
  flag: string;
  count: number;
  min_ping_ms: number;
}

export interface PublicStatsResponse {
  active_servers: number;
  avg_ping_ms: number | null;
  countries: PublicCountryStat[];
  last_scan_at: number;
  ggsel_url_1m: string;
  ggsel_url_3m: string;
}

export interface RedeemResponse {
  success?: boolean;
  redirect?: string;
  isNew?: boolean;
  error?: string;
  ban_reason?: string | null;
}

export interface ProfileResponse {
  user: {
    id: string;
    plan_type: '1m' | '3m' | 'custom';
    expires_at: number;
    created_at: number;
    last_sub_fetch_at: number | null;
  };
  server_now: number;
  is_expired: boolean;
  is_banned: boolean;
  ban_reason: string | null;
  active_servers: number;
  unread_admin_messages: number;
  raw_sub_url: string;
  encrypted_happ_url: string;
}

export interface ChatMessage {
  id: number;
  user_id: string;
  sender: 'user' | 'admin';
  message: string;
  is_read: number;
  created_at: number;
}

export async function fetchPublicStats(): Promise<PublicStatsResponse> {
  const resp = await fetch('/api/public/stats', { credentials: 'include' });
  if (!resp.ok) throw new Error('Failed to load platform stats');
  return resp.json();
}

export async function redeemActivationCode(code: string): Promise<{ ok: boolean; status: number; data: RedeemResponse }> {
  const resp = await fetch('/api/auth/redeem', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ code }),
  });
  const data = (await resp.json().catch(() => ({ error: 'Network error' }))) as RedeemResponse;
  return { ok: resp.ok, status: resp.status, data };
}

export async function fetchProfile(): Promise<{ ok: boolean; status: number; data: ProfileResponse | null }> {
  const resp = await fetch('/api/profile', { credentials: 'include' });
  if (!resp.ok) return { ok: false, status: resp.status, data: null };
  return { ok: true, status: resp.status, data: (await resp.json()) as ProfileResponse };
}

export async function logoutUser(): Promise<void> {
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
}

export async function fetchProfileChat(): Promise<ChatMessage[]> {
  const resp = await fetch('/api/profile/chat', { credentials: 'include' });
  if (!resp.ok) throw new Error('Failed to load chat');
  const data = (await resp.json()) as { messages: ChatMessage[] };
  return data.messages ?? [];
}

export async function sendProfileChatMessage(message: string): Promise<ChatMessage> {
  const resp = await fetch('/api/profile/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ message }),
  });
  const data = (await resp.json().catch(() => ({}))) as { message?: ChatMessage; error?: string };
  if (!resp.ok || !data.message) {
    throw new Error(data.error || 'Failed to send message');
  }
  return data.message;
}
