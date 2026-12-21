-- Alignement du schéma avec le workflow du Pôle Évaluations.
SET @db := DATABASE();

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='ins_listes_notes_evaluation' AND COLUMN_NAME='dateLimiteDepot')=0,
  'ALTER TABLE `ins_listes_notes_evaluation` ADD COLUMN `dateLimiteDepot` DATETIME NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='ins_listes_notes_evaluation' AND COLUMN_NAME='dateEnvoi')=0,
  'ALTER TABLE `ins_listes_notes_evaluation` ADD COLUMN `dateEnvoi` DATETIME NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='ins_listes_notes_evaluation' AND COLUMN_NAME='dateValidation')=0,
  'ALTER TABLE `ins_listes_notes_evaluation` ADD COLUMN `dateValidation` DATETIME NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='ins_listes_notes_evaluation' AND COLUMN_NAME='motifRetour')=0,
  'ALTER TABLE `ins_listes_notes_evaluation` ADD COLUMN `motifRetour` TEXT NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='ins_listes_notes_evaluation' AND COLUMN_NAME='creeParId')=0,
  'ALTER TABLE `ins_listes_notes_evaluation` ADD COLUMN `creeParId` INT UNSIGNED NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='ins_listes_notes_evaluation' AND COLUMN_NAME='creeParRole')=0,
  'ALTER TABLE `ins_listes_notes_evaluation` ADD COLUMN `creeParRole` VARCHAR(50) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

ALTER TABLE `ins_listes_notes_evaluation`
  MODIFY COLUMN `statutGestion` ENUM('brouillon','publie','en_attente','retourne','valide','archive','annulee') NOT NULL DEFAULT 'brouillon';

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='ins_notes_evaluation' AND COLUMN_NAME='statutSpecial')=0,
  'ALTER TABLE `ins_notes_evaluation` ADD COLUMN `statutSpecial` ENUM(''ABSENT'',''DISPENSE'',''DEFAILLANT'') NULL DEFAULT NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='ins_bulletins' AND COLUMN_NAME='typeReleve')=0,
  'ALTER TABLE `ins_bulletins` ADD COLUMN `typeReleve` ENUM(''PROVISOIRE'',''OFFICIEL'') NOT NULL DEFAULT ''OFFICIEL''',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='ins_bulletins' AND COLUMN_NAME='version')=0,
  'ALTER TABLE `ins_bulletins` ADD COLUMN `version` VARCHAR(10) NOT NULL DEFAULT ''V1''',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='ins_bulletins' AND COLUMN_NAME='numeroUnique')=0,
  'ALTER TABLE `ins_bulletins` ADD COLUMN `numeroUnique` VARCHAR(100) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='ins_bulletins' AND COLUMN_NAME='qrCode')=0,
  'ALTER TABLE `ins_bulletins` ADD COLUMN `qrCode` VARCHAR(255) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='ins_bulletins' AND COLUMN_NAME='formuleAppliquee')=0,
  'ALTER TABLE `ins_bulletins` ADD COLUMN `formuleAppliquee` VARCHAR(255) NOT NULL DEFAULT ''Devoir 40% + Examen 60%; moyenne generale ponderee ECTS; arrondi classique 2 decimales''',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='ins_bulletins' AND COLUMN_NAME='dateArchive')=0,
  'ALTER TABLE `ins_bulletins` ADD COLUMN `dateArchive` DATETIME NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='ins_bulletins' AND INDEX_NAME='uq_ins_bulletins_numero_unique')=0,
  'CREATE UNIQUE INDEX `uq_ins_bulletins_numero_unique` ON `ins_bulletins` (`numeroUnique`)',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS `ins_demandes_correction` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `pvId` INT UNSIGNED NOT NULL,
  `noteId` INT UNSIGNED NOT NULL,
  `ancienneValeur` VARCHAR(100) NOT NULL,
  `nouvelleValeur` VARCHAR(100) NOT NULL,
  `motif` TEXT NOT NULL,
  `justificatif` VARCHAR(255) NULL,
  `statut` ENUM('EN_ATTENTE','APPROUVEE','REFUSEE','EXECUTEE') NOT NULL DEFAULT 'EN_ATTENTE',
  `demandeurId` INT UNSIGNED NOT NULL,
  `approbateurId` INT UNSIGNED NULL,
  `executeurId` INT UNSIGNED NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  `deletedAt` DATETIME NULL,
  PRIMARY KEY (`id`),
  KEY `idx_ins_demandes_correction_pv` (`pvId`),
  KEY `idx_ins_demandes_correction_statut_date` (`statut`,`createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
