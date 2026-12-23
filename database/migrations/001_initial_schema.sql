-- Migration initiale SQLite v1 — Digital Mind Creative Studio
-- Prévue pour la couche native Tauri 2 (Windows, macOS, Linux, Android, iOS)
-- Emplacement runtime : répertoire de données système via tauri::path::app_data_dir()

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_profiles (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  role_title TEXT NOT NULL,
  email TEXT,
  avatar_url TEXT,
  auth_method TEXT NOT NULL CHECK (auth_method IN ('pin', 'password', 'none')),
  credential_hash TEXT,
  credential_salt TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  primary_language TEXT NOT NULL DEFAULT 'fr',
  storage_path_label TEXT,
  default_format TEXT NOT NULL,
  autosave_enabled INTEGER NOT NULL DEFAULT 1,
  onboarding_completed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS brand_kits (
  id TEXT PRIMARY KEY,
  brand_name TEXT NOT NULL,
  tagline TEXT,
  voice_tone TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS brand_colors (
  id TEXT PRIMARY KEY,
  brand_kit_id TEXT NOT NULL REFERENCES brand_kits(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  hex TEXT NOT NULL,
  role TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS brand_fonts (
  id TEXT PRIMARY KEY,
  brand_kit_id TEXT NOT NULL REFERENCES brand_kits(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  family TEXT NOT NULL,
  usage TEXT NOT NULL,
  weights TEXT
);

CREATE TABLE IF NOT EXISTS brand_assets (
  id TEXT PRIMARY KEY,
  brand_kit_id TEXT NOT NULL REFERENCES brand_kits(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  file_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_label TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  client TEXT,
  description TEXT,
  deadline TEXT,
  status TEXT NOT NULL,
  tags_json TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL,
  priority TEXT NOT NULL,
  due_date TEXT,
  subtasks_json TEXT,
  attachments_json TEXT
);

CREATE TABLE IF NOT EXISTS designs (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  format_id TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  background_color TEXT NOT NULL,
  tags_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS design_elements (
  id TEXT PRIMARY KEY,
  design_id TEXT NOT NULL REFERENCES designs(id) ON DELETE CASCADE,
  z_index INTEGER NOT NULL,
  type TEXT NOT NULL,
  name TEXT NOT NULL,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS templates (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL,
  tags_json TEXT,
  favorite INTEGER NOT NULL DEFAULT 0,
  format_id TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  background_color TEXT NOT NULL,
  elements_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS carousel_projects (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  platform TEXT NOT NULL,
  format_id TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  brand_preset_id TEXT,
  show_page_number INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS carousel_slides (
  id TEXT PRIMARY KEY,
  carousel_id TEXT NOT NULL REFERENCES carousel_projects(id) ON DELETE CASCADE,
  slide_order INTEGER NOT NULL,
  title TEXT NOT NULL,
  background_color TEXT NOT NULL,
  elements_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inspiration_collections (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inspirations (
  id TEXT PRIMARY KEY,
  collection_id TEXT REFERENCES inspiration_collections(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  source TEXT NOT NULL,
  image_url TEXT,
  source_url TEXT,
  author TEXT,
  license TEXT,
  tags_json TEXT,
  notes TEXT,
  saved_offline INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  folder TEXT NOT NULL,
  kind TEXT NOT NULL,
  file_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  dimensions TEXT,
  tags_json TEXT,
  collection TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS content_campaigns (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  objective TEXT,
  start_date TEXT,
  end_date TEXT,
  status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS content_posts (
  id TEXT PRIMARY KEY,
  campaign_id TEXT REFERENCES content_campaigns(id) ON DELETE SET NULL,
  design_id TEXT REFERENCES designs(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  platform TEXT NOT NULL,
  format TEXT,
  series TEXT,
  scheduled_date TEXT,
  status TEXT NOT NULL,
  caption TEXT,
  hashtags TEXT
);

CREATE TABLE IF NOT EXISTS automation_rules (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL,
  trigger_label TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  requires_permission TEXT,
  action_type TEXT NOT NULL,
  last_run_at TEXT,
  run_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS automation_runs (
  id TEXT PRIMARY KEY,
  rule_id TEXT NOT NULL REFERENCES automation_rules(id) ON DELETE CASCADE,
  rule_name TEXT NOT NULL,
  status TEXT NOT NULL,
  summary TEXT,
  executed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS export_history (
  id TEXT PRIMARY KEY,
  item_title TEXT NOT NULL,
  kind TEXT NOT NULL,
  format TEXT NOT NULL,
  dimensions TEXT,
  quality INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS application_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS backups (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  size_kb INTEGER NOT NULL,
  checksum TEXT NOT NULL,
  created_at TEXT NOT NULL
);

INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (1, datetime('now'));
