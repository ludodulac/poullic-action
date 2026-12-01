CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, role TEXT NOT NULL CHECK(role IN ('member','admin')), active INTEGER NOT NULL DEFAULT 0 CHECK(active IN (0,1)));
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE TABLE pages (id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL, body_json TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','hidden','published')), version INTEGER NOT NULL DEFAULT 1);
CREATE TABLE documents (id TEXT PRIMARY KEY, object_key TEXT UNIQUE NOT NULL, title TEXT NOT NULL, visibility TEXT NOT NULL DEFAULT 'private' CHECK(visibility IN ('private','members','public')), status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published')), size_bytes INTEGER NOT NULL CHECK(size_bytes >= 0));
CREATE TABLE document_grants (document_id TEXT REFERENCES documents(id) ON DELETE CASCADE, user_id TEXT REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(document_id,user_id));
CREATE TABLE audit (id TEXT PRIMARY KEY, actor_id TEXT REFERENCES users(id), action TEXT NOT NULL, object_id TEXT, created_at INTEGER NOT NULL);
