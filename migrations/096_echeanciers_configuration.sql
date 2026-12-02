CREATE TABLE IF NOT EXISTS ins_echeanciers (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nom VARCHAR(160) NOT NULL,
  anneeAcademiqueId INT UNSIGNED NOT NULL,
  montantInscription DECIMAL(15,0) NOT NULL DEFAULT 0,
  dateDebut DATE NOT NULL,
  seuilTresEnRetardJours INT UNSIGNED NOT NULL DEFAULT 30,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  statut ENUM('actif', 'inactif', 'archive') NOT NULL DEFAULT 'inactif',
  creeParId INT UNSIGNED NULL,
  createdAt DATETIME NOT NULL,
  updatedAt DATETIME NOT NULL,
  PRIMARY KEY (id),
  KEY idx_ins_echeanciers_annee_statut (anneeAcademiqueId, statut),
  CONSTRAINT fk_ins_echeanciers_annee FOREIGN KEY (anneeAcademiqueId)
    REFERENCES ins_annees_academiques (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_echeanciers_createur FOREIGN KEY (creeParId)
    REFERENCES aut_utilisateurs (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

CREATE TABLE IF NOT EXISTS ins_echeancier_versions (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  echeancierId INT UNSIGNED NOT NULL,
  version INT UNSIGNED NOT NULL,
  montantInscription DECIMAL(15,0) NOT NULL DEFAULT 0,
  dateDebut DATE NOT NULL,
  seuilTresEnRetardJours INT UNSIGNED NOT NULL DEFAULT 30,
  modifieParId INT UNSIGNED NULL,
  createdAt DATETIME NOT NULL,
  updatedAt DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ins_echeancier_version (echeancierId, version),
  CONSTRAINT fk_ins_echeancier_versions_echeancier FOREIGN KEY (echeancierId)
    REFERENCES ins_echeanciers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_echeancier_versions_acteur FOREIGN KEY (modifieParId)
    REFERENCES aut_utilisateurs (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

CREATE TABLE IF NOT EXISTS ins_echeancier_lignes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  echeancierId INT UNSIGNED NOT NULL,
  version INT UNSIGNED NOT NULL,
  niveauEtudeId INT UNSIGNED NOT NULL,
  moisConcerne CHAR(7) NOT NULL,
  montant DECIMAL(15,0) NOT NULL,
  dateLimite DATE NOT NULL,
  dateRecouvrement DATE NULL,
  createdAt DATETIME NOT NULL,
  updatedAt DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ins_echeancier_ligne_version (echeancierId, version, niveauEtudeId, moisConcerne),
  CONSTRAINT fk_ins_echeancier_lignes_echeancier FOREIGN KEY (echeancierId)
    REFERENCES ins_echeanciers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_echeancier_lignes_version FOREIGN KEY (echeancierId, version)
    REFERENCES ins_echeancier_versions (echeancierId, version) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_echeancier_lignes_niveau FOREIGN KEY (niveauEtudeId)
    REFERENCES ins_niveaux_etudes (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

CREATE TABLE IF NOT EXISTS ins_echeancier_affectations (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  echeancierId INT UNSIGNED NOT NULL,
  dossierEtudiantId INT UNSIGNED NOT NULL,
  version INT UNSIGNED NOT NULL,
  seuilTresEnRetardJours INT UNSIGNED NOT NULL DEFAULT 30,
  affecteParId INT UNSIGNED NULL,
  createdAt DATETIME NOT NULL,
  updatedAt DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ins_echeancier_affectation_version (echeancierId, dossierEtudiantId, version),
  CONSTRAINT fk_ins_echeancier_affectations_echeancier FOREIGN KEY (echeancierId)
    REFERENCES ins_echeanciers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_echeancier_affectations_dossier FOREIGN KEY (dossierEtudiantId)
    REFERENCES ins_dossiers_etudiants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_echeancier_affectations_acteur FOREIGN KEY (affecteParId)
    REFERENCES aut_utilisateurs (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

SET @colExists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ins_echeances' AND COLUMN_NAME = 'echeancierAffectationId'
);
SET @sql := IF(@colExists = 0,
  'ALTER TABLE `ins_echeances` ADD COLUMN `echeancierAffectationId` INT UNSIGNED NULL',
  'SELECT ''colonne echeancierAffectationId deja presente''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @colExists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ins_echeances' AND COLUMN_NAME = 'dateRecouvrement'
);
SET @sql := IF(@colExists = 0,
  'ALTER TABLE `ins_echeances` ADD COLUMN `dateRecouvrement` DATE NULL',
  'SELECT ''colonne dateRecouvrement deja presente''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idxExists := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ins_echeances'
    AND COLUMN_NAME = 'echeancierAffectationId' AND SEQ_IN_INDEX = 1
);
SET @sql := IF(@idxExists = 0,
  'ALTER TABLE `ins_echeances` ADD KEY `idx_ins_echeances_echeancier_affectation` (`echeancierAffectationId`)',
  'SELECT ''index echeancierAffectationId deja present''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @fkExists := (
  SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ins_echeances'
    AND COLUMN_NAME = 'echeancierAffectationId'
    AND REFERENCED_TABLE_NAME = 'ins_echeancier_affectations'
    AND REFERENCED_COLUMN_NAME = 'id'
);
SET @sql := IF(@fkExists = 0,
  'ALTER TABLE `ins_echeances` ADD CONSTRAINT `fk_ins_echeances_echeancier_affectation` FOREIGN KEY (`echeancierAffectationId`) REFERENCES `ins_echeancier_affectations` (`id`) ON DELETE RESTRICT',
  'SELECT ''contrainte echeancierAffectationId deja presente''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS ins_messages_vocaux (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  categorie ENUM('normal', 'recouvrement') NOT NULL,
  situation VARCHAR(40) NOT NULL,
  niveauEtudeId INT UNSIGNED NULL,
  contenu TEXT NOT NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  actif TINYINT(1) NOT NULL DEFAULT 1,
  modifieParId INT UNSIGNED NULL,
  createdAt DATETIME NOT NULL,
  updatedAt DATETIME NOT NULL,
  PRIMARY KEY (id),
  KEY idx_ins_messages_vocaux_recherche (categorie, situation, niveauEtudeId, actif),
  CONSTRAINT fk_ins_messages_vocaux_niveau FOREIGN KEY (niveauEtudeId)
    REFERENCES ins_niveaux_etudes (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_messages_vocaux_acteur FOREIGN KEY (modifieParId)
    REFERENCES aut_utilisateurs (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

CREATE TABLE IF NOT EXISTS ins_message_vocal_versions (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  messageVocalId INT UNSIGNED NOT NULL,
  version INT UNSIGNED NOT NULL,
  categorie ENUM('normal', 'recouvrement') NOT NULL,
  situation VARCHAR(40) NOT NULL,
  niveauEtudeId INT UNSIGNED NULL,
  contenu TEXT NOT NULL,
  actif TINYINT(1) NOT NULL,
  modifieParId INT UNSIGNED NULL,
  createdAt DATETIME NOT NULL,
  updatedAt DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ins_message_vocal_version (messageVocalId, version),
  CONSTRAINT fk_ins_message_vocal_versions_message FOREIGN KEY (messageVocalId)
    REFERENCES ins_messages_vocaux (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_message_vocal_versions_niveau FOREIGN KEY (niveauEtudeId)
    REFERENCES ins_niveaux_etudes (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_message_vocal_versions_acteur FOREIGN KEY (modifieParId)
    REFERENCES aut_utilisateurs (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

CREATE TABLE IF NOT EXISTS ins_diffusions_vocales (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  dossierEtudiantId INT UNSIGNED NOT NULL,
  messageVocalId INT UNSIGNED NULL,
  messageVersion INT UNSIGNED NULL,
  source ENUM('qr', 'hikvision') NOT NULL,
  referenceSource VARCHAR(100) NOT NULL,
  categorie ENUM('normal', 'recouvrement') NOT NULL,
  situation VARCHAR(40) NOT NULL,
  contenu TEXT NOT NULL,
  statut ENUM('selectionne', 'diffuse', 'echec') NOT NULL DEFAULT 'selectionne',
  erreur TEXT NULL,
  createdAt DATETIME NOT NULL,
  updatedAt DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ins_diffusion_source (source, referenceSource),
  KEY idx_ins_diffusions_dossier_date (dossierEtudiantId, createdAt),
  CONSTRAINT fk_ins_diffusions_vocales_dossier FOREIGN KEY (dossierEtudiantId)
    REFERENCES ins_dossiers_etudiants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_diffusions_vocales_message FOREIGN KEY (messageVocalId)
    REFERENCES ins_messages_vocaux (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

SET @idxExists := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ins_echeanciers'
    AND INDEX_NAME = 'idx_ins_echeanciers_annee_statut'
);
SET @sql := IF(@idxExists = 0,
  'ALTER TABLE `ins_echeanciers` ADD KEY `idx_ins_echeanciers_annee_statut` (`anneeAcademiqueId`, `statut`)',
  'SELECT ''index echeanciers deja present''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idxExists := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ins_messages_vocaux'
    AND INDEX_NAME = 'idx_ins_messages_vocaux_recherche'
);
SET @sql := IF(@idxExists = 0,
  'ALTER TABLE `ins_messages_vocaux` ADD KEY `idx_ins_messages_vocaux_recherche` (`categorie`, `situation`, `niveauEtudeId`, `actif`)',
  'SELECT ''index messages vocaux deja present''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idxExists := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ins_diffusions_vocales'
    AND INDEX_NAME = 'idx_ins_diffusions_dossier_date'
);
SET @sql := IF(@idxExists = 0,
  'ALTER TABLE `ins_diffusions_vocales` ADD KEY `idx_ins_diffusions_dossier_date` (`dossierEtudiantId`, `createdAt`)',
  'SELECT ''index diffusions vocales deja present''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @fkExists := (
  SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ins_echeanciers'
    AND COLUMN_NAME = 'creeParId' AND REFERENCED_TABLE_NAME = 'aut_utilisateurs'
    AND REFERENCED_COLUMN_NAME = 'id'
);
SET @sql := IF(@fkExists = 0,
  'ALTER TABLE `ins_echeanciers` ADD CONSTRAINT `fk_ins_echeanciers_createur` FOREIGN KEY (`creeParId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL',
  'SELECT ''contrainte createur echeancier deja presente''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @fkExists := (
  SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ins_echeancier_versions'
    AND COLUMN_NAME = 'modifieParId' AND REFERENCED_TABLE_NAME = 'aut_utilisateurs'
    AND REFERENCED_COLUMN_NAME = 'id'
);
SET @sql := IF(@fkExists = 0,
  'ALTER TABLE `ins_echeancier_versions` ADD CONSTRAINT `fk_ins_echeancier_versions_acteur` FOREIGN KEY (`modifieParId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL',
  'SELECT ''contrainte acteur version deja presente''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @fkExists := (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'ins_echeancier_lignes'
    AND CONSTRAINT_NAME = 'fk_ins_echeancier_lignes_version' AND CONSTRAINT_TYPE = 'FOREIGN KEY'
);
SET @sql := IF(@fkExists = 0,
  'ALTER TABLE `ins_echeancier_lignes` ADD CONSTRAINT `fk_ins_echeancier_lignes_version` FOREIGN KEY (`echeancierId`, `version`) REFERENCES `ins_echeancier_versions` (`echeancierId`, `version`) ON DELETE RESTRICT',
  'SELECT ''contrainte version ligne deja presente''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @fkExists := (
  SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ins_echeancier_affectations'
    AND COLUMN_NAME = 'affecteParId' AND REFERENCED_TABLE_NAME = 'aut_utilisateurs'
    AND REFERENCED_COLUMN_NAME = 'id'
);
SET @sql := IF(@fkExists = 0,
  'ALTER TABLE `ins_echeancier_affectations` ADD CONSTRAINT `fk_ins_echeancier_affectations_acteur` FOREIGN KEY (`affecteParId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL',
  'SELECT ''contrainte acteur affectation deja presente''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @fkExists := (
  SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ins_messages_vocaux'
    AND COLUMN_NAME = 'modifieParId' AND REFERENCED_TABLE_NAME = 'aut_utilisateurs'
    AND REFERENCED_COLUMN_NAME = 'id'
);
SET @sql := IF(@fkExists = 0,
  'ALTER TABLE `ins_messages_vocaux` ADD CONSTRAINT `fk_ins_messages_vocaux_acteur` FOREIGN KEY (`modifieParId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL',
  'SELECT ''contrainte acteur message deja presente''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @fkExists := (
  SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ins_message_vocal_versions'
    AND COLUMN_NAME = 'niveauEtudeId' AND REFERENCED_TABLE_NAME = 'ins_niveaux_etudes'
    AND REFERENCED_COLUMN_NAME = 'id'
);
SET @sql := IF(@fkExists = 0,
  'ALTER TABLE `ins_message_vocal_versions` ADD CONSTRAINT `fk_ins_message_vocal_versions_niveau` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ins_niveaux_etudes` (`id`) ON DELETE RESTRICT',
  'SELECT ''contrainte niveau version message deja presente''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @fkExists := (
  SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ins_message_vocal_versions'
    AND COLUMN_NAME = 'modifieParId' AND REFERENCED_TABLE_NAME = 'aut_utilisateurs'
    AND REFERENCED_COLUMN_NAME = 'id'
);
SET @sql := IF(@fkExists = 0,
  'ALTER TABLE `ins_message_vocal_versions` ADD CONSTRAINT `fk_ins_message_vocal_versions_acteur` FOREIGN KEY (`modifieParId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL',
  'SELECT ''contrainte acteur version message deja presente''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
