-- Local rate limits for the individual member endpoints (not the admin code).
CREATE TABLE member_auth_limits (
 key_hash TEXT PRIMARY KEY,
 attempts INTEGER NOT NULL,
 expires_at INTEGER NOT NULL
);
CREATE INDEX member_auth_limit_expiry ON member_auth_limits(expires_at);
