-- 0002_auth.sql (CL-003): owner sessions and the one-time sign-in hand-off (docs/cloud/DATABASE_DESIGN.md §5,
-- docs/cloud/AUTHENTICATION.md §4–5). Rows are written only after GitHub confirmed the owner's numeric id.

CREATE TABLE sessions (
  id           TEXT PRIMARY KEY CHECK (length(id) = 26),
  label        TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 60),
  refresh_hash TEXT NOT NULL UNIQUE CHECK (length(refresh_hash) = 64),
  key_jwk      TEXT NOT NULL CHECK (length(key_jwk) <= 512 AND json_valid(key_jwk)),
  created_at   INTEGER NOT NULL CHECK (typeof(created_at) = 'integer'),
  last_used_at INTEGER NOT NULL CHECK (typeof(last_used_at) = 'integer'),
  expires_at   INTEGER NOT NULL CHECK (typeof(expires_at) = 'integer' AND expires_at > created_at),
  revoked_at   INTEGER CHECK (revoked_at IS NULL OR typeof(revoked_at) = 'integer')
);

CREATE TABLE login_handoffs (
  code_hash  TEXT PRIMARY KEY CHECK (length(code_hash) = 64),
  challenge  TEXT NOT NULL CHECK (length(challenge) = 43),
  state_hash TEXT NOT NULL UNIQUE CHECK (length(state_hash) = 64),
  created_at INTEGER NOT NULL CHECK (typeof(created_at) = 'integer'),
  expires_at INTEGER NOT NULL CHECK (typeof(expires_at) = 'integer' AND expires_at > created_at),
  used_at    INTEGER CHECK (used_at IS NULL OR typeof(used_at) = 'integer')
);
