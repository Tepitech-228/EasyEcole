SET @columnExists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'ins_cahiers_de_texte'
    AND COLUMN_NAME = 'classeId'
);
SET @sql := IF(@columnExists = 0,
  'ALTER TABLE `ins_cahiers_de_texte` ADD COLUMN `classeId` INT UNSIGNED NULL AFTER `niveauEtudeId`',
  'SELECT ''colonne classeId deja presente''');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Keep a non-unique supporting index for existing foreign keys before removing
-- the cohort uniqueness constraint.
SET @cohortSupportIndexExists := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'ins_cahiers_de_texte'
    AND INDEX_NAME = 'idx_ins_cahier_texte_cohorte_fk'
);
SET @sql := IF(@cohortSupportIndexExists = 0,
  'CREATE INDEX `idx_ins_cahier_texte_cohorte_fk` ON `ins_cahiers_de_texte` (`etablissementId`, `parcoursId`, `niveauEtudeId`)',
  'SELECT ''index de support de cohorte deja present''');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @cohortIndexExists := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'ins_cahiers_de_texte'
    AND INDEX_NAME = 'uq_ins_cahier_texte_cohorte'
);
SET @sql := IF(@cohortIndexExists > 0,
  'ALTER TABLE `ins_cahiers_de_texte` DROP INDEX `uq_ins_cahier_texte_cohorte`',
  'SELECT ''ancien index de cohorte deja absent''');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @classIndexExists := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'ins_cahiers_de_texte'
    AND INDEX_NAME = 'uq_ins_cahier_texte_classe'
);
SET @sql := IF(@classIndexExists = 0,
  'CREATE UNIQUE INDEX `uq_ins_cahier_texte_classe` ON `ins_cahiers_de_texte` (`classeId`)',
  'SELECT ''index de classe deja present''');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
