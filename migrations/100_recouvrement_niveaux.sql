CREATE TABLE IF NOT EXISTS ins_recouvrement_campagnes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  dateEffet DATE NOT NULL,
  createdAt DATETIME NOT NULL,
  updatedAt DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ins_recouvrement_campagne_date (dateEffet)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;

CREATE TABLE IF NOT EXISTS ins_recouvrement_niveaux (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  campagneId INT UNSIGNED NOT NULL,
  niveauEtudeId INT UNSIGNED NOT NULL,
  montant DECIMAL(15,0) NOT NULL,
  createdAt DATETIME NOT NULL,
  updatedAt DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ins_recouvrement_campagne_niveau (campagneId, niveauEtudeId),
  CONSTRAINT fk_ins_recouvrement_niveaux_campagne FOREIGN KEY (campagneId)
    REFERENCES ins_recouvrement_campagnes (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ins_recouvrement_niveaux_niveau FOREIGN KEY (niveauEtudeId)
    REFERENCES ins_niveaux_etudes (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci;
