CREATE TABLE IF NOT EXISTS `san_dossiers` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `utilisateurId` INT UNSIGNED NOT NULL,
  `etablissementId` INT UNSIGNED NOT NULL,
  `groupeSanguin` VARCHAR(8) NULL,
  `antecedentsMedicaux` LONGTEXT NULL,
  `allergies` LONGTEXT NULL,
  `maladiesChroniques` LONGTEXT NULL,
  `medecinReferent` VARCHAR(160) NULL,
  `contactMedecin` VARCHAR(80) NULL,
  `contactUrgenceNom` VARCHAR(160) NULL,
  `contactUrgenceLien` VARCHAR(80) NULL,
  `contactUrgenceTelephone` VARCHAR(80) NULL,
  `consignesUrgence` LONGTEXT NULL,
  `createdById` INT UNSIGNED NOT NULL,
  `updatedById` INT UNSIGNED NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  `deletedAt` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_san_dossier_student_site` (`utilisateurId`, `etablissementId`),
  KEY `idx_san_dossier_site_updated` (`etablissementId`, `updatedAt`),
  CONSTRAINT `fk_san_dossier_user` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_san_dossier_site` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_san_dossier_created_by` FOREIGN KEY (`createdById`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_san_dossier_updated_by` FOREIGN KEY (`updatedById`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `san_consultations` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `dossierId` INT UNSIGNED NOT NULL,
  `etablissementId` INT UNSIGNED NOT NULL,
  `anneeAcademiqueId` INT UNSIGNED NOT NULL,
  `dateConsultation` DATE NOT NULL,
  `type` ENUM('consultation','incident','visite') NOT NULL DEFAULT 'consultation',
  `motif` VARCHAR(500) NOT NULL,
  `symptomes` LONGTEXT NULL,
  `diagnostic` LONGTEXT NULL,
  `soinsEffectues` LONGTEXT NULL,
  `medicamentAdministre` LONGTEXT NULL,
  `consignesSuivi` LONGTEXT NULL,
  `prochaineDate` DATE NULL,
  `createdById` INT UNSIGNED NOT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  `deletedAt` DATETIME NULL,
  PRIMARY KEY (`id`),
  KEY `idx_san_consult_site_year_date` (`etablissementId`, `anneeAcademiqueId`, `dateConsultation`),
  KEY `idx_san_consult_dossier_year` (`dossierId`, `anneeAcademiqueId`),
  CONSTRAINT `fk_san_consult_dossier` FOREIGN KEY (`dossierId`) REFERENCES `san_dossiers` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_san_consult_site` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_san_consult_year` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_san_consult_created_by` FOREIGN KEY (`createdById`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `san_vaccinations` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `dossierId` INT UNSIGNED NOT NULL,
  `etablissementId` INT UNSIGNED NOT NULL,
  `anneeAcademiqueId` INT UNSIGNED NOT NULL,
  `vaccin` VARCHAR(180) NOT NULL,
  `dose` VARCHAR(80) NULL,
  `dateAdministration` DATE NOT NULL,
  `prochaineDate` DATE NULL,
  `observations` LONGTEXT NULL,
  `createdById` INT UNSIGNED NOT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  `deletedAt` DATETIME NULL,
  PRIMARY KEY (`id`),
  KEY `idx_san_vaccin_site_year_date` (`etablissementId`, `anneeAcademiqueId`, `dateAdministration`),
  KEY `idx_san_vaccin_dossier_year` (`dossierId`, `anneeAcademiqueId`),
  CONSTRAINT `fk_san_vaccin_dossier` FOREIGN KEY (`dossierId`) REFERENCES `san_dossiers` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_san_vaccin_site` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_san_vaccin_year` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_san_vaccin_created_by` FOREIGN KEY (`createdById`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `san_audit_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `utilisateurId` INT UNSIGNED NOT NULL,
  `etablissementId` INT UNSIGNED NULL,
  `dossierId` INT UNSIGNED NULL,
  `action` ENUM('liste_dossiers_consultee','resume_consulte','dossier_consulte','profil_modifie','consultation_ajoutee','vaccination_ajoutee') NOT NULL,
  `cibleId` INT UNSIGNED NULL,
  `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_san_audit_actor_time` (`utilisateurId`, `createdAt`),
  KEY `idx_san_audit_site_time` (`etablissementId`, `createdAt`),
  CONSTRAINT `fk_san_audit_actor` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_san_audit_site` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_san_audit_dossier` FOREIGN KEY (`dossierId`) REFERENCES `san_dossiers` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `aut_roles` (`nom`, `description`, `createdAt`, `updatedAt`)
SELECT 'Infirmier', 'Gestion des dossiers de santé des étudiants de son site', NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM `aut_roles` WHERE `nom` = 'Infirmier');

INSERT INTO `aut_permissions` (`key`, `libelle`, `module`, `type`, `parentKey`, `createdAt`, `updatedAt`)
VALUES ('menu.sante.infirmerie', 'Suivi des étudiants', 'Santé', 'menu', NULL, NOW(), NOW())
ON DUPLICATE KEY UPDATE
  `libelle` = VALUES(`libelle`),
  `module` = VALUES(`module`),
  `type` = VALUES(`type`),
  `deletedAt` = NULL;

UPDATE `aut_role_permissions` rp
JOIN `aut_roles` r ON r.`id` = rp.`roleId`
JOIN `aut_permissions` p ON p.`id` = rp.`permissionId`
SET rp.`deletedAt` = NULL, rp.`updatedAt` = NOW()
WHERE r.`nom` = 'Infirmier'
  AND p.`key` = 'menu.sante.infirmerie'
  AND rp.`deletedAt` IS NOT NULL;

INSERT INTO `aut_role_permissions` (`roleId`, `permissionId`, `createdAt`, `updatedAt`)
SELECT r.`id`, p.`id`, NOW(), NOW()
FROM `aut_roles` r
JOIN `aut_permissions` p ON p.`key` = 'menu.sante.infirmerie'
LEFT JOIN `aut_role_permissions` existing ON existing.`roleId` = r.`id` AND existing.`permissionId` = p.`id`
WHERE r.`nom` = 'Infirmier'
  AND existing.`id` IS NULL;
