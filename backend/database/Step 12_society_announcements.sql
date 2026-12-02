-- Step 12: society announcements
USE paf_iast_social;

CREATE TABLE IF NOT EXISTS announcements (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  society_id INT UNSIGNED NOT NULL,
  title VARCHAR(150) NOT NULL,
  body VARCHAR(1000) NOT NULL,
  created_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ann_society (society_id, id),
  CONSTRAINT fk_ann_society FOREIGN KEY (society_id) REFERENCES societies (id) ON DELETE CASCADE,
  CONSTRAINT fk_ann_user FOREIGN KEY (created_by) REFERENCES users (id)
) ENGINE=InnoDB;