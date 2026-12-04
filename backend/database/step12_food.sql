-- Step 12: home food group orders (no payments, only records)
USE paf_iast_social;

CREATE TABLE IF NOT EXISTS food_providers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL UNIQUE,
  display_name VARCHAR(100) NOT NULL,
  description VARCHAR(300) NULL,
  pickup_point VARCHAR(150) NOT NULL,
  status ENUM('pending','approved','rejected','suspended') NOT NULL DEFAULT 'pending',
  reviewed_by INT UNSIGNED NULL,
  reviewed_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_fp_user FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT fk_fp_reviewer FOREIGN KEY (reviewed_by) REFERENCES users (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS food_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  provider_id INT UNSIGNED NOT NULL,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(200) NULL,
  price INT UNSIGNED NULL,
  is_available TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_fi_provider (provider_id),
  CONSTRAINT fk_fi_provider FOREIGN KEY (provider_id) REFERENCES food_providers (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS food_groups (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  provider_id INT UNSIGNED NOT NULL,
  organiser_id INT UNSIGNED NOT NULL,
  title VARCHAR(120) NOT NULL,
  pickup_point VARCHAR(150) NOT NULL,
  cutoff_at DATETIME NOT NULL,                 -- Pakistan time
  max_members TINYINT UNSIGNED NOT NULL DEFAULT 6,
  status ENUM('open','closed','confirmed','completed','cancelled') NOT NULL DEFAULT 'open',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  -- Only one open group per organiser (NULL once the group is no longer open).
  open_key INT UNSIGNED GENERATED ALWAYS AS (CASE WHEN status = 'open' THEN organiser_id ELSE NULL END) STORED,
  UNIQUE KEY uq_one_open_group (open_key),
  INDEX idx_fg_status (status, cutoff_at),
  CONSTRAINT fk_fg_provider FOREIGN KEY (provider_id) REFERENCES food_providers (id),
  CONSTRAINT fk_fg_organiser FOREIGN KEY (organiser_id) REFERENCES users (id),
  CONSTRAINT chk_fg_size CHECK (max_members BETWEEN 2 AND 6)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS food_group_members (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  group_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  status ENUM('joined','left') NOT NULL DEFAULT 'joined',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_fgm (group_id, user_id),
  CONSTRAINT fk_fgm_group FOREIGN KEY (group_id) REFERENCES food_groups (id),
  CONSTRAINT fk_fgm_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB;

-- The name and price are copied here, so the history stays correct if the provider edits the menu later.
CREATE TABLE IF NOT EXISTS food_order_lines (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  group_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  item_id INT UNSIGNED NOT NULL,
  item_name VARCHAR(100) NOT NULL,
  unit_price INT UNSIGNED NULL,
  quantity TINYINT UNSIGNED NOT NULL,
  UNIQUE KEY uq_fol (group_id, user_id, item_id),
  CONSTRAINT fk_fol_group FOREIGN KEY (group_id) REFERENCES food_groups (id),
  CONSTRAINT fk_fol_user FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT fk_fol_item FOREIGN KEY (item_id) REFERENCES food_items (id)
) ENGINE=InnoDB;