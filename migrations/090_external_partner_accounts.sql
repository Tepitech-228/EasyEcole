CREATE TABLE IF NOT EXISTS ext_partner_accounts (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  applicationId INT UNSIGNED NOT NULL,
  username VARCHAR(100) NOT NULL,
  passwordHash VARCHAR(255) NOT NULL,
  photoMimeType VARCHAR(50) NULL,
  photoData LONGTEXT NULL,
  tokenVersion INT UNSIGNED NOT NULL DEFAULT 0,
  createdAt DATETIME NULL,
  updatedAt DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ext_partner_accounts_application (applicationId),
  UNIQUE KEY uq_ext_partner_accounts_username (username),
  CONSTRAINT fk_ext_partner_accounts_application
    FOREIGN KEY (applicationId) REFERENCES ext_applications (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
