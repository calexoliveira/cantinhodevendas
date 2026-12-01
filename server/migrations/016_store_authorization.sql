ALTER TABLE users ADD COLUMN can_create_store boolean NOT NULL DEFAULT false;

CREATE FUNCTION enforce_one_store_per_owner() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.owner_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.owner_id IS NOT DISTINCT FROM OLD.owner_id THEN
    RETURN NEW;
  END IF;
  PERFORM id FROM users WHERE id = NEW.owner_id FOR UPDATE;
  IF EXISTS (SELECT 1 FROM stores WHERE owner_id = NEW.owner_id) THEN
    RAISE EXCEPTION 'Cada usuário pode cadastrar apenas uma loja.'
      USING ERRCODE = '23505', CONSTRAINT = 'stores_one_per_owner';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER stores_one_per_owner
  BEFORE INSERT OR UPDATE OF owner_id ON stores
  FOR EACH ROW EXECUTE FUNCTION enforce_one_store_per_owner();
