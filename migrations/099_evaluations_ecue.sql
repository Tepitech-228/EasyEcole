SET @colExists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'ins_listes_notes_evaluation'
    AND COLUMN_NAME = 'ecueId'
);
SET @sql := IF(@colExists = 0,
  'ALTER TABLE `ins_listes_notes_evaluation` ADD COLUMN `ecueId` INT UNSIGNED NULL',
  'SELECT ''colonne ecueId deja presente''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @indexExists := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'ins_listes_notes_evaluation'
    AND INDEX_NAME = 'idx_listes_notes_evaluation_ecue'
);
SET @sql := IF(@indexExists = 0,
  'CREATE INDEX `idx_listes_notes_evaluation_ecue` ON `ins_listes_notes_evaluation` (`ecueId`)',
  'SELECT ''index ecue deja present''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

UPDATE `ins_listes_notes_evaluation` AS `evaluation`
JOIN (
  SELECT `coursId`, MIN(`id`) AS `ecueId`
  FROM `ins_ecue`
  WHERE `deletedAt` IS NULL
  GROUP BY `coursId`
  HAVING COUNT(*) = 1
) AS `cours_ecue_unique` ON `cours_ecue_unique`.`coursId` = `evaluation`.`coursId`
SET `evaluation`.`ecueId` = `cours_ecue_unique`.`ecueId`
WHERE `evaluation`.`ecueId` IS NULL;

SET @fkExists := (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE()
    AND TABLE_NAME = 'ins_listes_notes_evaluation'
    AND CONSTRAINT_NAME = 'fk_listes_notes_evaluation_ecue'
    AND CONSTRAINT_TYPE = 'FOREIGN KEY'
);
SET @sql := IF(@fkExists = 0,
  'ALTER TABLE `ins_listes_notes_evaluation` ADD CONSTRAINT `fk_listes_notes_evaluation_ecue` FOREIGN KEY (`ecueId`) REFERENCES `ins_ecue` (`id`) ON DELETE SET NULL ON UPDATE CASCADE',
  'SELECT ''contrainte ecue deja presente''');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
