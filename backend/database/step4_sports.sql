-- Step 4: facilities and reservations (sports first, library rooms reuse these tables)
USE paf_iast_social;

CREATE TABLE IF NOT EXISTS facilities (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  type ENUM('sports', 'library_room') NOT NULL,
  name VARCHAR(100) NOT NULL,
  location VARCHAR(150) NULL,
  description VARCHAR(255) NULL,
  open_hour TINYINT UNSIGNED NOT NULL DEFAULT 8,    -- first slot starts at this hour
  close_hour TINYINT UNSIGNED NOT NULL DEFAULT 22,  -- last slot ends at this hour
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_facility_name (type, name),
  CONSTRAINT chk_hours CHECK (open_hour < close_hour AND close_hour <= 24)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reservations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  facility_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  slot_date DATE NOT NULL,
  slot_hour TINYINT UNSIGNED NOT NULL,              -- 16 means 16:00 to 17:00
  status ENUM('confirmed', 'cancelled', 'completed') NOT NULL DEFAULT 'confirmed',
  cancelled_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  -- Is NULL for cancelled bookings, so a cancelled slot can be booked again.
  active_slot_key VARCHAR(40) GENERATED ALWAYS AS (
    CASE WHEN status IN ('confirmed', 'completed')
         THEN CONCAT(facility_id, '-', slot_date, '-', slot_hour)
         ELSE NULL END
  ) STORED,
  UNIQUE KEY uq_active_slot (active_slot_key),
  INDEX idx_res_user (user_id, slot_date),
  INDEX idx_res_facility_date (facility_id, slot_date),
  CONSTRAINT fk_res_facility FOREIGN KEY (facility_id) REFERENCES facilities (id),
  CONSTRAINT fk_res_user FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT chk_slot_hour CHECK (slot_hour BETWEEN 0 AND 23)
) ENGINE=InnoDB;

-- Sample facilities (change names to match the real campus)
INSERT IGNORE INTO facilities (type, name, location, open_hour, close_hour) VALUES
  ('sports', 'Badminton Court 1', 'Sports Complex', 8, 22),
  ('sports', 'Badminton Court 2', 'Sports Complex', 8, 22),
  ('sports', 'Futsal Ground', 'Sports Complex', 8, 22),
  ('sports', 'Table Tennis Room', 'Student Center', 8, 22);