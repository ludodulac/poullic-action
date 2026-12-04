-- Individual member credentials, separate from the administrator code.
CREATE TABLE member_credentials (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 password_salt TEXT NOT NULL,
 password_hash TEXT NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE TABLE member_activation_tokens (
 token_hash TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 purpose TEXT NOT NULL CHECK(purpose IN ('activate','reset')),
 expires_at INTEGER NOT NULL,
 UNIQUE(user_id,purpose)
);
CREATE INDEX member_activation_expiry ON member_activation_tokens(expires_at);
DELETE FROM invitations;
DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE role='member');
