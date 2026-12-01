CREATE TABLE contacts(id TEXT PRIMARY KEY, name TEXT NOT NULL, organization TEXT NOT NULL DEFAULT '', email TEXT, phone TEXT, category TEXT NOT NULL DEFAULT 'other', notes TEXT NOT NULL DEFAULT '', pole_id TEXT REFERENCES poles(id), created_by TEXT NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL);
CREATE TABLE interactions(id TEXT PRIMARY KEY,contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,kind TEXT NOT NULL CHECK(kind IN ('email','call','meeting','letter','other')),occurred_at TEXT NOT NULL,summary TEXT NOT NULL,follow_up TEXT,created_by TEXT NOT NULL REFERENCES users(id));
CREATE TABLE events(id TEXT PRIMARY KEY,title TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',starts_at TEXT NOT NULL,ends_at TEXT,pole_id TEXT REFERENCES poles(id),created_by TEXT NOT NULL REFERENCES users(id),kind TEXT NOT NULL DEFAULT 'meeting');
CREATE TABLE chronology(id TEXT PRIMARY KEY,title TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',occurred_on TEXT NOT NULL,source TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published')),created_by TEXT NOT NULL REFERENCES users(id));
CREATE INDEX interactions_contact ON interactions(contact_id,occurred_at);
CREATE INDEX events_date ON events(starts_at);
CREATE INDEX chronology_date ON chronology(occurred_on);
