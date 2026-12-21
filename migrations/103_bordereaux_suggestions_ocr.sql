SET @db := DATABASE();

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'ins_bordereaux' AND COLUMN_NAME = 'ocrNumeroBordereau') = 0,
  'ALTER TABLE `ins_bordereaux` ADD COLUMN `ocrNumeroBordereau` VARCHAR(100) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'ins_bordereaux' AND COLUMN_NAME = 'ocrDatePaiement') = 0,
  'ALTER TABLE `ins_bordereaux` ADD COLUMN `ocrDatePaiement` DATE NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'ins_bordereaux' AND COLUMN_NAME = 'ocrMontant') = 0,
  'ALTER TABLE `ins_bordereaux` ADD COLUMN `ocrMontant` FLOAT UNSIGNED NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
