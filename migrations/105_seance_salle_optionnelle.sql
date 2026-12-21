-- La salle d'une séance d'emploi du temps peut être renseignée ultérieurement.
SET @colExists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'ins_seances'
    AND COLUMN_NAME = 'salle'
);
SET @sql := IF(@colExists > 0,
  'ALTER TABLE `ins_seances` MODIFY COLUMN `salle` VARCHAR(255) NULL',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
