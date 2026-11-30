SET @colExists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'ins_quitus'
    AND COLUMN_NAME = 'dossierEtudiantId'
);
SET @sql := IF(@colExists = 0,
  'ALTER TABLE `ins_quitus` ADD COLUMN `dossierEtudiantId` INT UNSIGNED NULL DEFAULT NULL AFTER `bordereauId`',
  'SELECT ''colonne dossierEtudiantId deja presente''');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @idxExists := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'ins_quitus'
    AND INDEX_NAME = 'uq_ins_quitus_dossier_etudiant'
);
SET @sql := IF(@idxExists = 0,
  'ALTER TABLE `ins_quitus` ADD UNIQUE INDEX `uq_ins_quitus_dossier_etudiant` (`dossierEtudiantId`)',
  'SELECT ''index uq_ins_quitus_dossier_etudiant deja present''');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
