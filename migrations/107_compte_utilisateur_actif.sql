SET @tableExists := (
  SELECT COUNT(*) FROM information_schema.TABLES
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'aut_utilisateurs'
);

SET @columnExists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'aut_utilisateurs'
    AND COLUMN_NAME = 'compteActif'
);
SET @sql := IF(@tableExists = 0 OR @columnExists > 0,
  'SELECT 1',
  'ALTER TABLE `aut_utilisateurs` ADD COLUMN `compteActif` TINYINT(1) NOT NULL DEFAULT 1 AFTER `dateVerificationEmail`');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
