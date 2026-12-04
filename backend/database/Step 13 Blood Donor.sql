-- Step 11: blood donor directory (opt-in, no names in the directory, phone only after acceptance)
USE paf_iast_social;

CREATE TABLE IF NOT EXISTS blood_donors (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL UNIQUE,
  blood_group ENUM('A+','A-','B+','B-','AB+','AB-','O+','O-') NOT NULL,
  phone VARCHAR(20) NULL,                    -- cleared when the donor withdraws or is removed
  is_available TINYINT(1) NOT NULL DEFAULT 1,
  status ENUM('active','withdrawn','removed') NOT NULL DEFAULT 'active',
  consent_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_donor_group (blood_group, status, is_available),
  CONSTRAINT fk_donor_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS blood_requests (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  requester_id INT UNSIGNED NOT NULL,
  donor_id INT UNSIGNED NOT NULL,            -- blood_donors.id
  blood_group ENUM('A+','A-','B+','B-','AB+','AB-','O+','O-') NOT NULL,
  message VARCHAR(200) NULL,
  status ENUM('pending','accepted','declined','cancelled') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  responded_at TIMESTAMP NULL,
  -- One pending request per requester and donor at a time.
  pending_key VARCHAR(40) GENERATED ALWAYS AS (
    CASE WHEN status = 'pending' THEN CONCAT(requester_id, '-', donor_id) ELSE NULL END
  ) STORED,
  UNIQUE KEY uq_pending_request (pending_key),
  INDEX idx_req_requester (requester_id, created_at),
  INDEX idx_req_donor (donor_id, status),
  CONSTRAINT fk_req_requester FOREIGN KEY (requester_id) REFERENCES users (id),
  CONSTRAINT fk_req_donor FOREIGN KEY (donor_id) REFERENCES blood_donors (id)
) ENGINE=InnoDB;