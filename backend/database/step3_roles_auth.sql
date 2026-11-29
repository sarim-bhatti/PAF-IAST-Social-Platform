-- Step 3: align roles with the project report and add the audit log table.
-- Safe to run more than once.

USE paf_iast_social;

UPDATE roles SET name = 'society_rep',
  description = 'Manages own society events and announcements'
  WHERE name = 'society_admin';

UPDATE roles SET name = 'facility_admin',
  description = 'Manages sports facilities and discussion rooms'
  WHERE name = 'staff';

INSERT IGNORE INTO roles (name, description) VALUES
  ('mess_manager', 'Updates cafeteria and hostel mess menus'),
  ('home_food_coordinator', 'Registers home food providers (Phase 2)');

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  action VARCHAR(60) NOT NULL,
  target_type VARCHAR(40) NULL,
  target_id INT UNSIGNED NULL,
  details VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_user (user_id),
  INDEX idx_audit_created (created_at),
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;