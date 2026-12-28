USE `easy-db`;

-- Cree les classes JOUR et SOIR pour ESA-AGOE et SUPER TACO.
-- Les classes sont inserees directement dans ins_classes; aucune table
-- temporaire ni aucune salle n'est creee.

-- La colonne option est ajoutee seulement si la migration 010 ne l'a pas
-- encore creee sur la base cible.
SET @option_col_exists := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'ins_classes'
    AND COLUMN_NAME = 'option'
);
SET @sql := IF(
  @option_col_exists = 0,
  'ALTER TABLE `ins_classes` ADD COLUMN `option` ENUM(''JOUR'',''SOIR'',''EN_LIGNE'') NULL COMMENT ''Option de la classe : cours du jour, du soir ou en ligne'' AFTER `description`',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @option_index_exists := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'ins_classes'
    AND INDEX_NAME = 'idx_classe_option'
);
SET @sql := IF(
  @option_index_exists = 0,
  'ALTER TABLE `ins_classes` ADD INDEX `idx_classe_option` (`option`)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Recherche des deux etablissements par leurs noms/codes, sans utiliser leurs IDs.
SET @sites_valides := (
  SELECT COUNT(*)
  FROM (
    SELECT sites.code
    FROM (
      SELECT 'ESA-AGOE' AS code, 'ESAAGOE' AS cle
      UNION ALL SELECT 'SUPER TACO', 'SUPERTACO'
    ) AS sites
    LEFT JOIN eta_etablissements AS e
      ON e.deletedAt IS NULL
     AND (
       REPLACE(REPLACE(REPLACE(UPPER(COALESCE(e.nom, '')), '-', ''), ' ', ''), '_', '') LIKE CONCAT('%', sites.cle, '%')
       OR REPLACE(REPLACE(REPLACE(UPPER(COALESCE(e.site, '')), '-', ''), ' ', ''), '_', '') LIKE CONCAT('%', sites.cle, '%')
       OR REPLACE(REPLACE(REPLACE(UPPER(COALESCE(e.code, '')), '-', ''), ' ', ''), '_', '') LIKE CONCAT('%', sites.cle, '%')
     )
    GROUP BY sites.code
    HAVING COUNT(DISTINCT e.id) = 1
  ) AS sites_uniques
);

-- Controle que les sept niveaux necessaires existent.
-- Les doublons historiques sont acceptes ici pour permettre la creation initiale.
-- Pour les nouvelles classes, MIN(n.id) est utilise comme identifiant canonique
-- provisoire; aucune ligne historique n'est supprimee ni modifiee.
SET @niveaux_valides := (
  SELECT COUNT(*)
  FROM (
    SELECT niveaux.code
    FROM (
      SELECT 'L1' AS code
      UNION ALL SELECT 'L2'
      UNION ALL SELECT 'L3'
      UNION ALL SELECT 'M1'
      UNION ALL SELECT 'M2'
      UNION ALL SELECT 'MBA1'
      UNION ALL SELECT 'MBA2'
    ) AS niveaux
    LEFT JOIN ins_niveaux_etudes AS n
      ON n.deletedAt IS NULL
     AND (
       (niveaux.code = 'L1' AND REPLACE(REPLACE(REPLACE(UPPER(COALESCE(n.libelle, '')), ' ', ''), '-', ''), '_', '') IN ('L1', 'LICENCE1'))
       OR (niveaux.code = 'L2' AND REPLACE(REPLACE(REPLACE(UPPER(COALESCE(n.libelle, '')), ' ', ''), '-', ''), '_', '') IN ('L2', 'LICENCE2'))
       OR (niveaux.code = 'L3' AND REPLACE(REPLACE(REPLACE(UPPER(COALESCE(n.libelle, '')), ' ', ''), '-', ''), '_', '') IN ('L3', 'LICENCE3'))
       OR (niveaux.code = 'M1' AND REPLACE(REPLACE(REPLACE(UPPER(COALESCE(n.libelle, '')), ' ', ''), '-', ''), '_', '') IN ('M1', 'MASTER1'))
       OR (niveaux.code = 'M2' AND REPLACE(REPLACE(REPLACE(UPPER(COALESCE(n.libelle, '')), ' ', ''), '-', ''), '_', '') IN ('M2', 'MASTER2'))
       OR (niveaux.code = 'MBA1' AND REPLACE(REPLACE(REPLACE(UPPER(COALESCE(n.libelle, '')), ' ', ''), '-', ''), '_', '') = 'MBA1')
       OR (niveaux.code = 'MBA2' AND REPLACE(REPLACE(REPLACE(UPPER(COALESCE(n.libelle, '')), ' ', ''), '-', ''), '_', '') = 'MBA2')
     )
    GROUP BY niveaux.code
    HAVING COUNT(DISTINCT n.id) >= 1
  ) AS niveaux_uniques
);

SET @validation_ok := (@sites_valides = 2 AND @niveaux_valides = 7);

SELECT
  @sites_valides AS sites_valides_sur_2,
  @niveaux_valides AS niveaux_valides_sur_7,
  @validation_ok AS validation_ok;

START TRANSACTION;

INSERT INTO ins_classes
  (libelle, description, `option`, capaciteMax, niveauEtudeId, parcoursId,
   etablissementId, createdAt, updatedAt)
SELECT
  CONCAT(sites.site_code, ' - ', codes.classe_code, ' - ', opt.code),
  CONCAT('Classe ', codes.classe_code, ' - cours ', LOWER(opt.code), ' - ', sites.site_code),
  opt.code,
  NULL,
  niveaux.niveau_id,
  (
    SELECT CASE
      WHEN COUNT(DISTINCT autre.id) = 1 THEN MIN(autre.parcoursId)
      ELSE NULL
    END
    FROM ins_classes AS autre
    WHERE autre.etablissementId = sites.etablissement_id
      AND autre.niveauEtudeId = niveaux.niveau_id
      AND autre.deletedAt IS NULL
      AND (
        autre.libelle = codes.classe_code
        OR autre.libelle LIKE CONCAT(codes.classe_code, ' - %')
        OR autre.libelle LIKE CONCAT(sites.site_code, ' - ', codes.classe_code, ' - %')
      )
      AND (
        autre.`option` = IF(opt.code = 'JOUR', 'SOIR', 'JOUR')
        OR (
          autre.`option` IS NULL
          AND UPPER(autre.libelle) LIKE CONCAT('% - ', IF(opt.code = 'JOUR', 'SOIR', 'JOUR'))
        )
      )
  ),
  sites.etablissement_id,
  NOW(),
  NOW()
FROM (
  SELECT
    CONCAT(niveaux.code, '-', filieres.code) AS classe_code,
    niveaux.code AS niveau_code
  FROM (
    SELECT 'L1' AS code
    UNION ALL SELECT 'L2'
    UNION ALL SELECT 'L3'
    UNION ALL SELECT 'M1'
    UNION ALL SELECT 'M2'
  ) AS niveaux
  CROSS JOIN (
    SELECT 'AG' AS code
    UNION ALL SELECT 'ACT'
    UNION ALL SELECT 'ACL'
    UNION ALL SELECT 'MDEB'
    UNION ALL SELECT 'PRP'
    UNION ALL SELECT 'GCOM'
    UNION ALL SELECT 'GRH'
    UNION ALL SELECT 'STCF'
    UNION ALL SELECT 'ACG'
    UNION ALL SELECT 'CI'
    UNION ALL SELECT 'TL'
    UNION ALL SELECT 'MCOM'
    UNION ALL SELECT 'GPPM'
    UNION ALL SELECT 'RT'
    UNION ALL SELECT 'GL'
    UNION ALL SELECT 'GC'
    UNION ALL SELECT 'EREE'
    UNION ALL SELECT 'SICC'
    UNION ALL SELECT 'MKT'
    UNION ALL SELECT 'GE'
    UNION ALL SELECT 'AGA'
    UNION ALL SELECT 'GFE'
    UNION ALL SELECT 'ETDS'
    UNION ALL SELECT 'MTH'
    UNION ALL SELECT 'MGOS'
    UNION ALL SELECT 'JOU'
    UNION ALL SELECT 'BF'
    UNION ALL SELECT 'MF'
    UNION ALL SELECT 'BA'
    UNION ALL SELECT 'TAB'
    UNION ALL SELECT 'AQUA'
    UNION ALL SELECT 'II'
    UNION ALL SELECT 'GM'
    UNION ALL SELECT 'GI'
    UNION ALL SELECT 'AB'
    UNION ALL SELECT 'MEAD'
    UNION ALL SELECT 'DPRP'
    UNION ALL SELECT 'CGE'
    UNION ALL SELECT 'CE'
    UNION ALL SELECT 'AGPP'
    UNION ALL SELECT 'SD'
    UNION ALL SELECT 'ACFV'
    UNION ALL SELECT 'GCL'
    UNION ALL SELECT 'IGDA'
    UNION ALL SELECT 'IGAR'
    UNION ALL SELECT 'TEL'
    UNION ALL SELECT 'MIR'
    UNION ALL SELECT 'GT'
    UNION ALL SELECT 'ASS'
    UNION ALL SELECT 'FB'
    UNION ALL SELECT 'REST'
    UNION ALL SELECT 'HOT'
    UNION ALL SELECT 'GTH'
    UNION ALL SELECT 'EMEC'
    UNION ALL SELECT 'ELN'
    UNION ALL SELECT 'ELT'
    UNION ALL SELECT 'TOUR'
    UNION ALL SELECT 'TLT'
  ) AS filieres

  UNION ALL SELECT 'MBA1-GDE', 'MBA1'
  UNION ALL SELECT 'MBA1-LGPE', 'MBA1'
  UNION ALL SELECT 'MBA2-GDE', 'MBA2'
  UNION ALL SELECT 'MBA2-LGPE', 'MBA2'
) AS codes
CROSS JOIN (
  SELECT 'JOUR' AS code
  UNION ALL SELECT 'SOIR'
) AS opt
JOIN (
  SELECT sites.code AS site_code, MIN(e.id) AS etablissement_id
  FROM (
    SELECT 'ESA-AGOE' AS code, 'ESAAGOE' AS cle
    UNION ALL SELECT 'SUPER TACO', 'SUPERTACO'
  ) AS sites
  JOIN eta_etablissements AS e
    ON e.deletedAt IS NULL
   AND (
     REPLACE(REPLACE(REPLACE(UPPER(COALESCE(e.nom, '')), '-', ''), ' ', ''), '_', '') LIKE CONCAT('%', sites.cle, '%')
     OR REPLACE(REPLACE(REPLACE(UPPER(COALESCE(e.site, '')), '-', ''), ' ', ''), '_', '') LIKE CONCAT('%', sites.cle, '%')
     OR REPLACE(REPLACE(REPLACE(UPPER(COALESCE(e.code, '')), '-', ''), ' ', ''), '_', '') LIKE CONCAT('%', sites.cle, '%')
   )
  GROUP BY sites.code
  HAVING COUNT(DISTINCT e.id) = 1
) AS sites
  ON 1 = 1
JOIN (
  SELECT niveaux.code AS niveau_code, MIN(n.id) AS niveau_id
  FROM (
    SELECT 'L1' AS code
    UNION ALL SELECT 'L2'
    UNION ALL SELECT 'L3'
    UNION ALL SELECT 'M1'
    UNION ALL SELECT 'M2'
    UNION ALL SELECT 'MBA1'
    UNION ALL SELECT 'MBA2'
  ) AS niveaux
  JOIN ins_niveaux_etudes AS n
    ON n.deletedAt IS NULL
   AND (
     (niveaux.code = 'L1' AND REPLACE(REPLACE(REPLACE(UPPER(COALESCE(n.libelle, '')), ' ', ''), '-', ''), '_', '') IN ('L1', 'LICENCE1'))
     OR (niveaux.code = 'L2' AND REPLACE(REPLACE(REPLACE(UPPER(COALESCE(n.libelle, '')), ' ', ''), '-', ''), '_', '') IN ('L2', 'LICENCE2'))
     OR (niveaux.code = 'L3' AND REPLACE(REPLACE(REPLACE(UPPER(COALESCE(n.libelle, '')), ' ', ''), '-', ''), '_', '') IN ('L3', 'LICENCE3'))
     OR (niveaux.code = 'M1' AND REPLACE(REPLACE(REPLACE(UPPER(COALESCE(n.libelle, '')), ' ', ''), '-', ''), '_', '') IN ('M1', 'MASTER1'))
     OR (niveaux.code = 'M2' AND REPLACE(REPLACE(REPLACE(UPPER(COALESCE(n.libelle, '')), ' ', ''), '-', ''), '_', '') IN ('M2', 'MASTER2'))
     OR (niveaux.code = 'MBA1' AND REPLACE(REPLACE(REPLACE(UPPER(COALESCE(n.libelle, '')), ' ', ''), '-', ''), '_', '') = 'MBA1')
     OR (niveaux.code = 'MBA2' AND REPLACE(REPLACE(REPLACE(UPPER(COALESCE(n.libelle, '')), ' ', ''), '-', ''), '_', '') = 'MBA2')
   )
  GROUP BY niveaux.code
  HAVING COUNT(DISTINCT n.id) >= 1
) AS niveaux
  ON niveaux.niveau_code = codes.niveau_code
WHERE @validation_ok = 1
  AND NOT EXISTS (
    SELECT 1
    FROM ins_classes AS existante
    WHERE existante.etablissementId = sites.etablissement_id
      AND existante.niveauEtudeId = niveaux.niveau_id
      AND existante.deletedAt IS NULL
      AND (
        existante.libelle = codes.classe_code
        OR existante.libelle LIKE CONCAT(codes.classe_code, ' - %')
        OR existante.libelle LIKE CONCAT(sites.site_code, ' - ', codes.classe_code, ' - %')
      )
      AND (
        existante.`option` = opt.code
        OR (
          existante.`option` IS NULL
          AND UPPER(existante.libelle) LIKE CONCAT('% - ', opt.code)
        )
      )
  )
  AND NOT EXISTS (
    SELECT 1
    FROM ins_classes AS conflit
    WHERE conflit.libelle = CONCAT(sites.site_code, ' - ', codes.classe_code, ' - ', opt.code)
  );

SET @classes_creees := ROW_COUNT();

COMMIT;

SELECT
  IF(@validation_ok = 1, 'OK - classes ajoutees', 'BLOQUE - verifier les sites et les niveaux') AS resultat,
  @classes_creees AS classes_creees;
