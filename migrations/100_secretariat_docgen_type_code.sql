SET @databaseName := DATABASE();

SET @hasDocGenTypeCode := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @databaseName
    AND TABLE_NAME = 'scol_types_document'
    AND COLUMN_NAME = 'docGenTypeCode'
);
SET @sql := IF(
  @hasDocGenTypeCode = 0,
  'ALTER TABLE `scol_types_document` ADD COLUMN `docGenTypeCode` VARCHAR(20) NULL AFTER `libelle`',
  'SELECT ''scol_types_document.docGenTypeCode existe déjà'''
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @hasDocGenTypeCodeIndex := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = @databaseName
    AND TABLE_NAME = 'scol_types_document'
    AND INDEX_NAME = 'uk_scol_types_document_docgen_code'
);
SET @sql := IF(
  @hasDocGenTypeCodeIndex = 0,
  'CREATE UNIQUE INDEX `uk_scol_types_document_docgen_code` ON `scol_types_document` (`docGenTypeCode`)',
  'SELECT ''uk_scol_types_document_docgen_code existe déjà'''
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
