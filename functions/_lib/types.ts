export interface Env {
  DB: D1Database;
  ADMIN_PASSWORD: string;
  JWT_SECRET: string;
  INTERNAL_SYNC_SECRET: string;
  GITHUB_TOKEN?: string;
  GITHUB_PAT?: string;
  GITHUB_REPO?: string;
  SOURCECRAFT_TOKEN?: string;
  SOURCECRAFT_REPO?: string;
}

export interface UserSessionPayload {
  role: 'user';
  userId: string;
  subToken: string;
  iat: number;
  exp: number;
}

export interface AdminSessionPayload {
  role: 'admin';
  iat: number;
  exp: number;
}

export interface UserRow {
  id: string;
  sub_token: string;
  plan_type: '1m' | '3m' | 'custom';
  expires_at: number;
  is_banned: number;
  ban_reason: string | null;
  bound_code_id: string | null;
  created_at: number;
  last_sub_fetch_at: number | null;
  server_limit?: number;
  preferred_countries?: string | null;
  happ_announce?: string | null;
  sub_salt?: number;
  tier_tag?: string;
  admin_note?: string | null;
  paused_remaining_seconds?: number | null;
  sub_fetch_count?: number;
  recent_ips_json?: string | null;
}

export interface ActivationCodeRow {
  id: string;
  code: string;
  plan_type: '1m' | '3m' | 'custom';
  duration_seconds: number;
  batch_label: string | null;
  status: 'available' | 'redeemed' | 'revoked';
  redeemed_by_user_id: string | null;
  redeemed_at: number | null;
  created_at: number;
}

export interface ServerRow {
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

export interface ChatMessageRow {
  id: number;
  user_id: string;
  sender: 'user' | 'admin';
  message: string;
  is_read: number;
  created_at: number;
}

export interface SourceEntry {
  id: string;
  name: string;
  url: string;
  tier: 'russia_priority' | 'global_pool';
  enabled: boolean;
  priority: number;
  notes?: string;
}
