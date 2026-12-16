# Documentation EasyEcole

## Vue d'ensemble du produit

> **[DOCUMENTATION-PRODUIT.md](DOCUMENTATION-PRODUIT.md)** — Documentation complète du produit : présentation, architecture technique, démarrage rapide, scripts, rôles/permissions, un chapitre par module (fonctionnalités, tables, API, pages frontend), parcours métier de bout en bout.
>
> **[LOGIQUE-METIER-POLES.md](LOGIQUE-METIER-POLES.md)** — Logique métier détaillée par pôle (processus, règles de gestion, cycles de vie, statuts, calculs) et relations entre les pôles (flux, données échangées, impacts).
>
> **[PROCESSUS-APPLICATION.md](PROCESSUS-APPLICATION.md)** — Guide opérationnel transversal des processus : acteurs, étapes, contrôles, résultats et limites connues.
>
> **[LOGIQUE-SAISIE-NOTES-UE-ECUE.md](LOGIQUE-SAISIE-NOTES-UE-ECUE.md)** — Fonctionnement détaillé des UE, ECUE, affectations enseignants, devoirs, saisie des notes, publication et calcul des bulletins.
>
> **[LIAISONS-TABLES-BDD.md](LIAISONS-TABLES-BDD.md)** — Inventaire des tables Sequelize du backend et des relations entre elles.
>
> **[COMMUNICATION-API-EXTERNE.md](COMMUNICATION-API-EXTERNE.md)** — Procédure complète pour intégrer une application externe : OAuth/API, scopes, webhooks, idempotence, sécurité, tests et déploiement.
>
> **[GUIDE-DEPLOIEMENT.md](GUIDE-DEPLOIEMENT.md)** — Guide complet pour préparer l'infrastructure et déployer EasyEcole sur Dokploy : MySQL externe, stockage persistant, variables, domaine, HTTPS, mises à jour, sauvegardes et dépannage.

## Structure par Pôles

| Pôle | Doc | Pages | Processus clés |
|------|-----|-------|----------------|
| **Processus transverses** | [PROCESSUS-APPLICATION.md](PROCESSUS-APPLICATION.md) | - | Parcours de bout en bout, contrôles et dépendances |
| **Pédagogique** | [01-PEDAGOGIQUE.md](01-PEDAGOGIQUE.md) | 48 | Inscription, Cours, Bulletins, Stages, Scolarité |
| **Financier** | [02-FINANCIER.md](02-FINANCIER.md) | 29 | Comptabilité, Achats, Stocks, Immobilisations |
| **Ressources Humaines** | [03-RH.md](03-RH.md) | 25 | Employés, Paie, Contrats, Formations |
| **Communication** | [04-COMMUNICATION.md](04-COMMUNICATION.md) | 8 | Messagerie, Annonces, Suggestions |
| **Archivages Numériques (GED)** | [05-GED.md](05-GED.md) | 11 | Archivage, Courrier, Conservation |
| **E-Learning** | [06-ELEARNING.md](06-ELEARNING.md) | 15 | Cours en ligne, Quiz, Certificats |
| **Espace Parents** | [07-PARENTS.md](07-PARENTS.md) | 6 | Suivi notes, absences, paiements |
| **Administration & Système** | [08-ADMIN.md](08-ADMIN.md) | 7 | Utilisateurs, Rôles, Config, QR codes |
| **Gestion documentaire** | [09-DOCGEN.md](09-DOCGEN.md) | 9 | Génération documents, signatures, workflows |
| **Plan de fusion des pages** | [10-FUSION.md](10-FUSION.md) | - | Pages redondantes à fusionner |
| **Gaps Process & ISO 21001** | [11-GAPS-ISO.md](11-GAPS-ISO.md) | - | Ce qui manque et conformité ISO |
| **Carte Étudiant** | [12-CARTE-ETUDIANT.md](12-CARTE-ETUDIANT.md) | - | Génération automatique avec QR code |
