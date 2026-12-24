-- Migration 002: Advanced Per-User & Bulk Subscription Controls
ALTER TABLE users ADD COLUMN server_limit INTEGER NOT NULL DEFAULT 30;
ALTER TABLE users ADD COLUMN preferred_countries TEXT;
ALTER TABLE users ADD COLUMN happ_announce TEXT;
ALTER TABLE users ADD COLUMN sub_salt INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN tier_tag TEXT NOT NULL DEFAULT 'standard';
ALTER TABLE users ADD COLUMN admin_note TEXT;
