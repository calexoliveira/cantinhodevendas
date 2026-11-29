-- Create a new stores table without the UNIQUE constraint on owner_id
-- Then migrate data from the old table

CREATE TABLE stores_new (
  id text PRIMARY KEY,
  owner_id uuid REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  address text NOT NULL DEFAULT '',
  logo text,
  website text,
  social_links text[] NOT NULL DEFAULT '{}',
  is_approved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX stores_new_owner_id_idx ON stores_new(owner_id);

-- Migrate data from old table
INSERT INTO stores_new SELECT id, owner_id, name, address, logo, website, social_links, is_approved, COALESCE(created_at, now()) FROM stores;

-- Drop old table and rename new one
DROP TABLE stores CASCADE;
ALTER TABLE stores_new RENAME TO stores;

-- Recreate the foreign key constraint in products table
ALTER TABLE products ADD CONSTRAINT products_store_id_fkey FOREIGN KEY (store_id) REFERENCES stores(id);

