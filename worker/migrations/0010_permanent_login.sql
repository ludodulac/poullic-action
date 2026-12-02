CREATE TABLE IF NOT EXISTS permanent_login_limits(ip_hash TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires_at INTEGER NOT NULL);
