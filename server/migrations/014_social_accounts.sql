CREATE TABLE social_accounts (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('youtube')),
  provider_user_id text NOT NULL,
  linked_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, provider),
  UNIQUE (provider, provider_user_id)
);

CREATE INDEX social_accounts_provider_user_id_idx
  ON social_accounts(provider, provider_user_id);
