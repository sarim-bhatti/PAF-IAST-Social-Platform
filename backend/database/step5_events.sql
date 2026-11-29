-- Step 5: societies, events and event registrations
USE paf_iast_social;

CREATE TABLE IF NOT EXISTS societies (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  description VARCHAR(500) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Which users represent which society
CREATE TABLE IF NOT EXISTS society_reps (
  society_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (society_id, user_id),
  CONSTRAINT fk_sr_society FOREIGN KEY (society_id) REFERENCES societies (id),
  CONSTRAINT fk_sr_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS events (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  society_id INT UNSIGNED NOT NULL,
  title VARCHAR(150) NOT NULL,
  description VARCHAR(1000) NULL,
  venue VARCHAR(150) NOT NULL,
  starts_at DATETIME NOT NULL,          -- Pakistan time
  capacity INT UNSIGNED NULL,           -- NULL means unlimited
  status ENUM('published', 'cancelled') NOT NULL DEFAULT 'published',
  created_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_events_start (starts_at),
  CONSTRAINT fk_events_society FOREIGN KEY (society_id) REFERENCES societies (id),
  CONSTRAINT fk_events_creator FOREIGN KEY (created_by) REFERENCES users (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS event_registrations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  event_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  status ENUM('registered', 'cancelled') NOT NULL DEFAULT 'registered',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  cancelled_at TIMESTAMP NULL,
  -- One registration per student per event (cancelled rows are reused)
  UNIQUE KEY uq_event_user (event_id, user_id),
  INDEX idx_reg_user (user_id),
  CONSTRAINT fk_reg_event FOREIGN KEY (event_id) REFERENCES events (id),
  CONSTRAINT fk_reg_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB;

-- Sample societies (change to real ones later)
INSERT IGNORE INTO societies (name, description) VALUES
  ('Computing Society', 'Workshops, hackathons and tech talks.'),
  ('Sports Society', 'Tournaments and fitness activities.');