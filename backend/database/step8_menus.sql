-- Step 9: cafeteria and hostel mess menus
USE paf_iast_social;

CREATE TABLE IF NOT EXISTS outlets (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  type ENUM('cafeteria', 'mess') NOT NULL,
  name VARCHAR(100) NOT NULL,
  timings VARCHAR(100) NULL,            -- plain text, e.g. "8am - 10pm"
  contact VARCHAR(100) NULL,
  delivery_url VARCHAR(255) NULL,       -- official delivery link (https only)
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  menu_updated_at TIMESTAMP NULL,       -- shown to students as "Last updated"
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_outlet_name (name)
) ENGINE=InnoDB;

-- Items are never deleted: a manager switches them off (is_available = 0).
CREATE TABLE IF NOT EXISTS menu_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  outlet_id INT UNSIGNED NOT NULL,
  category VARCHAR(60) NOT NULL,
  name VARCHAR(100) NOT NULL,
  price INT UNSIGNED NULL,              -- whole rupees
  day_of_week TINYINT UNSIGNED NULL,    -- 1 = Monday ... 7 = Sunday, NULL = every day (mess only)
  meal ENUM('breakfast', 'lunch', 'dinner') NULL,   -- mess only
  is_available TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_items_outlet (outlet_id),
  CONSTRAINT fk_items_outlet FOREIGN KEY (outlet_id) REFERENCES outlets (id)
) ENGINE=InnoDB;

-- SAMPLE DATA ONLY. Replace the names with the real PAF-IAST cafeterias and mess
-- from the Manage menus page once they are confirmed.
INSERT IGNORE INTO outlets (type, name, timings, menu_updated_at) VALUES
  ('cafeteria', 'Sample Cafeteria', '8:00 am - 10:00 pm', NOW()),
  ('mess', 'Sample Hostel Mess', 'Breakfast, lunch and dinner', NOW());

INSERT INTO menu_items (outlet_id, category, name, price)
SELECT o.id, 'Sample category', 'Sample item 1', 100 FROM outlets o
WHERE o.name = 'Sample Cafeteria' AND NOT EXISTS (SELECT 1 FROM menu_items m WHERE m.outlet_id = o.id);

INSERT INTO menu_items (outlet_id, category, name, meal)
SELECT o.id, 'Sample', 'Sample breakfast', 'breakfast' FROM outlets o
WHERE o.name = 'Sample Hostel Mess' AND NOT EXISTS (SELECT 1 FROM menu_items m WHERE m.outlet_id = o.id);

INSERT INTO menu_items (outlet_id, category, name, meal)
SELECT o.id, 'Sample', 'Sample lunch', 'lunch' FROM outlets o
WHERE o.name = 'Sample Hostel Mess' AND (SELECT COUNT(*) FROM menu_items m WHERE m.outlet_id = o.id) = 1;

INSERT INTO menu_items (outlet_id, category, name, meal)
SELECT o.id, 'Sample', 'Sample dinner', 'dinner' FROM outlets o
WHERE o.name = 'Sample Hostel Mess' AND (SELECT COUNT(*) FROM menu_items m WHERE m.outlet_id = o.id) = 2;