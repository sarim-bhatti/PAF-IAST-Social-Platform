-- Step 14: facility admin can block hours (maintenance, events, exams ...)
USE paf_iast_social;

CREATE TABLE IF NOT EXISTS facility_blocks (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  facility_id INT UNSIGNED NOT NULL,
  block_date DATE NOT NULL,
  start_hour TINYINT UNSIGNED NOT NULL,   -- first blocked hour (10 = 10:00)
  end_hour TINYINT UNSIGNED NOT NULL,     -- the hour when the block ends (12 = free again from 12:00)
  reason VARCHAR(150) NOT NULL,
  created_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_block_facility_date (facility_id, block_date),
  CONSTRAINT fk_block_facility FOREIGN KEY (facility_id) REFERENCES facilities (id),
  CONSTRAINT fk_block_user FOREIGN KEY (created_by) REFERENCES users (id),
  CONSTRAINT chk_block_hours CHECK (start_hour < end_hour AND end_hour <= 24)
) ENGINE=InnoDB;