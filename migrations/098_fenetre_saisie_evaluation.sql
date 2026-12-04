SET @colExists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'ins_listes_notes_evaluation'
    AND COLUMN_NAME = 'saisieBloqueeJusqua'
);
SET @sql := IF(@colExists = 0,
  'ALTER TABLE `ins_listes_notes_evaluation` ADD COLUMN `saisieBloqueeJusqua` DATETIME NULL AFTER `saisieBloquee`',
  'SELECT ''colonne saisieBloqueeJusqua deja presente''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @colExists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'ins_listes_notes_evaluation'
    AND COLUMN_NAME = 'fenetreCorrectionJusqua'
);
SET @sql := IF(@colExists = 0,
  'ALTER TABLE `ins_listes_notes_evaluation` ADD COLUMN `fenetreCorrectionJusqua` DATETIME NULL AFTER `saisieBloqueeJusqua`',
  'SELECT ''colonne fenetreCorrectionJusqua deja presente''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
