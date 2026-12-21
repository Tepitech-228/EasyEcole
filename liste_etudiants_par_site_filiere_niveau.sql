-- Liste tous les comptes apprenants, y compris sans dossier ni cursus.
-- Requiert MySQL 8+.
WITH cursus_recents AS (
    SELECT c.*,
           ROW_NUMBER() OVER (
               PARTITION BY c.utilisateurId
               ORDER BY c.updatedAt DESC, c.id DESC
           ) AS rang
    FROM ins_cursus_apprenants c
    WHERE c.deletedAt IS NULL
),
dossiers_recents AS (
    SELECT d.*,
           ROW_NUMBER() OVER (
               PARTITION BY d.utilisateurId
               ORDER BY d.updatedAt DESC, d.id DESC
           ) AS rang
    FROM ins_dossiers_etudiants d
    WHERE d.deletedAt IS NULL
)
SELECT
    COALESCE(NULLIF(e.site, ''), NULLIF(e.nom, ''), 'Site non renseigne') AS site,
    COALESCE(NULLIF(c.intituleParcours, ''), p.titre, 'Filiere non renseignee') AS filiere,
    COALESCE(n.libelle, 'Niveau non renseigne') AS niveau,
    d.matricule,
    UPPER(u.nom) AS nom,
    u.prenoms,
    d.statut AS statut_dossier
FROM aut_utilisateurs u
LEFT JOIN dossiers_recents d
    ON d.utilisateurId = u.id AND d.rang = 1
LEFT JOIN cursus_recents c
    ON c.utilisateurId = u.id AND c.rang = 1
LEFT JOIN ins_parcours p
    ON p.id = c.parcoursId AND p.deletedAt IS NULL
LEFT JOIN ins_niveaux_etudes n
    ON n.id = c.niveauEtudeId AND n.deletedAt IS NULL
LEFT JOIN eta_etablissements e
    ON e.id = COALESCE(c.etablissementId, d.etablissementId, u.etablissementId)
   AND e.deletedAt IS NULL
WHERE u.role = 'apprenant'
  AND u.deletedAt IS NULL
ORDER BY site, filiere, niveau, nom, u.prenoms;
