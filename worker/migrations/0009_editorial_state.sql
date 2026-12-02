CREATE TABLE IF NOT EXISTS editorial_state (
 id INTEGER PRIMARY KEY CHECK(id=1),
 version INTEGER NOT NULL DEFAULT 1,
 state_json TEXT NOT NULL CHECK(json_valid(state_json))
);
