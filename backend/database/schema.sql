-- PAF-IAST Social Platform: database schema (Step 1: foundation tables)
-- More tables are added module by module.

CREATE DATABASE IF NOT EXISTS paf_iast_social
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE paf_iast_social;

CREATE TABLE IF NOT EXISTS roles (
  id TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(30) NOT NULL UNIQUE,
  description VARCHAR(255) NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  role_id TINYINT UNSIGNED NOT NULL,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  registration_no VARCHAR(30) NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,        -- never the real password
  phone VARCHAR(20) NULL,
  status ENUM('pending', 'active', 'suspended') NOT NULL DEFAULT 'pending',
  is_verified TINYINT(1) NOT NULL DEFAULT 0,  -- set to 1 only by an admin
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles (id)
) ENGINE=InnoDB;

INSERT IGNORE INTO roles (name, description) VALUES
  ('student', 'Verified PAF-IAST student'),
  ('society_rep', 'Manages own society events and announcements'),
  ('facility_admin', 'Manages sports facilities and discussion rooms'),
  ('admin', 'Platform administrator'),
  ('mess_manager', 'Updates cafeteria and hostel mess menus'),
  ('home_food_coordinator', 'Registers home food providers (Phase 2)');