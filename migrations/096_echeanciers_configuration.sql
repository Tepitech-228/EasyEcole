CREATE TABLE ins_echeanciers (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nom VARCHAR(160) NOT NULL,
  anneeAcademiqueId INT UNSIGNED NOT NULL,
  montantInscription DECIMAL(15,0) NOT NULL DEFAULT 0,
  dateDebut DATE NOT NULL,
  seuilTresEnRetardJours INT UNSIGNED NOT NULL DEFAULT 30,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  statut ENUM('actif', 'inactif', 'archive') NOT NULL DEFAULT 'inactif',
  creeParId INT UNSIGNED NULL,
  createdAt DATETIME NOT NULL,
  updatedAt DATETIME NOT NULL,
  PRIMARY KEY (id),
  KEY idx_ins_echeanciers_annee_statut (anneeAcademiqueId, statut),
  CONSTRAINT fk_ins_echeanciers_annee FOREIGN KEY (anneeAcademiqueId)
    REFERENCES ins_annees_academiques (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_echeanciers_createur FOREIGN KEY (creeParId)
    REFERENCES aut_utilisateurs (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

CREATE TABLE ins_echeancier_versions (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  echeancierId INT UNSIGNED NOT NULL,
  version INT UNSIGNED NOT NULL,
  montantInscription DECIMAL(15,0) NOT NULL DEFAULT 0,
  dateDebut DATE NOT NULL,
  seuilTresEnRetardJours INT UNSIGNED NOT NULL DEFAULT 30,
  modifieParId INT UNSIGNED NULL,
  createdAt DATETIME NOT NULL,
  updatedAt DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ins_echeancier_version (echeancierId, version),
  CONSTRAINT fk_ins_echeancier_versions_echeancier FOREIGN KEY (echeancierId)
    REFERENCES ins_echeanciers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_echeancier_versions_acteur FOREIGN KEY (modifieParId)
    REFERENCES aut_utilisateurs (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

CREATE TABLE ins_echeancier_lignes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  echeancierId INT UNSIGNED NOT NULL,
  version INT UNSIGNED NOT NULL,
  niveauEtudeId INT UNSIGNED NOT NULL,
  moisConcerne CHAR(7) NOT NULL,
  montant DECIMAL(15,0) NOT NULL,
  dateLimite DATE NOT NULL,
  dateRecouvrement DATE NULL,
  createdAt DATETIME NOT NULL,
  updatedAt DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ins_echeancier_ligne_version (echeancierId, version, niveauEtudeId, moisConcerne),
  CONSTRAINT fk_ins_echeancier_lignes_echeancier FOREIGN KEY (echeancierId)
    REFERENCES ins_echeanciers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_echeancier_lignes_version FOREIGN KEY (echeancierId, version)
    REFERENCES ins_echeancier_versions (echeancierId, version) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_echeancier_lignes_niveau FOREIGN KEY (niveauEtudeId)
    REFERENCES ins_niveaux_etudes (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

CREATE TABLE ins_echeancier_affectations (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  echeancierId INT UNSIGNED NOT NULL,
  dossierEtudiantId INT UNSIGNED NOT NULL,
  version INT UNSIGNED NOT NULL,
  seuilTresEnRetardJours INT UNSIGNED NOT NULL DEFAULT 30,
  affecteParId INT UNSIGNED NULL,
  createdAt DATETIME NOT NULL,
  updatedAt DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ins_echeancier_affectation_version (echeancierId, dossierEtudiantId, version),
  CONSTRAINT fk_ins_echeancier_affectations_echeancier FOREIGN KEY (echeancierId)
    REFERENCES ins_echeanciers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_echeancier_affectations_dossier FOREIGN KEY (dossierEtudiantId)
    REFERENCES ins_dossiers_etudiants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_echeancier_affectations_acteur FOREIGN KEY (affecteParId)
    REFERENCES aut_utilisateurs (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

ALTER TABLE ins_echeances
  ADD COLUMN echeancierAffectationId INT UNSIGNED NULL,
  ADD COLUMN dateRecouvrement DATE NULL,
  ADD KEY idx_ins_echeances_echeancier_affectation (echeancierAffectationId),
  ADD CONSTRAINT fk_ins_echeances_echeancier_affectation FOREIGN KEY (echeancierAffectationId)
    REFERENCES ins_echeancier_affectations (id) ON DELETE RESTRICT;

CREATE TABLE ins_messages_vocaux (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  categorie ENUM('normal', 'recouvrement') NOT NULL,
  situation VARCHAR(40) NOT NULL,
  niveauEtudeId INT UNSIGNED NULL,
  contenu TEXT NOT NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  actif TINYINT(1) NOT NULL DEFAULT 1,
  modifieParId INT UNSIGNED NULL,
  createdAt DATETIME NOT NULL,
  updatedAt DATETIME NOT NULL,
  PRIMARY KEY (id),
  KEY idx_ins_messages_vocaux_recherche (categorie, situation, niveauEtudeId, actif),
  CONSTRAINT fk_ins_messages_vocaux_niveau FOREIGN KEY (niveauEtudeId)
    REFERENCES ins_niveaux_etudes (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_messages_vocaux_acteur FOREIGN KEY (modifieParId)
    REFERENCES aut_utilisateurs (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

CREATE TABLE ins_message_vocal_versions (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  messageVocalId INT UNSIGNED NOT NULL,
  version INT UNSIGNED NOT NULL,
  categorie ENUM('normal', 'recouvrement') NOT NULL,
  situation VARCHAR(40) NOT NULL,
  niveauEtudeId INT UNSIGNED NULL,
  contenu TEXT NOT NULL,
  actif TINYINT(1) NOT NULL,
  modifieParId INT UNSIGNED NULL,
  createdAt DATETIME NOT NULL,
  updatedAt DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ins_message_vocal_version (messageVocalId, version),
  CONSTRAINT fk_ins_message_vocal_versions_message FOREIGN KEY (messageVocalId)
    REFERENCES ins_messages_vocaux (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_message_vocal_versions_niveau FOREIGN KEY (niveauEtudeId)
    REFERENCES ins_niveaux_etudes (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_message_vocal_versions_acteur FOREIGN KEY (modifieParId)
    REFERENCES aut_utilisateurs (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

CREATE TABLE ins_diffusions_vocales (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  dossierEtudiantId INT UNSIGNED NOT NULL,
  messageVocalId INT UNSIGNED NULL,
  messageVersion INT UNSIGNED NULL,
  source ENUM('qr', 'hikvision') NOT NULL,
  referenceSource VARCHAR(100) NOT NULL,
  categorie ENUM('normal', 'recouvrement') NOT NULL,
  situation VARCHAR(40) NOT NULL,
  contenu TEXT NOT NULL,
  statut ENUM('selectionne', 'diffuse', 'echec') NOT NULL DEFAULT 'selectionne',
  erreur TEXT NULL,
  createdAt DATETIME NOT NULL,
  updatedAt DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ins_diffusion_source (source, referenceSource),
  KEY idx_ins_diffusions_dossier_date (dossierEtudiantId, createdAt),
  CONSTRAINT fk_ins_diffusions_vocales_dossier FOREIGN KEY (dossierEtudiantId)
    REFERENCES ins_dossiers_etudiants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_diffusions_vocales_message FOREIGN KEY (messageVocalId)
    REFERENCES ins_messages_vocaux (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;
