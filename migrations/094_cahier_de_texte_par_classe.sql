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
