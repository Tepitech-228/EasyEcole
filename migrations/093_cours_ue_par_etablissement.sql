SET @oldIndex := (
  SELECT INDEX_NAME
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'ins_cours'
    AND NON_UNIQUE = 0
    AND INDEX_NAME <> 'PRIMARY'
  GROUP BY INDEX_NAME
  HAVING COUNT(*) = 2
    AND SUM(COLUMN_NAME = 'code') = 1
    AND SUM(COLUMN_NAME = 'parcoursId') = 1
  LIMIT 1
);
SET @sql := IF(@oldIndex IS NOT NULL,
  CONCAT('ALTER TABLE `ins_cours` DROP INDEX `', REPLACE(@oldIndex, '`', '``'), '`'),
  'SELECT ''ancien index code/parcours deja absent''');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @indexExists := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'ins_cours'
    AND INDEX_NAME = 'uq_ins_cours_code_parcours_site'
);
SET @sql := IF(@indexExists = 0,
  'ALTER TABLE `ins_cours` ADD UNIQUE INDEX `uq_ins_cours_code_parcours_site` (`code`, `parcoursId`, `etablissementId`)',
  'SELECT ''index UE par site deja present''');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

INSERT INTO `ins_cours` (
  `code`, `intitule`, `credit`, `creditEcts`, `objectifs`, `estObligatoire`,
  `description`, `semestre`, `classeId`, `parcoursId`, `enseignantId`,
  `etablissementId`, `volumeHoraire`, `coefficient`, `categorieUe`,
  `createdAt`, `updatedAt`, `deletedAt`
)
SELECT
  cours.`code`, cours.`intitule`, cours.`credit`, cours.`creditEcts`,
  cours.`objectifs`, cours.`estObligatoire`, cours.`description`,
  cours.`semestre`, NULL, cours.`parcoursId`, NULL, etablissement.`id`,
  cours.`volumeHoraire`, cours.`coefficient`, cours.`categorieUe`,
  cours.`createdAt`, cours.`updatedAt`, NULL
FROM `ins_cours` AS cours
JOIN `eta_etablissements` AS etablissement ON etablissement.`actif` = 1
WHERE cours.`etablissementId` IS NULL
  AND cours.`classeId` IS NULL
  AND cours.`deletedAt` IS NULL
  AND NOT EXISTS (
    SELECT 1
    FROM `ins_cours` AS copie
    WHERE copie.`code` = cours.`code`
      AND copie.`parcoursId` = cours.`parcoursId`
      AND copie.`etablissementId` = etablissement.`id`
  );

INSERT INTO `ins_ecue` (
  `code`, `libelle`, `creditEcts`, `coefficient`, `coursId`, `cmHoraire`,
  `tdTpHoraire`, `tpeHoraire`, `vhHoraire`, `type`, `enseignantId`,
  `createdAt`, `updatedAt`, `deletedAt`
)
SELECT
  ecue.`code`, ecue.`libelle`, ecue.`creditEcts`, ecue.`coefficient`,
  copie.`id`, ecue.`cmHoraire`, ecue.`tdTpHoraire`, ecue.`tpeHoraire`,
  ecue.`vhHoraire`, ecue.`type`, NULL, ecue.`createdAt`, ecue.`updatedAt`, NULL
FROM `ins_ecue` AS ecue
JOIN `ins_cours` AS origine ON origine.`id` = ecue.`coursId`
JOIN `ins_cours` AS copie
  ON copie.`code` = origine.`code`
  AND copie.`parcoursId` = origine.`parcoursId`
  AND copie.`etablissementId` IS NOT NULL
JOIN `eta_etablissements` AS etablissement
  ON etablissement.`id` = copie.`etablissementId`
  AND etablissement.`actif` = 1
WHERE origine.`etablissementId` IS NULL
  AND origine.`classeId` IS NULL
  AND origine.`deletedAt` IS NULL
  AND ecue.`deletedAt` IS NULL
  AND NOT EXISTS (
    SELECT 1
    FROM `ins_ecue` AS existant
    WHERE existant.`coursId` = copie.`id`
      AND existant.`code` = ecue.`code`
  );
