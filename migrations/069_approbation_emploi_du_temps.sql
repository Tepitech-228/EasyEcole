CREATE TABLE IF NOT EXISTS `ins_approbations_emploi_du_temps` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `etablissementId` INT UNSIGNED NOT NULL,
  `statut` VARCHAR(32) NOT NULL,
  `empreintePlanning` CHAR(64) NOT NULL,
  `soumisPar` INT UNSIGNED NOT NULL,
  `soumisLe` DATETIME NOT NULL,
  `traitePar` INT UNSIGNED NULL,
  `traiteLe` DATETIME NULL,
  `commentaire` TEXT NULL,
  `publieLe` DATETIME NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_ins_approbations_edt_site_created` (`etablissementId`, `createdAt`),
  KEY `idx_ins_approbations_edt_statut` (`statut`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;
