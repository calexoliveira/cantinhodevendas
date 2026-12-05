CREATE TABLE sponsors (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
  logo_url text NOT NULL,
  website_url text,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
