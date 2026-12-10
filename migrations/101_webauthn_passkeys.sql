CREATE TABLE IF NOT EXISTS aut_passkey_credentials (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  utilisateurId INT UNSIGNED NOT NULL,
  credentialId VARCHAR(1024) NOT NULL,
  publicKey LONGBLOB NOT NULL,
  counter BIGINT UNSIGNED NOT NULL DEFAULT 0,
  transports TEXT NULL,
  deviceType VARCHAR(32) NOT NULL,
  backedUp BOOLEAN NOT NULL DEFAULT FALSE,
  createdAt DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_aut_passkey_credentials_credentialId (credentialId),
  KEY idx_aut_passkey_credentials_utilisateurId (utilisateurId),
  CONSTRAINT fk_aut_passkey_credentials_utilisateur
    FOREIGN KEY (utilisateurId) REFERENCES aut_utilisateurs (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

CREATE TABLE IF NOT EXISTS aut_passkey_challenges (
  id CHAR(36) NOT NULL,
  utilisateurId INT UNSIGNED NULL,
  challenge VARCHAR(255) NOT NULL,
  purpose ENUM('registration', 'authentication') NOT NULL,
  expiresAt DATETIME NOT NULL,
  createdAt DATETIME NOT NULL,
  PRIMARY KEY (id),
  KEY idx_aut_passkey_challenges_expiresAt (expiresAt),
  CONSTRAINT fk_aut_passkey_challenges_utilisateur
    FOREIGN KEY (utilisateurId) REFERENCES aut_utilisateurs (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;
