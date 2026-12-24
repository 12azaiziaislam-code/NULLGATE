-- Migration 003: Freeze/Pause Subscriptions + Live Sync Telemetry & Multi-IP Share Radar
ALTER TABLE users ADD COLUMN paused_remaining_seconds INTEGER;
ALTER TABLE users ADD COLUMN sub_fetch_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN recent_ips_json TEXT;
