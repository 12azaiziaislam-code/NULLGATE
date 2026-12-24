import type { ChatMessage } from './api';

export type UserTierTag = 'standard' | 'vip' | 'trial' | 'reseller';

export interface AvailableCountryOption {
  country_code: string;
  country_name: string;
  count: number;
  min_ping_ms: number;
}

export interface AdminUser {
  id: string;
  sub_token: string;
  plan_type: '1m' | '3m' | 'custom';
  expires_at: number;
  is_banned: number;
  ban_reason: string | null;
  bound_code_id: string | null;
  created_at: number;
  last_sub_fetch_at: number | null;
  server_limit: number;
  preferred_countries: string[];
  happ_announce: string | null;
  sub_salt: number;
  tier_tag: UserTierTag;
  admin_note: string | null;
  paused_remaining_seconds: number | null;
  sub_fetch_count: number;
  unique_ips_24h: number;
  bound_code: string | null;
  code_redeemed_at: number | null;
  code_batch_label: string | null;
  unread_count: number;
  status: 'active' | 'expired' | 'banned' | 'paused';
}

export interface UserSubPreview {
  user_id: string;
  happ_title: string;
  happ_announce: string;
  raw_sub_url: string;
  encrypted_happ_url: string;
  server_count: number;
  servers: Array<{
    id: string;
    country_code: string;
    country_name: string;
    remark: string;
    port: number;
    protocol: string;
    ping_ms: number;
  }>;
}

export type BulkScope = 'selected' | 'all' | 'active' | 'expired' | 'banned' | 'vip';
export type BulkActionType =
  | 'broadcast_chat'
  | 'set_announce'
  | 'set_server_limit'
  | 'adjust_duration'
  | 'set_tier'
  | 'shuffle_nodes'
  | 'ban'
  | 'unban'
  | 'freeze'
  | 'unfreeze'
  | 'delete';

export interface AdminCode {
  id: string;
  code: string;
  plan_type: '1m' | '3m' | 'custom';
  duration_seconds: number;
  batch_label: string | null;
  status: 'available' | 'redeemed' | 'revoked';
  redeemed_by_user_id: string | null;
  redeemed_at: number | null;
  created_at: number;
  user_expires_at: number | null;
  user_is_banned: number | null;
}

export interface AdminSourceEntry {
  id: string;
  name: string;
  url: string;
  tier: 'russia_priority' | 'global_pool';
  enabled: boolean;
  priority: number;
  notes?: string;
}

export interface WorkflowRunInfo {
  id: number;
  status: string;
  conclusion: string | null;
  event: string;
  created_at: string;
  updated_at: string;
  html_url: string;
}

export interface AdminServer {
  id: string;
  fingerprint_hash: string;
  country_code: string;
  country_name: string;
  flag: string;
  remark: string;
  protocol: string;
  address: string;
  port: number;
  ping_ms: number;
  ru_verified: number;
  gemini_verified: number;
  source_name: string | null;
  raw_params_json: string;
  injected_xray_json: string;
  is_active: number;
  checked_at: number;
}

export interface AdminSettings {
  ggsel_url_1m: string;
  ggsel_url_3m: string;
  sub_relay_url: string;
  last_scan_at: number;
  last_scan_stats: Record<string, unknown> | null;
}

async function reqJson<T>(url: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    ...init,
  });
  const data = (await resp.json().catch(() => ({}))) as T & { error?: string };
  if (!resp.ok) {
    throw new Error(data.error || `Request failed (HTTP ${resp.status})`);
  }
  return data;
}

export const adminApi = {
  login: (password: string) =>
    reqJson<{ success: boolean }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  logout: () => reqJson<{ success: boolean }>('/api/admin/logout', { method: 'POST' }),

  me: async (): Promise<boolean> => {
    const resp = await fetch('/api/admin/me', { credentials: 'include' });
    return resp.ok;
  },

  getUsers: () =>
    reqJson<{
      server_now: number;
      users: AdminUser[];
      available_countries: AvailableCountryOption[];
    }>('/api/admin/users'),

  updateUserControls: (
    id: string,
    payload: {
      server_limit?: number;
      preferred_countries?: string[];
      happ_announce?: string | null;
      tier_tag?: UserTierTag;
      admin_note?: string | null;
    }
  ) =>
    reqJson<{
      success: boolean;
      id: string;
      server_limit: number;
      preferred_countries: string[];
      happ_announce: string | null;
      tier_tag: UserTierTag;
      admin_note: string | null;
    }>(`/api/admin/users/${encodeURIComponent(id)}/controls`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  shuffleUserNodes: (id: string) =>
    reqJson<{ success: boolean; id: string; sub_salt: number }>(
      `/api/admin/users/${encodeURIComponent(id)}/shuffle`,
      { method: 'POST' }
    ),

  rotateUserToken: (id: string) =>
    reqJson<{ success: boolean; id: string; sub_token: string }>(
      `/api/admin/users/${encodeURIComponent(id)}/rotate-token`,
      { method: 'POST' }
    ),

  freezeUser: (id: string) =>
    reqJson<{
      success: boolean;
      id: string;
      paused: boolean;
      expires_at: number;
      paused_remaining_seconds: number | null;
    }>(`/api/admin/users/${encodeURIComponent(id)}/freeze`, { method: 'POST' }),

  previewUserSub: (id: string) =>
    reqJson<UserSubPreview>(`/api/admin/users/${encodeURIComponent(id)}/preview-sub`),

  createDirectUser: (payload: {
    plan_type: '1m' | '3m' | 'custom';
    days?: number;
    hours?: number;
    minutes?: number;
    server_limit?: number;
    preferred_countries?: string[];
    happ_announce?: string | null;
    tier_tag?: UserTierTag;
    admin_note?: string | null;
  }) =>
    reqJson<{
      success: boolean;
      user_id: string;
      bound_code: string;
      sub_token: string;
      expires_at: number;
      raw_sub_url: string;
      encrypted_happ_url: string;
    }>('/api/admin/users/create', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  runBulkUsers: (payload: {
    scope: BulkScope;
    user_ids?: string[];
    action: BulkActionType;
    message?: string;
    happ_announce?: string | null;
    server_limit?: number;
    preferred_countries?: string[];
    update_countries?: boolean;
    mode?: 'add' | 'subtract' | 'set_from_now';
    days?: number;
    hours?: number;
    minutes?: number;
    tier_tag?: UserTierTag;
    ban_reason?: string | null;
  }) =>
    reqJson<{ success: boolean; action: string; affected: number }>('/api/admin/users/bulk', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  banUser: (id: string, is_banned: boolean, ban_reason?: string) =>
    reqJson<{ success: boolean }>(`/api/admin/users/${encodeURIComponent(id)}/ban`, {
      method: 'PATCH',
      body: JSON.stringify({ is_banned, ban_reason }),
    }),

  updateDuration: (
    id: string,
    payload:
      | { quick_plan: '1m' | '3m' }
      | { mode: 'add' | 'subtract' | 'set_from_now'; days: number; hours: number; minutes: number }
  ) =>
    reqJson<{ success: boolean; expires_at: number; plan_type: string; server_now: number }>(
      `/api/admin/users/${encodeURIComponent(id)}/duration`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

  deleteUser: (id: string) =>
    reqJson<{ success: boolean }>(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getUnreadChats: () =>
    reqJson<{
      total_unread: number;
      by_user: Record<string, number>;
      threads: Array<{ user_id: string; unread_count: number; last_message_at: number }>;
    }>('/api/admin/chat/unread'),

  getChatThread: (userId: string) =>
    reqJson<{ user_id: string; messages: ChatMessage[] }>(
      `/api/admin/chat/${encodeURIComponent(userId)}`
    ),

  sendChatReply: (userId: string, message: string) =>
    reqJson<{ success: boolean; message: ChatMessage }>(
      `/api/admin/chat/${encodeURIComponent(userId)}`,
      {
        method: 'POST',
        body: JSON.stringify({ message }),
      }
    ),

  getCodes: (params?: { status?: string; plan_type?: string; batch_label?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.plan_type) qs.set('plan_type', params.plan_type);
    if (params?.batch_label) qs.set('batch_label', params.batch_label);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return reqJson<{
      server_now: number;
      counts: Record<string, number>;
      batches: string[];
      codes: AdminCode[];
    }>(`/api/admin/codes${suffix}`);
  },

  generateCodes: (payload: {
    plan_type: '1m' | '3m' | 'custom';
    count: number;
    custom_days?: number;
    custom_hours?: number;
    custom_minutes?: number;
    batch_label?: string;
    prefix?: string;
  }) =>
    reqJson<{
      success: boolean;
      count: number;
      batch_label: string;
      codes: Array<{ id: string; code: string; plan_type: string; duration_seconds: number }>;
    }>('/api/admin/codes/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteCode: (id: string) =>
    reqJson<{ success: boolean; action: string }>(`/api/admin/codes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getExportCodesUrl: (opts: { format: 'csv' | 'txt'; status: string; batch_label?: string }) => {
    const qs = new URLSearchParams();
    qs.set('format', opts.format);
    qs.set('status', opts.status);
    if (opts.batch_label) qs.set('batch_label', opts.batch_label);
    return `/api/admin/codes/export?${qs.toString()}`;
  },

  getSources: () =>
    reqJson<{
      repo: string;
      sha: string;
      sources: AdminSourceEntry[];
      workflow_available: boolean;
      workflow_runs: WorkflowRunInfo[];
    }>('/api/admin/sources'),

  saveSources: (sources: AdminSourceEntry[], commit_message?: string) =>
    reqJson<{
      success: boolean;
      sha: string;
      commit_sha: string;
      commit_url: string;
      sources: AdminSourceEntry[];
    }>('/api/admin/sources', {
      method: 'PUT',
      body: JSON.stringify({ sources, commit_message }),
    }),

  triggerScan: () =>
    reqJson<{ success: boolean; message: string }>('/api/admin/sources/trigger-scan', {
      method: 'POST',
    }),

  getServers: () => reqJson<{ count: number; servers: AdminServer[] }>('/api/admin/servers'),

  deleteServer: (id: string) =>
    reqJson<{ success: boolean }>(`/api/admin/servers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getSettings: () => reqJson<AdminSettings>('/api/admin/settings'),

  saveSettings: (payload: { ggsel_url_1m?: string; ggsel_url_3m?: string; sub_relay_url?: string }) =>
    reqJson<{ success: boolean }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};
