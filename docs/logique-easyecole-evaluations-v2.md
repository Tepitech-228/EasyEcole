# EasyEcole - Logique metier du Pole Evaluations - Version consolidee V2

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
- [14. Tableau des changements](#14-tableau-des-changements)
- [15. Checklist de validation](#15-checklist-de-validation)

## 1. Vision

EasyEcole centralise les inscriptions, les cours, les notes, les bulletins et les documents academiques. Le Pôle Évaluations est l'espace du Service Évaluations pour centraliser les PV par classe, suivre leur validation, conserver les notes des étudiants et générer les relevés.

### Objectif

- Centraliser les PV de Devoir et d'Examen par matière, classe, semestre et année académique.
- Conserver la saisie, les versions, les validations, les historiques et les archives.
- Permettre une génération provisoire à tout moment.
- Générer un relevé officiel uniquement lorsque toutes les matières sont complètes et validées.
- Permettre une correction tracée sans écrasement direct du relevé valide.
- Conserver les PV, les notes de chaque étudiant et les anciennes versions.

### Périmètre MVP

- Tableau de bord Pôle Évaluations.
- Liste des PV par classe.
- Saisie, publication, export et conservation des notes.
- Cycle Devoir/Examen.
- Validation et retour des PV.
- Relevé provisoire ou officiel générable à la demande.
- Demande de correction et nouvelle version.
- Historique, audit et archivage.

### Hors périmètre proposé

- Édition graphique directe des anciennes versions PDF.
- Suppression physique des données académiques.
- Signature électronique externe.
- Intégration ministérielle, tant qu'un protocole officiel n'est pas fourni.

## 2. Acteurs et roles

| Acteur | Voir | Creer | Modifier | Supprimer | Valider |
|---|---|---|---|---|---|
| Professeur | Ses matières, ses PV, ses notes | Un PV DEVOIR pour une matière affectée | Le PV en BROUILLON ou RETOURNÉ via saisie directe | Aucun accès définitif | Non |
| Secrétariat / SG | PV, classes, suivi | PV DEVOIR ou EXAMEN | Le PV avant envoi | Archivage uniquement | Non |
| Service Évaluations | Tous les PV et relevés du site | PV, relevés, corrections | PV retournés/corrigés selon le workflow | Archivage uniquement | PV et relevés selon les conditions |
| Directeur | Consultation totale | Demande de déblocage | Approve ou refuse une demande de correction | Non | Déblocage et correction approuvée |
| Admin | Toutes les données de configuration | Selon les droits techniques | Selon les droits techniques | Aucun delete définitif académique | Exception technique uniquement |
| Apprenant | Ses notes publiées et ses relevés autorisés | Une demande de correction si autorisée | Aucun | Aucun | Non |

## 3. Modules / fonctionnalites

### MVP

1. Tableau de bord Pôle Évaluations.
2. Liste des PV par classe, matière, semestre et statut.
3. Détail PV avec saisie des notes.
4. Publication des notes aux apprenants.
5. Envoi du PV par le professeur.
6. Retour motivé et validation du PV.
7. Génération de relevé provisoire à tout moment.
8. Génération de relevé officiel.
9. Liste des relevés avec type, numéro unique, QR code et version.
10. Gestion des demandes de correction.
11. Conservation des anciennes versions.
12. Rattrapage ou seconde session.
13. Décision de jury, mention et rang.
14. Création des PV par le Pôle Secrétariat.

### Écrans du Pôle Secrétariat

- Création individuelle de PV.
- Création en lot des PV EXAMEN.
- Vérification de doublon en temps réel.
- Liste des PV créés avec filtres.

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

1. **RG-01**: SI une matière, une classe, un semestre et une année sont identifiés ALORS exactement deux PV principaux sont autorisés: un Devoir et un Examen. Un PV de rattrapage ou seconde session est une opération séparée et ne crée pas un troisième PV principal.
2. **RG-02**: SI un deuxième Devoir ou deuxième Examen existe pour la même combinaison matière/classe/semestre/année ALORS retourner une erreur 400.
3. **RG-03**: Moyenne matière = Devoir × 0,40 + Examen × 0,60.
4. **RG-04**: Moyenne générale = somme des moyennes matières × crédits ECTS / somme des crédits ECTS des matières prises en compte.
5. **RG-05**: Une note numérique est valide SI elle est comprise entre 0 et 20.
6. **RG-06**: Tous les étudiants inscrits dans la classe doivent avoir une valeur avant envoi du PV, sauf une note spéciale autorisée (ABSENT, DISPENSÉ ou DÉFAILLANT).
7. **RG-07**: Le professeur ne peut pas modifier un PV après passage en EN_ATTENTE.
8. **RG-08**: Seule la saisie directe en statuts BROUILLON ou RETOURNÉ est autorisée pour la correction normale du professeur.
9. **RG-09**: Seul le Service Évaluations peut valider ou retourner un PV.
10. **RG-10**: SI le PV passe à VALIDÉ ALORS toute modification directe est interdite.
11. **RG-11**: Une correction commence obligatoirement par une demande contenant ancienne valeur, nouvelle valeur, motif et justificatif.
12. **RG-12**: SI une demande de correction est approuvée par le Directeur ALORS le Service Évaluations déverrouille uniquement la note concernée, corrige sa valeur et revalide le PV; la même personne ne peut pas approuver et exécuter la correction.
13. **RG-13**: Un relevé officiel ne peut être généré que si les deux PV de toutes les matières sont VALIDÉS.
14. **RG-14**: SI un relevé officiel est incomplet ALORS retourner 400 avec la liste exacte des PV manquants.
15. **RG-15**: Le relevé provisoire peut être généré à tout moment.
16. **RG-16**: Le relevé provisoire affiche uniquement les matières terminées; les autres affichent « En cours » ou « - ».
17. **RG-17**: La moyenne générale provisoire utilise uniquement les matières terminées et leurs crédits ECTS.
18. **RG-18**: Tout relevé provisoire porte le filigrane rouge « PROVISOIRE - NON OFFICIEL ».
19. **RG-19**: Le relevé officiel ne porte aucun filigrane.
20. **RG-20**: Une nouvelle correction crée une nouvelle version V2, V3, etc.; l'ancienne version reste archivée.
21. **RG-21**: Toute suppression est un soft delete ou une archive; aucune suppression physique académique n'est autorisée.
22. **RG-22**: Toute validation, retour, publication, correction, génération et archivage crée une entrée d'audit.
23. **RG-23**: ABSENT est distinct de la valeur 0, compte avec un effet 0 dans le calcul de la matière et oblige une justification dans la publication du PV.
24. **RG-24**: DÉFAILLANT est distinct de la valeur 0, compte avec un effet 0 dans le calcul de la matière.
25. **RG-25**: DISPENSÉ est exclu du calcul de la moyenne générale pour la matière et sa ligne n'est pas comptée dans les crédits pris en compte.
26. **RG-26**: SI une matière contient au moins une note ABSENT ou DÉFAILLANT obligatoire ALORS elle peut être marquée non terminée jusqu'au traitement du rattrapage ou seconde session.
27. **RG-27**: Le rattrapage ou la seconde session conserve les deux PV principaux; la meilleure note obtenue remplace la note initiale pour le calcul du relevé.
28. **RG-28**: Une décision de jury est admis SI la moyenne générale pondérée est supérieure ou égale à 10.
29. **RG-29**: Toute décision de jury différente d'admis est ajournée jusqu'à configuration institutionnelle supplémentaire.
30. **RG-30**: La mention est calculée à partir de seuils institutionnels configurés; les seuils non fournis restent une HYPOTHÈSE.
31. **RG-31**: Le rang est attribué par moyenne générale décroissante. Deux étudiants à moyenne strictement égale après arrondi partagent le même rang et les rangs suivants sont espacés selon le nombre d'ex æquo.
32. **RG-32**: La date limite de dépôt du PV est obligatoire; une relance est envoyée 3 jours avant puis 1 jour avant; une escalade est envoyée au Service Évaluations 1 jour après la date limite.
33. **RG-33**: SI un professeur décide de publier les notes ALORS la publication est possible après l'envoi du PV et avant sa validation par le Service Évaluations.
34. **RG-34**: La publication des notes par le professeur est réversible: une nouvelle publication ou publication annulée doit conserver l'audit complet.
35. **RG-35**: Chaque relevé officiel possède un numéro unique permanent et un QR code dont l'URL pointe vers le document vérifiable.
36. **RG-36**: Après publication ou envoi du PV, une correction administrative direct est possible sous réserve d'une demande approuvée pendant les 15 jours suivants. Passé ce délai, seul le Service Évaluations peut corriger une note.
37. **RG-37**: Une correction sur un PV ARCHIVÉ est interdite tant que l'institution n'a pas explicitement ouvert une demande de révision.
38. **RG-38**: Une nouvelle version de relevé déclenche une notification à l'étudiant concerné.
39. **RG-39**: SI le rôle Professeur crée un PV DEVOIR pour une matière qui lui est affectée ALORS la création est autorisée.
40. **RG-40**: SI le rôle Professeur tente de créer un PV EXAMEN ALORS le système retourne une erreur 403.
41. **RG-41**: SI le rôle Secrétariat ou SG crée un PV DEVOIR ou EXAMEN ALORS la création est autorisée et une entrée d'audit conserve le créateur.
42. **RG-42**: SI le rôle Service Évaluations tente de créer un PV ALORS la création est refusée.
43. **RG-43**: Les champs `creeParId` et `creeParRole` sont obligatoires pour toute création de PV.

## 5. Flux et processus

### Cycle de vie PV

```mermaid
stateDiagram-v2
    [*] --> BROUILLON
    BROUILLON --> EN_ATTENTE: PROF_ENVOIE
    EN_ATTENTE --> RETOURNE: SERVICE_RETOURNE
    RETOURNE --> EN_ATTENTE: PROF_CORRIGE_PAR_SAISIE_DIRECTE_PUIS_REENVOIE
    EN_ATTENTE --> VALIDE: SERVICE_VALIDE
    VALIDE --> EN_ATTENTE: DIRECTEUR_APPROUVE + SERVICE_CORRIGE_NOTE
    VALIDE --> ARCHIVE: ARCHIVAGE_PROGRAMME
    EN_ATTENTE --> ARCHIVE: ARCHIVAGE_AUTORISE
```

Une demande de correction approuvée ne repasse jamais le PV à BROUILLON. Elle déverrouille uniquement la note concernée, puis le PV revient à EN_ATTENTE pour revalidation.

### Création et validation

```mermaid
flowchart TD
    A[Professeur ouvre sa matière] --> B[Créer Devoir ou Examen]
    B --> C{Doublon}
    C -->|Oui| D[Erreur 400]
    C -->|Non| E[BROUILLON]
    E --> F[Saisie directe des notes]
    F --> G{Toutes les valeurs presentes}
    G -->|Non| H[Blocage envoi]
    G -->|Oui| I[Publication possible par professeur]
    I --> J[EN ATTENTE]
    J --> K{Service Evaluations}
    K -->|Retourner| L[RETOURNE avec motif]
    K -->|Valider| M[VALIDÉ et verrouillé]
```

### Génération de relevé

```mermaid
flowchart TD
    A[Demande génération] --> B{Type}
    B -->|PROVISOIRE| C[Calculer matières terminées]
    C --> D[Afficher autres matières En cours]
    D --> E[Ajouter filigrane rouge]
    E --> F[Conserver comme Vn provisoire]
    B -->|OFFICIEL| G{Deux PV valides partout}
    G -->|Non| H[Erreur 400 + liste manquante]
    G -->|Oui| I[Calcul complet pondéré]
    I --> J[Créer numéro + QR + version V1/Vn]
    J --> K[Archiver version précédente si correction]
```

### Correction

```mermaid
flowchart TD
    A[Demande de correction] --> B[Ancienne valeur + nouvelle valeur + motif + justificatif]
    B --> C{Directeur}
    C -->|Refuse| D[Demande refusée]
    C -->|Approuve| E[Autorisation de correction]
    E --> F{Fenetre de 15 jours}
    F -->|En cours| G[Professeur ou personne autorisee peut executer]
    F -->|Expiree| H[Seul le Service Evaluations peut executer]
    G --> I[Service Evaluations deblocage note uniquement]
    H --> I
    I --> J[PV passe EN ATTENTE]
    J --> K[Service Evaluations revalide PV]
    K --> L[Regénérer relevé nouvelle version]
    L --> M[Archiver ancienne version]
    M --> N[Notifier étudiant]
```

**Note de séparation**: le Directeur approuve ou refuse; le Service Évaluations exécute puis revalide. Ces tâches doivent être attribuées à deux utilisateurs distincts.

## 6. Modele de donnees

### Entités principales

| Entité | Attributs essentiels | Identifiant | Relations |
|---|---|---|---|
| AnneeAcademique | id, libelle, dateDebut, dateFin, actif | id | 1-N avec PV/Relevé |
| Classe | id, libelle, parcoursId, niveauEtudeId | id | 1-N avec PV |
| Matiere | id, code, intitule, semestre, coursId, creditsECTS | id | 1-N avec PV |
| PV | id, anneeAcademiqueId, semestre, classeId, coursId, ecueId, type(DEVOIR/EXAMEN), statut, dateLimiteDepot, verrouille, creeParId, creeParRole | id | N-1 Matière/Classe/Semestre |
| NotePV | id, pvId, coursParticipantId, utilisateurId, valeur, statutSpecial, moyenneContribution, verouillee | id | N-1 PV, N-1 étudiant |
| Releve | id, type, version, numeroUnique, qrCode, classeId, semestre, coursAnneeId, formuleAppliquee, statut, dateGeneration, fileId | id | N-1 classe/année |
| LigneReleve | id, releveId, coursId, moyenneMatiere, creditsECTS, statutMatiere, rang | id | N-1 Relevé |
| DemandeCorrection | id, releveId, pvId, noteId, ancienneValeur, nouvelleValeur, motif, justificatifId, statut, demandeurId, approbateurId, executeurId | id | N-1 PV/Relevé |
| RattrapageSession | id, pvPrincipalId, utilisateurId, noteInitiale, noteRattrapage, noteFinale, statut | id | N-1 étudiant/PV |
| JuryDecision | id, releveId, utilisateurId, moyenneGenerale, decision, mention, rang, exAequo | id | N-1 relevé/étudiant |
| AuditLog | id, acteurId, entité, entitéId, action, ancienneValeur, nouvelleValeur, motif, date | id | N-1 acteur |

### Contraintes

- Unicité: (année, semestre, classe, matière, typePV).
- Une seule note principale par étudiant dans un PV.
- NotePV valeur entre 0 et 20 si numérique.
- PV validé: NotePV et PV non modifiables directement.
- Relevé: ancienne version conservée, aucune mise à jour directe.
- `formuleAppliquee` est obligatoire et immuable dans chaque relevé.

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
- Création retirée du Pôle Évaluations; réservée au Pôle Secrétariat.

### Pôle Secrétariat - Création des PV

- Formulaire année académique, semestre, classe, matière, type.
- EXAMEN est sélectionné par défaut.
- Vérification de doublon en temps réel.
- Création en lot pour toutes les matières de la classe.
- Rapport créés / déjà existants.

### Détail PV

- Informations classe/matière/type.
- Tableau matricule, nom, note/statut spécial.
- Enregistrer brouillon.
- Publier les notes.
- Envoyer.
- Valider ou Retourner avec motif obligatoire.
- Export PDF/Excel.

### Liste des relevés

- Filtres classe, semestre, type.
- Badge PROVISOIRE orange / OFFICIEL vert.
- Version V1/V2/V3.
- Numéro unique et QR code.
- PDF, historique, archivage.

### Génération relevé

- Modale deux choix.
- Provisoire disponible.
- Officiel bloqué tant qu'un PV manque.
- Affichage de la liste des PV manquants.

### Corrections

- Demande avec ancienne valeur, nouvelle valeur, motif, justificatif.
- Directeur approuve/refuse.
- Service Évaluations exécute/revalide.
- Historique des versions.

### Validations

- Classe obligatoire.
- Motif obligatoire pour retour ou refus.
- Note obligatoire uniquement si l'étudiant est inscrit.
- Justificatif obligatoire pour toute correction.

## 8. Notifications et evenements

| Événement | Destinataire | Canal |
|---|---|---|
| PV retourné | Professeur concerné | In-app + e-mail |
| PV prêt à valider | Service Évaluations | In-app + e-mail |
| PV validé | Professeur + SG | In-app |
| Relevé officiel généré | SG + Directeur | In-app + e-mail |
| Correction demandée | Directeur | In-app + e-mail |
| Correction approuvée | Professeur concerné + Service Évaluations | In-app |
| Nouvelle version de relevé | Étudiant concerné | In-app + e-mail |
| Date limite J-3 | Professeur concerné | In-app + e-mail |
| Date limite J-1 | Professeur concerné | In-app + e-mail |
| Escalade J+1 | Service Évaluations | In-app + e-mail |
| PV EXAMEN créé | Professeur de la matière | In-app + e-mail |

Les canaux exacts des notifications e-mail restent à confirmer dans l'environnement de production.

## 9. Calculs, formules, exports

### Moyenne matière

```text
Moyenne matière = Devoir * 0.40 + Examen * 0.60
```

Si une matière ne possède pas ses deux PV, elle reste « En cours » dans un relevé provisoire.

### Moyenne générale

```text
Moyenne générale = Somme(moyenne matière * crédits ECTS matière)
                     / Somme(crédits ECTS des matières prises en compte)
```

Une matière DISPENSÉE est exclue du numérateur et du dénominateur.
Une matière avec ABSENT ou DÉFAILLANT reste prise en compte avec contribution 0 dans le calcul selon RG-23 et RG-24.

### Arrondi

- Moyenne matière: arrondie à 2 décimales avec arrondi classique.
- Moyenne générale: arrondie à 2 décimales avec arrondi classique.
- La méthode utilisée est enregistrée dans `formuleAppliquee`.
- L'arrondi intervient après chaque moyenne matière puis une nouvelle application peut intervenir sur la moyenne générale.

### Relevé provisoire

- Disponible à tout moment.
- Matières terminées calculées.
- Matières non terminées affichées « En cours » ou « - ».
- Filigrane rouge en entête et fond: « PROVISOIRE - NON OFFICIEL ».

### Relevé officiel

- Deux PV validés pour chaque matière.
- Aucune mention provisoire.
- Numéro unique permanent.
- QR code de vérification.
- Version initiale V1.
- Toute correction validée crée V2, V3, etc.
- Ancienne version conservée en archive.

### Jury

- Admis si moyenne générale >= 10.
- Sinon ajourné jusqu'à confirmation institutionnelle.
- Ex æquo: rang partagé, rangs suivants décalés.

### Documents

- PDF PV.
- Excel PV.
- PDF relevé provisoire.
- PDF relevé officiel.
- Historique des versions.

## 10. Cas limites et erreurs

- Doublon Devoir/Examen: HTTP 400.
- Note hors 0-20: HTTP 400.
- Note spéciale incohérente avec une valeur numérique: HTTP 400.
- Note manquante: envoi impossible avec liste des étudiants concernés.
- PV déjà envoyé ou validé: modification directe interdite.
- PV RETOURNÉ: correction du professeur via saisie directe puis ré-envoi.
- Relevé officiel incomplet: 400 + PV manquants.
- Concurrence: verrouiller la modification par transaction/optimistic locking.
- Panne PDF: conserver les données et afficher une erreur explicite avec possibilité de régénérer.
- Demande de correction incomplète: 400.
- Ancien relevé: lecture seule.
- Données supprimées: aucune action physique académique, archivage uniquement.
- Professeur remplacé ou réaffecté pendant un BROUILLON: seul le nouvel enseignant affecté peut reprendre la saisie; une réaffectation crée une trace d'audit.
- Professeur qui tente de créer un EXAMEN: HTTP 403, aucun PV créé.
- Doublon entre Secrétariat et Professeur: HTTP 400 pour le PV déjà existant.
- Création en lot partielle: les créés sont conservés, les doublons sont listés dans le rapport.
- Deux demandes de correction simultanées sur le même PV: plusieurs demandes peuvent exister, mais une seule peut être approuvée à la fois.
- Correction demandée sur un PV ARCHIVÉ: interdite. Une révision doit d'abord rouvrir explicitement une demande de révision approuvée.
- Correction dans les 15 jours suivant l'envoi du PV: nécessite une approbation du Directeur, puis exécution par une personne autorisée autre que l'approbateur.
- Après 15 jours: seule une correction du Service Évaluations peut être exécutée après approbation du Directeur.
- Étudiant inscrit en cours de semestre ou transféré: date de référence = date d'inscription ou date d'affectation à la classe; les absences antérieures ne sont pas calculées sauf décision explicite du Service Évaluations.
- HYPOTHÈSE: les règles exactes de rattachement d'un transfert à une ancienne matière doivent être validées.

## 11. Securite et audit

- Authentification JWT existante.
- Site actif obligatoire selon l'affectation.
- Middleware par rôle dédié: Service Évaluations.
- Middleware de création: Secrétariat ou SG; Professeur limité aux PV DEVOIR; Service Évaluations interdit de créer.
- Directeur limité à l'approbation/refus des corrections et au déblocage.
- Professeur limité aux matières affectées.
- Secrétariat autorisé à créer/suivre, sans valider.
- Logs conservant acteur, date, ancienne valeur, nouvelle valeur, motif, entité et identifiant.
- Séparation stricte approbateur/exécuteur.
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
- Après les 15 jours, qui peut exécuter une correction au sein du Service Évaluations?
- Quels seuils de mention institutionnels doivent être appliqués?
- Quelle durée de conservation des PV, relevés, justificatifs et logs?
- Peut-on générer un relevé provisoire pour une matière sans aucun examen?
- L'export officiel doit-il être signé par le Directeur ou le Chef du service?
- Le professeur peut-il créer un PV Devoir après que l'examen existe ou inversement?
- Le secrétaire peut-il créer les deux types de PV?
- Quel niveau de pagination et quel format Excel sont imposés?
- Les notifications e-mail doivent-elles être obligatoires ou optionnelles?
- Quelle règle exacte pour un étudiant transféré vers une autre classe?
- Quel format de numéro unique de relevé officiel est imposé?

## 14. Tableau des changements

| Élément | Ancienne règle | Nouvelle règle V2 |
|---|---|---|
| Correction | Directeur ou Service déverrouille; correction non séparée | Directeur approuve/refuse; Service Évaluations exécute et revalide |
| Statut après correction validée | Représenté comme BROUILLON dans l'ancien diagramme | Repasse obligatoirement à EN_ATTENTE |
| `poids` PV | Champ non explicite dans v1 | Supprimé; formule fixe 40/60 |
| Formule ancien relevé | Non conservée | Stockée dans `formuleAppliquee` |
| Moyenne générale | Moyenne simple | Moyenne pondérée par crédits ECTS |
| Arrondi | Non défini | 2 décimales, arrondi classique |
| Notes ABSENT/DISPENSÉ/DÉFAILLANT | Aucun statut spécial | Ajouté avec effets distincts |
| Rattrapage | Hors périmètre v1 | Ajouté; meilleure note remplace l'initiale |
| Jury | Non défini | Admis >=10, ajourné sinon, rang avec ex æquo |
| Délais PV | Non défini | Date limite, relances J-3/J-1, escalade J+1 |
| Publication | Non définie | Professeur après envoi et avant validation, réversible |
| Relevé officiel | Version non sécurisée | Numéro unique + QR code |
| Correction PV ARCHIVÉ | Interdite par RG-37 conservée | Interdite sauf révision expressément réouverte |
| Professeur remplacé | Cas limite incomplet | Nouvelle affectation peut reprendre uniquement un BROUILLON avec audit |
| Corrections simultanées | Inconnu | Plusieurs demandes autorisées, une approbation active à la fois |

## 15. Checklist de validation

- [ ] Nom définitif de l'application confirmé.
- [ ] Rôles et permissions définitifs confirmés.
- [ ] Règle de création Devoir/Examen confirmée.
- [ ] Page de création des PV du Pôle Secrétariat validée.
- [ ] Formule 40/60 confirmée.
- [ ] Limite exacte des deux PV confirmée.
- [ ] Cycle de statuts confirmé.
- [ ] Règle provisoire/officiel confirmée.
- [ ] Workflow de correction confirmé.
- [ ] 15 jours de correction directe confirmés.
- [ ] Moyenne générale pondérée ECTS confirmée.
- [ ] Arrondi à 2 décimales confirmé.
- [ ] Statuts spéciaux confirmés.
- [ ] Rattrapage confirmé.
- [ ] Jury et rang confirmés.
- [ ] Délais et relances confirmés.
- [ ] Publication des notes confirmée.
- [ ] Numéro unique et QR code confirmés.
- [ ] Durée d'archivage confirmée.
- [ ] Canaux de notification confirmés.
- [ ] Modèle PDF officiel confirmé.
