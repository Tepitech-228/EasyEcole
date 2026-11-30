SET @colExists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'ins_quitus'
    AND COLUMN_NAME = 'emisParUtilisateurId'
);
SET @sql := IF(@colExists = 0,
  'ALTER TABLE `ins_quitus` ADD COLUMN `emisParUtilisateurId` INT UNSIGNED NULL DEFAULT NULL AFTER `dossierEtudiantId`',
  'SELECT ''colonne emisParUtilisateurId deja presente''');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
