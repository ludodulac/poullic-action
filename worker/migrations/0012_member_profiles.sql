ALTER TABLE users ADD COLUMN first_name TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN last_name TEXT NOT NULL DEFAULT '';
UPDATE users SET active=0 WHERE id='poullic-shared-visitor';
DELETE FROM sessions WHERE user_id='poullic-shared-visitor';
DELETE FROM invitations WHERE user_id='poullic-shared-visitor';
