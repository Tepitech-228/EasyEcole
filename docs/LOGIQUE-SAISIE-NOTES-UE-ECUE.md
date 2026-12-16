# Logique de saisie des notes — UE, ECUE, devoirs et bulletins

Ce document décrit le fonctionnement actuel de EasyEcole, depuis la création des unités d’enseignement jusqu’à la génération des bulletins.

## 1. Vue d’ensemble

```text
Parcours
 └── UE / Cours
      ├── ECUE 1
      │    └── Enseignant affecté
      ├── ECUE 2
      │    └── Enseignant affecté
      └── Étudiants inscrits au cours
           └── CoursParticipant
                └── NotesEvaluation
                     └── ListeNoteEvaluation
```

Le modèle actuel distingue quatre niveaux :

1. **Parcours** : filière ou programme de formation.
2. **UE / Cours** : unité d’enseignement suivie par les étudiants.
3. **ECUE** : matière ou élément constitutif appartenant à une UE.
4. **Évaluation** : devoir ou examen associé à une ECUE et à une UE.

Un étudiant n’est pas affecté directement à une ECUE. Il est inscrit à l’UE via une ligne `CoursParticipant`.

## 2. Modèle de données

### 2.1 UE / Cours

La table `Cours` représente une UE. Elle contient notamment :

- `code` ;
- `intitule` ;
- `parcoursId` ;
- `classeId` ;
- `semestre` ;
- `enseignantId` ;
- `credit` / `creditEcts` ;
- `coefficient` ;
- `estObligatoire` ;
- `categorieUe` ;
- `etablissementId`.

La relation principale est :

```text
Parcours 1 ---- N Cours
```

### 2.2 ECUE

La table `Ecue` représente une matière ou un élément constitutif d’une UE. Elle contient notamment :

- `code` ;
- `libelle` ;
- `coursId` ;
- `enseignantId` ;
- `creditEcts` ;
- `coefficient` ;
- `cmHoraire` ;
- `tdTpHoraire` ;
- `tpeHoraire` ;
- `vhHoraire` ;
- `type`.

La relation principale est :

```text
Cours 1 ---- N Ecue
```

Une ECUE appartient toujours à une UE. Elle ne peut pas exister sans `coursId`.

### 2.3 Inscription de l’étudiant à l’UE

La table `CoursParticipant` relie l’étudiant à l’UE :

- `utilisateurId` : étudiant ;
- `coursId` : UE ;
- `cursusApprenantId` : cursus de l’étudiant.

La contrainte unique `utilisateur-cours` interdit deux inscriptions identiques du même étudiant au même cours.

```text
Utilisateur / Étudiant
        │
        └── CoursParticipant ── Cours / UE
                 │
                 └── CursusApprenant
```

Cette relation est la source des étudiants affichés dans la page de saisie des notes.

### 2.4 Évaluation

La table `ListeNoteEvaluation` représente un devoir ou un examen. Elle contient notamment :

- `coursId` ;
- `ecueId` ;
- `enseignantId` ;
- `typeNoteEvaluationId` ;
- `anneeAcademiqueId` ;
- `poidsTypeNoteEvaluation` ;
- `date` ;
- `heureDebut` ;
- `heureFin` ;
- `statutGestion` ;
- `datePublication` ;
- `dateLimiteSaisie` ;
- `saisieBloquee` ;
- `verrouillageDefinitif`.

Une note est enregistrée dans `NoteEvaluation` avec :

- `listeNoteEvaluationId` ;
- `coursParticipantId` ;
- `note` ;
- `statut` ;
- `verrouillee`.

## 3. Affectation des enseignants

### 3.1 Affectation directe à l’UE

L’enseignant peut être affecté directement à l’UE avec `Cours.enseignantId`.

Cet enseignant peut accéder à l’ensemble des ECUE de cette UE.

### 3.2 Affectation à une ECUE

L’enseignant peut être affecté à une ECUE avec `Ecue.enseignantId`.

Cette affectation donne accès à cette ECUE uniquement.

### 3.3 Écran Affectations UE/ECUE

La page **Affectations UE/ECUE** permet :

- d’affecter un enseignant à une ECUE ;
- de retirer un enseignant ;
- d’affecter le même enseignant à toutes les ECUE d’une UE ;
- de filtrer les données par parcours, niveau, classe et recherche.

Les rôles autorisés sont :

- Institution / Directeur ;
- Administrateur ;
- Superviseur général.

Le backend vérifie que :

- l’ECUE existe ;
- l’ECUE appartient au site actif ;
- l’enseignant existe ;
- l’enseignant est affecté au site actif ;
- l’utilisateur possède les droits nécessaires.

## 4. Liaison des étudiants avec une UE ou une ECUE

La liaison est faite au niveau de l’UE :

```text
Étudiant -> CoursParticipant -> UE -> ECUE
```

Pour qu’un étudiant apparaisse dans la saisie d’une ECUE :

1. l’étudiant doit avoir un `CoursParticipant` pour l’UE associée à l’ECUE ;
2. l’évaluation doit avoir le bon `coursId` ;
3. l’évaluation doit avoir le bon `ecueId` ;
4. l’utilisateur connecté doit avoir le droit de saisir cette évaluation.

La page de saisie charge les participants avec :

```text
GET /cours/:coursId/participants
```

Elle ne charge pas les étudiants directement depuis l’ECUE.

## 5. Création d’un devoir ou d’une évaluation

La page de création demande :

- ECUE ;
- type d’évaluation ;
- date ;
- heure de début ;
- heure de fin ;
- poids ;
- année académique.

### 5.1 Règles par rôle

#### Enseignant

Un enseignant peut créer uniquement une évaluation de catégorie `devoir`.

Il doit être affecté :

- directement à l’UE ; ou
- à l’ECUE sélectionnée.

#### Institution / Directeur

L’Institution peut créer des devoirs ou des examens.

#### Administrateur

L’administrateur peut créer des devoirs ou des examens.

### 5.2 Contrôles backend

Lors de la création :

- l’ECUE doit exister ;
- l’ECUE doit appartenir au cours sélectionné ;
- le type d’évaluation doit exister ;
- la date doit être valide ;
- le cours doit appartenir au site actif ;
- l’enseignant doit être affecté à l’ECUE lorsqu’il crée un devoir ;
- aucune évaluation identique ne doit déjà exister pour la combinaison :
  - type ;
  - cours ;
  - ECUE ;
  - année académique.

### 5.3 Statut initial

Comportement actuel :

- création par un enseignant : `statutGestion = publie` ;
- création par l’Institution ou l’administrateur : `statutGestion = brouillon`.

Cette différence explique pourquoi une évaluation créée par l’administrateur peut afficher une saisie grisée.

## 6. Publication de l’évaluation

Une évaluation en brouillon doit être publiée avant la saisie.

La publication est réservée à l’Institution, au secrétariat général et à l’administrateur selon les permissions actuelles.

Lors de la publication :

1. le statut passe à `publie` ;
2. `datePublication` est renseignée ;
3. une date limite de saisie est calculée à 14 jours ;
4. une entrée d’audit est créée ;
5. des notifications sont envoyées à l’enseignant et aux étudiants concernés.

Depuis la page de saisie, l’Institution et l’administrateur peuvent utiliser le bouton **Publier l’évaluation**.

Après publication, les champs de saisie deviennent actifs si aucune autre règle de verrouillage n’est applicable.

## 7. Saisie des notes

La page de saisie :

1. charge l’évaluation ;
2. charge les participants du cours ;
3. charge les notes déjà enregistrées ;
4. initialise les champs vides ;
5. permet la saisie individuelle ou groupée ;
6. enregistre les notes avec l’identifiant du participant ;
7. actualise les bulletins brouillon concernés.

### 7.1 Données envoyées

Pour une sauvegarde groupée :

```json
{
  "listeNoteEvaluationId": 10,
  "notes": [
    {
      "coursParticipantId": 25,
      "note": 15.5
    }
  ]
}
```

### 7.2 Conditions d’édition

La saisie est autorisée seulement lorsque :

- l’évaluation est publiée ;
- l’évaluation n’est pas définitivement verrouillée ;
- aucune période de blocage temporaire n’est active ;
- la date limite de saisie n’est pas dépassée ;
- l’utilisateur est autorisé ;
- le participant appartient au cours de l’évaluation ;
- la note est comprise entre 0 et 20 ;
- la note respecte le pas autorisé de 0,5 ;
- la note n’est pas verrouillée.

Une note publiée ne peut être modifiée qu’en présence d’une fenêtre de correction ouverte.

### 7.3 Autorisations

Un enseignant peut saisir lorsque :

- il est enseignant direct de l’UE ; ou
- il est affecté à l’ECUE concernée.

Un administrateur peut saisir lorsqu’il possède les droits nécessaires, même s’il n’est pas enseignant.

### 7.4 Audit des notes

Chaque création ou modification d’une note produit un audit contenant :

- ancienne valeur ;
- nouvelle valeur ;
- utilisateur ayant effectué la modification ;
- motif ;
- date ;
- type d’action.

## 8. Publication des notes

La publication des notes est différente de la publication de l’évaluation.

Elle :

1. vérifie qu’au moins une note existe ;
2. passe les notes concernées à `publie` ;
3. crée un historique de publication ;
4. comptabilise les étudiants notifiés ;
5. envoie des notifications aux étudiants ;
6. envoie des emails aux étudiants ;
7. notifie les parents associés.

À ce stade, une incohérence existe : la publication des notes vérifie principalement l’enseignant direct du cours, alors que la saisie accepte aussi un enseignant affecté à l’ECUE.

## 9. Calcul des bulletins

La génération des bulletins est réservée à l’Institution et à l’administrateur.

Les paramètres sont :

- année académique ;
- niveau ;
- parcours ;
- classe ;
- salle facultative ;
- semestre facultatif.

Sans semestre, les bulletins sont générés pour les semestres 1 à 6.

### 9.1 Sélection des étudiants

Le backend sélectionne les `CursusApprenant` correspondant à :

- la classe ;
- l’année académique ;
- éventuellement la salle ;
- éventuellement le parcours.

Puis il charge les `CoursParticipant` de ces cursus.

### 9.2 Moyenne d’un cours

```text
Moyenne du cours =
    somme(note × poids de l’évaluation)
    -----------------------------------
         somme des poids utilisés
```

Les évaluations peuvent être classées en :

- contrôle continu ;
- devoir ;
- examen.

### 9.3 Moyenne d’une UE

Le bulletin utilise les MCC associés aux cours contenus dans l’UE :

```text
Moyenne UE =
    somme(moyenne du cours × coefficient MCC)
    -----------------------------------------
             somme des coefficients MCC
```

### 9.4 Moyenne générale

```text
Moyenne générale =
    somme(moyenne UE × crédits ECTS)
    --------------------------------
          somme des crédits ECTS
```

### 9.5 Contenu du bulletin

Le bulletin contient :

- moyenne par cours ;
- moyenne CC ;
- note de devoir ;
- note d’examen ;
- moyenne UE ;
- crédits ;
- moyenne générale ;
- rang ;
- mention ;
- statut.

Les bulletins sont créés en statut `brouillon`.

## 10. Publication des bulletins

Après génération :

- l’administration peut consulter le bulletin ;
- modifier l’appréciation ;
- régénérer le bulletin ;
- ajouter les signatures ;
- publier le bulletin.

La publication :

- passe le bulletin à `publie` ;
- renseigne la date de publication ;
- archive le bulletin dans la GED.

Un bulletin publié ne peut pas être modifié directement. Une modification de note peut obliger sa régénération puis sa republication.

## 11. Actualisation des bulletins après saisie

Après chaque sauvegarde de note :

- les bulletins brouillon concernés sont recalculés ;
- les bulletins publiés concernés sont signalés comme devant être régénérés ;
- une erreur d’actualisation est signalée sans annuler la sauvegarde de la note.

Cela permet d’éviter que les notes soient enregistrées sans mise à jour des résultats académiques.

## 12. Points de vigilance actuels

1. Les étudiants sont liés à l’UE, pas directement à l’ECUE.
2. Une UE sans `CoursParticipant` ne fournit aucun étudiant dans la saisie.
3. Une évaluation créée par l’Institution ou l’administrateur démarre en brouillon.
4. Une évaluation créée par un enseignant démarre publiée.
5. La saisie est grisée tant que l’évaluation n’est pas publiée ou qu’un verrouillage est actif.
6. Les ECUE ne sont pas utilisées directement pour calculer le bulletin ; le calcul repose sur les cours/MCC.
7. La publication des notes ne vérifie pas toujours l’affectation à l’ECUE.
8. Une modification après publication peut nécessiter une régénération du bulletin.
9. Une ECUE sans enseignant affecté ne peut pas être utilisée normalement par un enseignant pour créer un devoir.
10. Une évaluation supprimée ou inaccessible produit une erreur 404 explicite dans la page de saisie.

## 13. Règles métier recommandées

Pour garantir un fonctionnement cohérent :

1. Toutes les évaluations doivent avoir un statut initial explicite selon le rôle.
2. La publication de l’évaluation doit être une étape distincte et visible.
3. Les enseignants affectés à une ECUE doivent pouvoir publier les notes de cette ECUE.
4. Les administrateurs doivent pouvoir saisir sans être enseignants après publication.
5. Les étudiants doivent être liés à l’UE avant la saisie.
6. Toute modification de note doit être auditée.
7. Tout bulletin publié modifié doit être régénéré puis republié.
8. Les droits de saisie doivent être identiques pour la création, la saisie, l’import et la publication.
