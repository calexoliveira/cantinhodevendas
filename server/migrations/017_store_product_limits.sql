ALTER TABLE stores
  ADD COLUMN product_limit integer NOT NULL DEFAULT 10
  CONSTRAINT stores_product_limit_min CHECK (product_limit >= 10);

UPDATE users u
SET account_type = 'merchant'
WHERE u.account_type <> 'merchant'
  AND EXISTS (SELECT 1 FROM stores s WHERE s.owner_id = u.id);

CREATE FUNCTION enforce_store_product_limit() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  configured_limit integer;
  current_count integer;
BEGIN
  IF NEW.store_id IS NULL OR (TG_OP = 'UPDATE' AND NEW.store_id IS NOT DISTINCT FROM OLD.store_id) THEN
    RETURN NEW;
  END IF;

  SELECT product_limit INTO configured_limit
  FROM stores
  WHERE id = NEW.store_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(*)::int INTO current_count
  FROM products
  WHERE store_id = NEW.store_id;

  IF current_count >= configured_limit THEN
    RAISE EXCEPTION 'Limite de % produtos atingido para esta loja.', configured_limit
      USING ERRCODE = '23514', CONSTRAINT = 'products_store_product_limit_check';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER products_store_product_limit
  BEFORE INSERT OR UPDATE OF store_id ON products
  FOR EACH ROW EXECUTE FUNCTION enforce_store_product_limit();
