CREATE TABLE poles (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '');
CREATE TABLE pole_members (pole_id TEXT NOT NULL REFERENCES poles(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,PRIMARY KEY(pole_id,user_id));
CREATE TABLE tasks (id TEXT PRIMARY KEY,pole_id TEXT NOT NULL REFERENCES poles(id),title TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'todo' CHECK(status IN ('todo','doing','done')),priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high')),assignee_id TEXT REFERENCES users(id),due_date TEXT,created_by TEXT NOT NULL REFERENCES users(id),created_at INTEGER NOT NULL,version INTEGER NOT NULL DEFAULT 1);
CREATE INDEX tasks_pole_status ON tasks(pole_id,status);
CREATE INDEX tasks_assignee ON tasks(assignee_id);
