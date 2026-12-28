-- EasyEcole structure-only dump
-- Database: easyecole
-- Generated: 2026-12-24T13:25:32.062Z
SET FOREIGN_KEY_CHECKS=0;
SET SQL_MODE="NO_AUTO_VALUE_ON_ZERO";
SET time_zone="+00:00";

DROP TABLE IF EXISTS `ach_budgets`;
CREATE TABLE `ach_budgets` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `periode` varchar(255) NOT NULL,
  `montantAlloue` decimal(12,2) NOT NULL,
  `montantUtilise` decimal(12,2) DEFAULT 0.00,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `departementId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `departementId` (`departementId`),
  CONSTRAINT `ach_budgets_ibfk_1` FOREIGN KEY (`departementId`) REFERENCES `imm_departement` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ach_categories`;
CREATE TABLE `ach_categories` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `nom` (`nom`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ach_commandes`;
CREATE TABLE `ach_commandes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `dateCommande` datetime NOT NULL DEFAULT '2026-12-05 07:27:53',
  `statut` enum('en_cours','livree','annulee') DEFAULT 'en_cours',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `demandeId` int(10) unsigned DEFAULT NULL,
  `fournisseurId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `demandeId` (`demandeId`),
  KEY `fournisseurId` (`fournisseurId`),
  CONSTRAINT `ach_commandes_ibfk_505` FOREIGN KEY (`demandeId`) REFERENCES `ach_demandes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ach_commandes_ibfk_506` FOREIGN KEY (`fournisseurId`) REFERENCES `ach_fournisseurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ach_demandes`;
CREATE TABLE `ach_demandes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `description` text NOT NULL,
  `statut` enum('brouillon','soumise','validee','rejetee','commandee','recue') DEFAULT 'brouillon',
  `dateSoumission` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `soumisParId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `soumisParId` (`soumisParId`),
  CONSTRAINT `ach_demandes_ibfk_1` FOREIGN KEY (`soumisParId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ach_engagements`;
CREATE TABLE `ach_engagements` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `montant` decimal(12,2) NOT NULL,
  `date` datetime NOT NULL DEFAULT '2026-12-05 07:27:53',
  `statut` enum('actif','liberee') DEFAULT 'actif',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `demandeId` int(10) unsigned DEFAULT NULL,
  `budgetId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `demandeId` (`demandeId`),
  KEY `budgetId` (`budgetId`),
  CONSTRAINT `ach_engagements_ibfk_505` FOREIGN KEY (`demandeId`) REFERENCES `ach_demandes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ach_engagements_ibfk_506` FOREIGN KEY (`budgetId`) REFERENCES `ach_budgets` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ach_factures_proforma`;
CREATE TABLE `ach_factures_proforma` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `dateEmission` datetime NOT NULL DEFAULT '2026-12-05 07:27:53',
  `montantTotal` decimal(12,2) NOT NULL,
  `statut` enum('emise','payee','annulee') DEFAULT 'emise',
  `signatureData` longtext DEFAULT NULL,
  `signataireNom` varchar(100) DEFAULT NULL,
  `signataireRole` varchar(50) DEFAULT NULL,
  `dateSignature` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `commandeId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `commandeId` (`commandeId`),
  CONSTRAINT `ach_factures_proforma_ibfk_1` FOREIGN KEY (`commandeId`) REFERENCES `ach_commandes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ach_fournisseurs`;
CREATE TABLE `ach_fournisseurs` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `contact` varchar(255) DEFAULT NULL,
  `email` varchar(255) DEFAULT NULL,
  `telephone` varchar(255) DEFAULT NULL,
  `adresse` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ach_lignes_budget`;
CREATE TABLE `ach_lignes_budget` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `montantAlloue` decimal(12,2) NOT NULL,
  `montantUtilise` decimal(12,2) DEFAULT 0.00,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `categorieAchatId` int(10) unsigned DEFAULT NULL,
  `budgetId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `categorieAchatId` (`categorieAchatId`),
  KEY `budgetId` (`budgetId`),
  CONSTRAINT `ach_lignes_budget_ibfk_505` FOREIGN KEY (`categorieAchatId`) REFERENCES `ach_categories` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ach_lignes_budget_ibfk_506` FOREIGN KEY (`budgetId`) REFERENCES `ach_budgets` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ach_lignes_commande`;
CREATE TABLE `ach_lignes_commande` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `designation` varchar(255) NOT NULL,
  `quantite` int(11) NOT NULL,
  `prixUnitaire` decimal(10,2) NOT NULL,
  `total` decimal(12,2) DEFAULT NULL,
  `gereEnStock` tinyint(1) DEFAULT 0,
  `actifImmobilise` tinyint(1) DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `commandeId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `commandeId` (`commandeId`),
  CONSTRAINT `ach_lignes_commande_ibfk_1` FOREIGN KEY (`commandeId`) REFERENCES `ach_commandes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ach_lignes_demande`;
CREATE TABLE `ach_lignes_demande` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `designation` varchar(255) NOT NULL,
  `quantite` int(11) NOT NULL,
  `prixEstime` decimal(10,2) NOT NULL,
  `unite` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `demandeId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `demandeId` (`demandeId`),
  CONSTRAINT `ach_lignes_demande_ibfk_1` FOREIGN KEY (`demandeId`) REFERENCES `ach_demandes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ach_lignes_facture`;
CREATE TABLE `ach_lignes_facture` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `designation` varchar(255) NOT NULL,
  `quantite` int(11) NOT NULL,
  `prixUnitaire` decimal(10,2) NOT NULL,
  `total` decimal(12,2) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `ligneCommandeId` int(10) unsigned DEFAULT NULL,
  `factureId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ligneCommandeId` (`ligneCommandeId`),
  KEY `factureId` (`factureId`),
  CONSTRAINT `ach_lignes_facture_ibfk_505` FOREIGN KEY (`ligneCommandeId`) REFERENCES `ach_lignes_commande` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ach_lignes_facture_ibfk_506` FOREIGN KEY (`factureId`) REFERENCES `ach_factures_proforma` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ach_lignes_reception`;
CREATE TABLE `ach_lignes_reception` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `quantiteRecue` int(11) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `receptionId` int(10) unsigned DEFAULT NULL,
  `ligneCommandeId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `receptionId` (`receptionId`),
  KEY `ligneCommandeId` (`ligneCommandeId`),
  CONSTRAINT `ach_lignes_reception_ibfk_505` FOREIGN KEY (`receptionId`) REFERENCES `ach_receptions` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ach_lignes_reception_ibfk_506` FOREIGN KEY (`ligneCommandeId`) REFERENCES `ach_lignes_commande` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ach_receptions`;
CREATE TABLE `ach_receptions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `date` datetime NOT NULL DEFAULT '2026-12-05 07:27:53',
  `statut` enum('partielle','totale') NOT NULL,
  `notes` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `commandeId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `commandeId` (`commandeId`),
  CONSTRAINT `ach_receptions_ibfk_1` FOREIGN KEY (`commandeId`) REFERENCES `ach_commandes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ach_validateurs`;
CREATE TABLE `ach_validateurs` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `niveau` int(11) NOT NULL,
  `montantMax` decimal(12,2) NOT NULL,
  `actif` tinyint(1) DEFAULT 1,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `ach_validateurs_ibfk_1` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ach_validations`;
CREATE TABLE `ach_validations` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `statut` enum('approuve','rejete') NOT NULL,
  `commentaire` text DEFAULT NULL,
  `date` datetime NOT NULL DEFAULT '2026-12-05 07:27:53',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `demandeId` int(10) unsigned DEFAULT NULL,
  `validateurId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `demandeId` (`demandeId`),
  KEY `validateurId` (`validateurId`),
  CONSTRAINT `ach_validations_ibfk_505` FOREIGN KEY (`demandeId`) REFERENCES `ach_demandes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ach_validations_ibfk_506` FOREIGN KEY (`validateurId`) REFERENCES `ach_validateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_adresses_apprenants`;
CREATE TABLE `aut_adresses_apprenants` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `boitePostale` varchar(255) DEFAULT NULL,
  `prorietaireBoitePostale` varchar(255) DEFAULT NULL,
  `telMobile` varchar(255) NOT NULL,
  `telDomicile` varchar(255) DEFAULT NULL,
  `quartier` varchar(255) NOT NULL,
  `ville` varchar(255) NOT NULL,
  `pays` varchar(255) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `apprenantId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `apprenantId` (`apprenantId`),
  CONSTRAINT `aut_adresses_apprenants_ibfk_1` FOREIGN KEY (`apprenantId`) REFERENCES `aut_apprenants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=94 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_adresses_caissiers_banque`;
CREATE TABLE `aut_adresses_caissiers_banque` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `boitePostale` varchar(255) DEFAULT NULL,
  `prorietaireBoitePostale` varchar(255) DEFAULT NULL,
  `telMobile` varchar(255) DEFAULT NULL,
  `telDomicile` varchar(255) DEFAULT NULL,
  `quartier` varchar(255) DEFAULT NULL,
  `ville` varchar(255) DEFAULT NULL,
  `pays` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `caissierBanqueId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `caissierBanqueId` (`caissierBanqueId`),
  CONSTRAINT `aut_adresses_caissiers_banque_ibfk_1` FOREIGN KEY (`caissierBanqueId`) REFERENCES `aut_caissiers_banque` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_adresses_enseignants`;
CREATE TABLE `aut_adresses_enseignants` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `boitePostale` varchar(255) DEFAULT NULL,
  `prorietaireBoitePostale` varchar(255) DEFAULT NULL,
  `telMobile` varchar(255) DEFAULT NULL,
  `telDomicile` varchar(255) DEFAULT NULL,
  `quartier` varchar(255) DEFAULT NULL,
  `ville` varchar(255) DEFAULT NULL,
  `pays` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `enseignantId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `enseignantId` (`enseignantId`),
  CONSTRAINT `aut_adresses_enseignants_ibfk_1` FOREIGN KEY (`enseignantId`) REFERENCES `aut_enseignants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_adresses_institutions`;
CREATE TABLE `aut_adresses_institutions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `boitePostale` varchar(255) DEFAULT NULL,
  `prorietaireBoitePostale` varchar(255) DEFAULT NULL,
  `telMobile` varchar(255) DEFAULT NULL,
  `telDomicile` varchar(255) DEFAULT NULL,
  `quartier` varchar(255) DEFAULT NULL,
  `ville` varchar(255) DEFAULT NULL,
  `pays` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `institutionId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `institutionId` (`institutionId`),
  CONSTRAINT `aut_adresses_institutions_ibfk_1` FOREIGN KEY (`institutionId`) REFERENCES `aut_institutions` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_apprenants`;
CREATE TABLE `aut_apprenants` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `photo` varchar(255) DEFAULT NULL,
  `qrCode` varchar(255) DEFAULT NULL,
  `dateNaissance` datetime NOT NULL,
  `lieuNaissance` varchar(255) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  `sexe` enum('M','F','Autre') NOT NULL DEFAULT 'M',
  `nationalite` varchar(255) DEFAULT NULL,
  `cni` varchar(255) DEFAULT NULL,
  `statutHandicap` tinyint(1) NOT NULL DEFAULT 0,
  `natureHandicap` varchar(255) DEFAULT NULL,
  `anneeObtentionBac` varchar(255) DEFAULT NULL,
  `serieBac` varchar(255) DEFAULT NULL,
  `anneePremiereInscription` varchar(255) DEFAULT NULL,
  `nombreInscriptions` int(11) DEFAULT 1,
  `statutEtudiant` enum('nouveau','ancien') DEFAULT 'nouveau',
  `periode` enum('matin','soir','en_ligne') DEFAULT NULL,
  `diplomePrepare` varchar(255) DEFAULT NULL,
  `typePieceIdentite` varchar(255) DEFAULT NULL,
  `numeroPiece` varchar(255) DEFAULT NULL,
  `matriculeEtudiant` varchar(64) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `photo` (`photo`),
  UNIQUE KEY `qrCode` (`qrCode`),
  UNIQUE KEY `cni` (`cni`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `aut_apprenants_ibfk_1` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=256 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_banques`;
CREATE TABLE `aut_banques` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `logo` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `nom` (`nom`),
  UNIQUE KEY `logo` (`logo`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_caissiers_banque`;
CREATE TABLE `aut_caissiers_banque` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `dateNaissance` datetime DEFAULT NULL,
  `lieuNaissance` varchar(255) DEFAULT NULL,
  `fonction` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  `banqueId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `utilisateurId` (`utilisateurId`),
  KEY `banqueId` (`banqueId`),
  CONSTRAINT `aut_caissiers_banque_ibfk_1677` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `aut_caissiers_banque_ibfk_1678` FOREIGN KEY (`banqueId`) REFERENCES `aut_banques` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_comite_orientations`;
CREATE TABLE `aut_comite_orientations` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `fonction` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  `estPrescripteur` tinyint(1) NOT NULL DEFAULT 0,
  `estSignataireApi` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `aut_comite_orientations_ibfk_1` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_enseignants`;
CREATE TABLE `aut_enseignants` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `photo` varchar(255) DEFAULT NULL,
  `qrCode` varchar(255) DEFAULT NULL,
  `matricule` varchar(255) DEFAULT NULL,
  `gradeAcademique` varchar(255) DEFAULT NULL,
  `specialite` varchar(255) DEFAULT NULL,
  `fonctionAdministrative` varchar(255) DEFAULT NULL,
  `anneeExperience` int(11) DEFAULT 0,
  `heureTheoriqueAnnuelle` int(11) DEFAULT 0,
  `heureReelleAnnuelle` int(11) DEFAULT 0,
  `cni` varchar(255) DEFAULT NULL,
  `nifOtr` varchar(255) DEFAULT NULL,
  `dateNaissance` datetime DEFAULT NULL,
  `lieuNaissance` varchar(255) DEFAULT NULL,
  `sexe` enum('M','F','Autre') DEFAULT 'M',
  `nationalite` varchar(255) DEFAULT NULL,
  `contact` varchar(255) DEFAULT NULL,
  `plusHautDiplome` varchar(255) DEFAULT NULL,
  `statutHandicap` tinyint(1) DEFAULT 0,
  `natureHandicap` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `statut` varchar(255) DEFAULT 'Permanent',
  `utilisateurId` int(10) unsigned NOT NULL,
  `numeroCompteBancaire` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `photo` (`photo`),
  UNIQUE KEY `qrCode` (`qrCode`),
  UNIQUE KEY `matricule` (`matricule`),
  UNIQUE KEY `cni` (`cni`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `aut_enseignants_ibfk_1` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=51 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_identites_apprenants`;
CREATE TABLE `aut_identites_apprenants` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nationalite` varchar(255) NOT NULL,
  `ethnie` varchar(255) DEFAULT NULL,
  `prefecture` varchar(255) DEFAULT NULL,
  `religion` varchar(255) NOT NULL,
  `situationMatrimoniale` enum('celibataire','marie','divorce') DEFAULT 'celibataire',
  `etatPhysique` enum('valide','handicape') DEFAULT 'valide',
  `handicapMoteur` tinyint(1) NOT NULL DEFAULT 0,
  `handicapVisuel` tinyint(1) NOT NULL DEFAULT 0,
  `handicapAuditif` tinyint(1) NOT NULL DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `apprenantId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `apprenantId` (`apprenantId`),
  CONSTRAINT `aut_identites_apprenants_ibfk_1` FOREIGN KEY (`apprenantId`) REFERENCES `aut_apprenants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=64 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_informations_parents_apprenants`;
CREATE TABLE `aut_informations_parents_apprenants` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `pereVivant` tinyint(1) NOT NULL DEFAULT 1,
  `nomPrenomsPere` varchar(255) NOT NULL,
  `professionPere` varchar(255) NOT NULL,
  `emailPere` varchar(255) DEFAULT NULL,
  `mereVivante` tinyint(1) NOT NULL DEFAULT 1,
  `nomPrenomsMere` varchar(255) NOT NULL,
  `emailMere` varchar(255) DEFAULT NULL,
  `professionMere` varchar(255) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `apprenantId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `apprenantId` (`apprenantId`),
  CONSTRAINT `aut_informations_parents_apprenants_ibfk_1` FOREIGN KEY (`apprenantId`) REFERENCES `aut_apprenants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=92 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_informations_salarie_apprenants`;
CREATE TABLE `aut_informations_salarie_apprenants` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `estSalarie` tinyint(1) NOT NULL DEFAULT 0,
  `profession` varchar(255) DEFAULT NULL,
  `entreprise` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `apprenantId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `apprenantId` (`apprenantId`),
  CONSTRAINT `aut_informations_salarie_apprenants_ibfk_1` FOREIGN KEY (`apprenantId`) REFERENCES `aut_apprenants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=76 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_institutions`;
CREATE TABLE `aut_institutions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `dateNaissance` datetime DEFAULT NULL,
  `lieuNaissance` varchar(255) DEFAULT NULL,
  `fonction` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `aut_institutions_ibfk_1` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_matricules_personnel`;
CREATE TABLE `aut_matricules_personnel` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `matricule` varchar(255) DEFAULT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  `typePersonnel` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_aut_matricules_personnel_matricule` (`matricule`)
) ENGINE=InnoDB AUTO_INCREMENT=80 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_passkey_challenges`;
CREATE TABLE `aut_passkey_challenges` (
  `id` char(36) NOT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  `challenge` varchar(255) NOT NULL,
  `origin` varchar(512) DEFAULT NULL,
  `rpId` varchar(255) DEFAULT NULL,
  `purpose` enum('registration','authentication') NOT NULL,
  `expiresAt` datetime NOT NULL,
  `createdAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_aut_passkey_challenges_expiresAt` (`expiresAt`),
  KEY `fk_aut_passkey_challenges_utilisateur` (`utilisateurId`),
  CONSTRAINT `fk_aut_passkey_challenges_utilisateur` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_passkey_credentials`;
CREATE TABLE `aut_passkey_credentials` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `utilisateurId` int(10) unsigned NOT NULL,
  `credentialId` varchar(1024) NOT NULL,
  `rpId` varchar(255) DEFAULT NULL,
  `publicKey` longblob NOT NULL,
  `counter` bigint(20) unsigned NOT NULL DEFAULT 0,
  `transports` text DEFAULT NULL,
  `deviceType` varchar(32) NOT NULL,
  `backedUp` tinyint(1) NOT NULL DEFAULT 0,
  `createdAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_aut_passkey_credentials_credentialId` (`credentialId`),
  KEY `idx_aut_passkey_credentials_utilisateurId` (`utilisateurId`),
  CONSTRAINT `fk_aut_passkey_credentials_utilisateur` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_permissions`;
CREATE TABLE `aut_permissions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `key` varchar(255) NOT NULL,
  `libelle` varchar(255) NOT NULL,
  `module` varchar(100) NOT NULL,
  `type` varchar(20) NOT NULL,
  `parentKey` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `key` (`key`)
) ENGINE=InnoDB AUTO_INCREMENT=604651 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_personnel_administratif`;
CREATE TABLE `aut_personnel_administratif` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `utilisateurId` int(10) unsigned NOT NULL,
  `matricule` varchar(255) DEFAULT NULL,
  `statut` varchar(255) DEFAULT 'Permanent',
  `fonction` varchar(255) NOT NULL,
  `directionService` varchar(255) DEFAULT NULL,
  `cni` varchar(255) DEFAULT NULL,
  `dateNaissance` datetime DEFAULT NULL,
  `lieuNaissance` varchar(255) DEFAULT NULL,
  `sexe` enum('M','F','Autre') DEFAULT 'M',
  `nationalite` varchar(255) DEFAULT NULL,
  `contact` varchar(255) DEFAULT NULL,
  `plusHautDiplome` varchar(255) DEFAULT NULL,
  `statutHandicap` tinyint(1) DEFAULT 0,
  `natureHandicap` varchar(255) DEFAULT NULL,
  `etablissementId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `nifOtr` varchar(255) DEFAULT NULL,
  `qrCode` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `utilisateurId` (`utilisateurId`),
  UNIQUE KEY `matricule` (`matricule`),
  UNIQUE KEY `cni` (`cni`),
  UNIQUE KEY `aut_personnel_administratif_qrCode` (`qrCode`),
  KEY `etablissementId` (`etablissementId`),
  CONSTRAINT `aut_personnel_administratif_ibfk_1649` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `aut_personnel_administratif_ibfk_1650` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_personnes_prevenir_apprenants`;
CREATE TABLE `aut_personnes_prevenir_apprenants` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `prenoms` varchar(255) NOT NULL,
  `boitePostale` varchar(255) DEFAULT NULL,
  `email` varchar(255) DEFAULT NULL,
  `telMobile` varchar(255) NOT NULL,
  `telDomicile` varchar(255) DEFAULT NULL,
  `quartier` varchar(255) NOT NULL,
  `ville` varchar(255) NOT NULL,
  `pays` varchar(255) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `apprenantId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `apprenantId` (`apprenantId`),
  CONSTRAINT `aut_personnes_prevenir_apprenants_ibfk_1` FOREIGN KEY (`apprenantId`) REFERENCES `aut_apprenants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=92 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_role_menu_grants`;
CREATE TABLE `aut_role_menu_grants` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `roleId` int(10) unsigned NOT NULL,
  `permissionKey` varchar(255) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_role_menu_grant` (`roleId`,`permissionKey`),
  KEY `idx_role_menu_grant_role` (`roleId`),
  CONSTRAINT `aut_role_menu_grants_ibfk_1` FOREIGN KEY (`roleId`) REFERENCES `aut_roles` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_role_permissions`;
CREATE TABLE `aut_role_permissions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `roleId` int(10) unsigned NOT NULL,
  `permissionId` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `aut_role_permissions_permissionId_roleId_unique` (`roleId`,`permissionId`),
  KEY `permissionId` (`permissionId`),
  CONSTRAINT `aut_role_permissions_ibfk_1649` FOREIGN KEY (`roleId`) REFERENCES `aut_roles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `aut_role_permissions_ibfk_1650` FOREIGN KEY (`permissionId`) REFERENCES `aut_permissions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=197090 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_roles`;
CREATE TABLE `aut_roles` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(100) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `nom` (`nom`)
) ENGINE=InnoDB AUTO_INCREMENT=32 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_user_permissions`;
CREATE TABLE `aut_user_permissions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `utilisateurId` int(10) unsigned NOT NULL,
  `permissionId` int(10) unsigned NOT NULL,
  `estActif` tinyint(1) NOT NULL DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_aut_user_permissions_user_permission` (`utilisateurId`,`permissionId`),
  KEY `permissionId` (`permissionId`),
  CONSTRAINT `aut_user_permissions_ibfk_1653` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `aut_user_permissions_ibfk_1654` FOREIGN KEY (`permissionId`) REFERENCES `aut_permissions` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=928653 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_user_roles`;
CREATE TABLE `aut_user_roles` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `utilisateurId` int(10) unsigned NOT NULL,
  `roleId` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `aut_user_roles_utilisateurId_roleId_unique` (`utilisateurId`,`roleId`),
  KEY `roleId` (`roleId`),
  CONSTRAINT `aut_user_roles_ibfk_1647` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `aut_user_roles_ibfk_1648` FOREIGN KEY (`roleId`) REFERENCES `aut_roles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=17500 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `aut_utilisateur_etablissements`;
CREATE TABLE `aut_utilisateur_etablissements` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `utilisateurId` int(10) unsigned NOT NULL,
  `etablissementId` int(10) unsigned NOT NULL,
  `affectePar` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_utilisateur_etablissement` (`utilisateurId`,`etablissementId`),
  KEY `idx_affectation_etablissement` (`etablissementId`,`utilisateurId`),
  KEY `fk_affectation_auteur` (`affectePar`),
  CONSTRAINT `aut_utilisateur_etablissements_ibfk_17` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `aut_utilisateur_etablissements_ibfk_18` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=174 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

DROP TABLE IF EXISTS `aut_utilisateurs`;
CREATE TABLE `aut_utilisateurs` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `prenoms` varchar(255) NOT NULL,
  `identifiant` varchar(255) NOT NULL,
  `email` varchar(255) NOT NULL,
  `motDePasse` varchar(255) NOT NULL,
  `role` enum('apprenant','institution','enseignant','caissier_banque','ressources_humaines','cabinet_comptable','comite_orientation','admin','parent','personnel_administratif','esa_compta','secretaire','surveillant','superviseur_general') DEFAULT 'apprenant',
  `contact` varchar(255) DEFAULT NULL,
  `tokenVersion` int(11) DEFAULT 0,
  `photoDeProfil` varchar(255) DEFAULT NULL,
  `etablissementId` int(10) unsigned DEFAULT NULL,
  `dateVerificationEmail` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `identifiant` (`identifiant`),
  UNIQUE KEY `email` (`email`),
  UNIQUE KEY `identifiant_2` (`identifiant`),
  UNIQUE KEY `email_2` (`email`),
  KEY `etablissementId` (`etablissementId`),
  CONSTRAINT `aut_utilisateurs_ibfk_1` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=461 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `brs_attributions`;
CREATE TABLE `brs_attributions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `dossierEtudiantId` int(10) unsigned NOT NULL,
  `configurationId` int(10) unsigned NOT NULL,
  `type` enum('TOTAL','PARTIELLE') NOT NULL,
  `taux` decimal(5,2) NOT NULL,
  `dateDebut` date NOT NULL,
  `dateFin` date DEFAULT NULL,
  `statut` enum('ACTIVE','SUSPENDUE','EXPIREE') NOT NULL DEFAULT 'ACTIVE',
  `motif` text DEFAULT NULL,
  `valideParId` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `niveauEtudeId` int(10) unsigned DEFAULT NULL COMMENT 'Niveau d''études ciblé (L1, M1, etc.) — renseigné lors d''une attribution par campagne',
  PRIMARY KEY (`id`),
  KEY `brs_attributions_dossierEtudiantId` (`dossierEtudiantId`),
  KEY `brs_attributions_configurationId` (`configurationId`),
  KEY `brs_attributions_niveauEtudeId` (`niveauEtudeId`),
  KEY `brs_attributions_valideParId` (`valideParId`),
  CONSTRAINT `brs_attributions_ibfk_223` FOREIGN KEY (`dossierEtudiantId`) REFERENCES `ins_dossiers_etudiants` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `brs_attributions_ibfk_224` FOREIGN KEY (`configurationId`) REFERENCES `brs_configurations` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `brs_attributions_ibfk_225` FOREIGN KEY (`valideParId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `brs_attributions_ibfk_226` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ins_niveaux_etudes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `brs_configurations`;
CREATE TABLE `brs_configurations` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(150) NOT NULL,
  `type` enum('TOTAL','PARTIELLE') NOT NULL,
  `taux` decimal(5,2) NOT NULL,
  `description` text DEFAULT NULL,
  `statut` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `nom` (`nom`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `com_actualites`;
CREATE TABLE `com_actualites` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `contenu` text NOT NULL,
  `date` datetime NOT NULL DEFAULT '2026-12-05 07:27:55',
  `image` varchar(255) DEFAULT NULL,
  `categorie` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `com_communications`;
CREATE TABLE `com_communications` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `contenu` text NOT NULL,
  `datePublication` datetime NOT NULL DEFAULT '2026-12-05 07:27:54',
  `statut` enum('brouillon','publiee') NOT NULL DEFAULT 'brouillon',
  `cible` enum('tous','apprenants','enseignants','personnel') NOT NULL DEFAULT 'tous',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `com_communications_ibfk_1` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `com_reponses_suggestion`;
CREATE TABLE `com_reponses_suggestion` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `message` text NOT NULL,
  `date` datetime NOT NULL DEFAULT '2026-12-05 07:27:54',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `suggestionId` int(10) unsigned DEFAULT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `suggestionId` (`suggestionId`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `com_reponses_suggestion_ibfk_499` FOREIGN KEY (`suggestionId`) REFERENCES `com_suggestions` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `com_reponses_suggestion_ibfk_500` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `com_suggestions`;
CREATE TABLE `com_suggestions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `type` varchar(255) NOT NULL,
  `message` text NOT NULL,
  `statut` enum('ouverte','traitee','fermee') NOT NULL DEFAULT 'ouverte',
  `date` datetime NOT NULL DEFAULT '2026-12-05 07:27:54',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `com_suggestions_ibfk_1` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `cpt_bordereau_echeance`;
CREATE TABLE `cpt_bordereau_echeance` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `bordereauId` int(10) unsigned NOT NULL,
  `echeanceId` int(10) unsigned NOT NULL,
  `montantImpute` decimal(12,0) NOT NULL DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_bordereau_echeance` (`bordereauId`,`echeanceId`),
  KEY `echeanceId` (`echeanceId`),
  CONSTRAINT `cpt_bordereau_echeance_ibfk_808` FOREIGN KEY (`echeanceId`) REFERENCES `ins_echeances` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=118 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `cpt_comptes`;
CREATE TABLE `cpt_comptes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `numero` varchar(10) NOT NULL,
  `libelle` varchar(255) NOT NULL,
  `classe` enum('1','2','3','4','5','6','7','8','9') NOT NULL,
  `sousClasse` varchar(10) DEFAULT NULL,
  `nature` enum('Débit','Crédit','Débit/Crédit') NOT NULL DEFAULT 'Débit/Crédit',
  `categorie` varchar(100) NOT NULL,
  `description` text DEFAULT NULL,
  `actif` tinyint(1) NOT NULL DEFAULT 1,
  `moduleSource` varchar(50) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `numero` (`numero`)
) ENGINE=InnoDB AUTO_INCREMENT=42 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `cpt_comptes_bancaires`;
CREATE TABLE `cpt_comptes_bancaires` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `banque` varchar(100) NOT NULL,
  `rib` varchar(50) NOT NULL,
  `iban` varchar(50) NOT NULL,
  `swift` varchar(20) DEFAULT NULL,
  `titulaire` varchar(200) NOT NULL,
  `numeroCompte` varchar(50) NOT NULL,
  `solde` decimal(15,2) DEFAULT 0.00,
  `devise` varchar(5) DEFAULT 'XOF',
  `actif` tinyint(1) DEFAULT 1,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `cpt_ecritures_comptables`;
CREATE TABLE `cpt_ecritures_comptables` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `exerciceId` int(10) unsigned NOT NULL,
  `journalId` int(10) unsigned NOT NULL,
  `numeroEcriture` varchar(50) NOT NULL,
  `dateEcriture` date NOT NULL,
  `dateComptable` date NOT NULL,
  `compteDebitId` int(10) unsigned NOT NULL,
  `compteCreditId` int(10) unsigned NOT NULL,
  `montant` float unsigned NOT NULL,
  `libelle` text NOT NULL,
  `reference` varchar(100) DEFAULT NULL,
  `pieceJustificative` varchar(255) DEFAULT NULL,
  `moduleSource` varchar(50) DEFAULT NULL,
  `referenceModuleId` varchar(50) DEFAULT NULL,
  `utilisateurSaisieId` int(10) unsigned DEFAULT NULL,
  `validee` tinyint(1) NOT NULL DEFAULT 0,
  `utilisateurValidationId` int(10) unsigned DEFAULT NULL,
  `dateValidation` date DEFAULT NULL,
  `observations` text DEFAULT NULL,
  `lettre` varchar(10) DEFAULT NULL,
  `dateLettrage` date DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `numeroEcriture` (`numeroEcriture`),
  KEY `exerciceId` (`exerciceId`),
  KEY `journalId` (`journalId`),
  KEY `compteDebitId` (`compteDebitId`),
  KEY `compteCreditId` (`compteCreditId`),
  KEY `utilisateurSaisieId` (`utilisateurSaisieId`),
  KEY `utilisateurValidationId` (`utilisateurValidationId`),
  CONSTRAINT `cpt_ecritures_comptables_ibfk_2491` FOREIGN KEY (`exerciceId`) REFERENCES `cpt_exercices` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `cpt_ecritures_comptables_ibfk_2492` FOREIGN KEY (`journalId`) REFERENCES `cpt_journaux_comptables` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `cpt_ecritures_comptables_ibfk_2493` FOREIGN KEY (`compteDebitId`) REFERENCES `cpt_comptes` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `cpt_ecritures_comptables_ibfk_2494` FOREIGN KEY (`compteCreditId`) REFERENCES `cpt_comptes` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `cpt_ecritures_comptables_ibfk_2495` FOREIGN KEY (`utilisateurSaisieId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `cpt_ecritures_comptables_ibfk_2496` FOREIGN KEY (`utilisateurValidationId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=84 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `cpt_exercices`;
CREATE TABLE `cpt_exercices` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(9) NOT NULL,
  `libelle` varchar(255) NOT NULL,
  `dateDebut` date NOT NULL,
  `dateFin` date NOT NULL,
  `statut` enum('Ouvert','En cours de clôture','Clôturé') NOT NULL DEFAULT 'Ouvert',
  `dateCloture` date DEFAULT NULL,
  `resultatNet` float DEFAULT NULL,
  `actif` tinyint(1) NOT NULL DEFAULT 1,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `cpt_frais_parcours`;
CREATE TABLE `cpt_frais_parcours` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `parcoursId` int(10) unsigned NOT NULL,
  `niveauEtudeId` int(10) unsigned NOT NULL,
  `anneeAcademiqueId` int(10) unsigned NOT NULL,
  `montantInscription` decimal(12,0) NOT NULL,
  `montantScolarite` decimal(12,0) NOT NULL,
  `nbMensualites` int(11) DEFAULT 10,
  `fraisBibliotheque` decimal(12,0) DEFAULT NULL,
  `fraisAssurance` decimal(12,0) DEFAULT NULL,
  `fraisLogement` decimal(12,0) DEFAULT NULL,
  `autresFrais` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `parcoursId` (`parcoursId`),
  KEY `niveauEtudeId` (`niveauEtudeId`),
  KEY `anneeAcademiqueId` (`anneeAcademiqueId`),
  CONSTRAINT `cpt_frais_parcours_ibfk_328` FOREIGN KEY (`parcoursId`) REFERENCES `ins_parcours` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `cpt_frais_parcours_ibfk_329` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ins_niveaux_etudes` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `cpt_frais_parcours_ibfk_330` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `cpt_journaux_comptables`;
CREATE TABLE `cpt_journaux_comptables` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(10) NOT NULL,
  `libelle` varchar(255) NOT NULL,
  `type` enum('Achat','Vente','Banque','Caisse','Paie','OD','Divers') NOT NULL,
  `description` text DEFAULT NULL,
  `actif` tinyint(1) NOT NULL DEFAULT 1,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `cpt_lignes_frais_etudiant`;
CREATE TABLE `cpt_lignes_frais_etudiant` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `dossierEtudiantId` int(10) unsigned NOT NULL,
  `type` enum('inscription','scolarite','bibliotheque','assurance','logement','document','penalite') NOT NULL,
  `montant` decimal(12,0) NOT NULL,
  `reductionId` int(10) unsigned DEFAULT NULL,
  `paye` tinyint(1) DEFAULT 0,
  `solde` decimal(12,0) DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `dossierEtudiantId` (`dossierEtudiantId`),
  KEY `reductionId` (`reductionId`),
  CONSTRAINT `cpt_lignes_frais_etudiant_ibfk_817` FOREIGN KEY (`dossierEtudiantId`) REFERENCES `ins_dossiers_etudiants` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `cpt_lignes_frais_etudiant_ibfk_818` FOREIGN KEY (`reductionId`) REFERENCES `cpt_reductions_frais` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `cpt_lignes_releves_bancaires`;
CREATE TABLE `cpt_lignes_releves_bancaires` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `releveBancaireId` int(10) unsigned NOT NULL,
  `dateOperation` date NOT NULL,
  `dateValeur` date DEFAULT NULL,
  `libelle` varchar(255) NOT NULL,
  `reference` varchar(100) DEFAULT NULL,
  `montant` decimal(15,2) NOT NULL,
  `type` enum('debit','credit') NOT NULL,
  `rapprochee` tinyint(1) DEFAULT 0,
  `ecritureComptableId` int(10) unsigned DEFAULT NULL,
  `dateRapprochement` date DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `releveBancaireId` (`releveBancaireId`),
  KEY `ecritureComptableId` (`ecritureComptableId`),
  CONSTRAINT `cpt_lignes_releves_bancaires_ibfk_219` FOREIGN KEY (`releveBancaireId`) REFERENCES `cpt_releves_bancaires` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `cpt_lignes_releves_bancaires_ibfk_220` FOREIGN KEY (`ecritureComptableId`) REFERENCES `cpt_ecritures_comptables` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `cpt_parametres_frais`;
CREATE TABLE `cpt_parametres_frais` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `cle` varchar(100) NOT NULL,
  `libelle` varchar(255) NOT NULL,
  `valeur` float NOT NULL DEFAULT 0,
  `description` text DEFAULT NULL,
  `type` enum('montant','compte_comptable','pourcentage','texte') NOT NULL DEFAULT 'montant',
  `module` varchar(50) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_parametre_frais_cle` (`cle`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `cpt_penalites_retard`;
CREATE TABLE `cpt_penalites_retard` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `echeanceId` int(10) unsigned NOT NULL,
  `montant` decimal(12,0) NOT NULL,
  `calcul` varchar(255) NOT NULL,
  `dateApplication` date NOT NULL,
  `payee` tinyint(1) DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `cpt_portefeuille_credit`;
CREATE TABLE `cpt_portefeuille_credit` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `dossierEtudiantId` int(10) unsigned NOT NULL,
  `type` enum('credit','consommation','ajustement') NOT NULL,
  `montant` decimal(12,0) NOT NULL,
  `soldeCourant` decimal(12,0) NOT NULL,
  `bordereauId` int(10) unsigned DEFAULT NULL,
  `echeanceId` int(10) unsigned DEFAULT NULL,
  `commentaire` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_portefeuille_credit_dossier` (`dossierEtudiantId`,`createdAt`),
  KEY `bordereauId` (`bordereauId`),
  KEY `echeanceId` (`echeanceId`),
  CONSTRAINT `cpt_portefeuille_credit_ibfk_1181` FOREIGN KEY (`bordereauId`) REFERENCES `ins_bordereaux` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `cpt_portefeuille_credit_ibfk_1182` FOREIGN KEY (`echeanceId`) REFERENCES `ins_echeances` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=91 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `cpt_reductions_frais`;
CREATE TABLE `cpt_reductions_frais` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `dossierEtudiantId` int(10) unsigned NOT NULL,
  `type` enum('bourse_externe','bourse_interne','exoneration','remise','fratrie') NOT NULL,
  `montant` decimal(12,0) DEFAULT NULL,
  `pourcentage` decimal(5,2) DEFAULT NULL,
  `validePar` int(10) unsigned NOT NULL,
  `dateValidation` date NOT NULL,
  `motif` text NOT NULL,
  `dateDebut` date NOT NULL,
  `dateFin` date NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `dossierEtudiantId` (`dossierEtudiantId`),
  KEY `validePar` (`validePar`),
  CONSTRAINT `cpt_reductions_frais_ibfk_227` FOREIGN KEY (`dossierEtudiantId`) REFERENCES `ins_dossiers_etudiants` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `cpt_reductions_frais_ibfk_228` FOREIGN KEY (`validePar`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `cpt_releves_bancaires`;
CREATE TABLE `cpt_releves_bancaires` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `compteBancaireId` int(10) unsigned NOT NULL,
  `dateDebut` date NOT NULL,
  `dateFin` date NOT NULL,
  `soldeOuverture` decimal(15,2) NOT NULL,
  `soldeFermeture` decimal(15,2) NOT NULL,
  `reference` varchar(100) DEFAULT NULL,
  `statut` enum('importe','verifie','rapproche') DEFAULT 'importe',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `compteBancaireId` (`compteBancaireId`),
  CONSTRAINT `cpt_releves_bancaires_ibfk_1` FOREIGN KEY (`compteBancaireId`) REFERENCES `cpt_comptes_bancaires` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `docgen_cachets`;
CREATE TABLE `docgen_cachets` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `libelle` varchar(200) NOT NULL,
  `imagePath` varchar(500) NOT NULL,
  `positionX` float DEFAULT 450,
  `positionY` float DEFAULT 700,
  `width` float DEFAULT 120,
  `height` float DEFAULT 120,
  `isActive` tinyint(1) DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `docgen_documents`;
CREATE TABLE `docgen_documents` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `typeId` int(10) unsigned NOT NULL,
  `templateId` int(10) unsigned DEFAULT NULL,
  `reference` varchar(50) DEFAULT NULL,
  `statut` varchar(30) DEFAULT 'brouillon',
  `filePath` varchar(500) DEFAULT NULL,
  `hash` varchar(128) DEFAULT NULL,
  `metadata` longtext DEFAULT NULL,
  `sourceType` varchar(50) DEFAULT NULL,
  `sourceId` int(10) unsigned DEFAULT NULL,
  `etablissementId` int(10) unsigned DEFAULT NULL,
  `generatedById` int(10) unsigned DEFAULT NULL,
  `version` int(11) DEFAULT 1,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `mailEnvoye` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `reference` (`reference`),
  KEY `idx_docgen_documents_site_created` (`etablissementId`,`createdAt`),
  KEY `typeId` (`typeId`),
  KEY `templateId` (`templateId`),
  CONSTRAINT `docgen_documents_ibfk_859` FOREIGN KEY (`typeId`) REFERENCES `docgen_types` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `docgen_documents_ibfk_860` FOREIGN KEY (`templateId`) REFERENCES `docgen_templates` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_docgen_documents_site` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=139 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `docgen_references`;
CREATE TABLE `docgen_references` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `typeId` int(10) unsigned NOT NULL,
  `annee` int(11) NOT NULL,
  `compteur` int(11) DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `typeId` (`typeId`),
  CONSTRAINT `docgen_references_ibfk_1` FOREIGN KEY (`typeId`) REFERENCES `docgen_types` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=32 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `docgen_signatures`;
CREATE TABLE `docgen_signatures` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `documentId` int(10) unsigned NOT NULL,
  `signataireId` int(10) unsigned NOT NULL,
  `signataireType` varchar(30) NOT NULL,
  `type` varchar(30) NOT NULL,
  `statut` varchar(20) DEFAULT 'en_attente',
  `signatureData` longtext DEFAULT NULL,
  `commentaire` text DEFAULT NULL,
  `signedAt` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `documentId` (`documentId`),
  CONSTRAINT `docgen_signatures_ibfk_1` FOREIGN KEY (`documentId`) REFERENCES `docgen_documents` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `docgen_templates`;
CREATE TABLE `docgen_templates` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `typeId` int(10) unsigned NOT NULL,
  `libelle` varchar(200) NOT NULL,
  `contenu` longtext NOT NULL,
  `variables` text DEFAULT NULL,
  `version` int(11) DEFAULT 1,
  `isDefault` tinyint(1) DEFAULT 1,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `typeId` (`typeId`),
  CONSTRAINT `docgen_templates_ibfk_1` FOREIGN KEY (`typeId`) REFERENCES `docgen_types` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=83 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `docgen_types`;
CREATE TABLE `docgen_types` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(20) NOT NULL,
  `libelle` varchar(200) NOT NULL,
  `categorie` varchar(50) NOT NULL,
  `moduleSource` varchar(50) NOT NULL,
  `description` text DEFAULT NULL,
  `signatureRequired` tinyint(1) DEFAULT 0,
  `dua` varchar(50) DEFAULT NULL,
  `autoGenerated` tinyint(1) DEFAULT 0,
  `format` varchar(10) DEFAULT 'PDF',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=167 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `docgen_workflows`;
CREATE TABLE `docgen_workflows` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `typeId` int(10) unsigned NOT NULL,
  `ordre` int(11) NOT NULL,
  `role` varchar(30) NOT NULL,
  `libelle` varchar(200) NOT NULL,
  `delaiHeures` int(11) DEFAULT 48,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `typeId` (`typeId`),
  CONSTRAINT `docgen_workflows_ibfk_1` FOREIGN KEY (`typeId`) REFERENCES `docgen_types` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `documents`;
CREATE TABLE `documents` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `cheminRelatif` varchar(1000) NOT NULL COMMENT 'Chemin relatif depuis racine stockage {annee}/{mois}/{type}/nomfichier',
  `nomFichier` varchar(255) NOT NULL COMMENT 'Nom de fichier assaini',
  `taille` bigint(20) unsigned NOT NULL DEFAULT 0 COMMENT 'Taille en octets',
  `sha256` char(64) DEFAULT NULL COMMENT 'Hash SHA-256 du fichier',
  `hash` char(64) DEFAULT NULL COMMENT 'Alias pour compatibilité',
  `direction` enum('cree','recu') NOT NULL DEFAULT 'cree' COMMENT 'cree = généré par l''application, recu = upload externe',
  `typeDocument` varchar(100) DEFAULT NULL COMMENT 'Type/catégorie du document',
  `mimeType` varchar(120) DEFAULT 'application/pdf',
  `createdAt` datetime NOT NULL DEFAULT current_timestamp(),
  `updatedAt` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_documents_chemin_relatif` (`cheminRelatif`(255)),
  KEY `idx_documents_sha256` (`sha256`),
  KEY `idx_documents_hash` (`hash`),
  KEY `idx_documents_direction` (`direction`),
  KEY `idx_documents_created_at` (`createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `elearning_annees`;
CREATE TABLE `elearning_annees` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `libelle` varchar(100) NOT NULL,
  `dateDebut` date NOT NULL,
  `dateFin` date NOT NULL,
  `active` tinyint(1) NOT NULL DEFAULT 0,
  `anneeAcademiqueId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_elearning_annees_libelle` (`libelle`),
  UNIQUE KEY `libelle` (`libelle`),
  UNIQUE KEY `libelle_2` (`libelle`),
  KEY `idx_elearning_annees_active` (`active`),
  KEY `fk_elearning_annees_annee_academique` (`anneeAcademiqueId`),
  CONSTRAINT `fk_elearning_annees_annee_academique` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `elearning_audit`;
CREATE TABLE `elearning_audit` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `acteurId` int(10) unsigned DEFAULT NULL,
  `acteurRole` varchar(50) DEFAULT NULL,
  `action` varchar(100) NOT NULL,
  `entite` varchar(50) NOT NULL,
  `entiteId` varchar(50) DEFAULT NULL,
  `payload` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`payload`)),
  `dateEvenement` datetime NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_elearning_audit_entite` (`entite`,`entiteId`),
  KEY `idx_elearning_audit_date` (`dateEvenement`),
  KEY `idx_elearning_audit_acteur` (`acteurId`),
  CONSTRAINT `elearning_audit_ibfk_1` FOREIGN KEY (`acteurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `elearning_centres_examens`;
CREATE TABLE `elearning_centres_examens` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(160) NOT NULL,
  `code` varchar(40) NOT NULL,
  `ville` varchar(120) NOT NULL,
  `adresse` varchar(500) DEFAULT NULL,
  `telephone` varchar(40) DEFAULT NULL,
  `capacite` int(10) unsigned NOT NULL,
  `responsableId` int(10) unsigned NOT NULL,
  `actif` tinyint(1) NOT NULL DEFAULT 1,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_elearning_centre_code` (`code`),
  UNIQUE KEY `code` (`code`),
  UNIQUE KEY `code_2` (`code`),
  KEY `idx_elearning_centre_responsable` (`responsableId`),
  CONSTRAINT `elearning_centres_examens_ibfk_1` FOREIGN KEY (`responsableId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

DROP TABLE IF EXISTS `elearning_certificats`;
CREATE TABLE `elearning_certificats` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `code` varchar(255) DEFAULT NULL,
  `dateObtention` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `coursId` int(10) unsigned DEFAULT NULL,
  `apprenantId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `coursId` (`coursId`),
  KEY `apprenantId` (`apprenantId`),
  CONSTRAINT `elearning_certificats_ibfk_505` FOREIGN KEY (`coursId`) REFERENCES `elearning_cours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `elearning_certificats_ibfk_506` FOREIGN KEY (`apprenantId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `elearning_commentaires`;
CREATE TABLE `elearning_commentaires` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `supportId` int(10) unsigned NOT NULL,
  `utilisateurId` int(11) NOT NULL,
  `message` text NOT NULL,
  `date` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `supportId` (`supportId`),
  CONSTRAINT `elearning_commentaires_ibfk_1` FOREIGN KEY (`supportId`) REFERENCES `elearning_supports` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `elearning_couplages_mail`;
CREATE TABLE `elearning_couplages_mail` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `supportId` int(10) unsigned NOT NULL,
  `emailEnvoye` varchar(255) NOT NULL,
  `dateEnvoi` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `supportId` (`supportId`),
  CONSTRAINT `elearning_couplages_mail_ibfk_1` FOREIGN KEY (`supportId`) REFERENCES `elearning_supports` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `elearning_cours`;
CREATE TABLE `elearning_cours` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `coursId` varchar(255) DEFAULT NULL,
  `titre` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `image` varchar(255) DEFAULT NULL,
  `statut` varchar(255) DEFAULT 'actif',
  `enseignantId` int(10) unsigned DEFAULT NULL,
  `format` varchar(255) DEFAULT 'mixte',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `code` varchar(50) DEFAULT NULL,
  `ueId` int(10) unsigned DEFAULT NULL,
  `niveauEtudeId` int(10) unsigned DEFAULT NULL,
  `anneeAcademiqueId` int(10) unsigned DEFAULT NULL,
  `nbCredits` int(10) unsigned NOT NULL DEFAULT 0,
  `coutUnitaire` decimal(15,2) DEFAULT NULL,
  `coutTotal` decimal(15,2) DEFAULT NULL,
  `chargeSupportId` int(10) unsigned DEFAULT NULL,
  `professeurId` int(10) unsigned DEFAULT NULL,
  `datePublication` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `enseignantId` (`enseignantId`),
  KEY `idx_elearning_cours_code` (`code`),
  KEY `fk_elearning_cours_ue` (`ueId`),
  KEY `fk_elearning_cours_niveau` (`niveauEtudeId`),
  KEY `fk_elearning_cours_annee` (`anneeAcademiqueId`),
  KEY `fk_elearning_cours_charge_support` (`chargeSupportId`),
  KEY `fk_elearning_cours_professeur` (`professeurId`),
  CONSTRAINT `elearning_cours_ibfk_1` FOREIGN KEY (`enseignantId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_elearning_cours_annee` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_elearning_cours_niveau` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ins_niveaux_etudes` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_elearning_cours_ue` FOREIGN KEY (`ueId`) REFERENCES `ins_cours` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `elearning_devoirs`;
CREATE TABLE `elearning_devoirs` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `dateLimite` datetime NOT NULL,
  `fichier` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `coursId` int(10) unsigned DEFAULT NULL,
  `enseignantId` int(10) unsigned DEFAULT NULL,
  `semestre` tinyint(3) unsigned DEFAULT NULL,
  `anneeAcademiqueId` int(10) unsigned DEFAULT NULL,
  `statut` enum('brouillon','publie','ferme') NOT NULL DEFAULT 'brouillon',
  `consignes` text DEFAULT NULL,
  `poids` decimal(5,2) NOT NULL DEFAULT 50.00,
  `datePublication` datetime DEFAULT NULL,
  `sujetFichier` varchar(500) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_elearning_devoir_cours_annee_semestre` (`coursId`,`anneeAcademiqueId`,`semestre`),
  KEY `coursId` (`coursId`),
  KEY `enseignantId` (`enseignantId`),
  KEY `fk_elearning_devoirs_annee` (`anneeAcademiqueId`),
  CONSTRAINT `elearning_devoirs_ibfk_511` FOREIGN KEY (`coursId`) REFERENCES `elearning_cours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `elearning_devoirs_ibfk_512` FOREIGN KEY (`enseignantId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_elearning_devoirs_annee` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `elearning_encaissements`;
CREATE TABLE `elearning_encaissements` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `enveloppeId` int(10) unsigned NOT NULL,
  `utilisateurId` int(10) unsigned NOT NULL,
  `agentId` int(10) unsigned DEFAULT NULL,
  `anneeAcademiqueId` int(10) unsigned NOT NULL,
  `montant` decimal(15,2) NOT NULL,
  `reference` varchar(191) DEFAULT NULL,
  `dateEncaissement` datetime NOT NULL,
  `statut` enum('saisi','valide','annule') NOT NULL DEFAULT 'saisi',
  `mouvementId` int(10) unsigned DEFAULT NULL,
  `commentaire` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_elearning_encaissements_annee_statut` (`anneeAcademiqueId`,`statut`),
  KEY `fk_elearning_encaissements_agent` (`agentId`),
  KEY `fk_elearning_encaissements_mouvement` (`mouvementId`),
  KEY `enveloppeId` (`enveloppeId`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `elearning_encaissements_ibfk_3` FOREIGN KEY (`enveloppeId`) REFERENCES `elearning_enveloppes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `elearning_encaissements_ibfk_4` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_elearning_encaissements_annee` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`),
  CONSTRAINT `fk_elearning_encaissements_mouvement` FOREIGN KEY (`mouvementId`) REFERENCES `elearning_mouvements` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `elearning_enveloppes`;
CREATE TABLE `elearning_enveloppes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `utilisateurId` int(10) unsigned NOT NULL,
  `dossierEtudiantId` int(10) unsigned DEFAULT NULL,
  `anneeAcademiqueId` int(10) unsigned NOT NULL,
  `montantAlloue` decimal(15,2) NOT NULL DEFAULT 0.00,
  `montantReserve` decimal(15,2) NOT NULL DEFAULT 0.00,
  `montantConsomme` decimal(15,2) NOT NULL DEFAULT 0.00,
  `statut` enum('ouverte','suspendue','cloturee') NOT NULL DEFAULT 'ouverte',
  `dateCloture` date DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_elearning_enveloppes_utilisateur_annee` (`utilisateurId`,`anneeAcademiqueId`),
  UNIQUE KEY `elearning_enveloppes_utilisateur_id_annee_academique_id` (`utilisateurId`,`anneeAcademiqueId`),
  KEY `idx_elearning_enveloppes_annee` (`anneeAcademiqueId`),
  CONSTRAINT `elearning_enveloppes_ibfk_1` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_elearning_enveloppes_annee` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `elearning_examens`;
CREATE TABLE `elearning_examens` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `coursId` int(10) unsigned NOT NULL,
  `anneeAcademiqueId` int(10) unsigned NOT NULL,
  `semestre` enum('semestre1','semestre2','semestre3','semestre4','annuel') NOT NULL DEFAULT 'annuel',
  `dateExamen` datetime DEFAULT NULL,
  `lieu` varchar(255) DEFAULT NULL,
  `dureeMinutes` int(10) unsigned DEFAULT NULL,
  `sujetFichier` varchar(500) NOT NULL,
  `statut` enum('brouillon','publie','termine') NOT NULL DEFAULT 'brouillon',
  `creePar` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_elearning_examen_cours_annee_semestre` (`coursId`,`anneeAcademiqueId`,`semestre`),
  KEY `idx_elearning_examens_annee` (`anneeAcademiqueId`),
  KEY `fk_elearning_examens_cree_par` (`creePar`),
  CONSTRAINT `elearning_examens_ibfk_1` FOREIGN KEY (`coursId`) REFERENCES `elearning_cours` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_elearning_examens_annee` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`),
  CONSTRAINT `fk_elearning_examens_cree_par` FOREIGN KEY (`creePar`) REFERENCES `aut_utilisateurs` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `elearning_messages`;
CREATE TABLE `elearning_messages` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `salonId` int(10) unsigned NOT NULL,
  `utilisateurId` int(11) NOT NULL,
  `message` text NOT NULL,
  `date` datetime DEFAULT NULL,
  `lu` tinyint(1) DEFAULT 0,
  `typeMessage` varchar(255) DEFAULT 'text',
  `pieceJointe` text DEFAULT NULL,
  `estModifie` tinyint(1) DEFAULT 0,
  `estSupprime` tinyint(1) DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `salonId` (`salonId`),
  CONSTRAINT `elearning_messages_ibfk_1` FOREIGN KEY (`salonId`) REFERENCES `elearning_salons` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `elearning_modules`;
CREATE TABLE `elearning_modules` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `coursId` int(10) unsigned NOT NULL,
  `titre` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `ordre` int(11) DEFAULT 0,
  `dateDisponible` date DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `anneeAcademiqueId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `coursId` (`coursId`),
  KEY `fk_elearning_modules_annee` (`anneeAcademiqueId`),
  CONSTRAINT `elearning_modules_ibfk_1` FOREIGN KEY (`coursId`) REFERENCES `elearning_cours` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_elearning_modules_annee` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `elearning_mouvements`;
CREATE TABLE `elearning_mouvements` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `enveloppeId` int(10) unsigned NOT NULL,
  `type` enum('credit','consommation','ajustement') NOT NULL,
  `montant` decimal(15,2) NOT NULL,
  `soldeCourant` decimal(15,2) NOT NULL,
  `commentaire` varchar(255) DEFAULT NULL,
  `referenceType` varchar(50) DEFAULT NULL,
  `referenceId` int(10) unsigned DEFAULT NULL,
  `dateMouvement` datetime NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_elearning_mouvements_enveloppe` (`enveloppeId`,`id`),
  KEY `idx_elearning_mouvements_date` (`dateMouvement`),
  CONSTRAINT `elearning_mouvements_ibfk_1` FOREIGN KEY (`enveloppeId`) REFERENCES `elearning_enveloppes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `elearning_notes_examens`;
CREATE TABLE `elearning_notes_examens` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `examenId` int(10) unsigned NOT NULL,
  `utilisateurId` int(10) unsigned NOT NULL,
  `note` decimal(5,2) NOT NULL,
  `commentaire` text DEFAULT NULL,
  `saisiePar` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `notePubliee` tinyint(1) NOT NULL DEFAULT 0,
  `notePublieeLe` datetime DEFAULT NULL,
  `notePublieePar` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_elearning_note_examen_etudiant` (`examenId`,`utilisateurId`),
  UNIQUE KEY `elearning_notes_examens_examen_id_utilisateur_id` (`examenId`,`utilisateurId`),
  KEY `fk_elearning_notes_examens_saisie_par` (`saisiePar`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `elearning_notes_examens_ibfk_3` FOREIGN KEY (`examenId`) REFERENCES `elearning_examens` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `elearning_notes_examens_ibfk_4` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `elearning_notifications`;
CREATE TABLE `elearning_notifications` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `utilisateurId` int(10) unsigned NOT NULL,
  `type` varchar(255) NOT NULL,
  `titre` varchar(255) DEFAULT NULL,
  `message` text NOT NULL,
  `lien` varchar(255) DEFAULT NULL,
  `lu` tinyint(1) DEFAULT 0,
  `date` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `evaluationId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_notification_evaluation_event` (`utilisateurId`,`evaluationId`,`type`(48))
) ENGINE=InnoDB AUTO_INCREMENT=168 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `elearning_participants_salon`;
CREATE TABLE `elearning_participants_salon` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `salonId` int(10) unsigned NOT NULL,
  `utilisateurId` int(10) unsigned NOT NULL,
  `dateAjout` datetime DEFAULT NULL,
  `role` varchar(255) DEFAULT 'membre',
  `dateDerniereLecture` datetime DEFAULT NULL,
  `estPresent` tinyint(1) DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `salonId` (`salonId`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `elearning_participants_salon_ibfk_511` FOREIGN KEY (`salonId`) REFERENCES `elearning_salons` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `elearning_participants_salon_ibfk_512` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `elearning_progression_apprenant`;
CREATE TABLE `elearning_progression_apprenant` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `supportId` int(10) unsigned NOT NULL,
  `apprenantId` int(10) unsigned NOT NULL,
  `termine` tinyint(1) DEFAULT 0,
  `tempsPasse` int(11) DEFAULT 0,
  `dernierAcces` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `supportId` (`supportId`),
  KEY `apprenantId` (`apprenantId`),
  CONSTRAINT `elearning_progression_apprenant_ibfk_505` FOREIGN KEY (`supportId`) REFERENCES `elearning_supports` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `elearning_progression_apprenant_ibfk_506` FOREIGN KEY (`apprenantId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `elearning_quiz`;
CREATE TABLE `elearning_quiz` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `tempsLimite` int(11) DEFAULT NULL,
  `questions` text NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `coursId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `coursId` (`coursId`),
  CONSTRAINT `elearning_quiz_ibfk_1` FOREIGN KEY (`coursId`) REFERENCES `elearning_cours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `elearning_reponses_quiz`;
CREATE TABLE `elearning_reponses_quiz` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `reponses` text NOT NULL,
  `score` float DEFAULT NULL,
  `total` int(11) DEFAULT NULL,
  `date` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `quizId` int(10) unsigned DEFAULT NULL,
  `apprenantId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `quizId` (`quizId`),
  KEY `apprenantId` (`apprenantId`),
  CONSTRAINT `elearning_reponses_quiz_ibfk_507` FOREIGN KEY (`quizId`) REFERENCES `elearning_quiz` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `elearning_reponses_quiz_ibfk_508` FOREIGN KEY (`apprenantId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `elearning_reservations_examens`;
CREATE TABLE `elearning_reservations_examens` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `examenId` int(10) unsigned NOT NULL,
  `sessionId` int(10) unsigned NOT NULL,
  `utilisateurId` int(10) unsigned NOT NULL,
  `statut` enum('reservee','presente','absente','annulee') NOT NULL DEFAULT 'reservee',
  `marquePar` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_elearning_reservation_exam_student` (`examenId`,`utilisateurId`),
  KEY `idx_elearning_reservation_session` (`sessionId`,`statut`),
  KEY `fk_elearning_reservation_marker` (`marquePar`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `elearning_reservations_examens_ibfk_4` FOREIGN KEY (`examenId`) REFERENCES `elearning_examens` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `elearning_reservations_examens_ibfk_5` FOREIGN KEY (`sessionId`) REFERENCES `elearning_sessions_examens` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `elearning_reservations_examens_ibfk_6` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

DROP TABLE IF EXISTS `elearning_salons`;
CREATE TABLE `elearning_salons` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `coursId` int(10) unsigned DEFAULT NULL,
  `titre` varchar(255) NOT NULL,
  `type` varchar(255) DEFAULT 'groupe',
  `dateCreation` datetime DEFAULT NULL,
  `codeInvitation` varchar(255) DEFAULT NULL,
  `createdById` int(10) unsigned DEFAULT NULL,
  `photo` varchar(255) DEFAULT NULL,
  `icone` varchar(255) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `estPrive` tinyint(1) DEFAULT 1,
  `dernierMessage` text DEFAULT NULL,
  `dateDernierMessage` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `codeInvitation` (`codeInvitation`),
  KEY `coursId` (`coursId`),
  KEY `createdById` (`createdById`),
  CONSTRAINT `elearning_salons_ibfk_511` FOREIGN KEY (`coursId`) REFERENCES `elearning_cours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `elearning_salons_ibfk_512` FOREIGN KEY (`createdById`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `elearning_selections_cours`;
CREATE TABLE `elearning_selections_cours` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `enveloppeId` int(10) unsigned NOT NULL,
  `utilisateurId` int(10) unsigned NOT NULL,
  `dossierEtudiantId` int(10) unsigned DEFAULT NULL,
  `coursId` int(10) unsigned NOT NULL,
  `ueId` int(10) unsigned DEFAULT NULL,
  `anneeAcademiqueId` int(10) unsigned NOT NULL,
  `credits` int(10) unsigned NOT NULL DEFAULT 0,
  `coutFige` decimal(15,2) NOT NULL,
  `statut` enum('propose','en_attente_comite','valide_payee','acces_ouvert','rejete','retiree','remboursee') NOT NULL DEFAULT 'propose',
  `dateProposition` datetime NOT NULL,
  `dateValidation` datetime DEFAULT NULL,
  `validePar` int(10) unsigned DEFAULT NULL,
  `mouvementId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_elearning_selections_cours` (`utilisateurId`,`coursId`,`anneeAcademiqueId`),
  KEY `idx_elearning_selections_cours_statut` (`statut`),
  KEY `fk_elearning_selections_cours_ue` (`ueId`),
  KEY `fk_elearning_selections_cours_annee` (`anneeAcademiqueId`),
  KEY `fk_elearning_selections_cours_valide_par` (`validePar`),
  KEY `fk_elearning_selections_cours_mouvement` (`mouvementId`),
  KEY `enveloppeId` (`enveloppeId`),
  KEY `coursId` (`coursId`),
  CONSTRAINT `elearning_selections_cours_ibfk_3` FOREIGN KEY (`enveloppeId`) REFERENCES `elearning_enveloppes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `elearning_selections_cours_ibfk_4` FOREIGN KEY (`coursId`) REFERENCES `elearning_cours` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_elearning_selections_cours_annee` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`),
  CONSTRAINT `fk_elearning_selections_cours_mouvement` FOREIGN KEY (`mouvementId`) REFERENCES `elearning_mouvements` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_elearning_selections_cours_ue` FOREIGN KEY (`ueId`) REFERENCES `ins_cours` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_elearning_selections_cours_utilisateur` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_elearning_selections_cours_valide_par` FOREIGN KEY (`validePar`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `elearning_sessions_examens`;
CREATE TABLE `elearning_sessions_examens` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `examenId` int(10) unsigned NOT NULL,
  `centreId` int(10) unsigned NOT NULL,
  `dateExamen` datetime NOT NULL,
  `capacite` int(10) unsigned NOT NULL,
  `statut` enum('ouverte','fermee','annulee') NOT NULL DEFAULT 'ouverte',
  `creePar` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_elearning_session_exam_date` (`examenId`,`dateExamen`),
  KEY `idx_elearning_session_centre_date` (`centreId`,`dateExamen`),
  KEY `fk_elearning_session_creator` (`creePar`),
  CONSTRAINT `elearning_sessions_examens_ibfk_3` FOREIGN KEY (`examenId`) REFERENCES `elearning_examens` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `elearning_sessions_examens_ibfk_4` FOREIGN KEY (`centreId`) REFERENCES `elearning_centres_examens` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_elearning_session_creator` FOREIGN KEY (`creePar`) REFERENCES `aut_utilisateurs` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

DROP TABLE IF EXISTS `elearning_soumissions_devoirs`;
CREATE TABLE `elearning_soumissions_devoirs` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `fichier` varchar(255) NOT NULL,
  `note` float DEFAULT NULL,
  `commentaire` text DEFAULT NULL,
  `dateSoumission` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `devoirId` int(10) unsigned DEFAULT NULL,
  `apprenantId` int(10) unsigned DEFAULT NULL,
  `dateCorrection` datetime DEFAULT NULL,
  `corrigePar` int(10) unsigned DEFAULT NULL,
  `notePubliee` tinyint(1) NOT NULL DEFAULT 0,
  `notePublieeLe` datetime DEFAULT NULL,
  `notePublieePar` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `devoirId` (`devoirId`),
  KEY `apprenantId` (`apprenantId`),
  KEY `fk_elearning_soumissions_corrige_par` (`corrigePar`),
  CONSTRAINT `elearning_soumissions_devoirs_ibfk_507` FOREIGN KEY (`devoirId`) REFERENCES `elearning_devoirs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `elearning_soumissions_devoirs_ibfk_508` FOREIGN KEY (`apprenantId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `elearning_supports`;
CREATE TABLE `elearning_supports` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `moduleId` int(10) unsigned NOT NULL,
  `type` varchar(255) NOT NULL,
  `fichierOriginal` varchar(255) NOT NULL,
  `fichierCompresse` varchar(255) DEFAULT NULL,
  `dureeVideo` varchar(255) DEFAULT NULL,
  `taille` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `anneeAcademiqueId` int(10) unsigned DEFAULT NULL,
  `accessibilite` enum('libre','paye') NOT NULL DEFAULT 'paye',
  `titre` varchar(255) DEFAULT NULL,
  `cheminFichier` varchar(500) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `moduleId` (`moduleId`),
  KEY `fk_elearning_supports_annee` (`anneeAcademiqueId`),
  CONSTRAINT `elearning_supports_ibfk_1` FOREIGN KEY (`moduleId`) REFERENCES `elearning_modules` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_elearning_supports_annee` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `elearning_tarifs_credit`;
CREATE TABLE `elearning_tarifs_credit` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `cle` varchar(100) NOT NULL,
  `libelle` varchar(255) NOT NULL,
  `valeur` decimal(15,2) NOT NULL DEFAULT 0.00,
  `unite` varchar(20) NOT NULL DEFAULT 'FCFA',
  `dateEffet` date NOT NULL,
  `anneeAcademiqueId` int(10) unsigned DEFAULT NULL,
  `actif` tinyint(1) NOT NULL DEFAULT 1,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_elearning_tarifs_credit_cle` (`cle`),
  UNIQUE KEY `cle` (`cle`),
  UNIQUE KEY `cle_2` (`cle`),
  KEY `idx_elearning_tarifs_credit_date_effet` (`dateEffet`),
  KEY `fk_elearning_tarifs_credit_annee` (`anneeAcademiqueId`),
  CONSTRAINT `fk_elearning_tarifs_credit_annee` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `eta_etablissements`;
CREATE TABLE `eta_etablissements` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `type` varchar(255) DEFAULT NULL,
  `pays` varchar(255) DEFAULT NULL,
  `ville` varchar(255) DEFAULT NULL,
  `adresse` text DEFAULT NULL,
  `telephone` varchar(255) DEFAULT NULL,
  `email` varchar(255) DEFAULT NULL,
  `siteWeb` varchar(255) DEFAULT NULL,
  `code` varchar(10) DEFAULT NULL,
  `logo` varchar(255) DEFAULT NULL,
  `devise` varchar(10) DEFAULT 'FCFA',
  `anneeScolaireCourante` varchar(20) DEFAULT NULL,
  `actif` tinyint(1) DEFAULT 1,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `site` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ext_applications`;
CREATE TABLE `ext_applications` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `code` varchar(100) NOT NULL,
  `clientId` varchar(100) NOT NULL,
  `clientSecretHash` varchar(64) NOT NULL,
  `environment` enum('local','recette','production') NOT NULL DEFAULT 'recette',
  `active` tinyint(1) NOT NULL DEFAULT 1,
  `allowedScopes` text NOT NULL,
  `allowedRoutes` text NOT NULL,
  `allowedSiteIds` text NOT NULL,
  `allowedIpAddresses` text NOT NULL,
  `webhookUrl` varchar(500) DEFAULT NULL,
  `webhookSecretEncrypted` text DEFAULT NULL,
  `rateLimitPerMinute` int(10) unsigned NOT NULL DEFAULT 300,
  `expiresAt` datetime DEFAULT NULL,
  `lastUsedAt` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  UNIQUE KEY `clientId` (`clientId`),
  UNIQUE KEY `code_2` (`code`),
  UNIQUE KEY `clientId_2` (`clientId`),
  UNIQUE KEY `code_3` (`code`),
  UNIQUE KEY `clientId_3` (`clientId`),
  UNIQUE KEY `code_4` (`code`),
  UNIQUE KEY `clientId_4` (`clientId`),
  UNIQUE KEY `code_5` (`code`),
  UNIQUE KEY `clientId_5` (`clientId`),
  UNIQUE KEY `code_6` (`code`),
  UNIQUE KEY `clientId_6` (`clientId`),
  UNIQUE KEY `code_7` (`code`),
  UNIQUE KEY `clientId_7` (`clientId`),
  UNIQUE KEY `code_8` (`code`),
  UNIQUE KEY `clientId_8` (`clientId`),
  UNIQUE KEY `code_9` (`code`),
  UNIQUE KEY `clientId_9` (`clientId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ext_audit_logs`;
CREATE TABLE `ext_audit_logs` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `applicationId` int(10) unsigned DEFAULT NULL,
  `requestId` varchar(100) NOT NULL,
  `method` varchar(10) NOT NULL,
  `path` varchar(500) NOT NULL,
  `httpStatus` int(10) unsigned NOT NULL,
  `ipAddress` varchar(100) DEFAULT NULL,
  `siteId` int(10) unsigned DEFAULT NULL,
  `durationMs` int(10) unsigned NOT NULL DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ext_idempotency_keys`;
CREATE TABLE `ext_idempotency_keys` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `applicationId` int(10) unsigned NOT NULL,
  `keyHash` varchar(64) NOT NULL,
  `requestHash` varchar(64) NOT NULL,
  `responseStatus` int(10) unsigned NOT NULL,
  `responseBodyJson` longtext NOT NULL,
  `expiresAt` datetime NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ext_idempotency_keys_application_id_key_hash` (`applicationId`,`keyHash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ext_partner_accounts`;
CREATE TABLE `ext_partner_accounts` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `applicationId` int(10) unsigned NOT NULL,
  `username` varchar(100) NOT NULL,
  `passwordHash` varchar(255) NOT NULL,
  `photoMimeType` varchar(50) DEFAULT NULL,
  `photoData` longtext DEFAULT NULL,
  `tokenVersion` int(10) unsigned NOT NULL DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `applicationId` (`applicationId`),
  UNIQUE KEY `username` (`username`),
  UNIQUE KEY `applicationId_2` (`applicationId`),
  UNIQUE KEY `username_2` (`username`),
  UNIQUE KEY `applicationId_3` (`applicationId`),
  UNIQUE KEY `username_3` (`username`),
  UNIQUE KEY `applicationId_4` (`applicationId`),
  UNIQUE KEY `username_4` (`username`),
  UNIQUE KEY `applicationId_5` (`applicationId`),
  UNIQUE KEY `username_5` (`username`),
  UNIQUE KEY `applicationId_6` (`applicationId`),
  UNIQUE KEY `username_6` (`username`),
  UNIQUE KEY `applicationId_7` (`applicationId`),
  UNIQUE KEY `username_7` (`username`),
  UNIQUE KEY `applicationId_8` (`applicationId`),
  UNIQUE KEY `username_8` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ext_route_keys`;
CREATE TABLE `ext_route_keys` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `applicationId` int(10) unsigned NOT NULL,
  `routeKeyId` varchar(100) NOT NULL,
  `routePath` varchar(500) NOT NULL,
  `keyHash` varchar(64) NOT NULL,
  `active` tinyint(1) NOT NULL DEFAULT 1,
  `expiresAt` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `routeKeyId` (`routeKeyId`),
  UNIQUE KEY `ext_route_keys_application_id_route_path` (`applicationId`,`routePath`),
  UNIQUE KEY `routeKeyId_2` (`routeKeyId`),
  UNIQUE KEY `routeKeyId_3` (`routeKeyId`),
  UNIQUE KEY `routeKeyId_4` (`routeKeyId`),
  UNIQUE KEY `routeKeyId_5` (`routeKeyId`),
  UNIQUE KEY `routeKeyId_6` (`routeKeyId`),
  UNIQUE KEY `routeKeyId_7` (`routeKeyId`),
  UNIQUE KEY `routeKeyId_8` (`routeKeyId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ext_webhook_deliveries`;
CREATE TABLE `ext_webhook_deliveries` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `applicationId` int(10) unsigned NOT NULL,
  `deliveryId` varchar(100) NOT NULL,
  `eventType` varchar(150) NOT NULL,
  `payloadJson` longtext NOT NULL,
  `status` enum('pending','sent','failed') NOT NULL DEFAULT 'pending',
  `attemptCount` int(10) unsigned NOT NULL DEFAULT 0,
  `lastHttpStatus` int(10) unsigned DEFAULT NULL,
  `lastError` varchar(1000) DEFAULT NULL,
  `nextAttemptAt` datetime DEFAULT NULL,
  `deliveredAt` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `deliveryId` (`deliveryId`),
  UNIQUE KEY `deliveryId_2` (`deliveryId`),
  UNIQUE KEY `deliveryId_3` (`deliveryId`),
  UNIQUE KEY `deliveryId_4` (`deliveryId`),
  UNIQUE KEY `deliveryId_5` (`deliveryId`),
  UNIQUE KEY `deliveryId_6` (`deliveryId`),
  UNIQUE KEY `deliveryId_7` (`deliveryId`),
  UNIQUE KEY `deliveryId_8` (`deliveryId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ged_audit_logs`;
CREATE TABLE `ged_audit_logs` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `documentId` int(10) unsigned NOT NULL,
  `userId` int(10) unsigned NOT NULL,
  `action` enum('consultation','telechargement','creation','modification','validation','archivage','marquage_destruction','suppression_effective','restauration','nouvelle_version','verrouillage','deverrouillage','verification_integrite') NOT NULL,
  `actionDate` datetime NOT NULL,
  `details` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `documentId` (`documentId`),
  CONSTRAINT `ged_audit_logs_ibfk_1` FOREIGN KEY (`documentId`) REFERENCES `ged_documents` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=80 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ged_backups`;
CREATE TABLE `ged_backups` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `path` varchar(500) NOT NULL,
  `totalDocuments` int(10) unsigned NOT NULL DEFAULT 0,
  `totalSize` bigint(20) unsigned NOT NULL DEFAULT 0,
  `status` enum('pending','completed','failed','restored') NOT NULL DEFAULT 'pending',
  `startedBy` int(10) unsigned NOT NULL,
  `completedAt` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ged_disposal_records`;
CREATE TABLE `ged_disposal_records` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `documentId` int(10) unsigned NOT NULL,
  `reason` varchar(255) NOT NULL,
  `requestedBy` int(10) unsigned NOT NULL,
  `requestedAt` datetime NOT NULL,
  `status` enum('en_attente','validee','rejetee') NOT NULL DEFAULT 'en_attente',
  `confirmedBy` int(10) unsigned DEFAULT NULL,
  `confirmedAt` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `documentId` (`documentId`),
  KEY `requestedBy` (`requestedBy`),
  KEY `confirmedBy` (`confirmedBy`),
  CONSTRAINT `ged_disposal_records_ibfk_349` FOREIGN KEY (`documentId`) REFERENCES `ged_documents` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ged_disposal_records_ibfk_350` FOREIGN KEY (`requestedBy`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ged_disposal_records_ibfk_351` FOREIGN KEY (`confirmedBy`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ged_document_access_grants`;
CREATE TABLE `ged_document_access_grants` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `documentId` int(10) unsigned NOT NULL,
  `userId` int(10) unsigned NOT NULL,
  `grantedBy` int(10) unsigned NOT NULL,
  `grantedAt` datetime NOT NULL,
  `expiresAt` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `documentId` (`documentId`),
  CONSTRAINT `ged_document_access_grants_ibfk_1` FOREIGN KEY (`documentId`) REFERENCES `ged_documents` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ged_document_tags`;
CREATE TABLE `ged_document_tags` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `documentId` int(10) unsigned NOT NULL,
  `tagId` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ged_document_tags_document_id_tag_id` (`documentId`,`tagId`),
  KEY `tagId` (`tagId`),
  CONSTRAINT `ged_document_tags_ibfk_233` FOREIGN KEY (`documentId`) REFERENCES `ged_documents` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ged_document_tags_ibfk_234` FOREIGN KEY (`tagId`) REFERENCES `ged_tags` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ged_document_types`;
CREATE TABLE `ged_document_types` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `domainId` int(10) unsigned NOT NULL,
  `code` varchar(255) NOT NULL,
  `shortCode` varchar(255) DEFAULT NULL,
  `label` varchar(255) NOT NULL,
  `defaultConfidentiality` enum('public','interne','restreint','confidentiel') NOT NULL DEFAULT 'interne',
  `duaDurationYears` int(11) DEFAULT NULL,
  `isPermanent` tinyint(1) NOT NULL DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  KEY `domainId` (`domainId`),
  CONSTRAINT `ged_document_types_ibfk_1` FOREIGN KEY (`domainId`) REFERENCES `ged_domains` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=32 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ged_documents`;
CREATE TABLE `ged_documents` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `reference` varchar(255) DEFAULT NULL,
  `eleve` varchar(255) DEFAULT NULL,
  `parcours` varchar(255) DEFAULT NULL,
  `categorie` varchar(255) DEFAULT NULL,
  `tags` text DEFAULT NULL,
  `nommage` varchar(255) DEFAULT NULL,
  `type` varchar(255) DEFAULT 'PDF',
  `statut` varchar(255) NOT NULL DEFAULT 'Disponible',
  `fichier` varchar(255) NOT NULL,
  `dureeConservation` varchar(255) DEFAULT NULL,
  `archivedUntil` datetime DEFAULT NULL,
  `isArchived` tinyint(1) NOT NULL DEFAULT 0,
  `domainId` int(10) unsigned DEFAULT NULL,
  `documentTypeId` int(10) unsigned DEFAULT NULL,
  `classificationPath` varchar(255) DEFAULT NULL,
  `sourceType` enum('genere_application','numerise_interne','recu_externe','document_sortant') NOT NULL DEFAULT 'numerise_interne',
  `externalIssuer` varchar(255) DEFAULT NULL,
  `receptionDate` date DEFAULT NULL,
  `confidentialityLevel` enum('public','interne','restreint','confidentiel') NOT NULL DEFAULT 'interne',
  `lifecycleStatus` enum('courant','intermediaire','definitif','a_detruire') NOT NULL DEFAULT 'courant',
  `duaEndDate` date DEFAULT NULL,
  `integrityHash` varchar(64) DEFAULT NULL,
  `versionMajor` int(11) NOT NULL DEFAULT 1,
  `versionMinor` int(11) NOT NULL DEFAULT 0,
  `versionComment` varchar(255) DEFAULT NULL,
  `parentDocumentId` int(10) unsigned DEFAULT NULL,
  `isCurrentVersion` tinyint(1) NOT NULL DEFAULT 1,
  `isLocked` tinyint(1) NOT NULL DEFAULT 0,
  `lockedBy` int(10) unsigned DEFAULT NULL,
  `lockedAt` datetime DEFAULT NULL,
  `processus_generateur_id` char(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_bin DEFAULT NULL,
  `storage_location` varchar(50) NOT NULL DEFAULT 'local',
  `is_encrypted` tinyint(1) NOT NULL DEFAULT 0,
  `encryption_key_id` varchar(255) DEFAULT NULL,
  `anneeAcademiqueId` int(10) unsigned DEFAULT NULL,
  `parcoursId` int(10) unsigned DEFAULT NULL,
  `niveauEtudeId` int(10) unsigned DEFAULT NULL,
  `semestre` enum('semestre1','semestre2','semestre3','semestre4','semestre5','semestre6') DEFAULT NULL,
  `classeId` int(10) unsigned DEFAULT NULL,
  `salleId` int(10) unsigned DEFAULT NULL,
  `cursusApprenantId` int(10) unsigned DEFAULT NULL,
  `inscriptionDossierId` int(10) unsigned DEFAULT NULL,
  `bulletinId` int(10) unsigned DEFAULT NULL,
  `bordereauId` int(10) unsigned DEFAULT NULL,
  `folderId` int(10) unsigned DEFAULT NULL,
  `sessionId` int(10) unsigned DEFAULT NULL,
  `metadata` text DEFAULT NULL,
  `taille` varchar(255) DEFAULT NULL,
  `uploaderId` int(10) unsigned NOT NULL,
  `nbPages` int(11) DEFAULT NULL,
  `auteur` varchar(255) DEFAULT NULL,
  `dateDocument` date DEFAULT NULL,
  `contenuTexte` longtext DEFAULT NULL,
  `destinataire` varchar(255) DEFAULT NULL,
  `dateEnvoi` date DEFAULT NULL,
  `modeEnvoi` enum('courrier','email','remise_main_propre','fax') DEFAULT NULL,
  `accuseReception` tinyint(1) NOT NULL DEFAULT 0,
  `numeroCourrier` varchar(50) DEFAULT NULL,
  `verificationCode` varchar(8) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `domainId` (`domainId`),
  KEY `documentTypeId` (`documentTypeId`),
  KEY `parentDocumentId` (`parentDocumentId`),
  KEY `lockedBy` (`lockedBy`),
  KEY `processus_generateur_id` (`processus_generateur_id`),
  KEY `folderId` (`folderId`),
  KEY `sessionId` (`sessionId`),
  KEY `uploaderId` (`uploaderId`),
  CONSTRAINT `ged_documents_ibfk_3393` FOREIGN KEY (`domainId`) REFERENCES `ged_domains` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ged_documents_ibfk_3394` FOREIGN KEY (`documentTypeId`) REFERENCES `ged_document_types` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ged_documents_ibfk_3395` FOREIGN KEY (`parentDocumentId`) REFERENCES `ged_documents` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ged_documents_ibfk_3396` FOREIGN KEY (`lockedBy`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ged_documents_ibfk_3397` FOREIGN KEY (`processus_generateur_id`) REFERENCES `ged_processus` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ged_documents_ibfk_3398` FOREIGN KEY (`folderId`) REFERENCES `ged_folders` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ged_documents_ibfk_3399` FOREIGN KEY (`sessionId`) REFERENCES `ged_sessions` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ged_documents_ibfk_3400` FOREIGN KEY (`uploaderId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=63 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ged_domains`;
CREATE TABLE `ged_domains` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(255) NOT NULL,
  `label` varchar(255) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ged_fichiers_stockes`;
CREATE TABLE `ged_fichiers_stockes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `originKey` varchar(500) NOT NULL,
  `originType` enum('import','legacy') NOT NULL,
  `sourceTable` varchar(100) DEFAULT NULL,
  `sourceRecordId` varchar(191) DEFAULT NULL,
  `sourceColumn` varchar(100) DEFAULT NULL,
  `titre` varchar(255) NOT NULL,
  `nomFichier` varchar(255) NOT NULL,
  `relativePath` varchar(1000) NOT NULL,
  `mimeType` varchar(120) NOT NULL,
  `taille` bigint(20) unsigned NOT NULL DEFAULT 0,
  `integrityHash` char(64) DEFAULT NULL,
  `categorie` enum('academique','financier','administratif','autre') NOT NULL DEFAULT 'autre',
  `anneeAcademiqueId` int(10) unsigned DEFAULT NULL,
  `etablissementId` int(10) unsigned DEFAULT NULL,
  `filiereId` int(10) unsigned DEFAULT NULL,
  `filiere` varchar(191) DEFAULT NULL,
  `niveauEtudeId` int(10) unsigned DEFAULT NULL,
  `parcoursId` int(10) unsigned DEFAULT NULL,
  `classeId` int(10) unsigned DEFAULT NULL,
  `createdBy` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ged_fichiers_stockes_origin` (`originKey`),
  UNIQUE KEY `originKey` (`originKey`),
  UNIQUE KEY `originKey_2` (`originKey`),
  KEY `idx_ged_fichiers_stockes_site_categorie` (`etablissementId`,`categorie`),
  KEY `idx_ged_fichiers_stockes_annee` (`anneeAcademiqueId`),
  KEY `idx_ged_fichiers_stockes_parcours` (`parcoursId`),
  KEY `idx_ged_fichiers_stockes_classe` (`classeId`)
) ENGINE=InnoDB AUTO_INCREMENT=541 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `ged_folders`;
CREATE TABLE `ged_folders` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `parentId` int(10) unsigned DEFAULT NULL,
  `domainId` int(10) unsigned DEFAULT NULL,
  `createdBy` int(10) unsigned NOT NULL,
  `isAutoGenerated` tinyint(1) NOT NULL DEFAULT 0,
  `folderType` varchar(30) DEFAULT NULL,
  `anneeAcademiqueId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `parentId` (`parentId`),
  KEY `domainId` (`domainId`),
  KEY `createdBy` (`createdBy`),
  CONSTRAINT `ged_folders_ibfk_1273` FOREIGN KEY (`parentId`) REFERENCES `ged_folders` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ged_folders_ibfk_1274` FOREIGN KEY (`domainId`) REFERENCES `ged_domains` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ged_folders_ibfk_1275` FOREIGN KEY (`createdBy`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3175 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ged_notifications`;
CREATE TABLE `ged_notifications` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `documentId` int(10) unsigned NOT NULL,
  `type` enum('dua_expiration','dua_approche','destruction_imminente','signature_demandee','signature_effectuee') NOT NULL,
  `message` varchar(500) NOT NULL,
  `destinataireId` int(10) unsigned DEFAULT NULL,
  `lu` tinyint(1) NOT NULL DEFAULT 0,
  `luAt` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ged_processus`;
CREATE TABLE `ged_processus` (
  `id` char(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_bin NOT NULL,
  `code` varchar(50) NOT NULL,
  `libelle` varchar(150) NOT NULL,
  `description` text DEFAULT NULL,
  `module_source` varchar(50) DEFAULT NULL,
  `is_actif` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ged_reference_counters`;
CREATE TABLE `ged_reference_counters` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `domainCode` varchar(255) NOT NULL,
  `year` int(11) NOT NULL,
  `lastSequence` int(11) NOT NULL DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ged_reference_counters_domain_code_year` (`domainCode`,`year`)
) ENGINE=InnoDB AUTO_INCREMENT=58 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ged_registre_courrier`;
CREATE TABLE `ged_registre_courrier` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `sens` enum('entrant','sortant') NOT NULL,
  `numeroOrdre` int(11) NOT NULL,
  `annee` int(11) NOT NULL,
  `dateCourrier` date DEFAULT NULL,
  `expediteur` varchar(255) DEFAULT NULL,
  `destinataire` varchar(255) DEFAULT NULL,
  `objet` varchar(255) NOT NULL,
  `modeEnvoi` enum('courrier','email','remise_main_propre','fax') DEFAULT NULL,
  `accuseReception` tinyint(1) NOT NULL DEFAULT 0,
  `referenceDocument` varchar(255) DEFAULT NULL,
  `annotations` text DEFAULT NULL,
  `documentId` int(10) unsigned DEFAULT NULL,
  `utilisateurId` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `documentId` (`documentId`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `ged_registre_courrier_ibfk_233` FOREIGN KEY (`documentId`) REFERENCES `ged_documents` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ged_registre_courrier_ibfk_234` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ged_role_permissions`;
CREATE TABLE `ged_role_permissions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `confidentialityLevel` enum('public','interne','restreint','confidentiel') NOT NULL,
  `role` varchar(255) NOT NULL,
  `canRead` tinyint(1) NOT NULL DEFAULT 1,
  `canWrite` tinyint(1) NOT NULL DEFAULT 0,
  `canDelete` tinyint(1) NOT NULL DEFAULT 0,
  `canDownload` tinyint(1) NOT NULL DEFAULT 1,
  `processusGenerateurId` char(36) CHARACTER SET utf8mb3 COLLATE utf8mb3_bin DEFAULT NULL,
  `domainId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_rp_conf_level_role_proc_dom` (`confidentialityLevel`,`role`,`processusGenerateurId`,`domainId`),
  KEY `processusGenerateurId` (`processusGenerateurId`),
  KEY `domainId` (`domainId`),
  CONSTRAINT `ged_role_permissions_ibfk_233` FOREIGN KEY (`processusGenerateurId`) REFERENCES `ged_processus` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ged_role_permissions_ibfk_234` FOREIGN KEY (`domainId`) REFERENCES `ged_domains` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=42 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ged_sessions`;
CREATE TABLE `ged_sessions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `startDate` datetime DEFAULT NULL,
  `endDate` datetime DEFAULT NULL,
  `folderId` int(10) unsigned DEFAULT NULL,
  `categorie` varchar(255) DEFAULT NULL,
  `status` varchar(255) NOT NULL DEFAULT 'active',
  `fields` text DEFAULT NULL,
  `participantIds` text DEFAULT NULL,
  `createdBy` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `createdBy` (`createdBy`),
  CONSTRAINT `ged_sessions_ibfk_1` FOREIGN KEY (`createdBy`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ged_signatures`;
CREATE TABLE `ged_signatures` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `documentId` int(10) unsigned NOT NULL,
  `requestedBy` int(10) unsigned NOT NULL,
  `requestedAt` datetime NOT NULL,
  `status` enum('en_attente','signe','rejete') NOT NULL DEFAULT 'en_attente',
  `signedBy` int(10) unsigned DEFAULT NULL,
  `signedAt` datetime DEFAULT NULL,
  `rejectReason` varchar(255) DEFAULT NULL,
  `rejectedBy` int(10) unsigned DEFAULT NULL,
  `rejectedAt` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `documentId` (`documentId`),
  KEY `requestedBy` (`requestedBy`),
  KEY `signedBy` (`signedBy`),
  KEY `rejectedBy` (`rejectedBy`),
  CONSTRAINT `ged_signatures_ibfk_465` FOREIGN KEY (`documentId`) REFERENCES `ged_documents` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ged_signatures_ibfk_466` FOREIGN KEY (`requestedBy`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ged_signatures_ibfk_467` FOREIGN KEY (`signedBy`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ged_signatures_ibfk_468` FOREIGN KEY (`rejectedBy`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ged_tags`;
CREATE TABLE `ged_tags` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(100) NOT NULL,
  `couleur` varchar(7) DEFAULT '#3B82F6',
  `description` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `nom` (`nom`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `imm_acquisition`;
CREATE TABLE `imm_acquisition` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `immobilisationId` int(10) unsigned NOT NULL,
  `fournisseurNom` varchar(255) NOT NULL,
  `montant` decimal(12,2) NOT NULL,
  `dateAcquisition` datetime NOT NULL,
  `modeAcquisition` enum('achat','don','transfert') DEFAULT 'achat',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `immobilisationId` (`immobilisationId`),
  CONSTRAINT `imm_acquisition_ibfk_1` FOREIGN KEY (`immobilisationId`) REFERENCES `imm_immobilisation` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `imm_affectation`;
CREATE TABLE `imm_affectation` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `immobilisationId` int(10) unsigned NOT NULL,
  `siteId` int(10) unsigned DEFAULT NULL,
  `departementId` int(10) unsigned DEFAULT NULL,
  `localisationId` int(10) unsigned DEFAULT NULL,
  `responsableNom` varchar(255) DEFAULT NULL,
  `dateAffectation` date NOT NULL,
  `dateRetour` date DEFAULT NULL,
  `motif` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `immobilisationId` (`immobilisationId`),
  KEY `siteId` (`siteId`),
  KEY `departementId` (`departementId`),
  KEY `localisationId` (`localisationId`),
  CONSTRAINT `imm_affectation_ibfk_1029` FOREIGN KEY (`immobilisationId`) REFERENCES `imm_immobilisation` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `imm_affectation_ibfk_1030` FOREIGN KEY (`siteId`) REFERENCES `imm_site` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `imm_affectation_ibfk_1031` FOREIGN KEY (`departementId`) REFERENCES `imm_departement` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `imm_affectation_ibfk_1032` FOREIGN KEY (`localisationId`) REFERENCES `imm_localisation` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `imm_amortissement`;
CREATE TABLE `imm_amortissement` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `immobilisationId` int(10) unsigned NOT NULL,
  `annee` int(11) NOT NULL,
  `montantAmorti` decimal(12,2) NOT NULL,
  `valeurResiduelle` decimal(12,2) NOT NULL,
  `dateCalcul` datetime NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `immobilisationId` (`immobilisationId`),
  CONSTRAINT `imm_amortissement_ibfk_1` FOREIGN KEY (`immobilisationId`) REFERENCES `imm_immobilisation` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `imm_assurance`;
CREATE TABLE `imm_assurance` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `immobilisationId` int(10) unsigned NOT NULL,
  `policeNumber` varchar(255) NOT NULL,
  `assureur` varchar(255) NOT NULL,
  `couverture` text DEFAULT NULL,
  `primeAnnuelle` decimal(12,2) DEFAULT NULL,
  `dateDebut` date NOT NULL,
  `dateFin` date NOT NULL,
  `statut` enum('active','expiree','resiliee') DEFAULT 'active',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `policeNumber` (`policeNumber`),
  KEY `immobilisationId` (`immobilisationId`),
  CONSTRAINT `imm_assurance_ibfk_1` FOREIGN KEY (`immobilisationId`) REFERENCES `imm_immobilisation` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `imm_batiment`;
CREATE TABLE `imm_batiment` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `siteId` int(10) unsigned NOT NULL,
  `nom` varchar(255) NOT NULL,
  `adresse` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `siteId` (`siteId`),
  CONSTRAINT `imm_batiment_ibfk_1` FOREIGN KEY (`siteId`) REFERENCES `imm_site` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `imm_categorie_immobilisation`;
CREATE TABLE `imm_categorie_immobilisation` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `tauxAmortissement` decimal(5,2) DEFAULT NULL,
  `dureeVie` int(10) unsigned DEFAULT NULL,
  `modeAmortissement` enum('lineaire','degressif') DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `imm_cession`;
CREATE TABLE `imm_cession` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `immobilisationId` int(10) unsigned NOT NULL,
  `dateCession` datetime NOT NULL,
  `motif` text NOT NULL,
  `typeOperation` enum('cession','rebut') DEFAULT 'cession',
  `prixCession` decimal(12,2) DEFAULT NULL,
  `destinataire` varchar(255) DEFAULT NULL,
  `approuvePar` varchar(255) DEFAULT NULL,
  `dateApprobation` datetime DEFAULT NULL,
  `motifRefus` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `immobilisationId` (`immobilisationId`),
  CONSTRAINT `imm_cession_ibfk_1` FOREIGN KEY (`immobilisationId`) REFERENCES `imm_immobilisation` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `imm_departement`;
CREATE TABLE `imm_departement` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `nom` (`nom`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `imm_immobilisation`;
CREATE TABLE `imm_immobilisation` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `reference` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `codeQR` text DEFAULT NULL,
  `categorieId` int(10) unsigned DEFAULT NULL,
  `localisationId` int(10) unsigned DEFAULT NULL,
  `salleDeClasseId` int(10) unsigned DEFAULT NULL,
  `departementId` int(10) unsigned DEFAULT NULL,
  `siteId` int(10) unsigned DEFAULT NULL,
  `etat` enum('neuf','bon','moyen','mauvais','reforme') DEFAULT 'bon',
  `dateMiseEnService` date NOT NULL,
  `valeurAcquisition` decimal(12,2) NOT NULL,
  `responsableNom` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `reference` (`reference`),
  KEY `categorieId` (`categorieId`),
  KEY `localisationId` (`localisationId`),
  KEY `departementId` (`departementId`),
  KEY `siteId` (`siteId`),
  CONSTRAINT `imm_immobilisation_ibfk_1029` FOREIGN KEY (`categorieId`) REFERENCES `imm_categorie_immobilisation` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `imm_immobilisation_ibfk_1030` FOREIGN KEY (`localisationId`) REFERENCES `imm_localisation` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `imm_immobilisation_ibfk_1031` FOREIGN KEY (`departementId`) REFERENCES `imm_departement` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `imm_immobilisation_ibfk_1032` FOREIGN KEY (`siteId`) REFERENCES `imm_site` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `imm_inventaire`;
CREATE TABLE `imm_inventaire` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `anneeFiscal` int(11) NOT NULL,
  `dateDebut` date NOT NULL,
  `dateFin` date DEFAULT NULL,
  `statut` enum('en_cours','cloture') DEFAULT 'en_cours',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `imm_ligne_inventaire`;
CREATE TABLE `imm_ligne_inventaire` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `inventaireId` int(10) unsigned NOT NULL,
  `immobilisationId` int(10) unsigned NOT NULL,
  `etatDeclare` enum('neuf','bon','moyen','mauvais','reforme') DEFAULT NULL,
  `etatConstate` enum('neuf','bon','moyen','mauvais','reforme') NOT NULL,
  `commentaire` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `inventaireId` (`inventaireId`),
  KEY `immobilisationId` (`immobilisationId`),
  CONSTRAINT `imm_ligne_inventaire_ibfk_515` FOREIGN KEY (`inventaireId`) REFERENCES `imm_inventaire` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `imm_ligne_inventaire_ibfk_516` FOREIGN KEY (`immobilisationId`) REFERENCES `imm_immobilisation` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `imm_localisation`;
CREATE TABLE `imm_localisation` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `batimentId` int(10) unsigned NOT NULL,
  `code` varchar(255) NOT NULL,
  `capacite` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  KEY `batimentId` (`batimentId`),
  CONSTRAINT `imm_localisation_ibfk_1` FOREIGN KEY (`batimentId`) REFERENCES `imm_batiment` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `imm_maintenance`;
CREATE TABLE `imm_maintenance` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `immobilisationId` int(10) unsigned NOT NULL,
  `dateMaintenance` datetime NOT NULL,
  `type` enum('preventive','corrective') NOT NULL,
  `description` text NOT NULL,
  `cout` decimal(10,2) DEFAULT NULL,
  `prestataire` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `immobilisationId` (`immobilisationId`),
  CONSTRAINT `imm_maintenance_ibfk_1` FOREIGN KEY (`immobilisationId`) REFERENCES `imm_immobilisation` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `imm_maintenance_programmee`;
CREATE TABLE `imm_maintenance_programmee` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `immobilisationId` int(10) unsigned NOT NULL,
  `description` text NOT NULL,
  `periodicite` varchar(255) NOT NULL,
  `prochaineEcheance` datetime NOT NULL,
  `actif` tinyint(1) DEFAULT 1,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `immobilisationId` (`immobilisationId`),
  CONSTRAINT `imm_maintenance_programmee_ibfk_1` FOREIGN KEY (`immobilisationId`) REFERENCES `imm_immobilisation` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `imm_rebuts_immobilisation`;
CREATE TABLE `imm_rebuts_immobilisation` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `immobilisationId` int(10) unsigned NOT NULL,
  `dateRebut` date DEFAULT NULL,
  `motif` text NOT NULL,
  `montant` decimal(12,2) DEFAULT NULL,
  `approuvePar` varchar(255) DEFAULT NULL,
  `dateApprobation` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `immobilisationId` (`immobilisationId`),
  CONSTRAINT `imm_rebuts_immobilisation_ibfk_1` FOREIGN KEY (`immobilisationId`) REFERENCES `imm_immobilisation` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `imm_site`;
CREATE TABLE `imm_site` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `adresse` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `imm_sortie_provisoire`;
CREATE TABLE `imm_sortie_provisoire` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `immobilisationId` int(10) unsigned NOT NULL,
  `dateSortie` date NOT NULL,
  `dateRetourPrevu` date NOT NULL,
  `dateRetourEffectif` date DEFAULT NULL,
  `motif` varchar(255) NOT NULL,
  `prestataire` varchar(255) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `statut` enum('en_cours','retourne') DEFAULT 'en_cours',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `immobilisationId` (`immobilisationId`),
  CONSTRAINT `imm_sortie_provisoire_ibfk_1` FOREIGN KEY (`immobilisationId`) REFERENCES `imm_immobilisation` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_absences`;
CREATE TABLE `ins_absences` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `noteEvaluationId` int(10) unsigned NOT NULL,
  `type` enum('present','justifie','injustifie') NOT NULL DEFAULT 'present',
  `motif` text DEFAULT NULL,
  `justificatif` varchar(255) DEFAULT NULL,
  `declareLe` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `noteEvaluationId` (`noteEvaluationId`),
  CONSTRAINT `ins_absences_ibfk_1` FOREIGN KEY (`noteEvaluationId`) REFERENCES `ins_notes_evaluation` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_affectations_salles_classes`;
CREATE TABLE `ins_affectations_salles_classes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `salleId` int(10) unsigned NOT NULL,
  `classeId` int(10) unsigned NOT NULL,
  `anneeAcademiqueId` int(10) unsigned DEFAULT NULL,
  `regime` enum('JOUR','SOIR','JOUR_ET_SOIR') NOT NULL COMMENT 'Régime de l''affectation',
  `dateDebut` date NOT NULL COMMENT 'Début de validité de l''affectation',
  `dateFin` date NOT NULL COMMENT 'Fin de validité de l''affectation',
  `etablissementId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `salleId` (`salleId`),
  KEY `classeId` (`classeId`),
  KEY `anneeAcademiqueId` (`anneeAcademiqueId`),
  KEY `etablissementId` (`etablissementId`),
  CONSTRAINT `ins_affectations_salles_classes_ibfk_1829` FOREIGN KEY (`salleId`) REFERENCES `ins_salles_de_classes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_affectations_salles_classes_ibfk_1830` FOREIGN KEY (`classeId`) REFERENCES `ins_classes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_affectations_salles_classes_ibfk_1831` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_affectations_salles_classes_ibfk_1832` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=146 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_annees_academiques`;
CREATE TABLE `ins_annees_academiques` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `libelle` varchar(255) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `libelle` (`libelle`)
) ENGINE=InnoDB AUTO_INCREMENT=34 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_approbations_emploi_du_temps`;
CREATE TABLE `ins_approbations_emploi_du_temps` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `etablissementId` int(10) unsigned NOT NULL,
  `statut` varchar(32) NOT NULL,
  `empreintePlanning` char(64) NOT NULL,
  `soumisPar` int(10) unsigned NOT NULL,
  `soumisLe` datetime NOT NULL,
  `traitePar` int(10) unsigned DEFAULT NULL,
  `traiteLe` datetime DEFAULT NULL,
  `commentaire` text DEFAULT NULL,
  `publieLe` datetime DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_ins_approbations_edt_site_created` (`etablissementId`,`createdAt`),
  KEY `idx_ins_approbations_edt_statut` (`statut`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_audit_evaluations`;
CREATE TABLE `ins_audit_evaluations` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `evaluationId` int(10) unsigned NOT NULL,
  `effectuePar` int(10) unsigned NOT NULL,
  `action` varchar(40) NOT NULL,
  `motif` text DEFAULT NULL,
  `ancienneValeur` text DEFAULT NULL,
  `nouvelleValeur` text DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_audit_eval_evaluation_date` (`evaluationId`,`createdAt`),
  KEY `idx_audit_eval_actor_date` (`effectuePar`,`createdAt`),
  CONSTRAINT `fk_audit_eval_actor` FOREIGN KEY (`effectuePar`) REFERENCES `aut_utilisateurs` (`id`),
  CONSTRAINT `fk_audit_eval_evaluation` FOREIGN KEY (`evaluationId`) REFERENCES `ins_listes_notes_evaluation` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

DROP TABLE IF EXISTS `ins_audit_notes`;
CREATE TABLE `ins_audit_notes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `noteEvaluationId` int(10) unsigned NOT NULL,
  `ancienneNote` float DEFAULT NULL,
  `nouvelleNote` float DEFAULT NULL,
  `modifiePar` int(10) unsigned NOT NULL,
  `motif` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `action` varchar(40) NOT NULL DEFAULT 'modification_note',
  PRIMARY KEY (`id`),
  KEY `noteEvaluationId` (`noteEvaluationId`),
  KEY `modifiePar` (`modifiePar`),
  CONSTRAINT `ins_audit_notes_ibfk_889` FOREIGN KEY (`noteEvaluationId`) REFERENCES `ins_notes_evaluation` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_audit_notes_ibfk_890` FOREIGN KEY (`modifiePar`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=216 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_blocs_cahier_de_texte`;
CREATE TABLE `ins_blocs_cahier_de_texte` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `date` date DEFAULT NULL,
  `heureDebut` time NOT NULL,
  `heureFin` time NOT NULL,
  `contenu` text NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `cahierDeTexteId` int(10) unsigned DEFAULT NULL,
  `auteurEnseignantId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_ins_blocs_texte_auteur_cahier` (`auteurEnseignantId`,`cahierDeTexteId`),
  KEY `cahierDeTexteId` (`cahierDeTexteId`),
  CONSTRAINT `ins_blocs_cahier_de_texte_ibfk_1` FOREIGN KEY (`cahierDeTexteId`) REFERENCES `ins_cahiers_de_texte` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_bordereau_affectation_verrous`;
CREATE TABLE `ins_bordereau_affectation_verrous` (
  `etape` enum('audit','recouvrement') NOT NULL,
  PRIMARY KEY (`etape`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_bordereau_agents_presence`;
CREATE TABLE `ins_bordereau_agents_presence` (
  `utilisateurId` int(10) unsigned NOT NULL,
  `etape` enum('audit','recouvrement') NOT NULL,
  `etablissementId` int(10) unsigned DEFAULT NULL,
  `derniereActivite` datetime NOT NULL,
  PRIMARY KEY (`utilisateurId`,`etape`),
  KEY `idx_bordereau_presence_etape_site_activite` (`etape`,`etablissementId`,`derniereActivite`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_bordereaux`;
CREATE TABLE `ins_bordereaux` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `echeanceId` int(10) unsigned DEFAULT NULL,
  `utilisateurId` int(10) unsigned NOT NULL,
  `etablissementId` int(10) unsigned DEFAULT NULL,
  `type` enum('inscription','scolarite','rattrapage','mixte') DEFAULT NULL,
  `fichier` text NOT NULL,
  `montant` float unsigned DEFAULT NULL,
  `modalite` enum('1x','3x','10x') NOT NULL DEFAULT '1x',
  `referenceBancaire` varchar(255) DEFAULT NULL,
  `statut` enum('en_attente','valide','rejete','en_saisie_comptable','traite') NOT NULL DEFAULT 'en_attente',
  `dateSoumission` date NOT NULL,
  `dateValidation` date DEFAULT NULL,
  `datePaiement` date DEFAULT NULL,
  `valideParId` int(10) unsigned DEFAULT NULL,
  `commentaire` text DEFAULT NULL,
  `quitusId` int(10) unsigned DEFAULT NULL,
  `typeOperationId` int(10) unsigned DEFAULT NULL,
  `numeroBordereau` varchar(100) DEFAULT NULL,
  `moyenPaiement` enum('virement','especes','mobile_money','cheque','autre','depot_banque') DEFAULT NULL,
  `banque` enum('ib_bank','ecobank','orabank') DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `statutPaiement` enum('pending','saisi','finalise') NOT NULL DEFAULT 'pending',
  `composition` text DEFAULT NULL,
  `saisiParId` int(10) unsigned DEFAULT NULL,
  `dateSaisieComptable` datetime DEFAULT NULL,
  `auditAssigneAId` int(10) unsigned DEFAULT NULL,
  `auditAssigneLe` datetime DEFAULT NULL,
  `auditPrisEnChargeLe` datetime DEFAULT NULL,
  `recouvrementAssigneAId` int(10) unsigned DEFAULT NULL,
  `recouvrementAssigneLe` datetime DEFAULT NULL,
  `recouvrementPrisEnChargeLe` datetime DEFAULT NULL,
  `ocrNumeroBordereau` varchar(100) DEFAULT NULL,
  `ocrDatePaiement` date DEFAULT NULL,
  `ocrMontant` float unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_bordereaux_numero` (`numeroBordereau`),
  KEY `idx_bordereaux_modalite` (`modalite`),
  KEY `idx_bordereau_site_statut_date` (`etablissementId`,`statut`,`dateSoumission`),
  KEY `idx_ins_bordereaux_saisie_comptable` (`dateSaisieComptable`,`saisiParId`),
  KEY `idx_bordereau_audit_affectation` (`statut`,`auditAssigneAId`,`etablissementId`),
  KEY `idx_bordereau_recouvrement_affectation` (`statut`,`recouvrementAssigneAId`,`etablissementId`),
  KEY `echeanceId` (`echeanceId`),
  KEY `utilisateurId` (`utilisateurId`),
  KEY `valideParId` (`valideParId`),
  KEY `typeOperationId` (`typeOperationId`),
  KEY `saisiParId` (`saisiParId`),
  CONSTRAINT `fk_bordereau_site` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`),
  CONSTRAINT `ins_bordereaux_ibfk_2005` FOREIGN KEY (`echeanceId`) REFERENCES `ins_echeances` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_bordereaux_ibfk_2006` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_bordereaux_ibfk_2007` FOREIGN KEY (`valideParId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_bordereaux_ibfk_2008` FOREIGN KEY (`typeOperationId`) REFERENCES `ins_types_operations_bordereau` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_bordereaux_ibfk_2009` FOREIGN KEY (`saisiParId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=331 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_bulletins`;
CREATE TABLE `ins_bulletins` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `anneeAcademiqueId` int(10) unsigned NOT NULL,
  `semestre` enum('semestre1','semestre2','semestre3','semestre4','semestre5','semestre6') NOT NULL,
  `cursusApprenantId` int(10) unsigned NOT NULL,
  `utilisateurId` int(10) unsigned NOT NULL,
  `classeId` int(10) unsigned NOT NULL,
  `parcoursId` int(10) unsigned NOT NULL,
  `niveauEtudeId` int(10) unsigned NOT NULL,
  `moyenneGenerale` float DEFAULT NULL,
  `totalCredits` int(10) unsigned DEFAULT NULL,
  `creditsValides` int(10) unsigned DEFAULT NULL,
  `rang` int(10) unsigned DEFAULT NULL,
  `effectifClasse` int(10) unsigned DEFAULT NULL,
  `mention` varchar(50) DEFAULT NULL,
  `appreciation` text DEFAULT NULL,
  `statut` enum('brouillon','publie') NOT NULL DEFAULT 'brouillon',
  `dateGeneration` datetime DEFAULT NULL,
  `datePublication` datetime DEFAULT NULL,
  `signatureEnseignant` text DEFAULT NULL,
  `signatureChef` text DEFAULT NULL,
  `dateSignatureEnseignant` datetime DEFAULT NULL,
  `dateSignatureChef` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `salleId` int(10) unsigned DEFAULT NULL COMMENT 'Salle de classe à laquelle appartient ce bulletin (optionnel)',
  `typeReleve` enum('PROVISOIRE','OFFICIEL') NOT NULL DEFAULT 'OFFICIEL',
  `version` varchar(10) NOT NULL DEFAULT 'V1',
  `numeroUnique` varchar(100) DEFAULT NULL,
  `qrCode` varchar(255) DEFAULT NULL,
  `formuleAppliquee` varchar(255) NOT NULL DEFAULT 'Devoir 40% + Examen 60%; moyenne generale ponderee ECTS; arrondi classique 2 decimales',
  `dateArchive` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ins_bulletins_numero_unique` (`numeroUnique`),
  KEY `idx_ins_bulletins_bulletins_classe_annee_semestre` (`classeId`,`anneeAcademiqueId`,`semestre`),
  KEY `idx_bulletins_salleId` (`salleId`),
  KEY `idx_bulletins_cursus_annee_semestre` (`cursusApprenantId`,`anneeAcademiqueId`,`semestre`),
  KEY `idx_bulletins_classe_annee` (`classeId`,`anneeAcademiqueId`),
  KEY `idx_bulletins_utilisateur` (`utilisateurId`),
  KEY `anneeAcademiqueId` (`anneeAcademiqueId`),
  KEY `parcoursId` (`parcoursId`),
  KEY `niveauEtudeId` (`niveauEtudeId`),
  CONSTRAINT `ins_bulletins_ibfk_2677` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `ins_bulletins_ibfk_2678` FOREIGN KEY (`cursusApprenantId`) REFERENCES `ins_cursus_apprenants` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `ins_bulletins_ibfk_2679` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `ins_bulletins_ibfk_2680` FOREIGN KEY (`classeId`) REFERENCES `ins_classes` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `ins_bulletins_ibfk_2681` FOREIGN KEY (`parcoursId`) REFERENCES `ins_parcours` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `ins_bulletins_ibfk_2682` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ins_niveaux_etudes` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=119 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_cahiers_de_texte`;
CREATE TABLE `ins_cahiers_de_texte` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) DEFAULT NULL,
  `description` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `coursId` int(10) unsigned DEFAULT NULL,
  `enseignantId` int(10) unsigned DEFAULT NULL,
  `parcoursId` int(10) unsigned DEFAULT NULL,
  `niveauEtudeId` int(10) unsigned DEFAULT NULL,
  `etablissementId` int(10) unsigned DEFAULT NULL,
  `classeOption` enum('JOUR','SOIR','EN_LIGNE') DEFAULT NULL,
  `classeId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ins_cahier_texte_classe` (`classeId`),
  KEY `coursId` (`coursId`),
  KEY `enseignantId` (`enseignantId`),
  KEY `parcoursId` (`parcoursId`),
  KEY `niveauEtudeId` (`niveauEtudeId`),
  KEY `idx_ins_cahier_texte_cohorte_fk` (`etablissementId`,`parcoursId`,`niveauEtudeId`),
  CONSTRAINT `ins_cahiers_de_texte_ibfk_1608` FOREIGN KEY (`coursId`) REFERENCES `ins_cours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_cahiers_de_texte_ibfk_1609` FOREIGN KEY (`enseignantId`) REFERENCES `aut_enseignants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_cahiers_de_texte_ibfk_1610` FOREIGN KEY (`parcoursId`) REFERENCES `ins_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_cahiers_de_texte_ibfk_1611` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ins_niveaux_etudes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_cahiers_de_texte_ibfk_1612` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_cahiers_de_texte_ibfk_1613` FOREIGN KEY (`classeId`) REFERENCES `ins_classes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_chapitres_cours`;
CREATE TABLE `ins_chapitres_cours` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `image` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `coursId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `coursId` (`coursId`),
  CONSTRAINT `ins_chapitres_cours_ibfk_1` FOREIGN KEY (`coursId`) REFERENCES `ins_cours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_classes`;
CREATE TABLE `ins_classes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `libelle` varchar(255) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `capaciteMax` int(10) unsigned DEFAULT NULL COMMENT 'Capacite maximale d''etudiants pour cette classe',
  `niveauEtudeId` int(10) unsigned DEFAULT NULL,
  `parcoursId` int(10) unsigned DEFAULT NULL,
  `etablissementId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `option` enum('JOUR','SOIR','EN_LIGNE') DEFAULT NULL COMMENT 'Option de la classe : cours du jour, du soir ou en ligne',
  PRIMARY KEY (`id`),
  UNIQUE KEY `libelle` (`libelle`),
  KEY `idx_classe_option` (`option`),
  KEY `niveauEtudeId` (`niveauEtudeId`),
  KEY `parcoursId` (`parcoursId`),
  KEY `etablissementId` (`etablissementId`),
  CONSTRAINT `ins_classes_ibfk_2404` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ins_niveaux_etudes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_classes_ibfk_2405` FOREIGN KEY (`parcoursId`) REFERENCES `ins_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_classes_ibfk_2406` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=1099 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_comite_votes`;
CREATE TABLE `ins_comite_votes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `demandeInscriptionId` int(10) unsigned NOT NULL,
  `membreId` int(10) unsigned NOT NULL,
  `decision` enum('valide','correction_demandee','rejete') NOT NULL,
  `motif` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `matriculeConfirme` varchar(64) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `demandeInscriptionId` (`demandeInscriptionId`),
  KEY `membreId` (`membreId`),
  CONSTRAINT `ins_comite_votes_ibfk_341` FOREIGN KEY (`demandeInscriptionId`) REFERENCES `ins_demandes_inscription` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_comite_votes_ibfk_342` FOREIGN KEY (`membreId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=989 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_cours`;
CREATE TABLE `ins_cours` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(255) NOT NULL,
  `parcoursId` int(10) unsigned NOT NULL,
  `intitule` varchar(255) NOT NULL,
  `classeId` int(10) unsigned DEFAULT NULL,
  `enseignantId` int(10) unsigned DEFAULT NULL,
  `etablissementId` int(10) unsigned DEFAULT NULL,
  `credit` int(10) unsigned DEFAULT NULL,
  `creditEcts` int(10) unsigned DEFAULT NULL,
  `objectifs` text DEFAULT NULL,
  `estObligatoire` tinyint(1) NOT NULL DEFAULT 0,
  `description` varchar(255) DEFAULT NULL,
  `semestre` enum('semestre1','semestre2','semestre3','semestre4','semestre5','semestre6') DEFAULT NULL,
  `volumeHoraire` int(10) unsigned DEFAULT NULL,
  `coefficient` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `categorieUe` enum('MINEURE','MAJEURE','LIBRE') DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ins_cours_code_parcours_site_classe` (`code`,`parcoursId`,`etablissementId`,`classeId`),
  KEY `idx_cours_classe_enseignant` (`classeId`,`enseignantId`),
  KEY `parcoursId` (`parcoursId`),
  KEY `enseignantId` (`enseignantId`),
  KEY `etablissementId` (`etablissementId`),
  CONSTRAINT `ins_cours_ibfk_3298` FOREIGN KEY (`parcoursId`) REFERENCES `ins_parcours` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_cours_ibfk_3299` FOREIGN KEY (`classeId`) REFERENCES `ins_classes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_cours_ibfk_3300` FOREIGN KEY (`enseignantId`) REFERENCES `aut_enseignants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_cours_ibfk_3301` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4322 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_cours_choisis`;
CREATE TABLE `ins_cours_choisis` (
  `demandeInscriptionId` int(10) unsigned NOT NULL,
  `coursId` int(10) unsigned NOT NULL,
  `etat` enum('en_cours','valide','rejete') DEFAULT 'en_cours',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`demandeInscriptionId`,`coursId`),
  UNIQUE KEY `ins_cours_choisis_demandeInscriptionId_coursId_unique` (`demandeInscriptionId`,`coursId`),
  KEY `coursId` (`coursId`),
  CONSTRAINT `ins_cours_choisis_ibfk_1` FOREIGN KEY (`demandeInscriptionId`) REFERENCES `ins_demandes_inscription` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_cours_choisis_ibfk_2` FOREIGN KEY (`coursId`) REFERENCES `ins_cours` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_cours_participants`;
CREATE TABLE `ins_cours_participants` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `utilisateurId` int(10) unsigned NOT NULL,
  `coursId` int(10) unsigned NOT NULL,
  `cursusApprenantId` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `utilisateur-cours` (`utilisateurId`,`coursId`),
  KEY `coursId` (`coursId`),
  KEY `cursusApprenantId` (`cursusApprenantId`),
  CONSTRAINT `ins_cours_participants_ibfk_2434` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_cours_participants_ibfk_2435` FOREIGN KEY (`coursId`) REFERENCES `ins_cours` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_cours_participants_ibfk_2436` FOREIGN KEY (`cursusApprenantId`) REFERENCES `ins_cursus_apprenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=1103 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_creneaux`;
CREATE TABLE `ins_creneaux` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(50) NOT NULL COMMENT 'Code du créneau (ex: J1, J2, S1)',
  `libelle` varchar(100) NOT NULL COMMENT 'Libellé affichable (ex: 08:00 - 10:00)',
  `heureDebut` time NOT NULL COMMENT 'Heure de début',
  `heureFin` time NOT NULL COMMENT 'Heure de fin',
  `regime` enum('JOUR','SOIR','JOUR_ET_SOIR') NOT NULL COMMENT 'Régime du créneau',
  `statut` enum('ACTIF','INACTIF') NOT NULL DEFAULT 'ACTIF' COMMENT 'Statut du créneau',
  `etablissementId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `etablissementId` (`etablissementId`),
  CONSTRAINT `ins_creneaux_ibfk_1` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_cursus_apprenants`;
CREATE TABLE `ins_cursus_apprenants` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `externe` tinyint(1) NOT NULL DEFAULT 0,
  `etablissementId` int(10) unsigned DEFAULT NULL,
  `statutReinscription` enum('en_attente','confirme','abandon','desactive') DEFAULT NULL,
  `dateReinscription` datetime DEFAULT NULL,
  `emailReinscriptionEnvoyeLe` datetime DEFAULT NULL,
  `intituleParcours` varchar(255) DEFAULT NULL,
  `parcoursId` int(10) unsigned NOT NULL,
  `niveauEtudeId` int(10) unsigned NOT NULL,
  `classeId` int(10) unsigned DEFAULT NULL,
  `anneeAcademiqueId` int(10) unsigned NOT NULL,
  `demandeInscriptionId` int(10) unsigned DEFAULT NULL,
  `utilisateurId` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_cursus_classe_annee_statut` (`classeId`,`anneeAcademiqueId`,`statutReinscription`),
  KEY `idx_cursus_utilisateur` (`utilisateurId`),
  KEY `etablissementId` (`etablissementId`),
  KEY `parcoursId` (`parcoursId`),
  KEY `niveauEtudeId` (`niveauEtudeId`),
  KEY `anneeAcademiqueId` (`anneeAcademiqueId`),
  KEY `demandeInscriptionId` (`demandeInscriptionId`),
  CONSTRAINT `ins_cursus_apprenants_ibfk_5699` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_cursus_apprenants_ibfk_5700` FOREIGN KEY (`parcoursId`) REFERENCES `ins_parcours` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_cursus_apprenants_ibfk_5701` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ins_niveaux_etudes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_cursus_apprenants_ibfk_5702` FOREIGN KEY (`classeId`) REFERENCES `ins_classes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_cursus_apprenants_ibfk_5703` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_cursus_apprenants_ibfk_5704` FOREIGN KEY (`demandeInscriptionId`) REFERENCES `ins_demandes_inscription` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_cursus_apprenants_ibfk_5705` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=761 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_deliberations`;
CREATE TABLE `ins_deliberations` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `libelle` varchar(255) NOT NULL,
  `classeId` int(10) unsigned NOT NULL,
  `anneeAcademiqueId` int(10) unsigned NOT NULL,
  `periode` varchar(50) NOT NULL,
  `date` datetime NOT NULL,
  `statut` enum('planifiee','en_cours','cloturee','publiee','contestee') NOT NULL DEFAULT 'planifiee',
  `effectif` int(10) unsigned DEFAULT 0,
  `admis` int(10) unsigned DEFAULT 0,
  `verrouille` tinyint(1) DEFAULT 0,
  `sessionType` enum('initiale','rattrapage') DEFAULT 'initiale',
  `commentaire` text DEFAULT NULL,
  `nbAdmis` int(10) unsigned DEFAULT 0,
  `nbRattrapage` int(10) unsigned DEFAULT 0,
  `nbAjourne` int(10) unsigned DEFAULT 0,
  `nbExclu` int(10) unsigned DEFAULT 0,
  `nbAdmisAvecDette` int(10) unsigned DEFAULT 0,
  `nbDerogation` int(10) unsigned DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `classeId` (`classeId`),
  KEY `anneeAcademiqueId` (`anneeAcademiqueId`),
  CONSTRAINT `ins_deliberations_ibfk_893` FOREIGN KEY (`classeId`) REFERENCES `ins_classes` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `ins_deliberations_ibfk_894` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_demandes_correction`;
CREATE TABLE `ins_demandes_correction` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `pvId` int(10) unsigned NOT NULL,
  `noteId` int(10) unsigned NOT NULL,
  `ancienneValeur` varchar(100) NOT NULL,
  `nouvelleValeur` varchar(100) NOT NULL,
  `motif` text NOT NULL,
  `justificatif` varchar(255) DEFAULT NULL,
  `statut` enum('EN_ATTENTE','APPROUVEE','REFUSEE','EXECUTEE') NOT NULL DEFAULT 'EN_ATTENTE',
  `demandeurId` int(10) unsigned NOT NULL,
  `approbateurId` int(10) unsigned DEFAULT NULL,
  `executeurId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_ins_demandes_correction_pv` (`pvId`),
  KEY `idx_ins_demandes_correction_statut_date` (`statut`,`createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

DROP TABLE IF EXISTS `ins_demandes_inscription`;
CREATE TABLE `ins_demandes_inscription` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `matricule` varchar(255) NOT NULL,
  `statutPipeline` varchar(30) DEFAULT NULL,
  `motifPipeline` text DEFAULT NULL,
  `dateDemande` datetime NOT NULL DEFAULT '2026-12-05 09:23:48',
  `dateValidation` datetime DEFAULT NULL,
  `sessionId` int(10) unsigned NOT NULL,
  `utilisateurId` int(10) unsigned NOT NULL,
  `etablissementId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `etapeInscriptionId` int(10) unsigned DEFAULT NULL,
  `soumissionComite` tinyint(1) DEFAULT 0,
  `estBoursier` tinyint(1) NOT NULL DEFAULT 0,
  `documentBourse` varchar(255) DEFAULT NULL,
  `typeDemande` varchar(20) DEFAULT 'inscription',
  `modeFormation` enum('presentiel','en_ligne') NOT NULL DEFAULT 'presentiel',
  `consentementHikvisionAt` datetime DEFAULT NULL,
  `matriculeEtudiant` varchar(64) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `matricule` (`matricule`),
  UNIQUE KEY `session-utilisateur` (`sessionId`,`utilisateurId`),
  KEY `idx_demandes_statut_pipeline` (`statutPipeline`),
  KEY `idx_demandes_inscription_matricule` (`matricule`),
  KEY `idx_ins_demandes_mode_formation` (`modeFormation`),
  KEY `idx_ins_demandes_matricule_etudiant` (`matriculeEtudiant`),
  KEY `utilisateurId` (`utilisateurId`),
  KEY `etablissementId` (`etablissementId`),
  KEY `etapeInscriptionId` (`etapeInscriptionId`),
  CONSTRAINT `ins_demandes_inscription_ibfk_3252` FOREIGN KEY (`sessionId`) REFERENCES `ins_sessions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_demandes_inscription_ibfk_3253` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_demandes_inscription_ibfk_3254` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_demandes_inscription_ibfk_3255` FOREIGN KEY (`etapeInscriptionId`) REFERENCES `ins_etapes_inscription` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=824 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_designation_memoires`;
CREATE TABLE `ins_designation_memoires` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `cursusApprenantId` int(10) unsigned NOT NULL,
  `sujet` varchar(500) NOT NULL,
  `superviseurId` int(10) unsigned NOT NULL,
  `gradeSuperviseur` varchar(100) NOT NULL,
  `emailSuperviseur` varchar(150) DEFAULT NULL,
  `telephoneSuperviseur` varchar(50) DEFAULT NULL,
  `dateDesignation` date DEFAULT NULL,
  `statut` enum('propose','confirme','rejete') NOT NULL DEFAULT 'propose',
  `commentaire` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_designation_memoires_cursusApprenantId` (`cursusApprenantId`),
  KEY `idx_designation_memoires_superviseurId` (`superviseurId`),
  CONSTRAINT `ins_designation_memoires_ibfk_829` FOREIGN KEY (`cursusApprenantId`) REFERENCES `ins_cursus_apprenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_designation_memoires_ibfk_830` FOREIGN KEY (`superviseurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `ins_dettes_academiques`;
CREATE TABLE `ins_dettes_academiques` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `cursusApprenantId` int(10) unsigned NOT NULL,
  `coursId` int(10) unsigned NOT NULL,
  `anneeOrigineId` int(10) unsigned NOT NULL,
  `anneeAttacheeId` int(10) unsigned DEFAULT NULL,
  `deliberationId` int(10) unsigned DEFAULT NULL,
  `creditEcts` int(10) unsigned NOT NULL DEFAULT 0,
  `nbTentatives` int(10) unsigned DEFAULT 0,
  `statut` enum('active','resorbee','echeance') NOT NULL DEFAULT 'active',
  `dateLimite` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ins_dettes_academiques_cursus_apprenant_id_cours_id_statut` (`cursusApprenantId`,`coursId`,`statut`),
  CONSTRAINT `ins_dettes_academiques_ibfk_1` FOREIGN KEY (`cursusApprenantId`) REFERENCES `ins_cursus_apprenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_diffusions_vocales`;
CREATE TABLE `ins_diffusions_vocales` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `dossierEtudiantId` int(10) unsigned NOT NULL,
  `messageVocalId` int(10) unsigned DEFAULT NULL,
  `messageVersion` int(10) unsigned DEFAULT NULL,
  `source` enum('qr','hikvision') NOT NULL,
  `referenceSource` varchar(100) NOT NULL,
  `categorie` enum('normal','recouvrement') NOT NULL,
  `situation` varchar(40) NOT NULL,
  `contenu` text NOT NULL,
  `statut` enum('selectionne','diffuse','echec') NOT NULL DEFAULT 'selectionne',
  `erreur` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ins_diffusion_source` (`source`,`referenceSource`),
  KEY `idx_ins_diffusions_dossier_date` (`dossierEtudiantId`,`createdAt`),
  CONSTRAINT `ins_diffusions_vocales_ibfk_1` FOREIGN KEY (`dossierEtudiantId`) REFERENCES `ins_dossiers_etudiants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_dispenses`;
CREATE TABLE `ins_dispenses` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `cursusApprenantId` int(10) unsigned NOT NULL,
  `coursId` int(10) unsigned DEFAULT NULL,
  `motif` text NOT NULL,
  `validePar` int(10) unsigned NOT NULL,
  `dateValidation` datetime DEFAULT NULL,
  `statut` enum('demande','validee','refusee') NOT NULL DEFAULT 'demande',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `cursusApprenantId` (`cursusApprenantId`),
  KEY `coursId` (`coursId`),
  KEY `validePar` (`validePar`),
  CONSTRAINT `ins_dispenses_ibfk_1330` FOREIGN KEY (`cursusApprenantId`) REFERENCES `ins_cursus_apprenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_dispenses_ibfk_1331` FOREIGN KEY (`coursId`) REFERENCES `ins_cours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_dispenses_ibfk_1332` FOREIGN KEY (`validePar`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_document_requis_niveau`;
CREATE TABLE `ins_document_requis_niveau` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(100) NOT NULL,
  `libelle` varchar(255) NOT NULL,
  `niveau` varchar(60) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `ordre` int(10) unsigned NOT NULL DEFAULT 0,
  `obligatoire` tinyint(1) NOT NULL DEFAULT 1,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ins_document_requis_niveau_niveau_code` (`niveau`,`code`),
  KEY `ins_document_requis_niveau_niveau` (`niveau`),
  KEY `ins_document_requis_niveau_ordre` (`ordre`)
) ENGINE=InnoDB AUTO_INCREMENT=152 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_dossiers_demandes`;
CREATE TABLE `ins_dossiers_demandes` (
  `nomFichier` text NOT NULL,
  `demandeId` int(10) unsigned NOT NULL,
  `dossierId` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `correctionDemandee` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`demandeId`,`dossierId`),
  UNIQUE KEY `ins_dossiers_demandes_demandeId_dossierId_unique` (`demandeId`,`dossierId`),
  KEY `dossierId` (`dossierId`),
  CONSTRAINT `ins_dossiers_demandes_ibfk_1` FOREIGN KEY (`demandeId`) REFERENCES `ins_demandes_inscription` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_dossiers_demandes_ibfk_2` FOREIGN KEY (`dossierId`) REFERENCES `ins_dossiers_inscription` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_dossiers_etudiants`;
CREATE TABLE `ins_dossiers_etudiants` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `matricule` varchar(255) NOT NULL,
  `codeQR` text DEFAULT NULL,
  `photo` varchar(255) DEFAULT NULL,
  `cartePath` varchar(255) DEFAULT NULL,
  `carteGeneree` tinyint(1) DEFAULT 0,
  `statut` enum('actif','suspendu','archive') NOT NULL DEFAULT 'actif',
  `anneePremiereInscription` int(11) DEFAULT NULL,
  `nombreInscriptions` int(11) DEFAULT 1,
  `dateCreation` date NOT NULL,
  `fraisScolarite` float unsigned NOT NULL,
  `modePaiement` enum('unique','mensuel') NOT NULL,
  `nbMensualites` int(11) NOT NULL,
  `demarrageParcours` date NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  `etablissementId` int(10) unsigned DEFAULT NULL,
  `fraisScolariteSnapshot` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `matricule` (`matricule`),
  KEY `idx_dossier_site_statut` (`etablissementId`,`statut`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `ins_dossiers_etudiants_ibfk_17` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_dossiers_etudiants_ibfk_18` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=315 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_dossiers_inscription`;
CREATE TABLE `ins_dossiers_inscription` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `profilRequis` varchar(20) NOT NULL DEFAULT 'tous',
  `etape` varchar(20) NOT NULL DEFAULT 'complementaire',
  `tailleMax` float unsigned DEFAULT NULL,
  `sessionId` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `titre-session` (`titre`,`sessionId`),
  KEY `sessionId` (`sessionId`),
  CONSTRAINT `ins_dossiers_inscription_ibfk_1` FOREIGN KEY (`sessionId`) REFERENCES `ins_sessions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=994 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_echeances`;
CREATE TABLE `ins_echeances` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `dossierEtudiantId` int(10) unsigned DEFAULT NULL,
  `type` enum('inscription','scolarite') NOT NULL,
  `numeroEcheance` int(11) NOT NULL,
  `montant` float unsigned NOT NULL,
  `montantPaye` float unsigned NOT NULL DEFAULT 0,
  `devise` varchar(255) NOT NULL DEFAULT 'XAF',
  `dateLimite` date NOT NULL,
  `datePaiement` date DEFAULT NULL,
  `statut` enum('impaye','paye','en_retard','partiel') NOT NULL DEFAULT 'impaye',
  `moisConcerne` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `montantOriginal` float unsigned DEFAULT NULL,
  `dateRecouvrement` date DEFAULT NULL,
  `echeancierAffectationId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_ins_echeances_echeances_statut_date_limite` (`statut`,`dateLimite`),
  KEY `dossierEtudiantId` (`dossierEtudiantId`),
  KEY `echeancierAffectationId` (`echeancierAffectationId`),
  CONSTRAINT `ins_echeances_ibfk_13` FOREIGN KEY (`dossierEtudiantId`) REFERENCES `ins_dossiers_etudiants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_echeances_ibfk_14` FOREIGN KEY (`echeancierAffectationId`) REFERENCES `ins_echeancier_affectations` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=437 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_echeancier_affectations`;
CREATE TABLE `ins_echeancier_affectations` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `echeancierId` int(10) unsigned NOT NULL,
  `dossierEtudiantId` int(10) unsigned NOT NULL,
  `version` int(10) unsigned NOT NULL,
  `seuilTresEnRetardJours` int(10) unsigned NOT NULL DEFAULT 30,
  `affecteParId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ins_echeancier_affectation_version` (`echeancierId`,`dossierEtudiantId`,`version`),
  KEY `dossierEtudiantId` (`dossierEtudiantId`),
  KEY `fk_ins_echeancier_affectations_acteur` (`affecteParId`),
  CONSTRAINT `fk_ins_echeancier_affectations_acteur` FOREIGN KEY (`affecteParId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL,
  CONSTRAINT `ins_echeancier_affectations_ibfk_13` FOREIGN KEY (`echeancierId`) REFERENCES `ins_echeanciers` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_echeancier_affectations_ibfk_14` FOREIGN KEY (`dossierEtudiantId`) REFERENCES `ins_dossiers_etudiants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_echeancier_lignes`;
CREATE TABLE `ins_echeancier_lignes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `echeancierId` int(10) unsigned NOT NULL,
  `version` int(10) unsigned NOT NULL,
  `niveauEtudeId` int(10) unsigned NOT NULL,
  `moisConcerne` varchar(7) NOT NULL,
  `montant` decimal(15,0) NOT NULL,
  `dateLimite` date NOT NULL,
  `dateRecouvrement` date DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ins_echeancier_ligne_version` (`echeancierId`,`version`,`niveauEtudeId`,`moisConcerne`),
  KEY `niveauEtudeId` (`niveauEtudeId`),
  CONSTRAINT `fk_ins_echeancier_lignes_version` FOREIGN KEY (`echeancierId`, `version`) REFERENCES `ins_echeancier_versions` (`echeancierId`, `version`),
  CONSTRAINT `ins_echeancier_lignes_ibfk_11` FOREIGN KEY (`echeancierId`) REFERENCES `ins_echeanciers` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_echeancier_lignes_ibfk_12` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ins_niveaux_etudes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_echeancier_versions`;
CREATE TABLE `ins_echeancier_versions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `echeancierId` int(10) unsigned NOT NULL,
  `version` int(10) unsigned NOT NULL,
  `montantInscription` decimal(15,0) NOT NULL DEFAULT 0,
  `dateDebut` date NOT NULL,
  `seuilTresEnRetardJours` int(10) unsigned NOT NULL DEFAULT 30,
  `modifieParId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ins_echeancier_version` (`echeancierId`,`version`),
  KEY `fk_ins_echeancier_versions_acteur` (`modifieParId`),
  CONSTRAINT `fk_ins_echeancier_versions_acteur` FOREIGN KEY (`modifieParId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL,
  CONSTRAINT `ins_echeancier_versions_ibfk_1` FOREIGN KEY (`echeancierId`) REFERENCES `ins_echeanciers` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_echeanciers`;
CREATE TABLE `ins_echeanciers` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(160) NOT NULL,
  `anneeAcademiqueId` int(10) unsigned NOT NULL,
  `montantInscription` decimal(15,0) NOT NULL DEFAULT 0,
  `dateDebut` date NOT NULL,
  `seuilTresEnRetardJours` int(10) unsigned NOT NULL DEFAULT 30,
  `version` int(10) unsigned NOT NULL DEFAULT 1,
  `statut` enum('actif','inactif','archive') NOT NULL DEFAULT 'inactif',
  `creeParId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_ins_echeanciers_annee_statut` (`anneeAcademiqueId`,`statut`),
  KEY `fk_ins_echeanciers_createur` (`creeParId`),
  CONSTRAINT `fk_ins_echeanciers_createur` FOREIGN KEY (`creeParId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL,
  CONSTRAINT `ins_echeanciers_ibfk_1` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_echelles_notes`;
CREATE TABLE `ins_echelles_notes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `libelle` varchar(100) NOT NULL,
  `noteMin` float NOT NULL,
  `noteMax` float NOT NULL,
  `mention` varchar(100) NOT NULL,
  `estActive` tinyint(1) NOT NULL DEFAULT 1,
  `ordre` int(10) unsigned NOT NULL DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_ecue`;
CREATE TABLE `ins_ecue` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(50) NOT NULL,
  `libelle` varchar(255) NOT NULL,
  `creditEcts` decimal(4,1) DEFAULT NULL,
  `coefficient` decimal(4,2) DEFAULT 1.00,
  `coursId` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `cmHoraire` int(10) unsigned DEFAULT NULL,
  `tdTpHoraire` int(10) unsigned DEFAULT NULL,
  `tpeHoraire` int(10) unsigned DEFAULT NULL,
  `type` enum('F','T','S','C','L','M') DEFAULT NULL,
  `enseignantId` int(10) unsigned DEFAULT NULL,
  `vhHoraire` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ins_ecue_code_cours_id` (`code`,`coursId`),
  KEY `coursId` (`coursId`),
  KEY `enseignantId` (`enseignantId`),
  CONSTRAINT `ins_ecue_ibfk_421` FOREIGN KEY (`coursId`) REFERENCES `ins_cours` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_ecue_ibfk_422` FOREIGN KEY (`enseignantId`) REFERENCES `aut_enseignants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4398 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_equivalences`;
CREATE TABLE `ins_equivalences` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `cursusApprenantId` int(10) unsigned NOT NULL,
  `coursSource` varchar(255) NOT NULL,
  `coursDestinationId` int(10) unsigned NOT NULL,
  `creditEcts` int(10) unsigned DEFAULT 0,
  `institutionOrigine` varchar(255) NOT NULL,
  `validePar` int(10) unsigned DEFAULT NULL,
  `dateValidation` datetime DEFAULT NULL,
  `documentJustificatif` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `cursusApprenantId` (`cursusApprenantId`),
  KEY `coursDestinationId` (`coursDestinationId`),
  KEY `validePar` (`validePar`),
  CONSTRAINT `ins_equivalences_ibfk_1333` FOREIGN KEY (`cursusApprenantId`) REFERENCES `ins_cursus_apprenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_equivalences_ibfk_1334` FOREIGN KEY (`coursDestinationId`) REFERENCES `ins_cours` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_equivalences_ibfk_1335` FOREIGN KEY (`validePar`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_etapes_inscription`;
CREATE TABLE `ins_etapes_inscription` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `libelle` varchar(255) NOT NULL,
  `ordre` tinyint(3) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `libelle` (`libelle`),
  UNIQUE KEY `ordre` (`ordre`)
) ENGINE=InnoDB AUTO_INCREMENT=37 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_fichiers_ressources`;
CREATE TABLE `ins_fichiers_ressources` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `fichier` varchar(255) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `ressourceId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ressourceId` (`ressourceId`),
  CONSTRAINT `ins_fichiers_ressources_ibfk_1` FOREIGN KEY (`ressourceId`) REFERENCES `ins_ressources` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_frais_inscription`;
CREATE TABLE `ins_frais_inscription` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `montant` float unsigned NOT NULL,
  `fraisDesCours` tinyint(1) NOT NULL DEFAULT 1,
  `sessionId` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `titre-session` (`titre`,`sessionId`),
  KEY `sessionId` (`sessionId`),
  CONSTRAINT `ins_frais_inscription_ibfk_1` FOREIGN KEY (`sessionId`) REFERENCES `ins_sessions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=39 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_frais_parcours`;
CREATE TABLE `ins_frais_parcours` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `montantInscription` decimal(12,2) DEFAULT NULL,
  `montantScolarite` decimal(12,2) DEFAULT NULL,
  `nbMensualites` int(11) DEFAULT 10,
  `fraisBibliotheque` decimal(12,2) DEFAULT NULL,
  `fraisAssurance` decimal(12,2) DEFAULT NULL,
  `fraisLogement` decimal(12,2) DEFAULT NULL,
  `autresFrais` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `parcoursId` int(10) unsigned DEFAULT NULL,
  `niveauEtudeId` int(10) unsigned DEFAULT NULL,
  `anneeAcademiqueId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_frais_parcours_triplet` (`parcoursId`,`niveauEtudeId`,`anneeAcademiqueId`),
  KEY `niveauEtudeId` (`niveauEtudeId`),
  KEY `anneeAcademiqueId` (`anneeAcademiqueId`),
  CONSTRAINT `ins_frais_parcours_ibfk_2365` FOREIGN KEY (`parcoursId`) REFERENCES `ins_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_frais_parcours_ibfk_2366` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ins_niveaux_etudes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_frais_parcours_ibfk_2367` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_frais_scolarites`;
CREATE TABLE `ins_frais_scolarites` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `sessionId` int(10) unsigned NOT NULL,
  `montant` float unsigned NOT NULL,
  `modalite` enum('1x','3x','10x') NOT NULL DEFAULT '10x',
  `actif` tinyint(1) NOT NULL DEFAULT 1,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sessionId` (`sessionId`),
  CONSTRAINT `ins_frais_scolarites_ibfk_1` FOREIGN KEY (`sessionId`) REFERENCES `ins_sessions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=43 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_hikvision_enrollments`;
CREATE TABLE `ins_hikvision_enrollments` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `terminalId` int(10) unsigned NOT NULL,
  `utilisateurId` int(10) unsigned NOT NULL,
  `etablissementId` int(10) unsigned NOT NULL,
  `employeeNo` varchar(64) NOT NULL,
  `statut` enum('en_attente','en_cours','termine') NOT NULL DEFAULT 'en_attente',
  `tentatives` int(10) unsigned NOT NULL DEFAULT 0,
  `prochaineTentativeAt` datetime NOT NULL,
  `derniereErreur` varchar(500) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_hikvision_enrollment_terminal_user` (`terminalId`,`utilisateurId`),
  KEY `idx_hikvision_enrollment_retry` (`statut`,`prochaineTentativeAt`),
  KEY `fk_hikvision_enrollment_user` (`utilisateurId`),
  KEY `fk_hikvision_enrollment_site` (`etablissementId`),
  CONSTRAINT `fk_hikvision_enrollment_site` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`),
  CONSTRAINT `fk_hikvision_enrollment_terminal` FOREIGN KEY (`terminalId`) REFERENCES `ins_pointage_terminaux` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_hikvision_enrollment_user` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=16 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

DROP TABLE IF EXISTS `ins_historique_decisions`;
CREATE TABLE `ins_historique_decisions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `deliberationId` int(10) unsigned NOT NULL,
  `resultatId` int(10) unsigned NOT NULL,
  `ancienneDecision` varchar(50) NOT NULL,
  `nouvelleDecision` varchar(50) NOT NULL,
  `auteurId` int(10) unsigned NOT NULL,
  `motif` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `deliberationId` (`deliberationId`),
  KEY `resultatId` (`resultatId`),
  CONSTRAINT `ins_historique_decisions_ibfk_889` FOREIGN KEY (`deliberationId`) REFERENCES `ins_deliberations` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_historique_decisions_ibfk_890` FOREIGN KEY (`resultatId`) REFERENCES `ins_resultats_deliberation` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_jury_membres`;
CREATE TABLE `ins_jury_membres` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `deliberationId` int(10) unsigned NOT NULL,
  `utilisateurId` int(10) unsigned NOT NULL,
  `role` enum('president','secretaire','membre','invite') NOT NULL DEFAULT 'membre',
  `estPresent` tinyint(1) NOT NULL DEFAULT 1,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ins_jury_membres_deliberation_id_utilisateur_id` (`deliberationId`,`utilisateurId`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `ins_jury_membres_ibfk_889` FOREIGN KEY (`deliberationId`) REFERENCES `ins_deliberations` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_jury_membres_ibfk_890` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_lignes_bulletins`;
CREATE TABLE `ins_lignes_bulletins` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `bulletinId` int(10) unsigned NOT NULL,
  `coursId` int(10) unsigned NOT NULL,
  `moyenneCC` float DEFAULT NULL,
  `noteDevoir` float DEFAULT NULL,
  `noteExamen` float DEFAULT NULL,
  `moyenne` float DEFAULT NULL,
  `coefficient` int(10) unsigned DEFAULT NULL,
  `rang` int(10) unsigned DEFAULT NULL,
  `appreciation` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_lignes_bulletins_cours` (`coursId`),
  KEY `bulletinId` (`bulletinId`),
  CONSTRAINT `ins_lignes_bulletins_ibfk_893` FOREIGN KEY (`bulletinId`) REFERENCES `ins_bulletins` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_lignes_bulletins_ibfk_894` FOREIGN KEY (`coursId`) REFERENCES `ins_cours` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=111 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_listes_notes_evaluation`;
CREATE TABLE `ins_listes_notes_evaluation` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `poidsTypeNoteEvaluation` float NOT NULL,
  `date` date DEFAULT NULL,
  `dateLimiteSaisie` datetime DEFAULT NULL COMMENT 'Deadline saisie notes (examen +14j) pour alertes SG/DG',
  `heureDebut` time NOT NULL,
  `heureFin` time NOT NULL,
  `commentaire` varchar(255) DEFAULT NULL,
  `anneeAcademiqueId` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `typeNoteEvaluationId` int(10) unsigned DEFAULT NULL,
  `coursId` int(10) unsigned DEFAULT NULL,
  `enseignantId` int(10) unsigned DEFAULT NULL,
  `datePublication` datetime DEFAULT NULL,
  `statutGestion` enum('brouillon','publie','en_attente','retourne','valide','archive','annulee') NOT NULL DEFAULT 'brouillon',
  `saisieBloquee` tinyint(1) NOT NULL DEFAULT 0,
  `verrouillageDefinitif` tinyint(1) NOT NULL DEFAULT 0,
  `motifBlocage` text DEFAULT NULL,
  `bloqueePar` int(10) unsigned DEFAULT NULL,
  `saisieBloqueeJusqua` datetime DEFAULT NULL,
  `fenetreCorrectionJusqua` datetime DEFAULT NULL,
  `ecueId` int(10) unsigned DEFAULT NULL,
  `dateLimiteDepot` datetime DEFAULT NULL,
  `dateEnvoi` datetime DEFAULT NULL,
  `dateValidation` datetime DEFAULT NULL,
  `motifRetour` text DEFAULT NULL,
  `creeParId` int(10) unsigned DEFAULT NULL,
  `creeParRole` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_listes_deadline` (`dateLimiteSaisie`,`typeNoteEvaluationId`),
  KEY `anneeAcademiqueId` (`anneeAcademiqueId`),
  KEY `typeNoteEvaluationId` (`typeNoteEvaluationId`),
  KEY `coursId` (`coursId`),
  KEY `enseignantId` (`enseignantId`),
  KEY `idx_listes_notes_evaluation_ecue` (`ecueId`),
  CONSTRAINT `fk_listes_notes_evaluation_ecue` FOREIGN KEY (`ecueId`) REFERENCES `ins_ecue` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_listes_notes_evaluation_ibfk_3155` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_listes_notes_evaluation_ibfk_3156` FOREIGN KEY (`typeNoteEvaluationId`) REFERENCES `ins_types_note_evaluation` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_listes_notes_evaluation_ibfk_3157` FOREIGN KEY (`coursId`) REFERENCES `ins_cours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_listes_notes_evaluation_ibfk_3158` FOREIGN KEY (`enseignantId`) REFERENCES `aut_enseignants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=397 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_listes_presences`;
CREATE TABLE `ins_listes_presences` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) DEFAULT NULL,
  `description` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `coursId` int(10) unsigned DEFAULT NULL,
  `enseignantId` int(10) unsigned DEFAULT NULL,
  `parcoursId` int(10) unsigned DEFAULT NULL,
  `niveauEtudeId` int(10) unsigned DEFAULT NULL,
  `etablissementId` int(10) unsigned DEFAULT NULL,
  `classeOption` enum('JOUR','SOIR','EN_LIGNE') DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ins_liste_presence_cohorte` (`etablissementId`,`parcoursId`,`niveauEtudeId`),
  KEY `coursId` (`coursId`),
  KEY `enseignantId` (`enseignantId`),
  KEY `parcoursId` (`parcoursId`),
  KEY `niveauEtudeId` (`niveauEtudeId`),
  CONSTRAINT `ins_listes_presences_ibfk_1608` FOREIGN KEY (`coursId`) REFERENCES `ins_cours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_listes_presences_ibfk_1609` FOREIGN KEY (`enseignantId`) REFERENCES `aut_enseignants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_listes_presences_ibfk_1610` FOREIGN KEY (`parcoursId`) REFERENCES `ins_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_listes_presences_ibfk_1611` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ins_niveaux_etudes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_listes_presences_ibfk_1612` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_matieres_prerequis`;
CREATE TABLE `ins_matieres_prerequis` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `libelle` varchar(255) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `libelle` (`libelle`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_mcc`;
CREATE TABLE `ins_mcc` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `ecueId` int(10) unsigned DEFAULT NULL,
  `coursId` int(10) unsigned NOT NULL,
  `coefficient` int(10) unsigned NOT NULL DEFAULT 1,
  `session` enum('session1','session2') NOT NULL DEFAULT 'session1',
  `estEliminatoire` tinyint(1) NOT NULL DEFAULT 0,
  `seuilEliminatoire` float DEFAULT NULL,
  `estObligatoire` tinyint(1) NOT NULL DEFAULT 1,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ins_mcc_cours_id_ecue_id_session` (`coursId`,`ecueId`,`session`),
  KEY `ecueId` (`ecueId`),
  CONSTRAINT `ins_mcc_ibfk_889` FOREIGN KEY (`ecueId`) REFERENCES `ins_ecue` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_mcc_ibfk_890` FOREIGN KEY (`coursId`) REFERENCES `ins_cours` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=24 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_message_vocal_versions`;
CREATE TABLE `ins_message_vocal_versions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `messageVocalId` int(10) unsigned NOT NULL,
  `version` int(10) unsigned NOT NULL,
  `categorie` enum('normal','recouvrement') NOT NULL,
  `situation` varchar(40) NOT NULL,
  `niveauEtudeId` int(10) unsigned DEFAULT NULL,
  `contenu` text NOT NULL,
  `actif` tinyint(1) NOT NULL,
  `modifieParId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ins_message_vocal_version` (`messageVocalId`,`version`),
  KEY `fk_ins_message_vocal_versions_niveau` (`niveauEtudeId`),
  KEY `fk_ins_message_vocal_versions_acteur` (`modifieParId`),
  CONSTRAINT `fk_ins_message_vocal_versions_acteur` FOREIGN KEY (`modifieParId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_ins_message_vocal_versions_niveau` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ins_niveaux_etudes` (`id`),
  CONSTRAINT `ins_message_vocal_versions_ibfk_1` FOREIGN KEY (`messageVocalId`) REFERENCES `ins_messages_vocaux` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_messages_vocaux`;
CREATE TABLE `ins_messages_vocaux` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `categorie` enum('normal','recouvrement') NOT NULL,
  `situation` varchar(40) NOT NULL,
  `niveauEtudeId` int(10) unsigned DEFAULT NULL,
  `contenu` text NOT NULL,
  `version` int(10) unsigned NOT NULL DEFAULT 1,
  `actif` tinyint(1) NOT NULL DEFAULT 1,
  `modifieParId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `niveauEtudeId` (`niveauEtudeId`),
  KEY `idx_ins_messages_vocaux_recherche` (`categorie`,`situation`,`niveauEtudeId`,`actif`),
  KEY `fk_ins_messages_vocaux_acteur` (`modifieParId`),
  CONSTRAINT `fk_ins_messages_vocaux_acteur` FOREIGN KEY (`modifieParId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL,
  CONSTRAINT `ins_messages_vocaux_ibfk_1` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ins_niveaux_etudes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_niveaux_etudes`;
CREATE TABLE `ins_niveaux_etudes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `libelle` varchar(255) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `libelle` (`libelle`)
) ENGINE=InnoDB AUTO_INCREMENT=8490 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_notes_evaluation`;
CREATE TABLE `ins_notes_evaluation` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `note` float DEFAULT NULL,
  `statut` enum('brouillon','publie') NOT NULL DEFAULT 'brouillon',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `listeNoteEvaluationId` int(10) unsigned DEFAULT NULL,
  `coursParticipantId` int(10) unsigned DEFAULT NULL,
  `verrouillee` tinyint(1) NOT NULL DEFAULT 0,
  `motifVerrouillage` text DEFAULT NULL,
  `verrouilleePar` int(10) unsigned DEFAULT NULL,
  `statutSpecial` enum('ABSENT','DISPENSE','DEFAILLANT') DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `listeNoteEvaluationId` (`listeNoteEvaluationId`),
  KEY `coursParticipantId` (`coursParticipantId`),
  CONSTRAINT `ins_notes_evaluation_ibfk_1577` FOREIGN KEY (`listeNoteEvaluationId`) REFERENCES `ins_listes_notes_evaluation` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_notes_evaluation_ibfk_1578` FOREIGN KEY (`coursParticipantId`) REFERENCES `ins_cours_participants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=495 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_paiements_inscription`;
CREATE TABLE `ins_paiements_inscription` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `numero` varchar(255) NOT NULL,
  `datePaiement` datetime NOT NULL DEFAULT '2026-12-05 09:23:48',
  `description` varchar(255) DEFAULT NULL,
  `montant` float unsigned NOT NULL,
  `matriculeInscription` varchar(255) NOT NULL,
  `type` enum('espece','en_ligne','mobile_money') NOT NULL DEFAULT 'espece',
  `dateValidation` datetime DEFAULT NULL,
  `utilisateurId` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `transactionId` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `numero` (`numero`),
  KEY `idx_paiements_inscription_transactionId` (`transactionId`),
  KEY `matriculeInscription` (`matriculeInscription`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `ins_paiements_inscription_ibfk_1597` FOREIGN KEY (`matriculeInscription`) REFERENCES `ins_demandes_inscription` (`matricule`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_paiements_inscription_ibfk_1598` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=102 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_parcours`;
CREATE TABLE `ins_parcours` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `type` enum('LICENCE','MASTER','DOCTORAT','BTS','MBA') DEFAULT NULL,
  `niveauEtudeId` int(10) unsigned DEFAULT NULL,
  `etablissementId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `grade` varchar(100) DEFAULT NULL COMMENT 'Grade associé au parcours (ex: Licence Professionnelle, Doctorat). Niveau supérieur dans l''arborescence parcours -> grade -> filière.',
  PRIMARY KEY (`id`),
  KEY `niveauEtudeId` (`niveauEtudeId`),
  KEY `etablissementId` (`etablissementId`),
  CONSTRAINT `ins_parcours_ibfk_1621` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ins_niveaux_etudes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_parcours_ibfk_1622` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=672 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_parcours_choisis`;
CREATE TABLE `ins_parcours_choisis` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `etatDeValidation` enum('valide','en_cours','rejete') NOT NULL DEFAULT 'en_cours',
  `choixFinal` tinyint(1) NOT NULL DEFAULT 0,
  `messageDeValidation` varchar(255) DEFAULT NULL,
  `parcoursId` int(10) unsigned DEFAULT NULL,
  `demandeInscriptionId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `parcoursId` (`parcoursId`),
  KEY `demandeInscriptionId` (`demandeInscriptionId`),
  CONSTRAINT `ins_parcours_choisis_ibfk_1635` FOREIGN KEY (`parcoursId`) REFERENCES `ins_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_parcours_choisis_ibfk_1636` FOREIGN KEY (`demandeInscriptionId`) REFERENCES `ins_demandes_inscription` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=389 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_penalite_retard`;
CREATE TABLE `ins_penalite_retard` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `type` enum('mensualite','inscription','scolarite') NOT NULL,
  `pourcentage` decimal(5,2) NOT NULL,
  `nbJoursGrace` int(11) DEFAULT 15,
  `montantMaximum` decimal(12,2) DEFAULT NULL,
  `actif` tinyint(1) DEFAULT 1,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `fraisParcoursId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `fraisParcoursId` (`fraisParcoursId`),
  CONSTRAINT `ins_penalite_retard_ibfk_1` FOREIGN KEY (`fraisParcoursId`) REFERENCES `ins_frais_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_pointage_scans`;
CREATE TABLE `ins_pointage_scans` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `heure` time NOT NULL,
  `pointageId` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_ins_pointage_scans_pointage` (`pointageId`,`id`),
  CONSTRAINT `ins_pointage_scans_ibfk_1` FOREIGN KEY (`pointageId`) REFERENCES `ins_pointages` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

DROP TABLE IF EXISTS `ins_pointage_terminal_events`;
CREATE TABLE `ins_pointage_terminal_events` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `terminalId` int(10) unsigned NOT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  `etablissementId` int(10) unsigned NOT NULL,
  `pointageId` int(10) unsigned DEFAULT NULL,
  `pin` varchar(64) NOT NULL,
  `date` date NOT NULL,
  `heure` time NOT NULL,
  `statusCode` int(11) NOT NULL,
  `verifyType` int(11) NOT NULL,
  `statut` enum('enregistre','refuse','en_attente') NOT NULL,
  `motifRefus` varchar(255) DEFAULT NULL,
  `fingerprint` char(64) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_pointage_terminal_event_fingerprint` (`fingerprint`),
  UNIQUE KEY `fingerprint` (`fingerprint`),
  UNIQUE KEY `fingerprint_2` (`fingerprint`),
  KEY `idx_pointage_terminal_event_site_date` (`etablissementId`,`date`),
  KEY `idx_pointage_terminal_event_user_date` (`utilisateurId`,`date`),
  KEY `fk_pointage_terminal_event_terminal` (`terminalId`),
  KEY `fk_pointage_terminal_event_pointage` (`pointageId`),
  CONSTRAINT `fk_pointage_terminal_event_pointage` FOREIGN KEY (`pointageId`) REFERENCES `ins_pointages` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_pointage_terminal_event_site` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`),
  CONSTRAINT `fk_pointage_terminal_event_terminal` FOREIGN KEY (`terminalId`) REFERENCES `ins_pointage_terminaux` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pointage_terminal_event_user` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=114 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

DROP TABLE IF EXISTS `ins_pointage_terminaux`;
CREATE TABLE `ins_pointage_terminaux` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `serialNumber` varchar(64) NOT NULL,
  `nom` varchar(120) NOT NULL,
  `sourceIp` varchar(255) DEFAULT NULL,
  `deviceTokenHash` char(64) DEFAULT NULL,
  `etablissementId` int(10) unsigned NOT NULL,
  `actif` tinyint(1) NOT NULL DEFAULT 1,
  `attStamp` int(10) unsigned NOT NULL DEFAULT 0,
  `lastSeenAt` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `protocol` enum('zkteco_adms','hikvision_isapi') NOT NULL DEFAULT 'zkteco_adms',
  `hikvisionPort` smallint(5) unsigned DEFAULT NULL,
  `hikvisionHttps` tinyint(1) NOT NULL DEFAULT 0,
  `hikvisionUsername` varchar(120) DEFAULT NULL,
  `hikvisionPasswordEncrypted` text DEFAULT NULL,
  `population` enum('personnel','etudiant') NOT NULL DEFAULT 'personnel',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_pointage_terminal_serial` (`serialNumber`),
  UNIQUE KEY `serialNumber` (`serialNumber`),
  UNIQUE KEY `serialNumber_2` (`serialNumber`),
  UNIQUE KEY `serialNumber_3` (`serialNumber`),
  UNIQUE KEY `serialNumber_4` (`serialNumber`),
  UNIQUE KEY `serialNumber_5` (`serialNumber`),
  UNIQUE KEY `serialNumber_6` (`serialNumber`),
  UNIQUE KEY `serialNumber_7` (`serialNumber`),
  KEY `idx_pointage_terminal_site` (`etablissementId`,`actif`),
  KEY `idx_pointage_terminal_token` (`deviceTokenHash`),
  CONSTRAINT `fk_pointage_terminal_site` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

DROP TABLE IF EXISTS `ins_pointages`;
CREATE TABLE `ins_pointages` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `date` date NOT NULL,
  `heureArrivee` time NOT NULL,
  `heureDepart` time DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ins_pointages_utilisateur_date` (`utilisateurId`,`date`),
  KEY `idx_ins_pointages_date` (`date`,`heureArrivee`),
  CONSTRAINT `ins_pointages_ibfk_1` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=30 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_pre_inscriptions`;
CREATE TABLE `ins_pre_inscriptions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `statut` enum('en_attente','valide','rejete') NOT NULL DEFAULT 'en_attente',
  `commentaire` text DEFAULT NULL,
  `dateTraitement` datetime DEFAULT NULL,
  `autorisationPDF` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `demandeInscriptionId` int(10) unsigned DEFAULT NULL,
  `traiteParId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `demandeInscriptionId` (`demandeInscriptionId`),
  KEY `traiteParId` (`traiteParId`),
  CONSTRAINT `ins_pre_inscriptions_ibfk_1559` FOREIGN KEY (`demandeInscriptionId`) REFERENCES `ins_demandes_inscription` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_pre_inscriptions_ibfk_1560` FOREIGN KEY (`traiteParId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=138 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_prerequis_parcours`;
CREATE TABLE `ins_prerequis_parcours` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `noteRequise` float unsigned NOT NULL,
  `typeEvaluation` enum('devoir_sur_table','composition','moyenne','examen') NOT NULL DEFAULT 'moyenne',
  `periodeEvaluation` enum('trimestre_1','trimestre_2','trimestre_3','semestre_1','semestre_2','examen') NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `niveauEtudeId` int(10) unsigned DEFAULT NULL,
  `matierePrerequisId` int(10) unsigned DEFAULT NULL,
  `parcoursId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `niveauEtudeId` (`niveauEtudeId`),
  KEY `matierePrerequisId` (`matierePrerequisId`),
  KEY `parcoursId` (`parcoursId`),
  CONSTRAINT `ins_prerequis_parcours_ibfk_2458` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ins_niveaux_etudes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_prerequis_parcours_ibfk_2459` FOREIGN KEY (`matierePrerequisId`) REFERENCES `ins_matieres_prerequis` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_prerequis_parcours_ibfk_2460` FOREIGN KEY (`parcoursId`) REFERENCES `ins_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_prerequis_parcours_choisis`;
CREATE TABLE `ins_prerequis_parcours_choisis` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `note` float unsigned NOT NULL,
  `prerequisParcoursId` int(10) unsigned DEFAULT NULL,
  `parcoursChoisiId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `prerequisParcoursId` (`prerequisParcoursId`),
  KEY `parcoursChoisiId` (`parcoursChoisiId`),
  CONSTRAINT `ins_prerequis_parcours_choisis_ibfk_1635` FOREIGN KEY (`prerequisParcoursId`) REFERENCES `ins_prerequis_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_prerequis_parcours_choisis_ibfk_1636` FOREIGN KEY (`parcoursChoisiId`) REFERENCES `ins_parcours_choisis` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_presences`;
CREATE TABLE `ins_presences` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `date` date DEFAULT NULL,
  `heureDebut` time NOT NULL,
  `heureFin` time NOT NULL,
  `signature` varchar(255) DEFAULT NULL,
  `signedAt` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `listePresenceId` int(10) unsigned DEFAULT NULL,
  `auteurEnseignantId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_ins_presences_auteur_liste` (`auteurEnseignantId`,`listePresenceId`),
  KEY `listePresenceId` (`listePresenceId`),
  CONSTRAINT `ins_presences_ibfk_1` FOREIGN KEY (`listePresenceId`) REFERENCES `ins_listes_presences` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_presences_cours_participants`;
CREATE TABLE `ins_presences_cours_participants` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `coursParticipantId` int(10) unsigned NOT NULL,
  `presenceId` int(10) unsigned NOT NULL,
  `etatDePresence` enum('non_renseigne','present','absent','absence_justifiee') DEFAULT 'non_renseigne',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `presence-cours-participant` (`coursParticipantId`,`presenceId`),
  KEY `presenceId` (`presenceId`),
  CONSTRAINT `ins_presences_cours_participants_ibfk_1587` FOREIGN KEY (`coursParticipantId`) REFERENCES `ins_cours_participants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_presences_cours_participants_ibfk_1588` FOREIGN KEY (`presenceId`) REFERENCES `ins_presences` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_publications_notes`;
CREATE TABLE `ins_publications_notes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `datePublication` datetime NOT NULL,
  `message` text DEFAULT NULL,
  `nbEtudiantsNotifies` int(11) DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `listeNoteEvaluationId` int(10) unsigned DEFAULT NULL,
  `publiePar` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `listeNoteEvaluationId` (`listeNoteEvaluationId`),
  KEY `publiePar` (`publiePar`),
  CONSTRAINT `ins_publications_notes_ibfk_857` FOREIGN KEY (`listeNoteEvaluationId`) REFERENCES `ins_listes_notes_evaluation` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_publications_notes_ibfk_858` FOREIGN KEY (`publiePar`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_quitus`;
CREATE TABLE `ins_quitus` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(255) NOT NULL,
  `paiementInscriptionId` int(10) unsigned DEFAULT NULL,
  `bordereauId` int(10) unsigned DEFAULT NULL,
  `dateEmission` datetime NOT NULL DEFAULT '2026-12-05 09:23:48',
  `fichierPDF` varchar(255) DEFAULT NULL,
  `statut` enum('genere','valide','annule') NOT NULL DEFAULT 'genere',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `dossierEtudiantId` int(10) unsigned DEFAULT NULL,
  `emisParUtilisateurId` int(10) unsigned DEFAULT NULL,
  `contenuDocument` longtext DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  UNIQUE KEY `uq_ins_quitus_dossier_etudiant` (`dossierEtudiantId`),
  KEY `paiementInscriptionId` (`paiementInscriptionId`),
  KEY `bordereauId` (`bordereauId`),
  KEY `emisParUtilisateurId` (`emisParUtilisateurId`),
  CONSTRAINT `ins_quitus_ibfk_1053` FOREIGN KEY (`paiementInscriptionId`) REFERENCES `ins_paiements_inscription` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_quitus_ibfk_1054` FOREIGN KEY (`bordereauId`) REFERENCES `ins_bordereaux` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_quitus_ibfk_1055` FOREIGN KEY (`dossierEtudiantId`) REFERENCES `ins_dossiers_etudiants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_quitus_ibfk_1056` FOREIGN KEY (`emisParUtilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_rattrapage_comite_votes`;
CREATE TABLE `ins_rattrapage_comite_votes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `rattrapageInscriptionId` int(10) unsigned NOT NULL,
  `membreId` int(10) unsigned NOT NULL,
  `decision` enum('valide','correction_demandee','rejete') NOT NULL,
  `motif` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ins_rattrapage_comite_votes_rattrapage_inscription_id_membre_id` (`rattrapageInscriptionId`,`membreId`),
  KEY `ins_rattrapage_comite_votes_rattrapage_inscription_id` (`rattrapageInscriptionId`),
  KEY `ins_rattrapage_comite_votes_membre_id` (`membreId`),
  CONSTRAINT `ins_rattrapage_comite_votes_ibfk_287` FOREIGN KEY (`rattrapageInscriptionId`) REFERENCES `ins_rattrapages_inscriptions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_rattrapage_comite_votes_ibfk_288` FOREIGN KEY (`membreId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=93 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_rattrapage_documents_deposes`;
CREATE TABLE `ins_rattrapage_documents_deposes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `rattrapageInscriptionId` int(10) unsigned NOT NULL,
  `documentRequisId` int(10) unsigned DEFAULT NULL,
  `fichier` varchar(500) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `codeDocument` varchar(60) DEFAULT NULL COMMENT 'Code de la pièce fixe (autorisation_provisoire | quitus_bordereaux | bordereau_rattrapage) pour les demandes sans session',
  PRIMARY KEY (`id`),
  KEY `rattrapageInscriptionId` (`rattrapageInscriptionId`),
  KEY `documentRequisId` (`documentRequisId`),
  CONSTRAINT `ins_rattrapage_documents_deposes_ibfk_2273` FOREIGN KEY (`rattrapageInscriptionId`) REFERENCES `ins_rattrapages_inscriptions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_rattrapage_documents_deposes_ibfk_2274` FOREIGN KEY (`documentRequisId`) REFERENCES `ins_rattrapage_documents_requis` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=282 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_rattrapage_documents_requis`;
CREATE TABLE `ins_rattrapage_documents_requis` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `rattrapageSessionId` int(10) unsigned NOT NULL,
  `libelle` varchar(255) NOT NULL,
  `obligatoire` tinyint(1) NOT NULL DEFAULT 1,
  `ordre` int(11) NOT NULL DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `rattrapageSessionId` (`rattrapageSessionId`),
  CONSTRAINT `ins_rattrapage_documents_requis_ibfk_1` FOREIGN KEY (`rattrapageSessionId`) REFERENCES `ins_sessions_rattrapage` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=256 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_rattrapage_enseignants`;
CREATE TABLE `ins_rattrapage_enseignants` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `rattrapagePlanningId` int(10) unsigned NOT NULL,
  `enseignantId` int(10) unsigned NOT NULL,
  `statut` enum('designe','confirmé','annulé') NOT NULL DEFAULT 'designe',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `ueId` int(10) unsigned DEFAULT NULL,
  `ecueId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ins_rattrapage_enseignants_rattrapage_planning_id_enseignant_id` (`rattrapagePlanningId`,`enseignantId`),
  KEY `idx_ens_planning` (`rattrapagePlanningId`),
  KEY `idx_ens_enseignant` (`enseignantId`),
  KEY `ins_rattrapage_enseignants_rattrapage_planning_id` (`rattrapagePlanningId`),
  KEY `ins_rattrapage_enseignants_enseignant_id` (`enseignantId`),
  KEY `ueId` (`ueId`),
  KEY `ecueId` (`ecueId`),
  CONSTRAINT `ins_rattrapage_enseignants_ibfk_551` FOREIGN KEY (`rattrapagePlanningId`) REFERENCES `ins_rattrapage_planning` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_rattrapage_enseignants_ibfk_552` FOREIGN KEY (`enseignantId`) REFERENCES `aut_enseignants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_rattrapage_enseignants_ibfk_553` FOREIGN KEY (`ueId`) REFERENCES `ins_cours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_rattrapage_enseignants_ibfk_554` FOREIGN KEY (`ecueId`) REFERENCES `ins_cours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `ins_rattrapage_notes`;
CREATE TABLE `ins_rattrapage_notes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `etudiantId` int(10) unsigned NOT NULL,
  `ueId` int(10) unsigned DEFAULT NULL,
  `note_originale` float DEFAULT NULL,
  `note_rattrapage` float DEFAULT NULL,
  `saisiPar` int(10) unsigned DEFAULT NULL,
  `statut` enum('en_attente','saisie','validée') NOT NULL DEFAULT 'en_attente',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `rattrapageInscriptionId` int(10) unsigned NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ins_rattrapage_notes_rattrapage_inscription_id_ue_id` (`rattrapageInscriptionId`,`ueId`),
  KEY `idx_notes_etudiant` (`etudiantId`),
  KEY `idx_notes_ue` (`ueId`),
  KEY `idx_notes_saisi_par` (`saisiPar`),
  KEY `ins_rattrapage_notes_rattrapage_inscription_id` (`rattrapageInscriptionId`),
  KEY `ins_rattrapage_notes_etudiant_id` (`etudiantId`),
  KEY `ins_rattrapage_notes_ue_id` (`ueId`),
  KEY `ins_rattrapage_notes_saisi_par` (`saisiPar`),
  CONSTRAINT `ins_rattrapage_notes_ibfk_441` FOREIGN KEY (`etudiantId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_rattrapage_notes_ibfk_442` FOREIGN KEY (`ueId`) REFERENCES `ins_cours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_rattrapage_notes_ibfk_443` FOREIGN KEY (`saisiPar`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_rattrapage_notes_ibfk_444` FOREIGN KEY (`rattrapageInscriptionId`) REFERENCES `ins_rattrapages_inscriptions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=82 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `ins_rattrapage_planning`;
CREATE TABLE `ins_rattrapage_planning` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `rattrapageSessionId` int(10) unsigned NOT NULL,
  `classeId` int(10) unsigned NOT NULL,
  `dateSamedi` date NOT NULL,
  `heureDebut` time NOT NULL,
  `heureFin` time NOT NULL,
  `salleId` int(10) unsigned DEFAULT NULL,
  `statut` enum('programme','convoque','present','absent','saisie_notes') NOT NULL DEFAULT 'programme',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_session_classe_date` (`rattrapageSessionId`,`classeId`,`dateSamedi`),
  KEY `idx_planning_session` (`rattrapageSessionId`),
  KEY `idx_planning_date` (`dateSamedi`),
  KEY `idx_planning_classe` (`classeId`),
  KEY `salleId` (`salleId`),
  CONSTRAINT `ins_rattrapage_planning_ibfk_415` FOREIGN KEY (`rattrapageSessionId`) REFERENCES `ins_sessions_rattrapage` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_rattrapage_planning_ibfk_416` FOREIGN KEY (`classeId`) REFERENCES `ins_classes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_rattrapage_planning_ibfk_417` FOREIGN KEY (`salleId`) REFERENCES `ins_salles_de_classes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=107 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `ins_rattrapages_inscriptions`;
CREATE TABLE `ins_rattrapages_inscriptions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `coursParticipantId` int(10) unsigned DEFAULT NULL,
  `coursId` int(10) unsigned DEFAULT NULL,
  `sessionExamenId` int(10) unsigned DEFAULT NULL,
  `noteRattrapage` float DEFAULT NULL,
  `statut` enum('inscrit','convoque','present','absent','valide') NOT NULL DEFAULT 'inscrit',
  `enseignantId` int(10) unsigned DEFAULT NULL,
  `salle` varchar(100) DEFAULT NULL,
  `dateRattrapage` date DEFAULT NULL,
  `heureDebut` time DEFAULT NULL,
  `heureFin` time DEFAULT NULL,
  `notificationEnvoyee` tinyint(1) NOT NULL DEFAULT 0,
  `source` enum('auto','demande_etudiant') NOT NULL DEFAULT 'auto',
  `motifEtudiant` text DEFAULT NULL,
  `creneauSouhaite` varchar(255) DEFAULT NULL,
  `montant` float DEFAULT NULL,
  `statutPaiement` enum('impaye','paye') NOT NULL DEFAULT 'impaye',
  `paiementId` int(10) unsigned DEFAULT NULL,
  `demandePar` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `corrigePar` varchar(36) DEFAULT NULL,
  `rattrapageSessionId` int(10) unsigned DEFAULT NULL,
  `statutDemande` enum('en_attente','valide','rejete') DEFAULT NULL,
  `motifRejet` text DEFAULT NULL,
  `dateValidationComite` date DEFAULT NULL,
  `bordereauId` int(10) unsigned DEFAULT NULL,
  `uesDemandees` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`uesDemandees`)),
  `periode` varchar(120) DEFAULT NULL,
  `dateGradingDeadline` date DEFAULT NULL,
  `enseignantGradientId` int(10) unsigned DEFAULT NULL,
  `planningId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_rattrapage_enseignant_gradient` (`enseignantGradientId`),
  KEY `coursParticipantId` (`coursParticipantId`),
  KEY `coursId` (`coursId`),
  KEY `sessionExamenId` (`sessionExamenId`),
  KEY `paiementId` (`paiementId`),
  KEY `demandePar` (`demandePar`),
  KEY `rattrapageSessionId` (`rattrapageSessionId`),
  KEY `bordereauId` (`bordereauId`),
  KEY `planningId` (`planningId`),
  CONSTRAINT `ins_rattrapages_inscriptions_ibfk_8706` FOREIGN KEY (`coursParticipantId`) REFERENCES `ins_cours_participants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_rattrapages_inscriptions_ibfk_8707` FOREIGN KEY (`coursId`) REFERENCES `ins_cours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_rattrapages_inscriptions_ibfk_8708` FOREIGN KEY (`sessionExamenId`) REFERENCES `ins_sessions_examens` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_rattrapages_inscriptions_ibfk_8709` FOREIGN KEY (`paiementId`) REFERENCES `ins_bordereaux` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_rattrapages_inscriptions_ibfk_8710` FOREIGN KEY (`demandePar`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_rattrapages_inscriptions_ibfk_8711` FOREIGN KEY (`rattrapageSessionId`) REFERENCES `ins_sessions_rattrapage` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_rattrapages_inscriptions_ibfk_8712` FOREIGN KEY (`bordereauId`) REFERENCES `ins_bordereaux` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_rattrapages_inscriptions_ibfk_8713` FOREIGN KEY (`enseignantGradientId`) REFERENCES `aut_enseignants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_rattrapages_inscriptions_ibfk_8714` FOREIGN KEY (`planningId`) REFERENCES `ins_rattrapage_planning` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=93 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_recouvrement_campagnes`;
CREATE TABLE `ins_recouvrement_campagnes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `dateEffet` date NOT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ins_recouvrement_campagne_date` (`dateEffet`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_recouvrement_niveaux`;
CREATE TABLE `ins_recouvrement_niveaux` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `campagneId` int(10) unsigned NOT NULL,
  `niveauEtudeId` int(10) unsigned NOT NULL,
  `montant` decimal(15,0) NOT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ins_recouvrement_campagne_niveau` (`campagneId`,`niveauEtudeId`),
  KEY `fk_ins_recouvrement_niveaux_niveau` (`niveauEtudeId`),
  CONSTRAINT `fk_ins_recouvrement_niveaux_campagne` FOREIGN KEY (`campagneId`) REFERENCES `ins_recouvrement_campagnes` (`id`),
  CONSTRAINT `fk_ins_recouvrement_niveaux_niveau` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ins_niveaux_etudes` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_reduction_frais`;
CREATE TABLE `ins_reduction_frais` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `type` enum('bourse','fratrie','merite','personnalisee') NOT NULL,
  `mode` enum('pourcentage','montant_fixe') NOT NULL,
  `valeur` decimal(12,2) NOT NULL,
  `description` text DEFAULT NULL,
  `dateDebut` date DEFAULT NULL,
  `dateFin` date DEFAULT NULL,
  `actif` tinyint(1) DEFAULT 1,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `fraisParcoursId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `fraisParcoursId` (`fraisParcoursId`),
  CONSTRAINT `ins_reduction_frais_ibfk_1` FOREIGN KEY (`fraisParcoursId`) REFERENCES `ins_frais_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_regles_evaluation`;
CREATE TABLE `ins_regles_evaluation` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `parcoursId` int(10) unsigned DEFAULT NULL,
  `semestre` enum('semestre1','semestre2','semestre3','semestre4','semestre5','semestre6') DEFAULT NULL,
  `type` enum('compensation','seuil_eliminatoire','note_minimale','validation_credit','regle_passage') NOT NULL,
  `valeur` varchar(255) NOT NULL,
  `actif` tinyint(1) NOT NULL DEFAULT 1,
  `description` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `parcoursId` (`parcoursId`),
  CONSTRAINT `ins_regles_evaluation_ibfk_1` FOREIGN KEY (`parcoursId`) REFERENCES `ins_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_reponses_inscription`;
CREATE TABLE `ins_reponses_inscription` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `message` text DEFAULT NULL,
  `dateReponse` datetime NOT NULL DEFAULT '2026-12-05 09:23:48',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `demandeInscriptionId` int(10) unsigned DEFAULT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `demandeInscriptionId` (`demandeInscriptionId`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `ins_reponses_inscription_ibfk_1601` FOREIGN KEY (`demandeInscriptionId`) REFERENCES `ins_demandes_inscription` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_reponses_inscription_ibfk_1602` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=104 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_ressources`;
CREATE TABLE `ins_ressources` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `type` enum('normale','simple_document','travail_a_rendre','test') DEFAULT 'normale',
  `dateDebut` datetime DEFAULT NULL,
  `dateFin` datetime DEFAULT NULL,
  `active` tinyint(1) NOT NULL DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `chapitreCoursId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `chapitreCoursId` (`chapitreCoursId`),
  CONSTRAINT `ins_ressources_ibfk_1` FOREIGN KEY (`chapitreCoursId`) REFERENCES `ins_chapitres_cours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_resultats_deliberation`;
CREATE TABLE `ins_resultats_deliberation` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `deliberationId` int(10) unsigned NOT NULL,
  `cursusApprenantId` int(10) unsigned NOT NULL,
  `nom` varchar(100) NOT NULL,
  `prenoms` varchar(100) NOT NULL,
  `matricule` varchar(50) NOT NULL,
  `moyenne` float DEFAULT NULL,
  `mention` varchar(50) DEFAULT NULL,
  `rang` int(10) unsigned DEFAULT NULL,
  `decision` enum('admis','rattrapage','redouble','admis_avec_dette','ajourne','exclu','derogation') NOT NULL DEFAULT 'admis',
  `assiduite` enum('assidu','moyen','insuffisant') DEFAULT NULL,
  `situationFinanciere` enum('reglee','impayee','partielle') DEFAULT NULL,
  `commentaire` text DEFAULT NULL,
  `totalCredits` int(10) unsigned DEFAULT NULL,
  `creditsValides` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `deliberationId` (`deliberationId`),
  KEY `cursusApprenantId` (`cursusApprenantId`),
  CONSTRAINT `ins_resultats_deliberation_ibfk_169` FOREIGN KEY (`deliberationId`) REFERENCES `ins_deliberations` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_resultats_deliberation_ibfk_170` FOREIGN KEY (`cursusApprenantId`) REFERENCES `ins_cursus_apprenants` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_salles_de_classes`;
CREATE TABLE `ins_salles_de_classes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `libelle` varchar(255) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `capacite` int(10) unsigned DEFAULT 30,
  `equipements` varchar(255) DEFAULT NULL COMMENT 'Liste JSON des equipements de la salle: tableau, videoprojecteur, climatisation, ordinateur, wifi, sonorisation, micro, cameras',
  `localisationId` int(10) unsigned DEFAULT NULL,
  `classeId` int(10) unsigned DEFAULT NULL,
  `parcoursId` int(10) unsigned DEFAULT NULL,
  `etablissementId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `code` varchar(50) DEFAULT NULL COMMENT 'Code unique de la salle (ex: B204)',
  `etage` varchar(50) DEFAULT NULL COMMENT 'Étage de la salle',
  `type` enum('COURS','AMPHITHEATRE','LABORATOIRE','INFORMATIQUE','AUTRE') DEFAULT 'COURS' COMMENT 'Type de salle',
  `regime` enum('JOUR','SOIR','JOUR_ET_SOIR') DEFAULT 'JOUR_ET_SOIR' COMMENT 'Régime autorisé (JOUR, SOIR ou les deux)',
  `statut` enum('DISPONIBLE','INDISPONIBLE') DEFAULT 'DISPONIBLE' COMMENT 'Disponibilité de la salle',
  PRIMARY KEY (`id`),
  UNIQUE KEY `libelle` (`libelle`),
  UNIQUE KEY `uk_salle_code_etab` (`code`,`etablissementId`),
  KEY `idx_salle_type` (`type`),
  KEY `idx_salle_regime` (`regime`),
  KEY `idx_salle_statut` (`statut`),
  KEY `localisationId` (`localisationId`),
  KEY `classeId` (`classeId`),
  KEY `parcoursId` (`parcoursId`),
  KEY `etablissementId` (`etablissementId`),
  CONSTRAINT `ins_salles_de_classes_ibfk_3185` FOREIGN KEY (`localisationId`) REFERENCES `imm_localisation` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_salles_de_classes_ibfk_3186` FOREIGN KEY (`classeId`) REFERENCES `ins_classes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_salles_de_classes_ibfk_3187` FOREIGN KEY (`parcoursId`) REFERENCES `ins_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_salles_de_classes_ibfk_3188` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_seance_pointages`;
CREATE TABLE `ins_seance_pointages` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `seanceId` int(10) unsigned NOT NULL,
  `date` date NOT NULL,
  `enseignantId` int(10) unsigned NOT NULL,
  `utilisateurId` int(10) unsigned NOT NULL,
  `etablissementId` int(10) unsigned NOT NULL,
  `heureDebutReelle` time DEFAULT NULL,
  `heureFinReelle` time DEFAULT NULL,
  `motifDepart` varchar(500) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ins_seance_pointages_seance_date` (`seanceId`,`date`),
  KEY `idx_ins_seance_pointages_site_date` (`etablissementId`,`date`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `ins_seance_pointages_ibfk_22` FOREIGN KEY (`seanceId`) REFERENCES `ins_seances` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `ins_seance_pointages_ibfk_23` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `ins_seance_pointages_ibfk_24` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_seances`;
CREATE TABLE `ins_seances` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) DEFAULT NULL,
  `etablissementId` int(10) unsigned DEFAULT NULL,
  `jourSemaine` enum('1','2','3','4','5','6') NOT NULL,
  `salle` varchar(255) DEFAULT NULL,
  `coursId` int(10) unsigned NOT NULL,
  `enseignantId` int(10) unsigned NOT NULL,
  `dateDebut` date NOT NULL,
  `dateFin` date NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `heureDebut` time NOT NULL,
  `heureFin` time NOT NULL,
  `salleDeClasseId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `regime` enum('JOUR','SOIR','JOUR_ET_SOIR') DEFAULT NULL COMMENT 'Régime de la séance (JOUR, SOIR ou les deux)',
  `creneauId` int(10) unsigned DEFAULT NULL,
  `classeGroupeId` int(10) unsigned DEFAULT NULL,
  `niveauEtudeId` int(10) unsigned DEFAULT NULL,
  `parcoursId` int(10) unsigned DEFAULT NULL,
  `anneeAcademiqueId` int(10) unsigned DEFAULT NULL,
  `semestreAcademiqueId` int(10) unsigned DEFAULT NULL,
  `publieeLe` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_ins_seances_seances_jour_semaine_dates` (`jourSemaine`,`dateDebut`,`dateFin`),
  KEY `idx_seance_enseignant_creneau` (`enseignantId`,`jourSemaine`,`creneauId`,`anneeAcademiqueId`),
  KEY `idx_seance_salle_creneau` (`salleDeClasseId`,`jourSemaine`,`creneauId`,`anneeAcademiqueId`),
  KEY `idx_seance_classe_creneau` (`classeGroupeId`,`jourSemaine`,`creneauId`,`anneeAcademiqueId`),
  KEY `idx_seance_regime` (`regime`),
  KEY `idx_seance_annee` (`anneeAcademiqueId`),
  KEY `idx_ins_seances_etablissement` (`etablissementId`),
  KEY `coursId` (`coursId`),
  KEY `creneauId` (`creneauId`),
  KEY `niveauEtudeId` (`niveauEtudeId`),
  KEY `parcoursId` (`parcoursId`),
  KEY `semestreAcademiqueId` (`semestreAcademiqueId`),
  CONSTRAINT `ins_seances_ibfk_6023` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_seances_ibfk_6024` FOREIGN KEY (`coursId`) REFERENCES `ins_cours` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_seances_ibfk_6025` FOREIGN KEY (`enseignantId`) REFERENCES `aut_enseignants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_seances_ibfk_6026` FOREIGN KEY (`salleDeClasseId`) REFERENCES `ins_salles_de_classes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_seances_ibfk_6027` FOREIGN KEY (`creneauId`) REFERENCES `ins_creneaux` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_seances_ibfk_6028` FOREIGN KEY (`classeGroupeId`) REFERENCES `ins_classes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_seances_ibfk_6029` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ins_niveaux_etudes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_seances_ibfk_6030` FOREIGN KEY (`parcoursId`) REFERENCES `ins_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_seances_ibfk_6031` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_seances_ibfk_6032` FOREIGN KEY (`semestreAcademiqueId`) REFERENCES `ins_semestres_academiques` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=38 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_semestres_academiques`;
CREATE TABLE `ins_semestres_academiques` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `parcoursId` int(10) unsigned NOT NULL,
  `anneeAcademiqueId` int(10) unsigned NOT NULL,
  `codeSemestre` enum('semestre1','semestre2','semestre3','semestre4','semestre5','semestre6') NOT NULL,
  `libelle` varchar(255) NOT NULL,
  `statut` enum('planifie','en_cours','cloture','archive') NOT NULL DEFAULT 'planifie',
  `dateDebut` datetime DEFAULT NULL,
  `dateFin` datetime DEFAULT NULL,
  `dateCloture` datetime DEFAULT NULL,
  `cloturePar` int(10) unsigned DEFAULT NULL,
  `commentaire` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `parcoursId` (`parcoursId`),
  KEY `anneeAcademiqueId` (`anneeAcademiqueId`),
  CONSTRAINT `ins_semestres_academiques_ibfk_1431` FOREIGN KEY (`parcoursId`) REFERENCES `ins_parcours` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_semestres_academiques_ibfk_1432` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_session_correcteurs`;
CREATE TABLE `ins_session_correcteurs` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `sessionExamenId` int(10) unsigned NOT NULL,
  `coursId` int(10) unsigned NOT NULL,
  `enseignantId` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `sessionExamenId` (`sessionExamenId`),
  KEY `coursId` (`coursId`),
  KEY `enseignantId` (`enseignantId`),
  CONSTRAINT `ins_session_correcteurs_ibfk_1270` FOREIGN KEY (`sessionExamenId`) REFERENCES `ins_sessions_examens` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_session_correcteurs_ibfk_1271` FOREIGN KEY (`coursId`) REFERENCES `ins_cours` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_session_correcteurs_ibfk_1272` FOREIGN KEY (`enseignantId`) REFERENCES `aut_enseignants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_session_examen_classes`;
CREATE TABLE `ins_session_examen_classes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `sessionExamenId` int(10) unsigned NOT NULL,
  `classeId` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_session_examen_classe` (`sessionExamenId`,`classeId`),
  KEY `idx_session_examen_classes_classe` (`classeId`,`sessionExamenId`),
  CONSTRAINT `ins_session_examen_classes_ibfk_13` FOREIGN KEY (`sessionExamenId`) REFERENCES `ins_sessions_examens` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_session_examen_classes_ibfk_14` FOREIGN KEY (`classeId`) REFERENCES `ins_classes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

DROP TABLE IF EXISTS `ins_sessions`;
CREATE TABLE `ins_sessions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `dateDebut` datetime NOT NULL,
  `dateFin` datetime NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `statut` enum('ouverte','cloturee') NOT NULL DEFAULT 'ouverte',
  `niveauEtudeId` int(10) unsigned DEFAULT NULL,
  `etablissementId` int(10) unsigned DEFAULT NULL,
  `anneeAcademiqueId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `niveauEtudeId` (`niveauEtudeId`),
  KEY `etablissementId` (`etablissementId`),
  KEY `anneeAcademiqueId` (`anneeAcademiqueId`),
  CONSTRAINT `ins_sessions_ibfk_2391` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ins_niveaux_etudes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_sessions_ibfk_2392` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ins_sessions_ibfk_2393` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=319 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_sessions_examens`;
CREATE TABLE `ins_sessions_examens` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `libelle` varchar(255) NOT NULL,
  `type` enum('normale','rattrapage') NOT NULL DEFAULT 'normale',
  `classeId` int(10) unsigned NOT NULL,
  `anneeAcademiqueId` int(10) unsigned NOT NULL,
  `semestre` enum('semestre1','semestre2','semestre3','semestre4','semestre5','semestre6') NOT NULL,
  `dateDebut` datetime DEFAULT NULL,
  `dateFin` datetime DEFAULT NULL,
  `statut` enum('brouillon','publie','planifiee','en_cours','terminee','cloturee','annulee') NOT NULL DEFAULT 'brouillon',
  `observations` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `datePublication` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `classeId` (`classeId`),
  KEY `anneeAcademiqueId` (`anneeAcademiqueId`),
  CONSTRAINT `ins_sessions_examens_ibfk_889` FOREIGN KEY (`classeId`) REFERENCES `ins_classes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_sessions_examens_ibfk_890` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_sessions_rattrapage`;
CREATE TABLE `ins_sessions_rattrapage` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `libelle` varchar(255) NOT NULL,
  `dateDebut` datetime DEFAULT NULL,
  `dateFin` datetime DEFAULT NULL,
  `anneeAcademiqueId` int(10) unsigned DEFAULT NULL,
  `statut` enum('preparation','ouverte','cloturee') NOT NULL DEFAULT 'preparation',
  `description` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `anneeAcademiqueId` (`anneeAcademiqueId`),
  CONSTRAINT `ins_sessions_rattrapage_ibfk_1` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=27 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_sessions_rattrapage_classes`;
CREATE TABLE `ins_sessions_rattrapage_classes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `rattrapageSessionId` int(10) unsigned NOT NULL,
  `classeId` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `rattrapage-session-classe` (`rattrapageSessionId`,`classeId`),
  KEY `classeId` (`classeId`),
  CONSTRAINT `ins_sessions_rattrapage_classes_ibfk_2273` FOREIGN KEY (`rattrapageSessionId`) REFERENCES `ins_sessions_rattrapage` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ins_sessions_rattrapage_classes_ibfk_2274` FOREIGN KEY (`classeId`) REFERENCES `ins_classes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=30 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_shifts`;
CREATE TABLE `ins_shifts` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(100) NOT NULL,
  `heureDebut` time NOT NULL,
  `heureFin` time NOT NULL,
  `jours` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`jours`)),
  `actif` tinyint(1) NOT NULL DEFAULT 1,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_shifts_actif` (`actif`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `ins_student_upload_layout_migrations`;
CREATE TABLE `ins_student_upload_layout_migrations` (
  `migration_key` varchar(100) NOT NULL,
  `completed_at` datetime NOT NULL,
  PRIMARY KEY (`migration_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

DROP TABLE IF EXISTS `ins_types_note_evaluation`;
CREATE TABLE `ins_types_note_evaluation` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `libelle` varchar(255) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `poids` float DEFAULT NULL,
  `categorie` enum('controle_continu','devoir','examen') DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `libelle` (`libelle`)
) ENGINE=InnoDB AUTO_INCREMENT=4497 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ins_types_operations_bordereau`;
CREATE TABLE `ins_types_operations_bordereau` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(50) NOT NULL,
  `libelle` varchar(100) NOT NULL,
  `actif` tinyint(1) NOT NULL DEFAULT 1,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `mar_appels_offre`;
CREATE TABLE `mar_appels_offre` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `planificationMarcheId` int(10) unsigned NOT NULL,
  `reference` varchar(255) NOT NULL,
  `objet` text NOT NULL,
  `dateLancement` date DEFAULT NULL,
  `dateLimiteDepot` date DEFAULT NULL,
  `critereEvaluation` text DEFAULT NULL,
  `modalitePaiement` text DEFAULT NULL,
  `garantie` text DEFAULT NULL,
  `statut` enum('lance','depots','evaluating','attribue','infructueux','annule') DEFAULT 'lance',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `planificationMarcheId` (`planificationMarcheId`),
  CONSTRAINT `mar_appels_offre_ibfk_1` FOREIGN KEY (`planificationMarcheId`) REFERENCES `mar_planifications` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `mar_avenants`;
CREATE TABLE `mar_avenants` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `contratMarcheId` int(10) unsigned NOT NULL,
  `reference` varchar(255) NOT NULL,
  `objet` text NOT NULL,
  `dateSignature` date DEFAULT NULL,
  `montantAvenant` decimal(12,2) DEFAULT NULL,
  `dureeAvenant` int(11) DEFAULT NULL,
  `statut` enum('valide','applique') DEFAULT 'valide',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `contratMarcheId` (`contratMarcheId`),
  CONSTRAINT `mar_avenants_ibfk_1` FOREIGN KEY (`contratMarcheId`) REFERENCES `mar_contrats` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `mar_contrats`;
CREATE TABLE `mar_contrats` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `appelOffreId` int(10) unsigned DEFAULT NULL,
  `manifestationInteretId` int(10) unsigned DEFAULT NULL,
  `reference` varchar(255) NOT NULL,
  `objet` text NOT NULL,
  `dateSignature` date DEFAULT NULL,
  `dateDebut` date NOT NULL,
  `dateFin` date NOT NULL,
  `montantContractuel` decimal(12,2) DEFAULT NULL,
  `conditionsParticulieres` text DEFAULT NULL,
  `statut` enum('signe','encours','termine','resile') DEFAULT 'signe',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `appelOffreId` (`appelOffreId`),
  KEY `manifestationInteretId` (`manifestationInteretId`),
  CONSTRAINT `mar_contrats_ibfk_205` FOREIGN KEY (`appelOffreId`) REFERENCES `mar_appels_offre` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `mar_contrats_ibfk_206` FOREIGN KEY (`manifestationInteretId`) REFERENCES `mar_manifestations_interet` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `mar_manifestations_interet`;
CREATE TABLE `mar_manifestations_interet` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `planificationMarcheId` int(10) unsigned NOT NULL,
  `reference` varchar(255) NOT NULL,
  `objet` text NOT NULL,
  `dateDepot` date DEFAULT NULL,
  `dateOuverture` date DEFAULT NULL,
  `soumissionnaire` varchar(255) DEFAULT NULL,
  `montantEstime` decimal(12,2) DEFAULT NULL,
  `statut` enum('deposee','examinee','rejetee','retenue') DEFAULT 'deposee',
  `observations` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `planificationMarcheId` (`planificationMarcheId`),
  CONSTRAINT `mar_manifestations_interet_ibfk_1` FOREIGN KEY (`planificationMarcheId`) REFERENCES `mar_planifications` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `mar_planifications`;
CREATE TABLE `mar_planifications` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `libelle` varchar(255) NOT NULL,
  `dateDebut` date NOT NULL,
  `dateFin` date NOT NULL,
  `description` text DEFAULT NULL,
  `statut` enum('planifie','en_cours','termine','annule') DEFAULT 'planifie',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ori_categories`;
CREATE TABLE `ori_categories` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `libelle` varchar(255) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `libelle` (`libelle`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ori_debouches_parcours`;
CREATE TABLE `ori_debouches_parcours` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `video` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `parcoursId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `parcoursId` (`parcoursId`),
  CONSTRAINT `ori_debouches_parcours_ibfk_1` FOREIGN KEY (`parcoursId`) REFERENCES `ori_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=106 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ori_demandes_orientation`;
CREATE TABLE `ori_demandes_orientation` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `dateDemande` datetime NOT NULL DEFAULT '2026-12-05 09:23:46',
  `anneeAcademiqueId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `anneeAcademiqueId` (`anneeAcademiqueId`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `ori_demandes_orientation_ibfk_1633` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ori_demandes_orientation_ibfk_1634` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ori_matieres_prerequis`;
CREATE TABLE `ori_matieres_prerequis` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `libelle` varchar(255) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `libelle` (`libelle`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ori_niveaux_etudes`;
CREATE TABLE `ori_niveaux_etudes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `libelle` varchar(255) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `libelle` (`libelle`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ori_panier_parcours_choisis`;
CREATE TABLE `ori_panier_parcours_choisis` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `parcoursChoisiId` int(10) unsigned DEFAULT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `parcoursChoisiId` (`parcoursChoisiId`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `ori_panier_parcours_choisis_ibfk_1621` FOREIGN KEY (`parcoursChoisiId`) REFERENCES `ori_parcours_choisis` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ori_panier_parcours_choisis_ibfk_1622` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ori_parcours`;
CREATE TABLE `ori_parcours` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `dureeDeFormation` varchar(255) DEFAULT NULL,
  `type` enum('LICENCE','MASTER','DOCTORAT','BTS','MBA') DEFAULT NULL,
  `image` varchar(255) DEFAULT NULL,
  `videoExplicative` varchar(255) DEFAULT NULL,
  `contenu` text NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `categorieId` int(10) unsigned DEFAULT NULL,
  `niveauEtudeId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `titre` (`titre`),
  KEY `categorieId` (`categorieId`),
  KEY `niveauEtudeId` (`niveauEtudeId`),
  CONSTRAINT `ori_parcours_ibfk_1633` FOREIGN KEY (`categorieId`) REFERENCES `ori_categories` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ori_parcours_ibfk_1634` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ori_niveaux_etudes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=187 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ori_parcours_choisis`;
CREATE TABLE `ori_parcours_choisis` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `etatDeValidation` enum('valide','en_cours','rejete') NOT NULL DEFAULT 'en_cours',
  `messageDeValidation` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `parcoursId` int(10) unsigned DEFAULT NULL,
  `demandeOrientationId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `parcoursId` (`parcoursId`),
  KEY `demandeOrientationId` (`demandeOrientationId`),
  CONSTRAINT `ori_parcours_choisis_ibfk_1631` FOREIGN KEY (`parcoursId`) REFERENCES `ori_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ori_parcours_choisis_ibfk_1632` FOREIGN KEY (`demandeOrientationId`) REFERENCES `ori_demandes_orientation` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ori_prerequis_parcours`;
CREATE TABLE `ori_prerequis_parcours` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `noteRequise` float unsigned NOT NULL,
  `typeEvaluation` enum('devoir_sur_table','composition','moyenne','examen') NOT NULL DEFAULT 'moyenne',
  `periodeEvaluation` enum('trimestre_1','trimestre_2','trimestre_3','semestre_1','semestre_2','examen') NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `niveauEtudeId` int(10) unsigned DEFAULT NULL,
  `matierePrerequisId` int(10) unsigned DEFAULT NULL,
  `parcoursId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `niveauEtudeId` (`niveauEtudeId`),
  KEY `matierePrerequisId` (`matierePrerequisId`),
  KEY `parcoursId` (`parcoursId`),
  CONSTRAINT `ori_prerequis_parcours_ibfk_2449` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ori_niveaux_etudes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ori_prerequis_parcours_ibfk_2450` FOREIGN KEY (`matierePrerequisId`) REFERENCES `ori_matieres_prerequis` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ori_prerequis_parcours_ibfk_2451` FOREIGN KEY (`parcoursId`) REFERENCES `ori_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=106 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ori_prerequis_parcours_choisis`;
CREATE TABLE `ori_prerequis_parcours_choisis` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `note` float unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `parcoursChoisiId` int(10) unsigned DEFAULT NULL,
  `prerequisParcoursId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `parcoursChoisiId` (`parcoursChoisiId`),
  KEY `prerequisParcoursId` (`prerequisParcoursId`),
  CONSTRAINT `ori_prerequis_parcours_choisis_ibfk_1631` FOREIGN KEY (`parcoursChoisiId`) REFERENCES `ori_parcours_choisis` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ori_prerequis_parcours_choisis_ibfk_1632` FOREIGN KEY (`prerequisParcoursId`) REFERENCES `ori_prerequis_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `ori_reponses_orientation`;
CREATE TABLE `ori_reponses_orientation` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `message` text DEFAULT NULL,
  `dateReponse` datetime NOT NULL DEFAULT '2026-12-05 09:23:46',
  `dateAutorisationProvisoire` datetime DEFAULT NULL,
  `statutAutorisation` enum('en_attente','autorise','refuse') NOT NULL DEFAULT 'en_attente',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `demandeOrientationId` int(10) unsigned DEFAULT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `demandeOrientationId` (`demandeOrientationId`),
  KEY `utilisateurId` (`utilisateurId`),
  CONSTRAINT `ori_reponses_orientation_ibfk_1625` FOREIGN KEY (`demandeOrientationId`) REFERENCES `ori_demandes_orientation` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `ori_reponses_orientation_ibfk_1626` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `par_parents_enfants`;
CREATE TABLE `par_parents_enfants` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `parentUtilisateurId` int(10) unsigned NOT NULL,
  `apprenantId` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `parentUtilisateurId` (`parentUtilisateurId`),
  KEY `apprenantId` (`apprenantId`),
  CONSTRAINT `par_parents_enfants_ibfk_1683` FOREIGN KEY (`parentUtilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `par_parents_enfants_ibfk_1684` FOREIGN KEY (`apprenantId`) REFERENCES `aut_apprenants` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `qua_actions_correctives`;
CREATE TABLE `qua_actions_correctives` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nonConformiteId` int(10) unsigned NOT NULL,
  `type` enum('corrective','preventive') NOT NULL,
  `description` text NOT NULL,
  `responsableId` int(10) unsigned NOT NULL,
  `dateLimite` date DEFAULT NULL,
  `statut` enum('planifiee','en_cours','terminee','verifiee') DEFAULT 'planifiee',
  `efficacite` enum('satisfaisante','partielle','insuffisante') DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `nonConformiteId` (`nonConformiteId`),
  CONSTRAINT `qua_actions_correctives_ibfk_1` FOREIGN KEY (`nonConformiteId`) REFERENCES `qua_non_conformites` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `qua_audit_pistes`;
CREATE TABLE `qua_audit_pistes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `auditId` int(10) unsigned NOT NULL,
  `reference` varchar(50) NOT NULL,
  `critere` text NOT NULL,
  `constat` text DEFAULT NULL,
  `note` int(11) DEFAULT NULL,
  `conforme` tinyint(1) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `auditId` (`auditId`),
  CONSTRAINT `qua_audit_pistes_ibfk_1` FOREIGN KEY (`auditId`) REFERENCES `qua_audits` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `qua_audits`;
CREATE TABLE `qua_audits` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `type` enum('interne','externe') NOT NULL,
  `titre` varchar(200) NOT NULL,
  `processus` varchar(100) NOT NULL,
  `datePlanifiee` date NOT NULL,
  `dateRealisation` date DEFAULT NULL,
  `equipe` text NOT NULL,
  `referentiel` varchar(100) DEFAULT NULL,
  `constats` text DEFAULT NULL,
  `conclusion` text DEFAULT NULL,
  `statut` enum('planifie','en_cours','termine','cloture') DEFAULT 'planifie',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `qua_decisions_revue`;
CREATE TABLE `qua_decisions_revue` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `revueDirectionId` int(10) unsigned NOT NULL,
  `decision` text NOT NULL,
  `responsableId` int(10) unsigned NOT NULL,
  `dateEcheance` date DEFAULT NULL,
  `statut` enum('en_attente','en_cours','realisee','annulee') DEFAULT 'en_attente',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `revueDirectionId` (`revueDirectionId`),
  CONSTRAINT `qua_decisions_revue_ibfk_1` FOREIGN KEY (`revueDirectionId`) REFERENCES `qua_revues_direction` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `qua_enquetes_satisfaction`;
CREATE TABLE `qua_enquetes_satisfaction` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(200) NOT NULL,
  `description` text DEFAULT NULL,
  `cible` enum('apprenants','parents','personnel','enseignants','tous') NOT NULL,
  `questions` text NOT NULL,
  `dateDebut` date NOT NULL,
  `dateFin` date NOT NULL,
  `statut` enum('brouillon','active','cloturee') DEFAULT 'brouillon',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `qua_non_conformites`;
CREATE TABLE `qua_non_conformites` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `type` enum('critique','majeure','mineure') NOT NULL,
  `source` varchar(100) NOT NULL,
  `processus` varchar(100) NOT NULL,
  `description` text NOT NULL,
  `cause` text DEFAULT NULL,
  `statut` enum('ouverte','en_cours','traitee','fermee') DEFAULT 'ouverte',
  `priorite` enum('haute','moyenne','basse') DEFAULT 'moyenne',
  `declareePar` int(10) unsigned NOT NULL,
  `declareeLe` date DEFAULT NULL,
  `clotureeLe` date DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `qua_reponses_satisfaction`;
CREATE TABLE `qua_reponses_satisfaction` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `enqueteSatisfactionId` int(10) unsigned NOT NULL,
  `utilisateurId` int(10) unsigned NOT NULL,
  `reponses` text NOT NULL,
  `commentaire` text DEFAULT NULL,
  `soumiseLe` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `enqueteSatisfactionId` (`enqueteSatisfactionId`),
  CONSTRAINT `qua_reponses_satisfaction_ibfk_1` FOREIGN KEY (`enqueteSatisfactionId`) REFERENCES `qua_enquetes_satisfaction` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `qua_revues_direction`;
CREATE TABLE `qua_revues_direction` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(200) NOT NULL,
  `dateTenue` date NOT NULL,
  `participants` text NOT NULL,
  `ordreJour` text NOT NULL,
  `compteRendu` text DEFAULT NULL,
  `statut` enum('planifiee','tenue','validee') DEFAULT 'planifiee',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_bulletins_paie`;
CREATE TABLE `rh_bulletins_paie` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `totalGains` decimal(12,2) DEFAULT 0.00,
  `totalRetenues` decimal(12,2) DEFAULT 0.00,
  `netAPayer` decimal(12,2) DEFAULT 0.00,
  `statut` enum('brouillon','validé','versé') DEFAULT 'brouillon',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `periodeId` int(10) unsigned DEFAULT NULL,
  `employeId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `periodeId` (`periodeId`),
  KEY `employeId` (`employeId`),
  CONSTRAINT `rh_bulletins_paie_ibfk_817` FOREIGN KEY (`periodeId`) REFERENCES `rh_periodes_paie` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `rh_bulletins_paie_ibfk_818` FOREIGN KEY (`employeId`) REFERENCES `rh_employes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_candidatures`;
CREATE TABLE `rh_candidatures` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `email` varchar(255) NOT NULL,
  `telephone` varchar(255) DEFAULT NULL,
  `cv` varchar(255) DEFAULT NULL,
  `lettreMotivation` varchar(255) DEFAULT NULL,
  `statut` enum('soumise','étudiée','retenue','rejetée') DEFAULT 'soumise',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `offreId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `offreId` (`offreId`),
  CONSTRAINT `rh_candidatures_ibfk_1` FOREIGN KEY (`offreId`) REFERENCES `rh_offres_emploi` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_categories_professionnelles`;
CREATE TABLE `rh_categories_professionnelles` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(255) NOT NULL,
  `libelle` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_contrats_enseignant`;
CREATE TABLE `rh_contrats_enseignant` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `typeContrat` enum('cdi','cdd','vacataire') NOT NULL,
  `dateDebut` date NOT NULL,
  `dateFin` date DEFAULT NULL,
  `statut` enum('brouillon','actif','resilie') DEFAULT 'brouillon',
  `montantMensuel` decimal(12,2) DEFAULT NULL,
  `tauxHoraire` decimal(10,2) DEFAULT NULL,
  `volumeHoraireMensuel` decimal(8,2) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `pieceJointe` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `employeId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `employeId` (`employeId`),
  CONSTRAINT `rh_contrats_enseignant_ibfk_1` FOREIGN KEY (`employeId`) REFERENCES `rh_employes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_criteres_evaluation`;
CREATE TABLE `rh_criteres_evaluation` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `poids` int(10) unsigned DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_demandes_conge`;
CREATE TABLE `rh_demandes_conge` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `employeId` int(10) unsigned NOT NULL,
  `typeConge` enum('annuel','maladie','maternite','exceptionnel','sans_solde') NOT NULL,
  `dateDebut` date NOT NULL,
  `dateFin` date NOT NULL,
  `duree` int(10) unsigned DEFAULT NULL,
  `motif` text DEFAULT NULL,
  `statut` enum('soumise','validee_rh','validee_superieur','refusee','annulee') DEFAULT 'soumise',
  `valideePar` int(10) unsigned DEFAULT NULL,
  `commentaireValidation` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `employeId` (`employeId`),
  CONSTRAINT `rh_demandes_conge_ibfk_1` FOREIGN KEY (`employeId`) REFERENCES `rh_employes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_departements`;
CREATE TABLE `rh_departements` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `nom` (`nom`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_employes`;
CREATE TABLE `rh_employes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `utilisateurId` int(10) unsigned NOT NULL,
  `dateEmbauche` date NOT NULL,
  `salaireBase` decimal(12,2) DEFAULT 0.00,
  `matricule` varchar(50) DEFAULT NULL,
  `nom` varchar(100) DEFAULT NULL,
  `prenoms` varchar(100) DEFAULT NULL,
  `statut` enum('actif','suspendu','quitté') DEFAULT 'actif',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `departementId` int(10) unsigned DEFAULT NULL,
  `posteId` int(10) unsigned DEFAULT NULL,
  `typeContratId` int(10) unsigned DEFAULT NULL,
  `tauxHoraireNormal` decimal(12,2) NOT NULL DEFAULT 0.00,
  `tauxHoraireSupplementaire` decimal(12,2) NOT NULL DEFAULT 0.00,
  `niveauProfessionnel` varchar(100) DEFAULT NULL,
  `qualification` varchar(150) DEFAULT NULL,
  `grilleSalariale` decimal(12,2) NOT NULL DEFAULT 0.00,
  `numeroFiscal` varchar(100) DEFAULT NULL,
  `tauxFiscal` decimal(5,4) NOT NULL DEFAULT 0.0000,
  `numeroCompte` varchar(100) DEFAULT NULL,
  `banque` varchar(150) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `departementId` (`departementId`),
  KEY `posteId` (`posteId`),
  KEY `typeContratId` (`typeContratId`),
  CONSTRAINT `rh_employes_ibfk_1225` FOREIGN KEY (`departementId`) REFERENCES `rh_departements` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `rh_employes_ibfk_1226` FOREIGN KEY (`posteId`) REFERENCES `rh_postes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `rh_employes_ibfk_1227` FOREIGN KEY (`typeContratId`) REFERENCES `rh_types_contrat` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_entretiens`;
CREATE TABLE `rh_entretiens` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `date` date NOT NULL,
  `heure` varchar(255) NOT NULL,
  `lieu` varchar(255) DEFAULT NULL,
  `commentaire` text DEFAULT NULL,
  `statut` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `candidatureId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `candidatureId` (`candidatureId`),
  CONSTRAINT `rh_entretiens_ibfk_1` FOREIGN KEY (`candidatureId`) REFERENCES `rh_candidatures` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_evaluations_criteres`;
CREATE TABLE `rh_evaluations_criteres` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `note` decimal(5,2) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `ficheId` int(10) unsigned DEFAULT NULL,
  `critereId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ficheId` (`ficheId`),
  KEY `critereId` (`critereId`),
  CONSTRAINT `rh_evaluations_criteres_ibfk_503` FOREIGN KEY (`ficheId`) REFERENCES `rh_fiches_evaluation` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `rh_evaluations_criteres_ibfk_504` FOREIGN KEY (`critereId`) REFERENCES `rh_criteres_evaluation` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_fiches_evaluation`;
CREATE TABLE `rh_fiches_evaluation` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `evaluateurId` int(10) unsigned NOT NULL,
  `dateEvaluation` date NOT NULL,
  `noteGlobale` decimal(5,2) DEFAULT NULL,
  `commentaire` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `employeId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `employeId` (`employeId`),
  CONSTRAINT `rh_fiches_evaluation_ibfk_1` FOREIGN KEY (`employeId`) REFERENCES `rh_employes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_formations`;
CREATE TABLE `rh_formations` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `dateDebut` date NOT NULL,
  `dateFin` date NOT NULL,
  `formateur` varchar(255) NOT NULL,
  `type` enum('interne','externe') DEFAULT 'interne',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_grille_salariale`;
CREATE TABLE `rh_grille_salariale` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `categorieId` int(10) unsigned DEFAULT NULL,
  `posteId` int(10) unsigned DEFAULT NULL,
  `salaireMin` decimal(12,2) NOT NULL,
  `salaireMax` decimal(12,2) NOT NULL,
  `echelon` varchar(255) DEFAULT NULL,
  `anneeVigueur` int(11) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `categorieId` (`categorieId`),
  KEY `posteId` (`posteId`),
  CONSTRAINT `rh_grille_salariale_ibfk_501` FOREIGN KEY (`categorieId`) REFERENCES `rh_categories_professionnelles` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `rh_grille_salariale_ibfk_502` FOREIGN KEY (`posteId`) REFERENCES `rh_postes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_heures_supplementaires`;
CREATE TABLE `rh_heures_supplementaires` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `employeId` int(10) unsigned NOT NULL,
  `date` date NOT NULL,
  `nombreHeures` decimal(5,2) NOT NULL,
  `tauxMajoration` decimal(5,2) DEFAULT 25.00,
  `motif` text DEFAULT NULL,
  `statut` enum('saisie','validee','payee') DEFAULT 'saisie',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `employeId` (`employeId`),
  CONSTRAINT `rh_heures_supplementaires_ibfk_1` FOREIGN KEY (`employeId`) REFERENCES `rh_employes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_indemnites_prestataires`;
CREATE TABLE `rh_indemnites_prestataires` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `prestataireId` int(10) unsigned NOT NULL,
  `typeIndemnite` enum('journalier','forfait','frais_deplacement','hebergement','autre') NOT NULL,
  `libelle` varchar(200) NOT NULL,
  `montant` decimal(12,2) NOT NULL DEFAULT 0.00,
  `devise` varchar(10) DEFAULT 'FCFA',
  `dateDebut` date DEFAULT NULL,
  `dateFin` date DEFAULT NULL,
  `nombreJours` int(11) DEFAULT 1,
  `description` text DEFAULT NULL,
  `statut` enum('En attente','Payé','Annulé') DEFAULT 'En attente',
  `datePaiement` date DEFAULT NULL,
  `modePaiement` varchar(100) DEFAULT NULL,
  `validePar` varchar(150) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `prestataireId` (`prestataireId`),
  CONSTRAINT `rh_indemnites_prestataires_ibfk_1` FOREIGN KEY (`prestataireId`) REFERENCES `rh_prestataires` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_lignes_bulletin`;
CREATE TABLE `rh_lignes_bulletin` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `libelle` varchar(255) DEFAULT NULL,
  `base` decimal(12,2) DEFAULT 0.00,
  `taux` decimal(5,2) DEFAULT 0.00,
  `montant` decimal(12,2) DEFAULT 0.00,
  `source` enum('base','hs','prestation','retrait') DEFAULT NULL,
  `sourceId` varchar(64) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `bulletinId` int(10) unsigned DEFAULT NULL,
  `rubriqueId` int(10) unsigned DEFAULT NULL,
  `siteId` int(10) unsigned DEFAULT NULL,
  `siteNom` varchar(150) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `bulletinId` (`bulletinId`),
  KEY `rubriqueId` (`rubriqueId`),
  CONSTRAINT `rh_lignes_bulletin_ibfk_501` FOREIGN KEY (`bulletinId`) REFERENCES `rh_bulletins_paie` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `rh_lignes_bulletin_ibfk_502` FOREIGN KEY (`rubriqueId`) REFERENCES `rh_rubriques_paie` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=26 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_offres_emploi`;
CREATE TABLE `rh_offres_emploi` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `description` text DEFAULT NULL,
  `datePublication` date DEFAULT NULL,
  `dateCloture` date DEFAULT NULL,
  `statut` enum('publiée','fermée') DEFAULT 'publiée',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `posteId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `posteId` (`posteId`),
  CONSTRAINT `rh_offres_emploi_ibfk_1` FOREIGN KEY (`posteId`) REFERENCES `rh_postes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_participations_formation`;
CREATE TABLE `rh_participations_formation` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `statut` enum('inscrit','terminé','abandon') DEFAULT 'inscrit',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `formationId` int(10) unsigned DEFAULT NULL,
  `employeId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `formationId` (`formationId`),
  KEY `employeId` (`employeId`),
  CONSTRAINT `rh_participations_formation_ibfk_503` FOREIGN KEY (`formationId`) REFERENCES `rh_formations` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `rh_participations_formation_ibfk_504` FOREIGN KEY (`employeId`) REFERENCES `rh_employes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_periodes_paie`;
CREATE TABLE `rh_periodes_paie` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `mois` int(10) unsigned NOT NULL,
  `annee` int(10) unsigned NOT NULL,
  `dateDebut` date NOT NULL,
  `dateFin` date NOT NULL,
  `statut` enum('ouverte','verrouillée') DEFAULT 'ouverte',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_planning_personnel`;
CREATE TABLE `rh_planning_personnel` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `jourSemaine` enum('1','2','3','4','5','6') NOT NULL,
  `heureDebut` time NOT NULL,
  `heureFin` time NOT NULL,
  `tache` varchar(255) NOT NULL,
  `couleur` varchar(255) DEFAULT '#3b82f6',
  `dateDebut` date NOT NULL,
  `dateFin` date NOT NULL,
  `description` text DEFAULT NULL,
  `dateLimitePlanification` date DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `employeId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `employeId` (`employeId`),
  CONSTRAINT `rh_planning_personnel_ibfk_1` FOREIGN KEY (`employeId`) REFERENCES `rh_employes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_postes`;
CREATE TABLE `rh_postes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `departementId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `departementId` (`departementId`),
  CONSTRAINT `rh_postes_ibfk_1` FOREIGN KEY (`departementId`) REFERENCES `rh_departements` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_prestataires`;
CREATE TABLE `rh_prestataires` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(100) NOT NULL,
  `prenom` varchar(100) NOT NULL,
  `type` enum('stagiaire','consultant','prestataire') NOT NULL,
  `email` varchar(150) DEFAULT NULL,
  `telephone` varchar(50) DEFAULT NULL,
  `adresse` text DEFAULT NULL,
  `specialite` varchar(200) DEFAULT NULL,
  `modeReglement` varchar(100) DEFAULT NULL,
  `tauxJournalier` decimal(12,2) DEFAULT 0.00,
  `numeroCompte` varchar(100) DEFAULT NULL,
  `statut` enum('Actif','Inactif') DEFAULT 'Actif',
  `dateDebut` date DEFAULT NULL,
  `dateFin` date DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_prestations_enseignant`;
CREATE TABLE `rh_prestations_enseignant` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `coursId` int(10) unsigned NOT NULL,
  `mois` int(10) unsigned NOT NULL,
  `annee` int(10) unsigned NOT NULL,
  `nombreHeures` decimal(8,2) NOT NULL,
  `tauxHoraire` decimal(10,2) NOT NULL,
  `montant` decimal(12,2) DEFAULT 0.00,
  `statut` enum('saisie','validée','payée') DEFAULT 'saisie',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `enseignantId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `enseignantId` (`enseignantId`),
  CONSTRAINT `rh_prestations_enseignant_ibfk_1` FOREIGN KEY (`enseignantId`) REFERENCES `rh_employes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_prets`;
CREATE TABLE `rh_prets` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `employeId` int(10) unsigned NOT NULL,
  `typePret` enum('avance','pret','acompte') DEFAULT 'pret',
  `montant` decimal(12,2) NOT NULL,
  `mensualite` decimal(12,2) DEFAULT NULL,
  `nombreMois` int(11) NOT NULL,
  `dateOctroi` date NOT NULL,
  `datePremierRemboursement` date DEFAULT NULL,
  `soldeRestant` decimal(12,2) DEFAULT NULL,
  `statut` enum('actif','rembourse','impaye') DEFAULT 'actif',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `employeId` (`employeId`),
  CONSTRAINT `rh_prets_ibfk_1` FOREIGN KEY (`employeId`) REFERENCES `rh_employes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_remboursements_pret`;
CREATE TABLE `rh_remboursements_pret` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `pretId` int(10) unsigned NOT NULL,
  `dateRemboursement` date NOT NULL,
  `montant` decimal(12,2) NOT NULL,
  `soldeApres` decimal(12,2) NOT NULL,
  `type` enum('prelevement','versement') DEFAULT 'prelevement',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `pretId` (`pretId`),
  CONSTRAINT `rh_remboursements_pret_ibfk_1` FOREIGN KEY (`pretId`) REFERENCES `rh_prets` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_rubriques_paie`;
CREATE TABLE `rh_rubriques_paie` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(255) NOT NULL,
  `libelle` varchar(255) NOT NULL,
  `type` enum('gain','retenue','cotisation') DEFAULT 'gain',
  `modeCalcul` enum('fixe','pourcentage','formule') DEFAULT 'fixe',
  `valeur` decimal(12,2) DEFAULT 0.00,
  `imposable` tinyint(1) DEFAULT 0,
  `posteId` int(10) unsigned DEFAULT NULL,
  `categorieId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  KEY `posteId` (`posteId`),
  KEY `categorieId` (`categorieId`),
  CONSTRAINT `rh_rubriques_paie_ibfk_503` FOREIGN KEY (`posteId`) REFERENCES `rh_postes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `rh_rubriques_paie_ibfk_504` FOREIGN KEY (`categorieId`) REFERENCES `rh_categories_professionnelles` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_soldes_conge`;
CREATE TABLE `rh_soldes_conge` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `employeId` int(10) unsigned NOT NULL,
  `annee` int(11) NOT NULL,
  `typeConge` enum('annuel','maladie','exceptionnel') NOT NULL,
  `total` decimal(5,1) NOT NULL,
  `pris` decimal(5,1) DEFAULT 0.0,
  `reste` decimal(5,1) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `employeId` (`employeId`),
  CONSTRAINT `rh_soldes_conge_ibfk_1` FOREIGN KEY (`employeId`) REFERENCES `rh_employes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_taux_horaires_enseignants`;
CREATE TABLE `rh_taux_horaires_enseignants` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `niveauEtudeId` int(10) unsigned NOT NULL,
  `coursId` int(10) unsigned NOT NULL,
  `enseignantId` int(10) unsigned DEFAULT NULL,
  `tauxHoraire` decimal(12,2) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_rh_taux_enseignant_cours_niveau` (`enseignantId`,`coursId`,`niveauEtudeId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rh_types_contrat`;
CREATE TABLE `rh_types_contrat` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(255) NOT NULL,
  `libelle` varchar(255) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rpt_achats`;
CREATE TABLE `rpt_achats` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `categorieId` int(10) unsigned DEFAULT NULL,
  `periode` varchar(255) DEFAULT NULL,
  `nbDemandes` int(11) DEFAULT 0,
  `nbCommandes` int(11) DEFAULT 0,
  `montantTotal` decimal(12,2) DEFAULT 0.00,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rpt_budget_vs_reel`;
CREATE TABLE `rpt_budget_vs_reel` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `departementId` int(10) unsigned DEFAULT NULL,
  `periode` varchar(255) DEFAULT NULL,
  `budgetPrevu` decimal(12,2) DEFAULT 0.00,
  `budgetReel` decimal(12,2) DEFAULT 0.00,
  `ecart` decimal(12,2) DEFAULT 0.00,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rpt_documents_academiques`;
CREATE TABLE `rpt_documents_academiques` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `typeDocument` varchar(255) DEFAULT NULL,
  `periode` varchar(255) DEFAULT NULL,
  `nbDemandes` int(11) DEFAULT 0,
  `nbDelivres` int(11) DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rpt_effectifs`;
CREATE TABLE `rpt_effectifs` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `classeId` int(10) unsigned DEFAULT NULL,
  `periode` varchar(255) DEFAULT NULL,
  `nbInscrits` int(11) DEFAULT 0,
  `nbActifs` int(11) DEFAULT 0,
  `nbHommes` int(11) DEFAULT 0,
  `nbFemmes` int(11) DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rpt_effectifs_rh`;
CREATE TABLE `rpt_effectifs_rh` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `departementId` int(10) unsigned DEFAULT NULL,
  `date` date DEFAULT NULL,
  `nbEmployes` int(11) DEFAULT 0,
  `nbActifs` int(11) DEFAULT 0,
  `masseSalariale` decimal(12,2) DEFAULT 0.00,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rpt_evaluations`;
CREATE TABLE `rpt_evaluations` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `periode` varchar(255) DEFAULT NULL,
  `nbEvaluations` int(11) DEFAULT 0,
  `noteMoyenneGlobale` float DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rpt_factures`;
CREATE TABLE `rpt_factures` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `mois` varchar(255) DEFAULT NULL,
  `nbFactures` int(11) DEFAULT 0,
  `montantTotal` decimal(12,2) DEFAULT 0.00,
  `statut` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rpt_formations_rh`;
CREATE TABLE `rpt_formations_rh` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `formationId` int(10) unsigned DEFAULT NULL,
  `nbParticipants` int(11) DEFAULT 0,
  `coutTotal` decimal(12,2) DEFAULT 0.00,
  `dureeTotale` int(11) DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rpt_immobilisations`;
CREATE TABLE `rpt_immobilisations` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `categorieId` int(10) unsigned DEFAULT NULL,
  `nbActifs` int(11) DEFAULT 0,
  `valeurAcquisition` decimal(12,2) DEFAULT 0.00,
  `amortissementTotal` decimal(12,2) DEFAULT 0.00,
  `valeurNet` decimal(12,2) DEFAULT 0.00,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rpt_inscriptions`;
CREATE TABLE `rpt_inscriptions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `sessionId` int(10) unsigned DEFAULT NULL,
  `date` date DEFAULT NULL,
  `nbInscrits` int(11) DEFAULT 0,
  `montantTotal` decimal(12,2) DEFAULT 0.00,
  `statut` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rpt_notes_moyennes`;
CREATE TABLE `rpt_notes_moyennes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `classeId` int(10) unsigned DEFAULT NULL,
  `matiereId` int(10) unsigned DEFAULT NULL,
  `periode` varchar(255) DEFAULT NULL,
  `moyenneClasse` float DEFAULT 0,
  `min` float DEFAULT 0,
  `max` float DEFAULT 0,
  `nbEtudiants` int(11) DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rpt_paie`;
CREATE TABLE `rpt_paie` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `periode` varchar(255) DEFAULT NULL,
  `nbBulletins` int(11) DEFAULT 0,
  `totalGains` decimal(12,2) DEFAULT 0.00,
  `totalRetenues` decimal(12,2) DEFAULT 0.00,
  `netTotal` decimal(12,2) DEFAULT 0.00,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rpt_paiements`;
CREATE TABLE `rpt_paiements` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `date` date DEFAULT NULL,
  `modePaiement` varchar(255) DEFAULT NULL,
  `montantTotal` decimal(12,2) DEFAULT 0.00,
  `nbTransactions` int(11) DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rpt_presences`;
CREATE TABLE `rpt_presences` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `coursId` int(10) unsigned DEFAULT NULL,
  `seanceId` int(10) unsigned DEFAULT NULL,
  `date` date DEFAULT NULL,
  `nbPresent` int(11) DEFAULT 0,
  `nbAbsent` int(11) DEFAULT 0,
  `taux` float DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rpt_reussite`;
CREATE TABLE `rpt_reussite` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `classeId` int(10) unsigned DEFAULT NULL,
  `semestre` varchar(255) DEFAULT NULL,
  `annee` varchar(255) DEFAULT NULL,
  `nbAdmis` int(11) DEFAULT 0,
  `nbEchoues` int(11) DEFAULT 0,
  `tauxReussite` float DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `rpt_stocks`;
CREATE TABLE `rpt_stocks` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `articleId` int(10) unsigned DEFAULT NULL,
  `stockActuel` int(11) DEFAULT 0,
  `stockAlerte` int(11) DEFAULT 0,
  `valeurStock` decimal(12,2) DEFAULT 0.00,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `san_audit_logs`;
CREATE TABLE `san_audit_logs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `utilisateurId` int(10) unsigned NOT NULL,
  `etablissementId` int(10) unsigned DEFAULT NULL,
  `dossierId` int(10) unsigned DEFAULT NULL,
  `action` enum('liste_dossiers_consultee','resume_consulte','dossier_consulte','profil_modifie','consultation_ajoutee','vaccination_ajoutee') NOT NULL,
  `cibleId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_san_audit_actor_time` (`utilisateurId`,`createdAt`),
  KEY `idx_san_audit_site_time` (`etablissementId`,`createdAt`),
  KEY `dossierId` (`dossierId`),
  CONSTRAINT `san_audit_logs_ibfk_1` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`),
  CONSTRAINT `san_audit_logs_ibfk_2` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`) ON DELETE SET NULL,
  CONSTRAINT `san_audit_logs_ibfk_3` FOREIGN KEY (`dossierId`) REFERENCES `san_dossiers` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `san_consultations`;
CREATE TABLE `san_consultations` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `dossierId` int(10) unsigned NOT NULL,
  `etablissementId` int(10) unsigned NOT NULL,
  `anneeAcademiqueId` int(10) unsigned NOT NULL,
  `dateConsultation` date NOT NULL,
  `type` enum('consultation','incident','visite','traitement_preventif','traitement_curatif') NOT NULL DEFAULT 'consultation',
  `motif` varchar(500) NOT NULL,
  `symptomes` longtext DEFAULT NULL,
  `diagnostic` longtext DEFAULT NULL,
  `soinsEffectues` longtext DEFAULT NULL,
  `medicamentAdministre` longtext DEFAULT NULL,
  `consignesSuivi` longtext DEFAULT NULL,
  `prochaineDate` date DEFAULT NULL,
  `createdById` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_san_consult_site_year_date` (`etablissementId`,`anneeAcademiqueId`,`dateConsultation`),
  KEY `idx_san_consult_dossier_year` (`dossierId`,`anneeAcademiqueId`),
  KEY `anneeAcademiqueId` (`anneeAcademiqueId`),
  KEY `createdById` (`createdById`),
  CONSTRAINT `san_consultations_ibfk_1` FOREIGN KEY (`dossierId`) REFERENCES `san_dossiers` (`id`),
  CONSTRAINT `san_consultations_ibfk_2` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`),
  CONSTRAINT `san_consultations_ibfk_3` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`),
  CONSTRAINT `san_consultations_ibfk_4` FOREIGN KEY (`createdById`) REFERENCES `aut_utilisateurs` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `san_dossiers`;
CREATE TABLE `san_dossiers` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `utilisateurId` int(10) unsigned NOT NULL,
  `etablissementId` int(10) unsigned NOT NULL,
  `groupeSanguin` varchar(8) DEFAULT NULL,
  `antecedentsMedicaux` longtext DEFAULT NULL,
  `allergies` longtext DEFAULT NULL,
  `maladiesChroniques` longtext DEFAULT NULL,
  `medecinReferent` varchar(160) DEFAULT NULL,
  `contactMedecin` varchar(80) DEFAULT NULL,
  `contactUrgenceNom` varchar(160) DEFAULT NULL,
  `contactUrgenceLien` varchar(80) DEFAULT NULL,
  `contactUrgenceTelephone` varchar(80) DEFAULT NULL,
  `consignesUrgence` longtext DEFAULT NULL,
  `createdById` int(10) unsigned NOT NULL,
  `updatedById` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_san_dossier_student_site` (`utilisateurId`,`etablissementId`),
  KEY `idx_san_dossier_site_updated` (`etablissementId`,`updatedAt`),
  KEY `createdById` (`createdById`),
  KEY `updatedById` (`updatedById`),
  CONSTRAINT `san_dossiers_ibfk_1` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`),
  CONSTRAINT `san_dossiers_ibfk_2` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`),
  CONSTRAINT `san_dossiers_ibfk_3` FOREIGN KEY (`createdById`) REFERENCES `aut_utilisateurs` (`id`),
  CONSTRAINT `san_dossiers_ibfk_4` FOREIGN KEY (`updatedById`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `san_vaccinations`;
CREATE TABLE `san_vaccinations` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `dossierId` int(10) unsigned NOT NULL,
  `etablissementId` int(10) unsigned NOT NULL,
  `anneeAcademiqueId` int(10) unsigned NOT NULL,
  `vaccin` varchar(180) NOT NULL,
  `dose` varchar(80) DEFAULT NULL,
  `dateAdministration` date NOT NULL,
  `prochaineDate` date DEFAULT NULL,
  `observations` longtext DEFAULT NULL,
  `createdById` int(10) unsigned NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_san_vaccin_site_year_date` (`etablissementId`,`anneeAcademiqueId`,`dateAdministration`),
  KEY `idx_san_vaccin_dossier_year` (`dossierId`,`anneeAcademiqueId`),
  KEY `anneeAcademiqueId` (`anneeAcademiqueId`),
  KEY `createdById` (`createdById`),
  CONSTRAINT `san_vaccinations_ibfk_1` FOREIGN KEY (`dossierId`) REFERENCES `san_dossiers` (`id`),
  CONSTRAINT `san_vaccinations_ibfk_2` FOREIGN KEY (`etablissementId`) REFERENCES `eta_etablissements` (`id`),
  CONSTRAINT `san_vaccinations_ibfk_3` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`),
  CONSTRAINT `san_vaccinations_ibfk_4` FOREIGN KEY (`createdById`) REFERENCES `aut_utilisateurs` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `schema_migrations`;
CREATE TABLE `schema_migrations` (
  `name` varchar(191) NOT NULL,
  `checksum` varchar(64) NOT NULL,
  `applied_at` datetime NOT NULL,
  `duration_ms` int(11) DEFAULT NULL,
  PRIMARY KEY (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `schema_migrations_legacy`;
CREATE TABLE `schema_migrations_legacy` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `appliquee_le` datetime NOT NULL,
  `duree_ms` int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `nom` (`nom`)
) ENGINE=InnoDB AUTO_INCREMENT=27 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_clotures_caisse`;
CREATE TABLE `scol_clotures_caisse` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `dateCloture` datetime NOT NULL,
  `caissierId` int(10) unsigned NOT NULL,
  `montantTheorique` float NOT NULL DEFAULT 0,
  `montantReel` float NOT NULL DEFAULT 0,
  `ecart` float NOT NULL DEFAULT 0,
  `statut` enum('ouverte','cloturee') NOT NULL DEFAULT 'ouverte',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `caissierId` (`caissierId`),
  CONSTRAINT `scol_clotures_caisse_ibfk_1` FOREIGN KEY (`caissierId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_clotures_caisse_old_v1`;
CREATE TABLE `scol_clotures_caisse_old_v1` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `date_cloture` date NOT NULL,
  `caissier_id` int(10) unsigned NOT NULL,
  `montant_theorique` float NOT NULL DEFAULT 0,
  `montant_reel` float NOT NULL DEFAULT 0,
  `ecart` float NOT NULL DEFAULT 0,
  `statut` enum('ouverte','cloturee') NOT NULL DEFAULT 'ouverte',
  `created_at` datetime NOT NULL,
  `updated_at` datetime NOT NULL,
  `deleted_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_scol_clotures_caissier` (`caissier_id`),
  CONSTRAINT `fk_scol_clotures_caissier` FOREIGN KEY (`caissier_id`) REFERENCES `aut_utilisateurs` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `scol_conseils_classe`;
CREATE TABLE `scol_conseils_classe` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `classe` varchar(50) NOT NULL,
  `date` datetime NOT NULL,
  `trimestre` int(11) NOT NULL,
  `president` varchar(255) NOT NULL,
  `statut` varchar(50) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_decisions_conseil`;
CREATE TABLE `scol_decisions_conseil` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `conseilClasseId` int(10) unsigned NOT NULL,
  `theme` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `conseilClasseId` (`conseilClasseId`),
  CONSTRAINT `scol_decisions_conseil_ibfk_1` FOREIGN KEY (`conseilClasseId`) REFERENCES `scol_conseils_classe` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_decisions_passage`;
CREATE TABLE `scol_decisions_passage` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `moyenneGenerale` decimal(5,2) NOT NULL,
  `creditsAcquis` int(11) NOT NULL,
  `creditsRequis` int(11) NOT NULL,
  `deliberationId` int(10) unsigned DEFAULT NULL,
  `decision` enum('admis','rattrapage','redoublement','exclusion') NOT NULL,
  `dateDecision` datetime NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `cursusApprenantId` int(10) unsigned DEFAULT NULL,
  `anneeAcademiqueId` int(10) unsigned DEFAULT NULL,
  `validePar` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `cursusApprenantId` (`cursusApprenantId`),
  KEY `anneeAcademiqueId` (`anneeAcademiqueId`),
  KEY `validePar` (`validePar`),
  CONSTRAINT `scol_decisions_passage_ibfk_781` FOREIGN KEY (`cursusApprenantId`) REFERENCES `ins_cursus_apprenants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `scol_decisions_passage_ibfk_782` FOREIGN KEY (`anneeAcademiqueId`) REFERENCES `ins_annees_academiques` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `scol_decisions_passage_ibfk_783` FOREIGN KEY (`validePar`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_demandes_document`;
CREATE TABLE `scol_demandes_document` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `statut` enum('brouillon','soumise','en_attente_paiement','paye','en_preparation','en_comite','document_pret','approuve','imprime','remis','remise','rejetee','annulee','validee','delivree') NOT NULL DEFAULT 'soumise',
  `date` datetime NOT NULL DEFAULT '2026-12-05 07:25:32',
  `fraisPayes` tinyint(1) NOT NULL DEFAULT 0,
  `source` enum('automatique','demande_etudiant') NOT NULL DEFAULT 'demande_etudiant',
  `montant` float DEFAULT 0,
  `paiementId` int(10) unsigned DEFAULT NULL,
  `compteProduit` varchar(255) DEFAULT '704',
  `parcoursId` int(10) unsigned DEFAULT NULL,
  `niveauEtudeId` int(10) unsigned DEFAULT NULL,
  `classeId` int(10) unsigned DEFAULT NULL,
  `anneeAcademiqueId` int(10) unsigned DEFAULT NULL,
  `semestre` varchar(30) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `typeDocumentId` int(10) unsigned DEFAULT NULL,
  `etudiantId` int(10) unsigned DEFAULT NULL,
  `numeroDemande` varchar(40) DEFAULT NULL,
  `numeroSerie` varchar(80) DEFAULT NULL,
  `verificationHash` char(64) DEFAULT NULL,
  `approvedById` int(10) unsigned DEFAULT NULL,
  `approvedAt` datetime DEFAULT NULL,
  `pvReference` varchar(100) DEFAULT NULL,
  `datePaiement` datetime DEFAULT NULL,
  `modePaiement` enum('especes','mobile_money','autre') DEFAULT NULL,
  `numeroRecu` varchar(40) DEFAULT NULL,
  `datePreparation` datetime DEFAULT NULL,
  `dateGeneration` datetime DEFAULT NULL,
  `fichierPDF` varchar(255) DEFAULT NULL,
  `dateImpression` datetime DEFAULT NULL,
  `nbImpressions` int(11) NOT NULL DEFAULT 0,
  `dateRemise` datetime DEFAULT NULL,
  `remisParId` int(10) unsigned DEFAULT NULL,
  `retirantNom` varchar(160) DEFAULT NULL,
  `signatureRemisePath` varchar(255) DEFAULT NULL,
  `motifRejet` varchar(255) DEFAULT NULL,
  `referencePaiement` varchar(100) DEFAULT NULL COMMENT 'N° chèque, référence mobile money, etc.',
  `recuCaisseId` int(10) unsigned DEFAULT NULL,
  `caissierId` int(10) unsigned DEFAULT NULL,
  `etapeWizard` int(10) unsigned NOT NULL DEFAULT 1,
  `tourComite` int(10) unsigned NOT NULL DEFAULT 1,
  `diplomeRecu` enum('BAC','LICENCE','MASTER') DEFAULT NULL,
  `dateDiplomeRecu` date DEFAULT NULL,
  `relevesSemestresRecus` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`relevesSemestresRecus`)),
  `semestresAutorises` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`semestresAutorises`)),
  `relevesSemestresDates` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`relevesSemestresDates`)),
  `docgenDocumentId` int(10) unsigned DEFAULT NULL,
  `signatairesAutorisation` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`signatairesAutorisation`)),
  `signaturesAutorisation` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`signaturesAutorisation`)),
  PRIMARY KEY (`id`),
  UNIQUE KEY `numeroDemande` (`numeroDemande`),
  UNIQUE KEY `uk_scol_document_numero_serie` (`numeroSerie`),
  KEY `typeDocumentId` (`typeDocumentId`),
  KEY `etudiantId` (`etudiantId`),
  KEY `recuCaisseId` (`recuCaisseId`),
  KEY `caissierId` (`caissierId`),
  CONSTRAINT `scol_demandes_document_ibfk_779` FOREIGN KEY (`typeDocumentId`) REFERENCES `scol_types_document` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `scol_demandes_document_ibfk_780` FOREIGN KEY (`etudiantId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `scol_demandes_document_ibfk_781` FOREIGN KEY (`recuCaisseId`) REFERENCES `scol_recus_caisse` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `scol_demandes_document_ibfk_782` FOREIGN KEY (`caissierId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=504 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_demandes_document_pieces`;
CREATE TABLE `scol_demandes_document_pieces` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `demandeId` int(10) unsigned NOT NULL,
  `cle` varchar(80) NOT NULL,
  `libelle` varchar(160) NOT NULL,
  `nomOriginal` varchar(255) NOT NULL,
  `cheminFichier` varchar(500) NOT NULL,
  `typeMime` varchar(100) NOT NULL,
  `tailleOctets` int(10) unsigned NOT NULL,
  `version` int(10) unsigned NOT NULL DEFAULT 1,
  `estCourante` tinyint(1) NOT NULL DEFAULT 1,
  `statutAudit` enum('en_attente','validee','rejetee') NOT NULL DEFAULT 'en_attente',
  `motifRejet` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_demande_piece_current` (`demandeId`,`cle`,`estCourante`),
  KEY `scol_demandes_document_pieces_demande_id_cle_est_courante` (`demandeId`,`cle`,`estCourante`),
  CONSTRAINT `scol_demandes_document_pieces_ibfk_1` FOREIGN KEY (`demandeId`) REFERENCES `scol_demandes_document` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_demandes_document_votes`;
CREATE TABLE `scol_demandes_document_votes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `demandeId` int(10) unsigned NOT NULL,
  `membreId` int(10) unsigned NOT NULL,
  `tour` int(10) unsigned NOT NULL,
  `decision` enum('valider','corriger') NOT NULL,
  `motif` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_demande_document_vote_membre_tour` (`demandeId`,`membreId`,`tour`),
  UNIQUE KEY `scol_demandes_document_votes_demande_id_membre_id_tour` (`demandeId`,`membreId`,`tour`),
  KEY `idx_demande_document_votes_tour` (`demandeId`,`tour`),
  KEY `scol_demandes_document_votes_demande_id_tour` (`demandeId`,`tour`),
  KEY `membreId` (`membreId`),
  CONSTRAINT `scol_demandes_document_votes_ibfk_3` FOREIGN KEY (`demandeId`) REFERENCES `scol_demandes_document` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `scol_demandes_document_votes_ibfk_4` FOREIGN KEY (`membreId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_demandes_reorientation`;
CREATE TABLE `scol_demandes_reorientation` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `motif` text NOT NULL,
  `statut` enum('soumise','etude','approuvee','rejetee') DEFAULT 'soumise',
  `dateTraitement` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `cursusApprenantId` int(10) unsigned DEFAULT NULL,
  `parcoursActuelId` int(10) unsigned DEFAULT NULL,
  `parcoursCibleId` int(10) unsigned DEFAULT NULL,
  `traitePar` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `cursusApprenantId` (`cursusApprenantId`),
  KEY `parcoursActuelId` (`parcoursActuelId`),
  KEY `parcoursCibleId` (`parcoursCibleId`),
  KEY `traitePar` (`traitePar`),
  CONSTRAINT `scol_demandes_reorientation_ibfk_437` FOREIGN KEY (`cursusApprenantId`) REFERENCES `ins_cursus_apprenants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `scol_demandes_reorientation_ibfk_438` FOREIGN KEY (`parcoursActuelId`) REFERENCES `ins_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `scol_demandes_reorientation_ibfk_439` FOREIGN KEY (`parcoursCibleId`) REFERENCES `ins_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `scol_demandes_reorientation_ibfk_440` FOREIGN KEY (`traitePar`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_demandes_vae`;
CREATE TABLE `scol_demandes_vae` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `type` enum('vae','vap','equivalence') NOT NULL,
  `justificatifs` text DEFAULT NULL,
  `statut` enum('soumise','instruction','acceptee','rejetee') DEFAULT 'soumise',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  `parcoursCibleId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `utilisateurId` (`utilisateurId`),
  KEY `parcoursCibleId` (`parcoursCibleId`),
  CONSTRAINT `scol_demandes_vae_ibfk_219` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `scol_demandes_vae_ibfk_220` FOREIGN KEY (`parcoursCibleId`) REFERENCES `ins_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_diplomes`;
CREATE TABLE `scol_diplomes` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `anneeObtention` int(11) NOT NULL,
  `mention` enum('passable','assez_bien','bien','tres_bien') NOT NULL,
  `numeroDiplome` varchar(255) NOT NULL,
  `dateDelivrance` datetime NOT NULL,
  `fichierPDF` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `cursusApprenantId` int(10) unsigned DEFAULT NULL,
  `parcoursId` int(10) unsigned DEFAULT NULL,
  `niveauEtudeId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `numeroDiplome` (`numeroDiplome`),
  KEY `cursusApprenantId` (`cursusApprenantId`),
  KEY `parcoursId` (`parcoursId`),
  KEY `niveauEtudeId` (`niveauEtudeId`),
  CONSTRAINT `scol_diplomes_ibfk_328` FOREIGN KEY (`cursusApprenantId`) REFERENCES `ins_cursus_apprenants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `scol_diplomes_ibfk_329` FOREIGN KEY (`parcoursId`) REFERENCES `ins_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `scol_diplomes_ibfk_330` FOREIGN KEY (`niveauEtudeId`) REFERENCES `ins_niveaux_etudes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_document_impressions`;
CREATE TABLE `scol_document_impressions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `demandeDocumentId` int(10) unsigned NOT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  `action` enum('IMPRESSION','REIMPRESSION') NOT NULL,
  `motif` varchar(255) DEFAULT NULL,
  `nombreImpressions` int(10) unsigned NOT NULL DEFAULT 1,
  `numeroSerie` varchar(80) DEFAULT NULL,
  `ipAddress` varchar(45) DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_document_impressions_document` (`demandeDocumentId`),
  KEY `idx_document_impressions_user` (`utilisateurId`),
  KEY `idx_document_impressions_date` (`createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `scol_document_remises`;
CREATE TABLE `scol_document_remises` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `demandeDocumentId` int(10) unsigned NOT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  `retirantNom` varchar(160) NOT NULL,
  `dateRemise` datetime NOT NULL,
  `signaturePath` varchar(255) DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_document_remises_document` (`demandeDocumentId`),
  KEY `idx_document_remises_date` (`dateRemise`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `scol_documents_delivres`;
CREATE TABLE `scol_documents_delivres` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `fichierPDF` varchar(255) NOT NULL,
  `dateDelivrance` datetime NOT NULL DEFAULT '2026-12-05 07:27:33',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `demandeId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `demandeId` (`demandeId`),
  CONSTRAINT `scol_documents_delivres_ibfk_1` FOREIGN KEY (`demandeId`) REFERENCES `scol_demandes_document` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_evenements_calendrier`;
CREATE TABLE `scol_evenements_calendrier` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `date` datetime NOT NULL,
  `description` text DEFAULT NULL,
  `type` enum('cours','examen','vacance','sportif','culturel','reunion','administratif','ferie') NOT NULL,
  `recurrence` enum('aucune','quotidien','hebdomadaire','bimensuel','mensuel','annuel') NOT NULL DEFAULT 'aucune',
  `dateFinRecurrence` datetime DEFAULT NULL,
  `couleur` varchar(7) DEFAULT NULL,
  `classeId` int(10) unsigned DEFAULT NULL,
  `parcoursId` int(10) unsigned DEFAULT NULL,
  `visibilite` enum('public','enseignant','etudiant','prive') NOT NULL DEFAULT 'public',
  `statutEvenement` enum('proposition','approuve','publie','annule') NOT NULL DEFAULT 'proposition',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `classeId` (`classeId`),
  KEY `parcoursId` (`parcoursId`),
  CONSTRAINT `scol_evenements_calendrier_ibfk_219` FOREIGN KEY (`classeId`) REFERENCES `ins_classes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `scol_evenements_calendrier_ibfk_220` FOREIGN KEY (`parcoursId`) REFERENCES `ins_parcours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_journal_caisse`;
CREATE TABLE `scol_journal_caisse` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `clotureId` int(10) unsigned DEFAULT NULL,
  `demandeDocumentId` int(10) unsigned DEFAULT NULL,
  `recuId` int(10) unsigned DEFAULT NULL,
  `modePaiement` enum('especes','mobile_money','autre') NOT NULL DEFAULT 'especes',
  `montant` float NOT NULL DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `clotureId` (`clotureId`),
  KEY `demandeDocumentId` (`demandeDocumentId`),
  CONSTRAINT `scol_journal_caisse_ibfk_209` FOREIGN KEY (`clotureId`) REFERENCES `scol_clotures_caisse` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `scol_journal_caisse_ibfk_210` FOREIGN KEY (`demandeDocumentId`) REFERENCES `scol_demandes_document` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_journal_caisse_old_v1`;
CREATE TABLE `scol_journal_caisse_old_v1` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `cloture_id` int(10) unsigned DEFAULT NULL,
  `demande_document_id` int(10) unsigned DEFAULT NULL,
  `recu_id` int(10) unsigned DEFAULT NULL,
  `mode_paiement` enum('especes','mobile_money','autre') NOT NULL DEFAULT 'especes',
  `montant` float NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL,
  `updated_at` datetime NOT NULL,
  `deleted_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_scol_journal_cloture` (`cloture_id`),
  KEY `fk_scol_journal_demande` (`demande_document_id`),
  CONSTRAINT `fk_scol_journal_cloture` FOREIGN KEY (`cloture_id`) REFERENCES `scol_clotures_caisse_old_v1` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_scol_journal_demande` FOREIGN KEY (`demande_document_id`) REFERENCES `scol_demandes_document` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `scol_journal_secretariat`;
CREATE TABLE `scol_journal_secretariat` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `action` varchar(50) NOT NULL,
  `utilisateurId` int(10) unsigned DEFAULT NULL,
  `demandeDocumentId` int(10) unsigned DEFAULT NULL,
  `details` varchar(500) DEFAULT NULL,
  `ipAddress` varchar(45) DEFAULT NULL,
  `motif` varchar(255) DEFAULT NULL,
  `nombreImpressions` int(10) unsigned NOT NULL DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `utilisateurId` (`utilisateurId`),
  KEY `demandeDocumentId` (`demandeDocumentId`),
  CONSTRAINT `scol_journal_secretariat_ibfk_209` FOREIGN KEY (`utilisateurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `scol_journal_secretariat_ibfk_210` FOREIGN KEY (`demandeDocumentId`) REFERENCES `scol_demandes_document` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_journal_secretariat_old_v1`;
CREATE TABLE `scol_journal_secretariat_old_v1` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `action` varchar(50) NOT NULL,
  `utilisateur_id` int(10) unsigned DEFAULT NULL,
  `demande_document_id` int(10) unsigned DEFAULT NULL,
  `details` varchar(500) DEFAULT NULL,
  `created_at` datetime NOT NULL,
  `updated_at` datetime NOT NULL,
  `deleted_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_scol_journal_secretariat_utilisateur` (`utilisateur_id`),
  KEY `fk_scol_journal_secretariat_demande` (`demande_document_id`),
  CONSTRAINT `fk_scol_journal_secretariat_demande` FOREIGN KEY (`demande_document_id`) REFERENCES `scol_demandes_document` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_scol_journal_secretariat_utilisateur` FOREIGN KEY (`utilisateur_id`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `scol_livres`;
CREATE TABLE `scol_livres` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `auteur` varchar(255) NOT NULL DEFAULT 'Inconnu',
  `description` text DEFAULT NULL,
  `fichier` varchar(255) NOT NULL,
  `taille` varchar(255) DEFAULT NULL,
  `consultations` int(10) unsigned DEFAULT 0,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `uploaderId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `uploaderId` (`uploaderId`),
  CONSTRAINT `scol_livres_ibfk_1` FOREIGN KEY (`uploaderId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_progression_pedagogique`;
CREATE TABLE `scol_progression_pedagogique` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `coursId` int(10) unsigned NOT NULL,
  `semaine` int(11) NOT NULL,
  `chapitreId` int(10) unsigned DEFAULT NULL,
  `volumeHoraire` decimal(5,2) NOT NULL,
  `statut` enum('planifie','effectue') NOT NULL DEFAULT 'planifie',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `coursId` (`coursId`),
  KEY `chapitreId` (`chapitreId`),
  CONSTRAINT `scol_progression_pedagogique_ibfk_219` FOREIGN KEY (`coursId`) REFERENCES `ins_cours` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `scol_progression_pedagogique_ibfk_220` FOREIGN KEY (`chapitreId`) REFERENCES `ins_chapitres_cours` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_reclamations`;
CREATE TABLE `scol_reclamations` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `evaluationId` int(10) unsigned DEFAULT NULL,
  `motif` text NOT NULL,
  `statut` enum('ouverte','traitee','fermee') NOT NULL DEFAULT 'ouverte',
  `date` datetime NOT NULL DEFAULT '2026-12-05 07:27:55',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `etudiantId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `etudiantId` (`etudiantId`),
  CONSTRAINT `scol_reclamations_ibfk_1` FOREIGN KEY (`etudiantId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_recus_caisse`;
CREATE TABLE `scol_recus_caisse` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `numero` varchar(40) NOT NULL,
  `demandeDocumentId` int(10) unsigned DEFAULT NULL,
  `etudiantId` int(10) unsigned DEFAULT NULL,
  `typeDocumentId` int(10) unsigned DEFAULT NULL,
  `montant` float NOT NULL DEFAULT 0,
  `modePaiement` enum('especes','mobile_money','autre') NOT NULL DEFAULT 'especes',
  `referencePaiement` varchar(100) DEFAULT NULL,
  `caissierId` int(10) unsigned NOT NULL,
  `datePaiement` datetime NOT NULL,
  `fichierPDF` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `numero` (`numero`),
  KEY `idx_recu_document_student_type` (`etudiantId`,`typeDocumentId`,`demandeDocumentId`),
  KEY `demandeDocumentId` (`demandeDocumentId`),
  KEY `typeDocumentId` (`typeDocumentId`),
  KEY `caissierId` (`caissierId`),
  CONSTRAINT `scol_recus_caisse_ibfk_211` FOREIGN KEY (`demandeDocumentId`) REFERENCES `scol_demandes_document` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `scol_recus_caisse_ibfk_212` FOREIGN KEY (`etudiantId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `scol_recus_caisse_ibfk_213` FOREIGN KEY (`typeDocumentId`) REFERENCES `scol_types_document` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `scol_recus_caisse_ibfk_214` FOREIGN KEY (`caissierId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_recus_caisse_old_v1`;
CREATE TABLE `scol_recus_caisse_old_v1` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `numero` varchar(40) NOT NULL,
  `demandeDocumentId` int(10) unsigned NOT NULL,
  `montant` float NOT NULL DEFAULT 0,
  `modePaiement` enum('especes','mobile_money','autre') NOT NULL DEFAULT 'especes',
  `caissierId` int(10) unsigned NOT NULL,
  `datePaiement` datetime NOT NULL,
  `fichierPDF` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `numero` (`numero`),
  KEY `demandeDocumentId` (`demandeDocumentId`),
  KEY `caissierId` (`caissierId`),
  CONSTRAINT `scol_recus_caisse_old_v1_ibfk_1` FOREIGN KEY (`demandeDocumentId`) REFERENCES `scol_demandes_document` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `scol_recus_caisse_old_v1_ibfk_2` FOREIGN KEY (`caissierId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_registres_academiques`;
CREATE TABLE `scol_registres_academiques` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `etudiant` varchar(255) NOT NULL,
  `matricule` varchar(50) NOT NULL,
  `classe` varchar(50) NOT NULL,
  `filiere` varchar(255) DEFAULT NULL,
  `niveau` varchar(50) DEFAULT NULL,
  `moyenne` float NOT NULL,
  `rang` int(11) NOT NULL,
  `decision` varchar(50) NOT NULL,
  `anneeScolaire` varchar(20) NOT NULL,
  `cursusApprenantId` int(10) unsigned DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `cursusApprenantId` (`cursusApprenantId`),
  CONSTRAINT `scol_registres_academiques_ibfk_1` FOREIGN KEY (`cursusApprenantId`) REFERENCES `ins_cursus_apprenants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_reponses_reclamation`;
CREATE TABLE `scol_reponses_reclamation` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `reponse` text NOT NULL,
  `date` datetime NOT NULL DEFAULT '2026-12-05 07:27:55',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `reclamationId` int(10) unsigned DEFAULT NULL,
  `repondeurId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `reclamationId` (`reclamationId`),
  KEY `repondeurId` (`repondeurId`),
  CONSTRAINT `scol_reponses_reclamation_ibfk_219` FOREIGN KEY (`reclamationId`) REFERENCES `scol_reclamations` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `scol_reponses_reclamation_ibfk_220` FOREIGN KEY (`repondeurId`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_sanctions_academiques`;
CREATE TABLE `scol_sanctions_academiques` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `type` enum('avertissement','suspension','exclusion') NOT NULL,
  `dateDebut` datetime NOT NULL,
  `dateFin` datetime DEFAULT NULL,
  `motif` text NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `cursusApprenantId` int(10) unsigned DEFAULT NULL,
  `decidePar` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `cursusApprenantId` (`cursusApprenantId`),
  KEY `decidePar` (`decidePar`),
  CONSTRAINT `scol_sanctions_academiques_ibfk_219` FOREIGN KEY (`cursusApprenantId`) REFERENCES `ins_cursus_apprenants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `scol_sanctions_academiques_ibfk_220` FOREIGN KEY (`decidePar`) REFERENCES `aut_utilisateurs` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_sanctions_discipline`;
CREATE TABLE `scol_sanctions_discipline` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `etudiant` varchar(255) NOT NULL,
  `matricule` varchar(50) NOT NULL,
  `classe` varchar(50) NOT NULL,
  `date` datetime NOT NULL,
  `motif` text NOT NULL,
  `sanction` varchar(255) NOT NULL,
  `statut` varchar(50) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `scol_types_document`;
CREATE TABLE `scol_types_document` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `libelle` varchar(255) NOT NULL,
  `docGenTypeCode` varchar(20) DEFAULT NULL,
  `frais` float unsigned NOT NULL DEFAULT 0,
  `format` varchar(255) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `categorie` varchar(80) DEFAULT NULL,
  `delaiTraitement` int(11) DEFAULT NULL,
  `paiementObligatoire` tinyint(1) NOT NULL DEFAULT 1,
  `generationAuto` tinyint(1) NOT NULL DEFAULT 1,
  `actif` tinyint(1) NOT NULL DEFAULT 1,
  `piecesRequises` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`piecesRequises`)),
  PRIMARY KEY (`id`),
  UNIQUE KEY `libelle` (`libelle`),
  UNIQUE KEY `uk_scol_types_document_docgen_code` (`docGenTypeCode`)
) ENGINE=InnoDB AUTO_INCREMENT=21 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stg_attestations_stage`;
CREATE TABLE `stg_attestations_stage` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `fichier` varchar(255) NOT NULL,
  `dateEmission` datetime NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `demandeStageId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `demandeStageId` (`demandeStageId`),
  CONSTRAINT `stg_attestations_stage_ibfk_1` FOREIGN KEY (`demandeStageId`) REFERENCES `stg_demandes_stage` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stg_conventions_stage`;
CREATE TABLE `stg_conventions_stage` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `fichier` varchar(255) NOT NULL,
  `dateSignature` date DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `demandeStageId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `demandeStageId` (`demandeStageId`),
  CONSTRAINT `stg_conventions_stage_ibfk_1` FOREIGN KEY (`demandeStageId`) REFERENCES `stg_demandes_stage` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stg_demandes_stage`;
CREATE TABLE `stg_demandes_stage` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nouvelleEntreprise` text DEFAULT NULL,
  `dateDebut` date NOT NULL,
  `dateFin` date NOT NULL,
  `statut` enum('en_attente','valide','rejete') DEFAULT 'en_attente',
  `motifRejet` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `offreStageId` int(10) unsigned DEFAULT NULL,
  `entrepriseId` int(10) unsigned DEFAULT NULL,
  `apprenantId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `offreStageId` (`offreStageId`),
  KEY `entrepriseId` (`entrepriseId`),
  KEY `apprenantId` (`apprenantId`),
  CONSTRAINT `stg_demandes_stage_ibfk_784` FOREIGN KEY (`offreStageId`) REFERENCES `stg_offres_stage` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `stg_demandes_stage_ibfk_785` FOREIGN KEY (`entrepriseId`) REFERENCES `stg_entreprises` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `stg_demandes_stage_ibfk_786` FOREIGN KEY (`apprenantId`) REFERENCES `aut_apprenants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stg_entreprises`;
CREATE TABLE `stg_entreprises` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `adresse` text DEFAULT NULL,
  `telephone` varchar(255) NOT NULL,
  `email` varchar(255) NOT NULL,
  `siteWeb` varchar(255) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stg_notes_stage`;
CREATE TABLE `stg_notes_stage` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `note` decimal(5,2) NOT NULL,
  `appreciation` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `demandeStageId` int(10) unsigned DEFAULT NULL,
  `enseignantId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `demandeStageId` (`demandeStageId`),
  KEY `enseignantId` (`enseignantId`),
  CONSTRAINT `stg_notes_stage_ibfk_523` FOREIGN KEY (`demandeStageId`) REFERENCES `stg_demandes_stage` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `stg_notes_stage_ibfk_524` FOREIGN KEY (`enseignantId`) REFERENCES `aut_enseignants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stg_offres_stage`;
CREATE TABLE `stg_offres_stage` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `description` text NOT NULL,
  `dateDebut` date NOT NULL,
  `dateFin` date NOT NULL,
  `lieu` varchar(255) NOT NULL,
  `nombrePlaces` int(11) DEFAULT 1,
  `statut` enum('ouvert','ferme') DEFAULT 'ouvert',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `institutionId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `institutionId` (`institutionId`),
  CONSTRAINT `stg_offres_stage_ibfk_1` FOREIGN KEY (`institutionId`) REFERENCES `aut_institutions` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stg_rapports_stage`;
CREATE TABLE `stg_rapports_stage` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `fichier` varchar(255) NOT NULL,
  `dateSoumission` datetime NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `demandeStageId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `demandeStageId` (`demandeStageId`),
  CONSTRAINT `stg_rapports_stage_ibfk_1` FOREIGN KEY (`demandeStageId`) REFERENCES `stg_demandes_stage` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stg_tuteurs`;
CREATE TABLE `stg_tuteurs` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `fonction` varchar(255) DEFAULT NULL,
  `email` varchar(255) NOT NULL,
  `telephone` varchar(255) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `entrepriseId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `entrepriseId` (`entrepriseId`),
  CONSTRAINT `stg_tuteurs_ibfk_1` FOREIGN KEY (`entrepriseId`) REFERENCES `stg_entreprises` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stk_article`;
CREATE TABLE `stk_article` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `reference` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `categorieId` int(10) unsigned DEFAULT NULL,
  `siteId` int(10) unsigned DEFAULT NULL,
  `salleDeClasseId` int(10) unsigned DEFAULT NULL,
  `stockActuel` int(11) DEFAULT 0,
  `stockMinimum` int(11) DEFAULT 5,
  `prixUnitaire` decimal(10,2) DEFAULT NULL,
  `statut` enum('actif','obsolete','reforme','en_rupture') DEFAULT 'actif',
  `dateMiseEnService` datetime DEFAULT NULL,
  `dureeVieEstimee` int(11) DEFAULT NULL,
  `dateFinVie` datetime DEFAULT NULL,
  `motifFinVie` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `reference` (`reference`),
  KEY `categorieId` (`categorieId`),
  KEY `siteId` (`siteId`),
  CONSTRAINT `stk_article_ibfk_523` FOREIGN KEY (`categorieId`) REFERENCES `stk_categorie_article` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `stk_article_ibfk_524` FOREIGN KEY (`siteId`) REFERENCES `imm_site` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stk_besoin`;
CREATE TABLE `stk_besoin` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `articleId` int(10) unsigned NOT NULL,
  `quantiteRequise` int(11) NOT NULL,
  `quantiteApprouvee` int(11) DEFAULT NULL,
  `urgence` enum('basse','moyenne','haute','critique') DEFAULT 'moyenne',
  `motif` text DEFAULT NULL,
  `statut` enum('soumis','approuve','refuse') DEFAULT 'soumis',
  `dateBesoin` date NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `articleId` (`articleId`),
  CONSTRAINT `stk_besoin_ibfk_1` FOREIGN KEY (`articleId`) REFERENCES `stk_article` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stk_bon_commande`;
CREATE TABLE `stk_bon_commande` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `siteId` int(10) unsigned DEFAULT NULL,
  `dateCommande` datetime NOT NULL DEFAULT '2026-12-05 07:27:50',
  `dateLivraisonPrevue` date DEFAULT NULL,
  `statut` enum('en_attente','livree','annulee') DEFAULT 'en_attente',
  `montantTotal` decimal(10,2) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `fournisseurId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `siteId` (`siteId`),
  KEY `fournisseurId` (`fournisseurId`),
  CONSTRAINT `stk_bon_commande_ibfk_521` FOREIGN KEY (`siteId`) REFERENCES `imm_site` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `stk_bon_commande_ibfk_522` FOREIGN KEY (`fournisseurId`) REFERENCES `stk_fournisseur` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stk_categorie_article`;
CREATE TABLE `stk_categorie_article` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `nom` (`nom`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stk_correction_stock`;
CREATE TABLE `stk_correction_stock` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `articleId` int(10) unsigned NOT NULL,
  `quantiteAvant` int(11) NOT NULL,
  `quantiteApres` int(11) NOT NULL,
  `motif` text NOT NULL,
  `dateCorrection` date NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `articleId` (`articleId`),
  CONSTRAINT `stk_correction_stock_ibfk_1` FOREIGN KEY (`articleId`) REFERENCES `stk_article` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stk_demande_prix`;
CREATE TABLE `stk_demande_prix` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `articleId` int(10) unsigned NOT NULL,
  `fournisseurId` int(10) unsigned NOT NULL,
  `prixPropose` decimal(10,2) NOT NULL,
  `quantite` int(11) NOT NULL,
  `delaiLivraison` int(11) DEFAULT NULL,
  `dateValidite` date DEFAULT NULL,
  `statut` enum('en_attente','retenu','refuse') DEFAULT 'en_attente',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `articleId` (`articleId`),
  KEY `fournisseurId` (`fournisseurId`),
  CONSTRAINT `stk_demande_prix_ibfk_341` FOREIGN KEY (`articleId`) REFERENCES `stk_article` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `stk_demande_prix_ibfk_342` FOREIGN KEY (`fournisseurId`) REFERENCES `stk_fournisseur` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stk_fournisseur`;
CREATE TABLE `stk_fournisseur` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `contact` varchar(255) DEFAULT NULL,
  `email` varchar(255) DEFAULT NULL,
  `telephone` varchar(255) DEFAULT NULL,
  `adresse` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stk_inventaire_stock`;
CREATE TABLE `stk_inventaire_stock` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `reference` varchar(255) NOT NULL,
  `dateDebut` date NOT NULL,
  `dateFin` date DEFAULT NULL,
  `statut` enum('en_cours','cloture') DEFAULT 'en_cours',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `reference` (`reference`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stk_ligne_bon_commande`;
CREATE TABLE `stk_ligne_bon_commande` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `quantite` int(11) NOT NULL,
  `prixUnitaire` decimal(10,2) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  `bonCommandeId` int(10) unsigned DEFAULT NULL,
  `articleId` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `bonCommandeId` (`bonCommandeId`),
  KEY `articleId` (`articleId`),
  CONSTRAINT `stk_ligne_bon_commande_ibfk_521` FOREIGN KEY (`bonCommandeId`) REFERENCES `stk_bon_commande` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `stk_ligne_bon_commande_ibfk_522` FOREIGN KEY (`articleId`) REFERENCES `stk_article` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stk_ligne_inventaire_stock`;
CREATE TABLE `stk_ligne_inventaire_stock` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `inventaireId` int(10) unsigned NOT NULL,
  `articleId` int(10) unsigned NOT NULL,
  `quantiteTheorique` int(11) NOT NULL,
  `quantiteReelle` int(11) NOT NULL,
  `ecart` int(11) NOT NULL,
  `commentaire` text DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `inventaireId` (`inventaireId`),
  KEY `articleId` (`articleId`),
  CONSTRAINT `stk_ligne_inventaire_stock_ibfk_517` FOREIGN KEY (`inventaireId`) REFERENCES `stk_inventaire_stock` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `stk_ligne_inventaire_stock_ibfk_518` FOREIGN KEY (`articleId`) REFERENCES `stk_article` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stk_mouvement_stock`;
CREATE TABLE `stk_mouvement_stock` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `articleId` int(10) unsigned NOT NULL,
  `type` enum('entree','sortie') NOT NULL,
  `quantite` int(11) NOT NULL,
  `motif` varchar(255) DEFAULT NULL,
  `fournisseurId` int(10) unsigned DEFAULT NULL,
  `siteId` int(10) unsigned DEFAULT NULL,
  `prixUnitaire` decimal(10,2) DEFAULT NULL,
  `dateMouvement` datetime NOT NULL DEFAULT '2026-12-05 07:27:50',
  `utilisateurId` int(11) NOT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `articleId` (`articleId`),
  KEY `fournisseurId` (`fournisseurId`),
  KEY `siteId` (`siteId`),
  CONSTRAINT `stk_mouvement_stock_ibfk_781` FOREIGN KEY (`articleId`) REFERENCES `stk_article` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE,
  CONSTRAINT `stk_mouvement_stock_ibfk_782` FOREIGN KEY (`fournisseurId`) REFERENCES `stk_fournisseur` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `stk_mouvement_stock_ibfk_783` FOREIGN KEY (`siteId`) REFERENCES `imm_site` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stk_rebut`;
CREATE TABLE `stk_rebut` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `articleId` int(10) unsigned NOT NULL,
  `quantite` int(11) NOT NULL,
  `motif` text NOT NULL,
  `dateRebut` date NOT NULL,
  `coutEstime` decimal(10,2) DEFAULT NULL,
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `articleId` (`articleId`),
  CONSTRAINT `stk_rebut_ibfk_1` FOREIGN KEY (`articleId`) REFERENCES `stk_article` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

DROP TABLE IF EXISTS `stk_transferts`;
CREATE TABLE `stk_transferts` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `articleId` int(10) unsigned NOT NULL,
  `quantite` decimal(10,2) NOT NULL,
  `sourceStockId` varchar(255) DEFAULT NULL,
  `destinationStockId` varchar(255) DEFAULT NULL,
  `motif` text DEFAULT NULL,
  `statut` enum('valide','annule') DEFAULT 'valide',
  `createdAt` datetime DEFAULT NULL,
  `updatedAt` datetime DEFAULT NULL,
  `deletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

SET FOREIGN_KEY_CHECKS=1;