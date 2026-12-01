SET @columnExists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'ins_quitus'
    AND COLUMN_NAME = 'contenuDocument'
);
SET @sql := IF(@columnExists = 0,
  'ALTER TABLE `ins_quitus` ADD COLUMN `contenuDocument` LONGTEXT NULL AFTER `fichierPDF`',
  'SELECT ''colonne contenuDocument deja presente''');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
