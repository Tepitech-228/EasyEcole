SET @databaseName := DATABASE();

ALTER TABLE `scol_demandes_document`
  MODIFY COLUMN `statut` ENUM(
    'brouillon','soumise','en_attente_paiement','paye','en_preparation',
    'en_comite','document_pret','approuve','imprime','remis','remise',
    'rejetee','annulee','validee','delivree'
  ) NOT NULL DEFAULT 'soumise';

SET @hasNumeroSerie := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @databaseName
    AND TABLE_NAME = 'scol_demandes_document'
    AND COLUMN_NAME = 'numeroSerie'
);
SET @sql := IF(
  @hasNumeroSerie = 0,
  'ALTER TABLE `scol_demandes_document` ADD COLUMN `numeroSerie` VARCHAR(80) NULL AFTER `numeroDemande`',
  'SELECT ''scol_demandes_document.numeroSerie existe deja'''
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @hasVerificationHash := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @databaseName
    AND TABLE_NAME = 'scol_demandes_document'
    AND COLUMN_NAME = 'verificationHash'
);
SET @sql := IF(
  @hasVerificationHash = 0,
  'ALTER TABLE `scol_demandes_document` ADD COLUMN `verificationHash` CHAR(64) NULL AFTER `numeroSerie`',
  'SELECT ''scol_demandes_document.verificationHash existe deja'''
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @hasApprovedBy := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @databaseName
    AND TABLE_NAME = 'scol_demandes_document'
    AND COLUMN_NAME = 'approvedById'
);
SET @sql := IF(
  @hasApprovedBy = 0,
  'ALTER TABLE `scol_demandes_document` ADD COLUMN `approvedById` INT UNSIGNED NULL AFTER `verificationHash`',
  'SELECT ''scol_demandes_document.approvedById existe deja'''
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @hasApprovedAt := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @databaseName
    AND TABLE_NAME = 'scol_demandes_document'
    AND COLUMN_NAME = 'approvedAt'
);
SET @sql := IF(
  @hasApprovedAt = 0,
  'ALTER TABLE `scol_demandes_document` ADD COLUMN `approvedAt` DATETIME NULL AFTER `approvedById`',
  'SELECT ''scol_demandes_document.approvedAt existe deja'''
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @hasPvReference := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @databaseName
    AND TABLE_NAME = 'scol_demandes_document'
    AND COLUMN_NAME = 'pvReference'
);
SET @sql := IF(
  @hasPvReference = 0,
  'ALTER TABLE `scol_demandes_document` ADD COLUMN `pvReference` VARCHAR(100) NULL AFTER `approvedAt`',
  'SELECT ''scol_demandes_document.pvReference existe deja'''
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @hasRetirant := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @databaseName
    AND TABLE_NAME = 'scol_demandes_document'
    AND COLUMN_NAME = 'retirantNom'
);
SET @sql := IF(
  @hasRetirant = 0,
  'ALTER TABLE `scol_demandes_document` ADD COLUMN `retirantNom` VARCHAR(160) NULL AFTER `remisParId`',
  'SELECT ''scol_demandes_document.retirantNom existe deja'''
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @hasSignatureRemise := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @databaseName
    AND TABLE_NAME = 'scol_demandes_document'
    AND COLUMN_NAME = 'signatureRemisePath'
);
SET @sql := IF(
  @hasSignatureRemise = 0,
  'ALTER TABLE `scol_demandes_document` ADD COLUMN `signatureRemisePath` VARCHAR(255) NULL AFTER `retirantNom`',
  'SELECT ''scol_demandes_document.signatureRemisePath existe deja'''
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS `scol_document_impressions` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `demandeDocumentId` INT UNSIGNED NOT NULL,
  `utilisateurId` INT UNSIGNED NULL,
  `action` ENUM('IMPRESSION','REIMPRESSION') NOT NULL,
  `motif` VARCHAR(255) NULL,
  `nombreImpressions` INT UNSIGNED NOT NULL DEFAULT 1,
  `numeroSerie` VARCHAR(80) NULL,
  `ipAddress` VARCHAR(45) NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  `deletedAt` DATETIME NULL,
  PRIMARY KEY (`id`),
  KEY `idx_document_impressions_document` (`demandeDocumentId`),
  KEY `idx_document_impressions_user` (`utilisateurId`),
  KEY `idx_document_impressions_date` (`createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `scol_document_remises` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `demandeDocumentId` INT UNSIGNED NOT NULL,
  `utilisateurId` INT UNSIGNED NULL,
  `retirantNom` VARCHAR(160) NOT NULL,
  `dateRemise` DATETIME NOT NULL,
  `signaturePath` VARCHAR(255) NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  `deletedAt` DATETIME NULL,
  PRIMARY KEY (`id`),
  KEY `idx_document_remises_document` (`demandeDocumentId`),
  KEY `idx_document_remises_date` (`dateRemise`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @hasJournalIp := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @databaseName
    AND TABLE_NAME = 'scol_journal_secretariat'
    AND COLUMN_NAME = 'ipAddress'
);
SET @sql := IF(
  @hasJournalIp = 0,
  'ALTER TABLE `scol_journal_secretariat` ADD COLUMN `ipAddress` VARCHAR(45) NULL AFTER `details`, ADD COLUMN `motif` VARCHAR(255) NULL AFTER `ipAddress`, ADD COLUMN `nombreImpressions` INT UNSIGNED NOT NULL DEFAULT 0 AFTER `motif`',
  'SELECT ''colonnes audit secrétariat déjà présentes'''
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @hasUniqueSerial := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = @databaseName
    AND TABLE_NAME = 'scol_demandes_document'
    AND INDEX_NAME = 'uk_scol_document_numero_serie'
);
SET @sql := IF(
  @hasUniqueSerial = 0,
  'ALTER TABLE `scol_demandes_document` ADD UNIQUE INDEX `uk_scol_document_numero_serie` (`numeroSerie`)',
  'SELECT ''uk_scol_document_numero_serie existe deja'''
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

UPDATE `scol_demandes_document`
SET `statut` = 'approuve'
WHERE `statut` = 'document_pret' AND `dateImpression` IS NULL;

UPDATE `scol_demandes_document`
SET `statut` = 'imprime'
WHERE `statut` = 'document_pret' AND `dateImpression` IS NOT NULL;

UPDATE `scol_demandes_document`
SET `statut` = 'remis'
WHERE `statut` = 'remise';
