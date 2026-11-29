ALTER TABLE stores ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX stores_owner_id_idx ON stores(owner_id);






