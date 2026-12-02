-- Step 11: event registration deadline, external link and eligibility
USE paf_iast_social;

ALTER TABLE events
  ADD COLUMN registration_deadline DATETIME NULL AFTER starts_at,
  ADD COLUMN external_url VARCHAR(300) NULL AFTER registration_deadline,
  ADD COLUMN eligibility VARCHAR(150) NULL AFTER external_url;