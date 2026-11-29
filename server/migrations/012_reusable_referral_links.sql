CREATE TABLE referral_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  referral_code text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO referral_links (referrer_id, referral_code, created_at)
SELECT DISTINCT ON (referrer_id) referrer_id, referral_code, created_at
FROM referrals
WHERE referral_code IS NOT NULL
ORDER BY referrer_id, created_at;

ALTER TABLE referrals DROP CONSTRAINT IF EXISTS referrals_referral_code_key;
DROP INDEX IF EXISTS referrals_referral_code_idx;
CREATE INDEX referrals_referral_code_idx ON referrals(referral_code);
