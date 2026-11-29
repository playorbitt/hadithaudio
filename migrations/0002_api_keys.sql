-- API keys: developers request a key at /api-key, the owner approves at /admin/keys
CREATE TABLE IF NOT EXISTS api_keys (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  name TEXT, email TEXT, app TEXT, purpose TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL, decided_at TEXT,
  ip_hash TEXT, country TEXT,
  requests INTEGER NOT NULL DEFAULT 0, last_used TEXT
);
CREATE INDEX IF NOT EXISTS api_keys_ip ON api_keys (ip_hash, created_at);
