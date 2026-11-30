CREATE TABLE testimonials (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  subject_type text NOT NULL CHECK (subject_type IN ('store', 'product', 'service')),
  subject_name text NOT NULL,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  quote text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX testimonials_created_at_idx ON testimonials (created_at DESC, id DESC);
