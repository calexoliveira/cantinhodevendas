-- Create referrals table to track customer referrals
-- Users can indicate/refer other potential customers

CREATE TABLE referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  referred_email text NOT NULL,
  referred_name text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'registered', 'completed', 'declined')),
  referral_code text UNIQUE,
  registered_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  registered_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX referrals_referrer_id_idx ON referrals(referrer_id);
CREATE INDEX referrals_referred_email_idx ON referrals(referred_email);
CREATE INDEX referrals_registered_user_id_idx ON referrals(registered_user_id);
CREATE INDEX referrals_status_idx ON referrals(status);
CREATE INDEX referrals_referral_code_idx ON referrals(referral_code);

-- Create referral rewards table to track benefits earned
CREATE TABLE referral_rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  referral_id uuid NOT NULL REFERENCES referrals(id) ON DELETE CASCADE,
  reward_type text NOT NULL CHECK (reward_type IN ('discount', 'bonus_points', 'feature_unlock')),
  reward_value numeric(10, 2) NOT NULL,
  reward_description text,
  claimed boolean NOT NULL DEFAULT false,
  claimed_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX referral_rewards_referrer_id_idx ON referral_rewards(referrer_id);
CREATE INDEX referral_rewards_referral_id_idx ON referral_rewards(referral_id);
CREATE INDEX referral_rewards_claimed_idx ON referral_rewards(claimed);

-- View for user referral statistics
CREATE VIEW user_referral_stats AS
SELECT
  r.referrer_id,
  COUNT(*) as total_referrals,
  COUNT(CASE WHEN r.status = 'pending' THEN 1 END) as pending_referrals,
  COUNT(CASE WHEN r.status = 'registered' THEN 1 END) as registered_referrals,
  COUNT(CASE WHEN r.status = 'completed' THEN 1 END) as completed_referrals,
  COUNT(CASE WHEN r.status = 'declined' THEN 1 END) as declined_referrals,
  COALESCE(SUM(CASE WHEN rw.claimed THEN rw.reward_value ELSE 0 END), 0) as total_rewards_claimed
FROM referrals r
LEFT JOIN referral_rewards rw ON rw.referral_id = r.id
GROUP BY r.referrer_id;
