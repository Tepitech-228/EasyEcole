# EasyEcole - Logique metier du Pole Evaluations

## Sommaire

- [1. Vision](#1-vision)
- [2. Acteurs et roles](#2-acteurs-et-roles)
- [3. Modules et fonctionnalites](#3-modules--fonctionnalites)
- [4. Regles metier](#4-regles-metier)
- [5. Flux et processus](#5-flux-et-processus)
- [6. Modele de donnees](#6-modele-de-donnees)
- [7. Ecrans et parcours utilisateur](#7-ecrans-et-parcours-utilisateur)
- [8. Notifications et evenements](#8-notifications-et-evenements)
- [9. Calculs, formules, exports](#9-calculs-formules-exports)
- [10. Cas limites et erreurs](#10-cas-limites-et-erreurs)
- [11. Securite et audit](#11-securite-et-audit)
- [12. Exigences non fonctionnelles](#12-exigences-non-fonctionnelles)
- [13. Points ouverts](#13-points-ouverts)
- [14. Checklist de validation](#14-checklist-de-validation)

## 1. Vision

EasyEcole centralise les inscriptions, les cours, les notes, les bulletins et les documents academiques. Le Pôle Évaluations est l'espace du Service Évaluations pour centraliser les PV par classe, suivre leur validation, conserver les notes des étudiants et générer les relevés.

### Objectif

- Centraliser les PV de Devoir et d'Examen par matière, classe, semestre et année académique.
- Conserver la saisie, les versions, les validations, les historiques et les archives.
- Permettre une génération provisoire à tout moment.
- Générer un relevé officiel uniquement lorsque toutes les matières sont complètes et validées.
- Permettre une correction tracée sans écrasement direct du relevé valide.

### Périmètre MVP

- Tableau de bord Pôle Évaluations.
- Liste des PV par classe.
- Saisie et export des notes.
- Cycle Devoir/Examen.
- Validation et retour des PV.
- Relevé provisoire.
- Relevé officiel.
- Demande de correction et nouvelle version.
- Historique, audit et archivage.

### Hors périmètre proposé

- Édition graphique directe des anciennes versions PDF.
- Suppression physique des données académiques.
- Signature électronique externe.
- Intégration ministérielle, tant qu'un protocole officiel n'est pas fourni.

## 2. Acteurs et rôles

| Acteur | Voir | Créer | Modifier | Supprimer | Valider |
|---|---|---|---|---|---|
| Professeur | Ses matières, ses PV, ses notes | Un PV pour une matière affectée | Le PV uniquement en BROUILLON ou RETOURNÉ | Aucun accès définitif | Non |
| Secrétariat / SG | PV, classes, suivi | Un PV autorisé | Le PV avant envoi | Archivage uniquement | Non |
| Service Évaluations | Tous les PV et relevés du site | PV, relevés, corrections | PV retournés/corrigés selon le workflow | Archivage uniquement | PV et relevés selon les conditions |
| Directeur | Consultation totale | Demande de déblocage | Déblocage en litige | Non | Peut débloquer, pas modifier directement une note |
| Admin | Toutes les données de configuration | Selon les droits techniques | Selon les droits techniques | Aucun delete définitif académique | Exception technique uniquement |
| Apprenant | Ses notes publiées et ses relevés autorisés | Une demande de correction si autorisée | Aucun | Aucun | Non |

## 3. Modules / fonctionnalités

### MVP

1. Tableau de bord Pôle Évaluations.
2. Liste des PV par classe, matière, semestre et statut.
3. Détail PV avec saisie des notes.
4. Envoi du PV par le professeur.
5. Retour motivé et validation du PV.
6. Génération de relevé provisoire.
7. Génération de relevé officiel complète.
8. Liste des relevés avec type et version.
9. Gestion des demandes de correction.
10. Conservation des anciennes versions.

### V2

- Import Excel des PV.
- Comparaison de deux versions.
- Signature numérique.
- Workflow d'approbation SG puis Service Évaluations.
- Tableau statistique de réussite.
- Export de classe en lot.

### Plus tard

- Connexion avec API ministérielle.
- Génération automatique planifiée.
- Archivage GED externe.
- Application mobile.

## 4. Regles metier

1. **RG-01**: SI une matière, une classe, un semestre et une année sont identifiés ALORS exactement deux PV sont autorisés: un Devoir et un Examen.
2. **RG-02**: SI un deuxième Devoir ou deuxième Examen existe pour la même combinaison matière/classe/semestre/année ALORS retourner une erreur 400.
3. **RG-03**: Moyenne matière = Devoir × 0,40 + Examen × 0,60.
4. **RG-04**: Moyenne générale = somme des moyennes matières terminées / nombre de matières terminées.
5. **RG-05**: Une note est valide SI elle est numérique et comprise entre 0 et 20.
6. **RG-06**: Tous les étudiants inscrits dans la classe doivent avoir une note avant l'envoi du PV.
7. **RG-07**: Le professeur ne peut pas modifier un PV après EN ATTENTE.
8. **RG-08**: Seuls les statuts BROUILLON et RETOURNÉ autorisent la saisie directe.
9. **RG-09**: Seul le Service Évaluations peut valider ou retourner un PV.
10. **RG-10**: SI le PV passe à VALIDÉ ALORS toute modification directe est interdite.
11. **RG-11**: Une correction commence obligatoirement par une demande contenant ancienne valeur, nouvelle valeur, motif et justificatif.
12. **RG-12**: SI la correction est validée ALORS le PV est déverrouillé, la note est corrigée, le PV est revalidé et la nouvelle version du relevé est créée.
13. **RG-13**: Un relevé officiel ne peut être généré que si les deux PV de toutes les matières sont VALIDÉS.
14. **RG-14**: SI un relevé officiel est incomplet ALORS retourner 400 avec la liste exacte des PV manquants.
15. **RG-15**: Le relevé provisoire peut être généré à tout moment.
16. **RG-16**: Le relevé provisoire affiche uniquement les matières terminées; les autres affichent « En cours » ou « - ».
17. **RG-17**: La moyenne générale provisoire utilise uniquement les matières terminées.
18. **RG-18**: Tout relevé provisoire porte le filigrane rouge « PROVISOIRE - NON OFFICIEL ».
19. **RG-19**: Le relevé officiel ne porte aucun filigrane.
20. **RG-20**: Une nouvelle correction crée une nouvelle version V2, V3, etc.; l'ancienne version reste archivée.
21. **RG-21**: Toute suppression est un soft delete ou une archive; aucune suppression physique académique n'est autorisée.
22. **RG-22**: Toute validation, retour, correction, génération et archivage crée une entrée d'audit.

## 5. Flux et processus

### Cycle de vie PV

```mermaid
stateDiagram-v2
    [*] --> BROUILLON
    BROUILLON --> EN_ATTENTE: PROF_ENVOIE
    EN_ATTENTE --> RETOURNE: SERVICE_RETOURNE
    RETOURNE --> EN_ATTENTE: PROF_REENVOIE
    EN_ATTENTE --> VALIDE: SERVICE_VALIDE
    VALIDE --> ARCHIVE: ARCHIVAGE_PROGRAMME
    VALIDE --> BROUILLON: DIRECTEUR_DEBLOQUE_APRES_CORRECTION
```

La transition VALIDE vers BROUILLON est exceptionnelle, automatique seulement après demande de correction approuvée, avec audit obligatoire.

### Création et validation

```mermaid
flowchart TD
    A[Professeur ouvre sa matière] --> B[Créer Devoir ou Examen]
    B --> C{Doublon?}
    C -->|Oui| D[Erreur 400]
    C -->|Non| E[BROUILLON]
    E --> F[Saisie des notes]
    F --> G{Toutes les notes presentes?}
    G -->|Non| H[Blocage envoi]
    G -->|Oui| I[EN ATTENTE]
    I --> J{Service Evaluations}
    J -->|Retourner| K[RETOURNE avec motif]
    J -->|Valider| L[VALIDÉ et verrouillé]
```

### Génération de relevé

```mermaid
flowchart TD
    A[Demande génération] --> B{Type}
    B -->|PROVISOIRE| C[Calculer matières terminées]
    C --> D[Afficher autres matières En cours]
    D --> E[Ajouter filigrane rouge]
    E --> F[Conserver comme Vn provisoire]
    B -->|OFFICIEL| G{Deux PV valides partout?}
    G -->|Non| H[Erreur 400 + liste manquante]
    G -->|Oui| I[Calcul complet]
    I --> J[Créer version V1/Vn]
    J --> K[Archiver version précédente si correction]
```

### Correction

```mermaid
flowchart TD
    A[Demande correction] --> B[Ancienne/nouvelle valeur + motif + justificatif]
    B --> C{Service ou Directeur valide?}
    C -->|Refus| D[Demande refusée]
    C -->|Accord| E[Débloquer PV]
    E --> F[Corriger note]
    F --> G[Revalidation PV]
    G --> H[Régénérer relevé nouvelle version]
    H --> I[Archiver ancienne version]
```

## 6. Modele de donnees

### Entités principales

| Entité | Attributs essentiels | Identifiant | Relations |
|---|---|---|---|
| AnneeAcademique | id, libelle, dateDebut, dateFin, actif | id | 1-N avec PV/Relevé |
| Classe | id, libelle, parcoursId, niveauEtudeId | id | 1-N avec PV |
| Matiere | id, code, intitule, semestre, coursId | id | 1-N avec PV |
| PV | id, anneeAcademiqueId, semestre, classeId, coursId, ecueId, type(DEVOIR/EXAMEN), statut, poids, verrouille | id | N-1 Matière/Classe/Semestre |
| NotePV | id, pvId, coursParticipantId, utilisateurId, valeur, verrouillee | id | N-1 PV, N-1 étudiant |
| Releve | id, type, version, classeId, semestre, coursAnneeId, statut, dateGeneration, fileId | id | N-1 classe/année |
| LigneReleve | id, releveId, coursId, moyenneMatiere, statutMatiere, rang | id | N-1 Relevé |
| DemandeCorrection | id, releveId, pvId, noteId, ancienneValeur, nouvelleValeur, motif, justificatifId, statut, demandeurId | id | N-1 PV/Relevé |
| AuditLog | id, acteurId, entité, entitéId, action, ancienneValeur, nouvelleValeur, motif, date | id | N-1 acteur |

### Contraintes

- Unicité: (année, semestre, classe, matière, typePV).
- Une seule note par étudiant dans un PV.
- NotePV valeur entre 0 et 20.
- PV validé: NotePV et PV non modifiables directement.
- Relevé: anciennce version conservée, aucune mise à jour directe.

### HYPOTHÈSE

Les anciennes relations Classe/Parcours/Cursus existantes dans le projet seront réutilisées plutôt que recréées. Les nomenclatures exactes doivent être alignées lors de l'implémentation.

## 7. Ecrans et parcours utilisateur

### Tableau de bord

- 4 cartes: PV en attente, PV validés, relevés générés, corrections.
- Accès rapides vers les 3 listes.

### Liste des PV

- Filtres classe, matière, semestre, statut.
- Badges: orange En attente, vert Validé, rouge Retourné, bleu Archivé.
- Actions selon le rôle.

### Détail PV

- Informations classe/matière/type.
- Tableau matricule, nom, note.
- Enregistrer brouillon.
- Envoyer.
- Valider ou Retourner avec motif obligatoire.
- Export PDF/Excel.

### Liste des relevés

- Filtres classe, semestre, type.
- Badge PROVISOIRE orange / OFFICIEL vert.
- Version V1/V2/V3.
- PDF, historique, archivage.

### Génération relevé

- Modale deux choix.
- Provisoire disponible.
- Officiel bloqué tant qu'un PV manque.
- Affichage de la liste des PV manquants.

### Corrections

- Demande avec ancienne valeur, nouvelle valeur, motif, justificatif.
- Historique des versions.
- Boutons approuver/refuser pour les rôles autorisés.

### Validations

- Classe obligatoire.
- Motif obligatoire pour retour ou refus.
- Note obligatoire uniquement si l'étudiant est inscrit.
- Justificatif obligatoire pour toute correction.

## 8. Notifications et événements

Les canaux doivent être confirmés. L'hypothèse suivante sera utilisée pour l'implémentation initiale:

| Événement | Destinataire | Canal |
|---|---|---|
| PV retourné | Professeur concerné | In-app + e-mail |
| PV prêt à valider | Service Évaluations | In-app + e-mail |
| PV validé | Professeur + SG | In-app |
| Relevé officiel généré | SG + Directeur | In-app + e-mail |
| Correction demandée | Service Évaluations | In-app + e-mail |
| Correction approuvée | Professeur + demandeur | In-app |

## 9. Calculs, formules, exports

### Moyenne matière

```text
Moyenne matière = Devoir * 0.40 + Examen * 0.60
```

Si une matière ne possède pas ses deux PV, elle reste « En cours » dans un relevé provisoire.

### Moyenne générale provisoire

```text
Somme des moyennes des matières terminées
------------------------------------------------
Nombre de matières terminées
```

### Relevé provisoire

- Disponible à tout moment.
- Matières terminées calculées.
- Matières non terminées affichées « En cours » ou « - ».
- Filigrane rouge en entête et fond: « PROVISOIRE - NON OFFICIEL ».

### Relevé officiel

- Deux PV validés pour chaque matière.
- Aucune mention provisoire.
- Version initiale V1.
- Toute correction validée crée V2, V3, etc.
- Ancienne version conservée en archive.

### Documents

- PDF PV.
- Excel PV.
- PDF relevé provisoire.
- PDF relevé officiel.
- Historique des versions.

## 10. Cas limites et erreurs

- Doublon Devoir/Examen: HTTP 400.
- Note hors 0-20: HTTP 400.
- Note manquante: envoi impossible avec liste des étudiants concernés.
- PV déjà envoyé ou validé: modification directe interdite.
- PV retourné: seule la correction du professeur est autorisée.
- Relevé officiel incomplet: 400 + PV manquants.
- Concurrence: verrouiller la modification par transaction/optimistic locking.
- Panne PDF: conserver les données et afficher une erreur explicite avec possibilité de régénérer.
- Demande de correction incomplète: 400.
- Ancien relevé: lecture seule.
- Données supprimées: aucune action physique académique, archivage uniquement.

## 11. Securite et audit

- Authentification JWT existante.
- Site actif obligatoire selon l'affectation.
- Middleware par rôle dédié: Service Évaluations.
- Directeur limité à la consultation et au déblocage.
- Professeur limité aux matières affectées.
- Secretariats autorisés à créer/suivre, sans valider.
- Logs conservant acteur, date, ancienne valeur, nouvelle valeur, motif, entité et identifiant.
- Justificatif privé et accessible uniquement aux rôles autorisés.
- Droit de lecture des notes par les apprenants uniquement après publication.

## 12. Exigences non fonctionnelles

- Interface responsive desktop/tablette/mobile.
- Recherche paginée pour les grandes classes.
- Transactions SQL pour l'envoi, la validation et la génération.
- Génération PDF asynchrone pour les grandes listes.
- Défaillance externe: message clair, aucune perte de données.
- Devise locale: FCFA/XOF selon les paramètres existants.
- Langue principale: français.
- Disponibilité cible: HTTP 99% pour la durée des examens.
- Export conforme aux modèles institutionnels existants.

## 13. Points ouverts

- Quels noms techniques définitifs pour Service Évaluations, SG et Directeur dans l'utilisateur existant?
- Le Service Évaluations peut-il autoriser lui-même une correction ou seulement approuver une demande du Directeur?
- Les relevés officiels doivent-ils être verrouillés définitivement après V1?
- Quelle durée de conservation des PV, relevés, justificatifs et logs?
- Peut-on générer un relevé provisoire pour une matière sans aucun examen?
- L'export officiel doit-il être signé par le Directeur ou le Chef du service?
- Le professeur peut-il créer un PV Devoir après que l'examen existe ou inversement?
- Le secrétaire peut-il créer les deux types de PV?
- Quel niveau de pagination et quel format Excel sont imposés?
- Les notifications e-mail doivent-elles être obligatoires ou optionnelles?

## 14. Checklist de validation

- [ ] Nom définitif de l'application confirmé.
- [ ] Rôles et permissions définitifs confirmés.
- [ ] Formule 40/60 confirmée.
- [ ] Limite exacte des deux PV confirmée.
- [ ] Cycle de statuts confirmé.
- [ ] Règle provisoire/officiel confirmée.
- [ ] Workflow de correction confirmé.
- [ ] Durée d'archivage confirmée.
- [ ] Canaux de notification confirmés.
- [ ] Modèle PDF officiel confirmé.
- [ ] Nomenclature des versions confirmée.
- [ ] Liste des écrans Pôle validée.
