-- Step 13A: home food group orders (no payments, no health data)
USE paf_iast_social;

CREATE TABLE IF NOT EXISTS home_food_providers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  display_name VARCHAR(80) NOT NULL,
  description VARCHAR(300) NOT NULL,
  pickup_point VARCHAR(120) NOT NULL,
  status ENUM('pending', 'approved', 'rejected', 'suspended') NOT NULL DEFAULT 'pending',
  review_note VARCHAR(200) NULL,
  reviewed_by INT UNSIGNED NULL,
  reviewed_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_hfp_user (user_id),
  INDEX idx_hfp_status (status),
  CONSTRAINT fk_hfp_user FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT fk_hfp_reviewer FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Items are never deleted (old orders point to them); a provider switches them off instead.
CREATE TABLE IF NOT EXISTS home_food_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  provider_id INT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL,
  description VARCHAR(200) NULL,
  price INT UNSIGNED NULL,
  is_available TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_hfi_provider (provider_id),
  CONSTRAINT fk_hfi_provider FOREIGN KEY (provider_id) REFERENCES home_food_providers (id)
) ENGINE=InnoDB;

-- cutoff_at is Pakistan wall-clock time, like events.starts_at.
-- open_owner is filled only while a group is open, and is UNIQUE: the database itself
-- guarantees that one student has at most one open group at a time.
CREATE TABLE IF NOT EXISTS food_groups (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organiser_id INT UNSIGNED NOT NULL,
  provider_id INT UNSIGNED NOT NULL,
  pickup_point VARCHAR(120) NOT NULL,
  cutoff_at DATETIME NOT NULL,
  max_people TINYINT UNSIGNED NOT NULL DEFAULT 6,
  status ENUM('open', 'closed', 'confirmed', 'completed', 'cancelled') NOT NULL DEFAULT 'open',
  open_owner INT UNSIGNED GENERATED ALWAYS AS (CASE WHEN status = 'open' THEN organiser_id ELSE NULL END) VIRTUAL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_fg_one_open (open_owner),
  INDEX idx_fg_status (status, cutoff_at),
  INDEX idx_fg_provider (provider_id),
  CONSTRAINT fk_fg_organiser FOREIGN KEY (organiser_id) REFERENCES users (id),
  CONSTRAINT fk_fg_provider FOREIGN KEY (provider_id) REFERENCES home_food_providers (id)
) ENGINE=InnoDB;

-- A person who leaves keeps their row (status 'left'), so history is never lost.
CREATE TABLE IF NOT EXISTS food_group_members (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  group_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  status ENUM('joined', 'left') NOT NULL DEFAULT 'joined',
  joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  left_at TIMESTAMP NULL DEFAULT NULL,
  UNIQUE KEY uq_fgm_group_user (group_id, user_id),
  INDEX idx_fgm_user (user_id),
  CONSTRAINT fk_fgm_group FOREIGN KEY (group_id) REFERENCES food_groups (id),
  CONSTRAINT fk_fgm_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS food_group_lines (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  member_id INT UNSIGNED NOT NULL,
  item_id INT UNSIGNED NOT NULL,
  quantity TINYINT UNSIGNED NOT NULL,
  UNIQUE KEY uq_fgl_member_item (member_id, item_id),
  CONSTRAINT fk_fgl_member FOREIGN KEY (member_id) REFERENCES food_group_members (id),
  CONSTRAINT fk_fgl_item FOREIGN KEY (item_id) REFERENCES home_food_items (id)
) ENGINE=InnoDB;