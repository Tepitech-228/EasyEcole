-- Un taux de prestation enseignant dépend du diplôme et du niveau de la classe,
-- et non du cours ni d'un taux individuel.
SET @tableExists := (
  SELECT COUNT(*) FROM information_schema.TABLES
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'rh_taux_horaires_enseignants'
);

SET @columnExists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'rh_taux_horaires_enseignants'
    AND COLUMN_NAME = 'niveauProfesseur'
);
SET @sql := IF(@tableExists = 0 OR @columnExists > 0,
  'SELECT 1',
  'ALTER TABLE `rh_taux_horaires_enseignants` ADD COLUMN `niveauProfesseur` VARCHAR(150) NULL AFTER `niveauEtudeId`');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @courseColumnExists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'rh_taux_horaires_enseignants'
    AND COLUMN_NAME = 'coursId'
    AND IS_NULLABLE = 'NO'
);
SET @sql := IF(@tableExists = 0 OR @courseColumnExists = 0,
  'SELECT 1',
  'ALTER TABLE `rh_taux_horaires_enseignants` MODIFY COLUMN `coursId` INT UNSIGNED NULL');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @indexExists := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'rh_taux_horaires_enseignants'
    AND INDEX_NAME = 'uq_rh_taux_niveau_diplome'
);
SET @sql := IF(@tableExists = 0 OR @indexExists > 0,
  'SELECT 1',
  'ALTER TABLE `rh_taux_horaires_enseignants` ADD UNIQUE KEY `uq_rh_taux_niveau_diplome` (`niveauEtudeId`, `niveauProfesseur`)');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
