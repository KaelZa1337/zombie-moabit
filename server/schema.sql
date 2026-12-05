CREATE TABLE IF NOT EXISTS accounts (
 id uuid PRIMARY KEY, username text UNIQUE NOT NULL, password_hash text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash text PRIMARY KEY, account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS saves (
 account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 slot text NOT NULL, revision integer NOT NULL CHECK (revision > 0),
 payload jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(account_id,slot)
);

CREATE TABLE IF NOT EXISTS friendships (
 sender uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 recipient uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 accepted boolean NOT NULL DEFAULT false,
 CHECK(sender <> recipient), PRIMARY KEY(sender,recipient)
);
CREATE UNIQUE INDEX IF NOT EXISTS friendships_pair ON friendships(LEAST(sender,recipient),GREATEST(sender,recipient));
CREATE TABLE IF NOT EXISTS lobbies (
 id uuid PRIMARY KEY, owner uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS lobby_members (
 lobby_id uuid NOT NULL REFERENCES lobbies(id) ON DELETE CASCADE,
 account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 accepted boolean NOT NULL DEFAULT false, PRIMARY KEY(lobby_id,account_id)
);

CREATE TABLE IF NOT EXISTS lobby_worlds (
 lobby_id uuid PRIMARY KEY REFERENCES lobbies(id) ON DELETE CASCADE,
 payload jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lobby_characters (
 lobby_id uuid NOT NULL REFERENCES lobbies(id) ON DELETE CASCADE,
 account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 payload jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(lobby_id,account_id)
);
