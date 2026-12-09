-- 0004_memory_sessions.sql (CL-004 security closure, D-56): owner sessions held only in the browser tab's memory.
-- The CL-003 design kept a refresh token and a device key in the browser's IndexedDB and stored the key's public
-- part here (key_jwk). The owner's credential-storage policy removes both from the browser: a session now lives in
-- the tab's memory only, with a rotating refresh token, short limits (4 h idle, 12 h absolute; src/config.ts) and
-- detection of a reused previous token (prev_refresh_hash). Sessions of the old design cannot be used by the new
-- protocol, so they are dropped: every device signs in again once. No personal record refers to a session.
-- login_handoffs is unchanged.

DROP TABLE sessions;

CREATE TABLE sessions (
  id                TEXT PRIMARY KEY CHECK (length(id) = 26),
  label             TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 60),
  refresh_hash      TEXT NOT NULL UNIQUE CHECK (length(refresh_hash) = 64),
  prev_refresh_hash TEXT CHECK (prev_refresh_hash IS NULL OR length(prev_refresh_hash) = 64),
  created_at        INTEGER NOT NULL CHECK (typeof(created_at) = 'integer'),
  last_used_at      INTEGER NOT NULL CHECK (typeof(last_used_at) = 'integer'),
  expires_at        INTEGER NOT NULL CHECK (typeof(expires_at) = 'integer' AND expires_at > created_at),
  revoked_at        INTEGER CHECK (revoked_at IS NULL OR typeof(revoked_at) = 'integer')
);
