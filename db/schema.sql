-- NULLGATE Cloudflare D1 (SQLite) Database Schema
-- Normalized schema for stealth VLESS REALITY subscription platform

PRAGMA foreign_keys = ON;

-- 1. Users table
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  sub_token TEXT UNIQUE NOT NULL,
  plan_type TEXT NOT NULL CHECK (plan_type IN ('1m', '3m', 'custom')),
  expires_at INTEGER NOT NULL,
  is_banned INTEGER NOT NULL DEFAULT 0 CHECK (is_banned IN (0, 1)),
  ban_reason TEXT,
  bound_code_id TEXT REFERENCES activation_codes(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  last_sub_fetch_at INTEGER,
  server_limit INTEGER NOT NULL DEFAULT 30 CHECK (server_limit BETWEEN 1 AND 150),
  preferred_countries TEXT,
  happ_announce TEXT,
  sub_salt INTEGER NOT NULL DEFAULT 0,
  tier_tag TEXT NOT NULL DEFAULT 'standard',
  admin_note TEXT,
  paused_remaining_seconds INTEGER,
  sub_fetch_count INTEGER NOT NULL DEFAULT 0,
  recent_ips_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_users_expires_at ON users (expires_at);
CREATE INDEX IF NOT EXISTS idx_users_is_banned ON users (is_banned);
CREATE INDEX IF NOT EXISTS idx_users_bound_code_id ON users (bound_code_id);

-- 2. Activation codes table
-- Once redeemed, permanently bound to redeemed_by_user_id (visible ONLY in Admin endpoints)
CREATE TABLE IF NOT EXISTS activation_codes (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  plan_type TEXT NOT NULL CHECK (plan_type IN ('1m', '3m', 'custom')),
  duration_seconds INTEGER NOT NULL CHECK (duration_seconds > 0),
  batch_label TEXT,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'redeemed', 'revoked')),
  redeemed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  redeemed_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_activation_codes_status ON activation_codes (status);
CREATE INDEX IF NOT EXISTS idx_activation_codes_batch_label ON activation_codes (batch_label);
CREATE INDEX IF NOT EXISTS idx_activation_codes_redeemed_by ON activation_codes (redeemed_by_user_id);

-- 3. Verified stealth VLESS REALITY servers table
CREATE TABLE IF NOT EXISTS servers (
  id TEXT PRIMARY KEY,
  fingerprint_hash TEXT UNIQUE NOT NULL,
  country_code TEXT NOT NULL,
  country_name TEXT NOT NULL,
  flag TEXT NOT NULL,
  remark TEXT NOT NULL,
  protocol TEXT NOT NULL,
  address TEXT NOT NULL,
  port INTEGER NOT NULL CHECK (port BETWEEN 1 AND 65535),
  ping_ms INTEGER NOT NULL CHECK (ping_ms >= 0),
  ru_verified INTEGER NOT NULL DEFAULT 1 CHECK (ru_verified IN (0, 1)),
  gemini_verified INTEGER NOT NULL DEFAULT 1 CHECK (gemini_verified IN (0, 1)),
  source_name TEXT,
  raw_params_json TEXT NOT NULL,
  injected_xray_json TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  checked_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_servers_active_ping ON servers (is_active, ping_ms);
CREATE INDEX IF NOT EXISTS idx_servers_country ON servers (country_code, is_active);
CREATE INDEX IF NOT EXISTS idx_servers_verified ON servers (is_active, ru_verified, gemini_verified, ping_ms);

-- 4. User <-> Admin support chat messages table
CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender TEXT NOT NULL CHECK (sender IN ('user', 'admin')),
  message TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_user_created ON chat_messages (user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_chat_messages_unread ON chat_messages (sender, is_read, created_at);

-- 5. Platform key-value settings table
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Seed initial platform settings
INSERT OR IGNORE INTO settings (key, value) VALUES
  ('ggsel_url_1m', 'https://ggsel.net/'),
  ('ggsel_url_3m', 'https://ggsel.net/'),
  ('last_scan_at', '0'),
  ('last_scan_stats', '{"scanned":0,"verified":0,"active":0,"ru_verified":0,"gemini_verified":0,"status":"pending"}');
