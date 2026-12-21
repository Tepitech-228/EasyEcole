import { Etablissement } from "../../etablissement/models/Etablissement";
import { Cours } from "./Cours";
import { PrerequisParcours } from "./PrerequisParcours";
import { NiveauEtude } from "./NiveauEtude";
import { Parcours } from "./Parcours";
import { ParcoursChoisi } from "./ParcoursChoisi";
import { PrerequisParcoursChoisi } from "./PrerequisParcoursChoisi";
import { DemandeInscription } from "./DemandeInscription";
import { ReponseInscription } from "./ReponseInscription";
import { MatierePrerequis } from "./MatierePrerequis";
import { Utilisateur } from "../../auth/models/Utilisateur";
import { Session } from "./Session";
import { Classe } from "./Classe";
import { DemandeInscriptionCours } from "./DemandeInscriptionCours";
import { FraisInscription } from "./FraisInscription";
import { FraisScolarite } from "./FraisScolarite";
import { PaiementInscription } from "./PaiementInscription";
import { DossierInscription } from "./DossierInscription";
import { DemandeInscriptionDossier } from "./DemandeInscriptionDossier";
import { ComiteVote } from "./ComiteVote";
import { CursusApprenant } from "./CursusApprenant";
import { AnneeAcademique } from "./AnneeAcademique";
import { SalleDeClasse } from "./SalleDeClasse";
import { Localisation } from "../../immobilisation/models/Localisation";
import { Enseignant } from "../../auth/models/Enseignant";
import { ChapitreCours } from "./ChapitreCours";
import { Ressource } from "./Ressource";
import { FichierRessource } from "./FichierRessource";
import { Seance } from "./Seance";
import "./ApprobationEmploiDuTemps";
import { Creneau } from "./Creneau";
import { AffectationSalleClasse } from "./AffectationSalleClasse";
import { CoursParticipant } from "./CoursParticipant";
import { Presence } from "./Presence";
import { PresenceCoursParticipant } from "./PresenceCoursParticipant";
import { ListePresence } from "./ListePresence";
import { CahierDeTexte } from "./CahierDeTexte";
import { BlocCahierDeTexte } from "./BlocCahierDeTexte";
import { TypeNoteEvaluation } from "./TypeNoteEvaluation";
import { Pointage } from "./Pointage";
import { PointageScan } from "./PointageScan";
import { SeancePointage } from "./SeancePointage";
import "./Shift";
import { ListeNoteEvaluation } from "./ListeNoteEvaluation";
import { NoteEvaluation } from "./NoteEvaluation";
import { FraisParcours } from "./FraisParcours";
import { ReductionFrais } from "./ReductionFrais";
import { PenaliteRetard } from "./PenaliteRetard";
import { PreInscription } from "./PreInscription";
import { EtapeInscription } from "./EtapeInscription";
import { Quitus } from "./Quitus";
import { DossierEtudiant } from "./DossierEtudiant";
import { Echeance } from "./Echeance";
import { Echeancier } from "./Echeancier";
import { EcheancierLigne } from "./EcheancierLigne";
import { EcheancierVersion } from "./EcheancierVersion";
import { EcheancierAffectation } from "./EcheancierAffectation";
import "./RecouvrementCampagne";
import "./RecouvrementNiveau";
import { MessageVocal } from "./MessageVocal";
import { MessageVocalVersion } from "./MessageVocalVersion";
import { DiffusionVocale } from "./DiffusionVocale";
import { Bordereau } from "./Bordereau";
import { SemestreAcademique } from "./SemestreAcademique";
import { TypeOperationBordereau } from "./TypeOperationBordereau";
import { RattrapageSession } from "./RattrapageSession";
import { RattrapageSessionClasse } from "./RattrapageSessionClasse";
import { RattrapageDocumentRequis } from "./RattrapageDocumentRequis";
import { RattrapageDocumentDepose } from "./RattrapageDocumentDepose";
import { RattrapageComiteVote } from "./RattrapageComiteVote";
import { RattrapageInscription } from "./RattrapageInscription";
import { RattrapagePlanning } from "./RattrapagePlanning";
import { RattrapageEnseignant } from "./RattrapageEnseignant";
import { RattrapageNote } from "./RattrapageNote";
import { SessionCorrecteur } from "./SessionCorrecteur";
import { PublicationNote } from "./PublicationNote";
import { DesignationMemoire } from "./DesignationMemoire";
import { initBulletinAssociations } from "../../bulletins/models/_associations";

// Cours - Parcours
Parcours.hasMany(Cours, { foreignKey: 'parcoursId', as: 'cours' })
Cours.belongsTo(Parcours, { as: 'parcours', foreignKey: 'parcoursId' })

// Cours - Classe
Classe.hasMany(Cours, { foreignKey: 'classeId', as: 'cours' })
Cours.belongsTo(Classe, { as: 'classe', foreignKey: 'classeId' })
Classe.belongsTo(Etablissement, { as: 'etablissement', foreignKey: 'etablissementId' })

// SalleDeClasse - Classe
Classe.hasMany(SalleDeClasse, { foreignKey: 'classeId', as: 'sallesDeClasse' })
SalleDeClasse.belongsTo(Classe, { as: 'classe', foreignKey: 'classeId' })
SalleDeClasse.belongsTo(Localisation, { foreignKey: 'localisationId', as: 'localisation' })
Localisation.hasMany(SalleDeClasse, { foreignKey: 'localisationId', as: 'sallesDeClasse' })

// SalleDeClasse - Parcours
Parcours.hasMany(SalleDeClasse, { foreignKey: 'parcoursId', as: 'sallesDeClasse' })
SalleDeClasse.belongsTo(Parcours, { as: 'parcours', foreignKey: 'parcoursId' })

// SalleDeClasse - Etablissement
Etablissement.hasMany(SalleDeClasse, { foreignKey: 'etablissementId', as: 'sallesDeClasse' })
SalleDeClasse.belongsTo(Etablissement, { as: 'etablissement', foreignKey: 'etablissementId' })

// NiveauEtude - Classe
NiveauEtude.hasMany(Classe, { foreignKey: 'niveauEtudeId', as: 'classes' })
Classe.belongsTo(NiveauEtude, { as: 'niveauEtude', foreignKey: 'niveauEtudeId' })

// Parcours - Classe
Parcours.hasMany(Classe, { foreignKey: 'parcoursId', as: 'classes' })
Classe.belongsTo(Parcours, { as: 'parcours', foreignKey: 'parcoursId' })

// NiveauEtude - Parcours
NiveauEtude.hasMany(Parcours, { foreignKey: 'niveauEtudeId', as: 'parcours' })
Parcours.belongsTo(NiveauEtude, { as: 'niveauEtude', foreignKey: 'niveauEtudeId' })

// NiveauEtude - Session
NiveauEtude.hasMany(Session, { foreignKey: 'niveauEtudeId', as: 'sessions' })
Session.belongsTo(NiveauEtude, { as: 'niveauEtude', foreignKey: 'niveauEtudeId' })

// AnneeAcademique - Session
AnneeAcademique.hasMany(Session, { foreignKey: 'anneeAcademiqueId', as: 'sessions' })
Session.belongsTo(AnneeAcademique, { as: 'anneeAcademique', foreignKey: 'anneeAcademiqueId' })

// NiveauEtude - PrerequisParcours
NiveauEtude.hasMany(PrerequisParcours, { foreignKey: 'niveauEtudeId', as: 'prerequisParcours' })
PrerequisParcours.belongsTo(NiveauEtude, { as: 'niveauEtude', foreignKey: 'niveauEtudeId' })

// MatierePrerequis - PrerequisParcours
MatierePrerequis.hasMany(PrerequisParcours, { foreignKey: 'matierePrerequisId', as: 'prerequisParcours' })
PrerequisParcours.belongsTo(MatierePrerequis, { as: 'matierePrerequis', foreignKey: 'matierePrerequisId' })

// Parcours - PrerequisParcours
Parcours.hasMany(PrerequisParcours, { foreignKey: 'parcoursId', as: 'prerequisParcours' })
PrerequisParcours.belongsTo(Parcours, { as: 'parcours', foreignKey: 'parcoursId' })

// Parcours - ParcoursChoisi
Parcours.hasMany(ParcoursChoisi, { foreignKey: 'parcoursId', as: 'parcoursChoisis' })
ParcoursChoisi.belongsTo(Parcours, { as: 'parcours', foreignKey: 'parcoursId' })

// ParcoursChoisi - PrerequisParcoursChoisi
ParcoursChoisi.hasMany(PrerequisParcoursChoisi, { foreignKey: 'parcoursChoisiId', as: 'prerequisParcoursChoisis' })
PrerequisParcoursChoisi.belongsTo(ParcoursChoisi, { as: 'parcoursChoisi', foreignKey: 'parcoursChoisiId' })

// PrerequisParcours - PrerequisParcoursChoisi
// PrerequisParcours.hasMany(PrerequisParcoursChoisi, { foreignKey: 'parcoursChoisiId', as: 'prerequisParcoursChoisis' })
PrerequisParcoursChoisi.belongsTo(PrerequisParcours, { as: 'prerequisParcours', foreignKey: 'prerequisParcoursId' })

// ParcoursChoisi - DemandeInscription
DemandeInscription.hasMany(ParcoursChoisi, { foreignKey: 'demandeInscriptionId', as: 'parcoursChoisis'})
ParcoursChoisi.belongsTo(DemandeInscription, { foreignKey: 'demandeInscriptionId', as: 'parcoursChoisi' })

// DemandeInscription - ReponseInscription
ReponseInscription.belongsTo(DemandeInscription, { foreignKey: 'demandeInscriptionId', as: 'demandeInscription' })
DemandeInscription.hasOne(ReponseInscription, { foreignKey: 'demandeInscriptionId', as: 'reponseInscription' })

// DemandeInscription - PreInscription
PreInscription.belongsTo(DemandeInscription, { foreignKey: 'demandeInscriptionId', as: 'demandeInscription' })
DemandeInscription.hasOne(PreInscription, { foreignKey: 'demandeInscriptionId', as: 'preInscription' })

// PreInscription - Utilisateur (traitePar)
Utilisateur.hasMany(PreInscription, { foreignKey: 'traiteParId', as: 'preInscriptionsTraitees' })
PreInscription.belongsTo(Utilisateur, { foreignKey: 'traiteParId', as: 'traitePar' })

// DemandeInscription - Utilisateur
Utilisateur.hasMany(DemandeInscription, { foreignKey: 'utilisateurId', as: 'demandesInscription' })
DemandeInscription.belongsTo(Utilisateur, { foreignKey: 'utilisateurId', as: 'utilisateur' })

// DemandeInscription - Cours
Cours.belongsToMany(DemandeInscription, { through: DemandeInscriptionCours, as: 'demandesInscription', foreignKey: 'coursId' })
DemandeInscription.belongsToMany(Cours, { through: DemandeInscriptionCours, as: 'cours', foreignKey: 'demandeInscriptionId' })
Cours.hasMany(DemandeInscriptionCours, { foreignKey: 'coursId', as: 'coursChoisis' });
DemandeInscriptionCours.belongsTo(Cours, { foreignKey: 'coursId', as: 'cours' });
DemandeInscription.hasMany(DemandeInscriptionCours, { foreignKey: 'demandeInscriptionId', as: 'coursChoisis' });
DemandeInscriptionCours.belongsTo(DemandeInscription, { foreignKey: 'demandeInscriptionId', as: 'demandeInscription' });

// DemandeInscription - Session
Session.hasMany(DemandeInscription, { foreignKey: 'sessionId', as: 'demandesInscription' })
DemandeInscription.belongsTo(Session, { foreignKey: 'sessionId', as: 'session' })

// DemandeInscription - EtapeInscription
EtapeInscription.hasMany(DemandeInscription, { foreignKey: 'etapeInscriptionId', as: 'demandesInscriptionEtape' })
DemandeInscription.belongsTo(EtapeInscription, { foreignKey: 'etapeInscriptionId', as: 'etapeInscription' })

// ReponseInscription - Utilisateur
Utilisateur.hasMany(ReponseInscription, { foreignKey: 'utilisateurId', as: 'reponsesInscription' })
ReponseInscription.belongsTo(Utilisateur, { foreignKey: 'utilisateurId', as: 'utilisateur' })

// FraisInscription - Session
Session.hasMany(FraisInscription, { foreignKey: 'sessionId', as: 'fraisInscription' })
FraisInscription.belongsTo(Session, { foreignKey: 'sessionId', as: 'session' })

// FraisScolarite - Session (paramétrage des frais de scolarité par session, A2)
Session.hasMany(FraisScolarite, { foreignKey: 'sessionId', as: 'fraisScolarite' })
FraisScolarite.belongsTo(Session, { foreignKey: 'sessionId', as: 'session' })

// FraisParcours - Parcours
Parcours.hasMany(FraisParcours, { foreignKey: 'parcoursId', as: 'fraisParcours' })
FraisParcours.belongsTo(Parcours, { as: 'parcours', foreignKey: 'parcoursId' })

// FraisParcours - NiveauEtude
NiveauEtude.hasMany(FraisParcours, { foreignKey: 'niveauEtudeId', as: 'fraisParcours' })
FraisParcours.belongsTo(NiveauEtude, { as: 'niveauEtude', foreignKey: 'niveauEtudeId' })

// FraisParcours - AnneeAcademique
AnneeAcademique.hasMany(FraisParcours, { foreignKey: 'anneeAcademiqueId', as: 'fraisParcours' })
FraisParcours.belongsTo(AnneeAcademique, { as: 'anneeAcademique', foreignKey: 'anneeAcademiqueId' })

// ReductionFrais - FraisParcours
FraisParcours.hasMany(ReductionFrais, { foreignKey: 'fraisParcoursId', as: 'reductions' })
ReductionFrais.belongsTo(FraisParcours, { as: 'fraisParcours', foreignKey: 'fraisParcoursId' })

// PenaliteRetard - FraisParcours
FraisParcours.hasMany(PenaliteRetard, { foreignKey: 'fraisParcoursId', as: 'penalites' })
PenaliteRetard.belongsTo(FraisParcours, { as: 'fraisParcours', foreignKey: 'fraisParcoursId' })

// DossierInscription - Session
Session.hasMany(DossierInscription, { foreignKey: 'sessionId', as: 'dossiersInscription' })
DossierInscription.belongsTo(Session, { foreignKey: 'sessionId', as: 'session' })

// PaiementInscription - Utilisateur
Utilisateur.hasMany(PaiementInscription, { foreignKey: 'utilisateurId', as: 'paiementsInscription' })
PaiementInscription.belongsTo(Utilisateur, { foreignKey: 'utilisateurId', as: 'utilisateur' })

// PaiementInscription - DemandeInscription
DemandeInscription.hasMany(PaiementInscription, { sourceKey: 'matricule', foreignKey: 'matriculeInscription', as: 'paiementsInscription' })
PaiementInscription.belongsTo(DemandeInscription, { targetKey: 'matricule', foreignKey: 'matriculeInscription', as: 'demandeInscription' })

// DemandeInscription - DossierInscription
DossierInscription.belongsToMany(DemandeInscription, { through: DemandeInscriptionDossier, as: 'demandesInscription', foreignKey: 'dossierId' })
DemandeInscription.belongsToMany(DossierInscription, { through: DemandeInscriptionDossier, as: 'dossiersInscription', foreignKey: 'demandeId' })
DossierInscription.hasMany(DemandeInscriptionDossier, { foreignKey: 'dossierId', as: 'dossiersDemande' });
DemandeInscriptionDossier.belongsTo(DossierInscription, { foreignKey: 'dossierId', as: 'dossierInscription' });
DemandeInscription.hasMany(DemandeInscriptionDossier, { foreignKey: 'demandeId', as: 'dossiersDemande' });
DemandeInscriptionDossier.belongsTo(DemandeInscription, { foreignKey: 'demandeId', as: 'demandeInscription' });

// DemandeInscription - ComiteVote
DemandeInscription.hasMany(ComiteVote, { foreignKey: 'demandeInscriptionId', as: 'comiteVotes' });
ComiteVote.belongsTo(DemandeInscription, { foreignKey: 'demandeInscriptionId', as: 'demandeInscription' });

// Utilisateur - ComiteVote (membre du comité)
Utilisateur.hasMany(ComiteVote, { foreignKey: 'membreId', as: 'comiteVotes' });
ComiteVote.belongsTo(Utilisateur, { foreignKey: 'membreId', as: 'membre' });

// CursusApprenant - Utilisateur
Utilisateur.hasMany(CursusApprenant, { foreignKey: 'utilisateurId', as: 'cursusApprenant' })
CursusApprenant.belongsTo(Utilisateur, { foreignKey: 'utilisateurId', as: 'utilisateur' })

// CursusApprenant - Etablissement
CursusApprenant.belongsTo(Etablissement, { foreignKey: 'etablissementId', as: 'etablissement' })

// CursusApprenant - Parcours
Parcours.hasMany(CursusApprenant, { foreignKey: 'parcoursId', as: 'cursusApprenant' })
CursusApprenant.belongsTo(Parcours, { foreignKey: 'parcoursId', as: 'parcours' })

// CursusApprenant - NiveauEtude
NiveauEtude.hasMany(CursusApprenant, { foreignKey: 'niveauEtudeId', as: 'cursusApprenant' })
CursusApprenant.belongsTo(NiveauEtude, { foreignKey: 'niveauEtudeId', as: 'niveauEtude' })

// CursusApprenant - Classe
Classe.hasMany(CursusApprenant, { foreignKey: 'classeId', as: 'cursusApprenant' })
CursusApprenant.belongsTo(Classe, { foreignKey: 'classeId', as: 'classe' })

// CursusApprenant - AnneeAcademique
AnneeAcademique.hasMany(CursusApprenant, { foreignKey: 'anneeAcademiqueId', as: 'cursusApprenant' })
CursusApprenant.belongsTo(AnneeAcademique, { foreignKey: 'anneeAcademiqueId', as: 'anneeAcademique' })

// CursusApprenant - DemandeInscription
DemandeInscription.hasOne(CursusApprenant, { foreignKey: 'demandeInscriptionId', as: 'cursusApprenant' })
CursusApprenant.belongsTo(DemandeInscription, { foreignKey: 'demandeInscriptionId', as: 'demandeInscription' })

// SemestreAcademique - Parcours / AnneeAcademique
Parcours.hasMany(SemestreAcademique, { foreignKey: 'parcoursId', as: 'semestresAcademiques' })
SemestreAcademique.belongsTo(Parcours, { foreignKey: 'parcoursId', as: 'parcours' })
AnneeAcademique.hasMany(SemestreAcademique, { foreignKey: 'anneeAcademiqueId', as: 'semestresAcademiques' })
SemestreAcademique.belongsTo(AnneeAcademique, { foreignKey: 'anneeAcademiqueId', as: 'anneeAcademique' })

// CoursParticipant - Cours
Cours.hasMany(CoursParticipant, { foreignKey: 'coursId', as: 'coursParticipants' })
CoursParticipant.belongsTo(Cours, { foreignKey: 'coursId', as: 'cours' })

// CoursParticipant - Utilisateur
Utilisateur.hasMany(CoursParticipant, { foreignKey: 'utilisateurId', as: 'coursParticipants' })
CoursParticipant.belongsTo(Utilisateur, { foreignKey: 'utilisateurId', as: 'utilisateur' })

// CoursParticipant - CursusApprenant
CursusApprenant.hasMany(CoursParticipant, { foreignKey: 'cursusApprenantId', as: 'coursParticipants' })
CoursParticipant.belongsTo(CursusApprenant, { foreignKey: 'cursusApprenantId', as: 'cursusApprenant' })

// Cours - Enseignant
Enseignant.hasMany(Cours, { foreignKey: 'enseignantId', as: 'cours' })
Cours.belongsTo(Enseignant, { as: 'enseignant', foreignKey: 'enseignantId' })

// Cours - ChapitreCours
Cours.hasMany(ChapitreCours, { foreignKey: 'coursId', as: 'chapitresCours' })
ChapitreCours.belongsTo(Cours, { as: 'cours', foreignKey: 'coursId' })

// ChapitreCours - Ressource
ChapitreCours.hasMany(Ressource, { foreignKey: 'chapitreCoursId', as: 'ressources' })
Ressource.belongsTo(ChapitreCours, { as: 'chapitreCours', foreignKey: 'chapitreCoursId' })

// Ressource - FichierRessource
Ressource.hasMany(FichierRessource, { foreignKey: 'ressourceId', as: 'fichiersRessource' })
FichierRessource.belongsTo(Ressource, { as: 'ressource', foreignKey: 'ressourceId' })

// Cours - Seance
Cours.hasMany(Seance, { foreignKey: 'coursId', as: 'seances' })
Seance.belongsTo(Cours, { as: 'cours', foreignKey: 'coursId' })

// Etablissement - Seance
Etablissement.hasMany(Seance, { foreignKey: 'etablissementId', as: 'seances' })
Seance.belongsTo(Etablissement, { as: 'etablissement', foreignKey: 'etablissementId' })

// Enseignant - Seance
Enseignant.hasMany(Seance, { foreignKey: 'enseignantId', as: 'seances' })
Seance.belongsTo(Enseignant, { as: 'enseignant', foreignKey: 'enseignantId' })

// SalleDeClasse - Seance
SalleDeClasse.hasMany(Seance, { foreignKey: 'salleDeClasseId', as: 'seances' })
Seance.belongsTo(SalleDeClasse, { as: 'salleDeClasse', foreignKey: 'salleDeClasseId' })

// Creneau - Seance (créneau horaire → séances/affectations)
Creneau.hasMany(Seance, { foreignKey: 'creneauId', as: 'seances' })
Seance.belongsTo(Creneau, { as: 'creneau', foreignKey: 'creneauId' })

// Classe (groupe) - Seance
Classe.hasMany(Seance, { foreignKey: 'classeGroupeId', as: 'seancesClasseGroupe' })
Seance.belongsTo(Classe, { as: 'classeGroupe', foreignKey: 'classeGroupeId' })

// NiveauEtude - Seance
NiveauEtude.hasMany(Seance, { foreignKey: 'niveauEtudeId', as: 'seances' })
Seance.belongsTo(NiveauEtude, { as: 'niveauEtude', foreignKey: 'niveauEtudeId' })

// Parcours - Seance
Parcours.hasMany(Seance, { foreignKey: 'parcoursId', as: 'seances' })
Seance.belongsTo(Parcours, { as: 'parcours', foreignKey: 'parcoursId' })

// AnneeAcademique - Seance
AnneeAcademique.hasMany(Seance, { foreignKey: 'anneeAcademiqueId', as: 'seances' })
Seance.belongsTo(AnneeAcademique, { as: 'anneeAcademique', foreignKey: 'anneeAcademiqueId' })

// SemestreAcademique - Seance
SemestreAcademique.hasMany(Seance, { foreignKey: 'semestreAcademiqueId', as: 'seances' })
Seance.belongsTo(SemestreAcademique, { as: 'semestreAcademique', foreignKey: 'semestreAcademiqueId' })

// AffectationSalleClasse - Salle
SalleDeClasse.hasMany(AffectationSalleClasse, { foreignKey: 'salleId', as: 'affectationsSallesClasses' })
AffectationSalleClasse.belongsTo(SalleDeClasse, { as: 'salle', foreignKey: 'salleId' })

// AffectationSalleClasse - Classe
Classe.hasMany(AffectationSalleClasse, { foreignKey: 'classeId', as: 'affectationsSallesClasses' })
AffectationSalleClasse.belongsTo(Classe, { as: 'classe', foreignKey: 'classeId' })

// AffectationSalleClasse - AnneeAcademique
AnneeAcademique.hasMany(AffectationSalleClasse, { foreignKey: 'anneeAcademiqueId', as: 'affectationsSallesClasses' })
AffectationSalleClasse.belongsTo(AnneeAcademique, { as: 'anneeAcademique', foreignKey: 'anneeAcademiqueId' })

// Creneau - Etablissement
Etablissement.hasMany(Creneau, { foreignKey: 'etablissementId', as: 'creneaux' })
Creneau.belongsTo(Etablissement, { as: 'etablissement', foreignKey: 'etablissementId' })

// AffectationSalleClasse - Etablissement
Etablissement.hasMany(AffectationSalleClasse, { foreignKey: 'etablissementId', as: 'affectationsSallesClasses' })
AffectationSalleClasse.belongsTo(Etablissement, { as: 'etablissement', foreignKey: 'etablissementId' })

// Cours - ListePresence
Cours.hasMany(ListePresence, { foreignKey: 'coursId', as: 'listesPresences' })
ListePresence.belongsTo(Cours, { as: 'cours', foreignKey: 'coursId' })

// Enseignant - ListePresence
Enseignant.hasMany(ListePresence, { foreignKey: 'enseignantId', as: 'listesPresences' })
ListePresence.belongsTo(Enseignant, { as: 'enseignant', foreignKey: 'enseignantId' })

Parcours.hasMany(ListePresence, { foreignKey: 'parcoursId', as: 'listesPresences' })
ListePresence.belongsTo(Parcours, { as: 'parcours', foreignKey: 'parcoursId' })
NiveauEtude.hasMany(ListePresence, { foreignKey: 'niveauEtudeId', as: 'listesPresences' })
ListePresence.belongsTo(NiveauEtude, { as: 'niveauEtude', foreignKey: 'niveauEtudeId' })
Etablissement.hasMany(ListePresence, { foreignKey: 'etablissementId', as: 'listesPresences' })
ListePresence.belongsTo(Etablissement, { as: 'etablissement', foreignKey: 'etablissementId' })

// ListePresence - Presence
ListePresence.hasMany(Presence, { foreignKey: 'listePresenceId', as: 'presences' })
Presence.belongsTo(ListePresence, { as: 'listePresence', foreignKey: 'listePresenceId' })

// Presence - PresenceCoursParticipant
Presence.hasMany(PresenceCoursParticipant, { foreignKey: 'presenceId', as: 'presencesCoursParticipants' })
PresenceCoursParticipant.belongsTo(Presence, { as: 'presence', foreignKey: 'presenceId' })

// CoursParticipant - PresenceCoursParticipant
CoursParticipant.hasMany(PresenceCoursParticipant, { foreignKey: 'coursParticipantId', as: 'presencesCoursParticipants' })
PresenceCoursParticipant.belongsTo(CoursParticipant, { as: 'coursParticipant', foreignKey: 'coursParticipantId' })

// Cours - CahierDeTexte
Cours.hasMany(CahierDeTexte, { foreignKey: 'coursId', as: 'cahiersDeTexte' })
CahierDeTexte.belongsTo(Cours, { as: 'cours', foreignKey: 'coursId' })

// Enseignant - CahierDeTexte
Enseignant.hasMany(CahierDeTexte, { foreignKey: 'enseignantId', as: 'cahiersDeTexte' })
CahierDeTexte.belongsTo(Enseignant, { as: 'enseignant', foreignKey: 'enseignantId' })

Parcours.hasMany(CahierDeTexte, { foreignKey: 'parcoursId', as: 'cahiersDeTexte' })
CahierDeTexte.belongsTo(Parcours, { as: 'parcours', foreignKey: 'parcoursId' })
NiveauEtude.hasMany(CahierDeTexte, { foreignKey: 'niveauEtudeId', as: 'cahiersDeTexte' })
CahierDeTexte.belongsTo(NiveauEtude, { as: 'niveauEtude', foreignKey: 'niveauEtudeId' })
Classe.hasMany(CahierDeTexte, { foreignKey: 'classeId', as: 'cahiersDeTexte' })
CahierDeTexte.belongsTo(Classe, { as: 'classe', foreignKey: 'classeId' })
Etablissement.hasMany(CahierDeTexte, { foreignKey: 'etablissementId', as: 'cahiersDeTexte' })
CahierDeTexte.belongsTo(Etablissement, { as: 'etablissement', foreignKey: 'etablissementId' })

// CahierDeTexte - BlocCahierDeTexte
CahierDeTexte.hasMany(BlocCahierDeTexte, { foreignKey: 'cahierDeTexteId', as: 'blocsCahierDeTexte' })
BlocCahierDeTexte.belongsTo(CahierDeTexte, { as: 'cahierDeTexte', foreignKey: 'cahierDeTexteId' })

// TypeNoteEvaluation - ListeNoteEvaluation
TypeNoteEvaluation.hasMany(ListeNoteEvaluation, { foreignKey: 'typeNoteEvaluationId', as: 'listesNotesEvaluation' })
ListeNoteEvaluation.belongsTo(TypeNoteEvaluation, { as: 'typeNoteEvaluation', foreignKey: 'typeNoteEvaluationId' })

// Cours - TypeNoteEvaluation (via ListeNoteEvaluation - already via ListeNoteEvaluation)
// Cours - ListeNoteEvaluation
Cours.hasMany(ListeNoteEvaluation, { foreignKey: 'coursId', as: 'listesNotesEvaluation' })
ListeNoteEvaluation.belongsTo(Cours, { as: 'cours', foreignKey: 'coursId' })

// ListeNoteEvaluation - NoteEvaluation
ListeNoteEvaluation.hasMany(NoteEvaluation, { foreignKey: 'listeNoteEvaluationId', as: 'notesEvaluation' })
NoteEvaluation.belongsTo(ListeNoteEvaluation, { as: 'listeNoteEvaluation', foreignKey: 'listeNoteEvaluationId' })

// AnneeAcademique - ListeNoteEvaluation
AnneeAcademique.hasMany(ListeNoteEvaluation, { foreignKey: 'anneeAcademiqueId', as: 'listesNotesEvaluation' })
ListeNoteEvaluation.belongsTo(AnneeAcademique, { as: 'anneeAcademique', foreignKey: 'anneeAcademiqueId' })

// Enseignant - ListeNoteEvaluation
Enseignant.hasMany(ListeNoteEvaluation, { foreignKey: 'enseignantId', as: 'listesNotesEvaluation' })
ListeNoteEvaluation.belongsTo(Enseignant, { as: 'enseignant', foreignKey: 'enseignantId' })

// CoursParticipant - NoteEvaluation
CoursParticipant.hasMany(NoteEvaluation, { foreignKey: 'coursParticipantId', as: 'notesEvaluation' })
NoteEvaluation.belongsTo(CoursParticipant, { as: 'coursParticipant', foreignKey: 'coursParticipantId' })

// Utilisateur - Pointage
Utilisateur.hasMany(Pointage, { foreignKey: 'utilisateurId', as: 'pointages' })
Pointage.belongsTo(Utilisateur, { as: 'utilisateur', foreignKey: 'utilisateurId' })
Pointage.hasMany(PointageScan, { as: 'scans', foreignKey: 'pointageId' })
PointageScan.belongsTo(Pointage, { as: 'pointage', foreignKey: 'pointageId' })

SeancePointage.belongsTo(Seance, { as: 'seance', foreignKey: 'seanceId' })
SeancePointage.belongsTo(Utilisateur, { as: 'utilisateur', foreignKey: 'utilisateurId' })
SeancePointage.belongsTo(Etablissement, { as: 'etablissement', foreignKey: 'etablissementId' })

// Quitus - PaiementInscription
Quitus.belongsTo(PaiementInscription, { foreignKey: 'paiementInscriptionId', as: 'paiementInscription' })
PaiementInscription.hasOne(Quitus, { foreignKey: 'paiementInscriptionId', as: 'quitus' })
Quitus.belongsTo(DossierEtudiant, { foreignKey: 'dossierEtudiantId', as: 'dossierEtudiant' })
DossierEtudiant.hasMany(Quitus, { foreignKey: 'dossierEtudiantId', as: 'quitusDefinitifs' })
Quitus.belongsTo(Utilisateur, { foreignKey: 'emisParUtilisateurId', as: 'emisPar' })
Utilisateur.hasMany(Quitus, { foreignKey: 'emisParUtilisateurId', as: 'quitusEmis' })

// DossierEtudiant - Utilisateur
Utilisateur.hasMany(DossierEtudiant, { foreignKey: 'utilisateurId', as: 'dossiersEtudiants' })
DossierEtudiant.belongsTo(Utilisateur, { foreignKey: 'utilisateurId', as: 'utilisateur' })
DossierEtudiant.belongsTo(Etablissement, { foreignKey: 'etablissementId', as: 'etablissement' })

// DossierEtudiant - Echeance
DossierEtudiant.hasMany(Echeance, { foreignKey: 'dossierEtudiantId', as: 'echeances' })
Echeance.belongsTo(DossierEtudiant, { foreignKey: 'dossierEtudiantId', as: 'dossierEtudiant' })

// Configuration des échéanciers et obligations financières générées.
AnneeAcademique.hasMany(Echeancier, { foreignKey: 'anneeAcademiqueId', as: 'echeanciers' })
Echeancier.belongsTo(AnneeAcademique, { foreignKey: 'anneeAcademiqueId', as: 'anneeAcademique' })
Echeancier.hasMany(EcheancierLigne, { foreignKey: 'echeancierId', as: 'lignes' })
EcheancierLigne.belongsTo(Echeancier, { foreignKey: 'echeancierId', as: 'echeancier' })
Echeancier.hasMany(EcheancierVersion, { foreignKey: 'echeancierId', as: 'versions' })
EcheancierVersion.belongsTo(Echeancier, { foreignKey: 'echeancierId', as: 'echeancier' })
NiveauEtude.hasMany(EcheancierLigne, { foreignKey: 'niveauEtudeId', as: 'lignesEcheancier' })
EcheancierLigne.belongsTo(NiveauEtude, { foreignKey: 'niveauEtudeId', as: 'niveauEtude' })
Echeancier.hasMany(EcheancierAffectation, { foreignKey: 'echeancierId', as: 'affectations' })
EcheancierAffectation.belongsTo(Echeancier, { foreignKey: 'echeancierId', as: 'echeancier' })
DossierEtudiant.hasMany(EcheancierAffectation, { foreignKey: 'dossierEtudiantId', as: 'affectationsEcheancier' })
EcheancierAffectation.belongsTo(DossierEtudiant, { foreignKey: 'dossierEtudiantId', as: 'dossierEtudiant' })
EcheancierAffectation.hasMany(Echeance, { foreignKey: 'echeancierAffectationId', as: 'echeances' })
Echeance.belongsTo(EcheancierAffectation, { foreignKey: 'echeancierAffectationId', as: 'echeancierAffectation' })
NiveauEtude.hasMany(MessageVocal, { foreignKey: 'niveauEtudeId', as: 'messagesVocaux' })
MessageVocal.belongsTo(NiveauEtude, { foreignKey: 'niveauEtudeId', as: 'niveauEtude' })
MessageVocal.hasMany(MessageVocalVersion, { foreignKey: 'messageVocalId', as: 'versions' })
MessageVocalVersion.belongsTo(MessageVocal, { foreignKey: 'messageVocalId', as: 'messageVocal' })
DossierEtudiant.hasMany(DiffusionVocale, { foreignKey: 'dossierEtudiantId', as: 'diffusionsVocales' })
DiffusionVocale.belongsTo(DossierEtudiant, { foreignKey: 'dossierEtudiantId', as: 'dossierEtudiant' })

// DossierEtudiant - CoursParticipant (via utilisateurId)
DossierEtudiant.hasMany(CoursParticipant, { foreignKey: 'utilisateurId', as: 'coursParticipants' })

// Bordereau - Echeance
Echeance.hasMany(Bordereau, { foreignKey: 'echeanceId', as: 'bordereaux' })
Bordereau.belongsTo(Echeance, { foreignKey: 'echeanceId', as: 'echeance' })

// Bordereau - Utilisateur (soumis par)
Utilisateur.hasMany(Bordereau, { foreignKey: 'utilisateurId', as: 'bordereaux' })
Bordereau.belongsTo(Utilisateur, { foreignKey: 'utilisateurId', as: 'utilisateur' })

// Bordereau - Utilisateur (validé par)
Utilisateur.hasMany(Bordereau, { foreignKey: 'valideParId', as: 'bordereauxValides' })
Bordereau.belongsTo(Utilisateur, { foreignKey: 'valideParId', as: 'validePar' })
Utilisateur.hasMany(Bordereau, { foreignKey: 'saisiParId', as: 'bordereauxSaisis' })
Bordereau.belongsTo(Utilisateur, { foreignKey: 'saisiParId', as: 'saisiPar' })

// Bordereau - Quitus
Bordereau.hasOne(Quitus, { foreignKey: 'bordereauId', as: 'quitus' })
Quitus.belongsTo(Bordereau, { foreignKey: 'bordereauId', as: 'bordereau' })

// Bordereau - TypeOperationBordereau
Bordereau.belongsTo(TypeOperationBordereau, { foreignKey: 'typeOperationId', as: 'typeOperation' })
TypeOperationBordereau.hasMany(Bordereau, { foreignKey: 'typeOperationId', as: 'bordereaux' })

// ---- New LMD / Évaluation Avancée Associations ----

import { Ecue } from "./Ecue";
import { Mcc } from "./Mcc";
import { RegleEvaluation } from "./RegleEvaluation";
import { SessionExamen } from "./SessionExamen";
import { SessionExamenClasse } from "./SessionExamenClasse";
import { Absence } from "./Absence";
import { Equivalence } from "./Equivalence";
import { Dispense } from "./Dispense";

Ecue.hasMany(ListeNoteEvaluation, { foreignKey: 'ecueId', as: 'listesNotesEvaluation' })
ListeNoteEvaluation.belongsTo(Ecue, { as: 'ecue', foreignKey: 'ecueId' })

// Mcc - Cours
Cours.hasMany(Mcc, { foreignKey: 'coursId', as: 'mccs' })
Mcc.belongsTo(Cours, { as: 'cours', foreignKey: 'coursId' })

// Ecue - Cours (ECUE appartient à une UE qui est un Cours)
Cours.hasMany(Ecue, { foreignKey: 'coursId', as: 'ecues' })
Ecue.belongsTo(Cours, { as: 'cours', foreignKey: 'coursId' })

// Ecue - Enseignant
Ecue.belongsTo(Enseignant, { as: 'enseignant', foreignKey: 'enseignantId' })
Enseignant.hasMany(Ecue, { foreignKey: 'enseignantId', as: 'ecues' })

// Mcc - Ecue
Ecue.hasMany(Mcc, { foreignKey: 'ecueId', as: 'mccs' })
Mcc.belongsTo(Ecue, { as: 'ecue', foreignKey: 'ecueId' })

// RegleEvaluation - Parcours
Parcours.hasMany(RegleEvaluation, { foreignKey: 'parcoursId', as: 'reglesEvaluation' })
RegleEvaluation.belongsTo(Parcours, { as: 'parcours', foreignKey: 'parcoursId' })

// SessionExamen - Classe
Classe.hasMany(SessionExamen, { foreignKey: 'classeId', as: 'sessionsExamen' })
SessionExamen.belongsTo(Classe, { as: 'classe', foreignKey: 'classeId' })

// SessionExamen - AnneeAcademique
AnneeAcademique.hasMany(SessionExamen, { foreignKey: 'anneeAcademiqueId', as: 'sessionsExamen' })
SessionExamen.belongsTo(AnneeAcademique, { as: 'anneeAcademique', foreignKey: 'anneeAcademiqueId' })
SessionExamen.belongsToMany(Classe, {
  as: 'classesCibles',
  through: SessionExamenClasse,
  foreignKey: 'sessionExamenId',
  otherKey: 'classeId'
})
Classe.belongsToMany(SessionExamen, {
  as: 'sessionsExamensCibles',
  through: SessionExamenClasse,
  foreignKey: 'classeId',
  otherKey: 'sessionExamenId'
})

// Absence - NoteEvaluation
NoteEvaluation.hasOne(Absence, { foreignKey: 'noteEvaluationId', as: 'absence' })
Absence.belongsTo(NoteEvaluation, { as: 'noteEvaluation', foreignKey: 'noteEvaluationId' })

// Equivalence - CursusApprenant
CursusApprenant.hasMany(Equivalence, { foreignKey: 'cursusApprenantId', as: 'equivalences' })
Equivalence.belongsTo(CursusApprenant, { as: 'cursusApprenant', foreignKey: 'cursusApprenantId' })

// Equivalence - Cours
Cours.hasMany(Equivalence, { foreignKey: 'coursDestinationId', as: 'equivalences' })
Equivalence.belongsTo(Cours, { as: 'coursDestination', foreignKey: 'coursDestinationId' })

// Equivalence - Utilisateur (validePar)
Utilisateur.hasMany(Equivalence, { foreignKey: 'validePar', as: 'equivalencesValidees' })
Equivalence.belongsTo(Utilisateur, { as: 'valideParUtilisateur', foreignKey: 'validePar' })

// Dispense - CursusApprenant
CursusApprenant.hasMany(Dispense, { foreignKey: 'cursusApprenantId', as: 'dispenses' })
Dispense.belongsTo(CursusApprenant, { as: 'cursusApprenant', foreignKey: 'cursusApprenantId' })

// Dispense - Cours
Cours.hasMany(Dispense, { foreignKey: 'coursId', as: 'dispenses' })
Dispense.belongsTo(Cours, { as: 'cours', foreignKey: 'coursId' })

// Dispense - Utilisateur (validePar)
Utilisateur.hasMany(Dispense, { foreignKey: 'validePar', as: 'dispensesValidees' })
Dispense.belongsTo(Utilisateur, { as: 'valideParUtilisateur', foreignKey: 'validePar' })

// RattrapageInscription

CoursParticipant.hasMany(RattrapageInscription, { foreignKey: 'coursParticipantId', as: 'rattrapagesInscription' })
RattrapageInscription.belongsTo(CoursParticipant, { as: 'coursParticipant', foreignKey: 'coursParticipantId' })

Cours.hasMany(RattrapageInscription, { foreignKey: 'coursId', as: 'rattrapagesInscription' })
RattrapageInscription.belongsTo(Cours, { as: 'cours', foreignKey: 'coursId' })

SessionExamen.hasMany(RattrapageInscription, { foreignKey: 'sessionExamenId', as: 'rattrapagesInscription' })
RattrapageInscription.belongsTo(SessionExamen, { as: 'sessionExamen', foreignKey: 'sessionExamenId' })

// RattrapageInscription - Utilisateur (demandeur : étudiant ayant soumis la demande)
Utilisateur.hasMany(RattrapageInscription, { foreignKey: 'demandePar', as: 'rattrapagesDemandes' })
RattrapageInscription.belongsTo(Utilisateur, { foreignKey: 'demandePar', as: 'demandeur' })

// RattrapageInscription - Bordereau (paiementId : bordereau de paiement lié à la demande)
Bordereau.hasOne(RattrapageInscription, { foreignKey: 'paiementId', as: 'rattrapage' })
RattrapageInscription.belongsTo(Bordereau, { foreignKey: 'paiementId', as: 'bordereau' })

// ---- Rattrapage : workflow officiel (session, classes, pièces justificatives, comité) ----

// RattrapageSession - AnneeAcademique
AnneeAcademique.hasMany(RattrapageSession, { foreignKey: 'anneeAcademiqueId', as: 'rattrapagesSessions' })
RattrapageSession.belongsTo(AnneeAcademique, { as: 'anneeAcademique', foreignKey: 'anneeAcademiqueId' })

// RattrapageSession - Classes concernées (pivot RattrapageSessionClasse)
RattrapageSession.hasMany(RattrapageSessionClasse, { foreignKey: 'rattrapageSessionId', as: 'classes', onDelete: 'CASCADE' })
RattrapageSessionClasse.belongsTo(RattrapageSession, { as: 'rattrapageSession', foreignKey: 'rattrapageSessionId', onDelete: 'CASCADE' })
Classe.hasMany(RattrapageSessionClasse, { foreignKey: 'classeId', as: 'sessionsRattrapageClasses' })
RattrapageSessionClasse.belongsTo(Classe, { as: 'classe', foreignKey: 'classeId', onDelete: 'CASCADE' })

// RattrapageSession - Pièces justificatives requises
RattrapageSession.hasMany(RattrapageDocumentRequis, { foreignKey: 'rattrapageSessionId', as: 'documentsRequis', onDelete: 'CASCADE' })
RattrapageDocumentRequis.belongsTo(RattrapageSession, { as: 'rattrapageSession', foreignKey: 'rattrapageSessionId', onDelete: 'CASCADE' })

// RattrapageInscription - RattrapagePlanning (affectation après validation comité)
RattrapageInscription.belongsTo(RattrapagePlanning, { as: 'planning', foreignKey: 'planningId', onDelete: 'SET NULL' })

// RattrapageInscription - RattrapageSession
RattrapageSession.hasMany(RattrapageInscription, { foreignKey: 'rattrapageSessionId', as: 'inscriptions' })
RattrapageInscription.belongsTo(RattrapageSession, { as: 'rattrapageSession', foreignKey: 'rattrapageSessionId', onDelete: 'SET NULL' })

// RattrapageInscription - Bordereau (bordereauId : bordereau de paiement téléversé par l'étudiant)
Bordereau.hasMany(RattrapageInscription, { foreignKey: 'bordereauId', as: 'rattrapagesInscriptions' })
RattrapageInscription.belongsTo(Bordereau, { foreignKey: 'bordereauId', as: 'bordereauDepose', onDelete: 'SET NULL' })

// RattrapageInscription - Documents déposés
RattrapageInscription.hasMany(RattrapageDocumentDepose, { foreignKey: 'rattrapageInscriptionId', as: 'documentsDeposes', onDelete: 'CASCADE' })
RattrapageDocumentDepose.belongsTo(RattrapageInscription, { as: 'rattrapageInscription', foreignKey: 'rattrapageInscriptionId', onDelete: 'CASCADE' })

// RattrapageDocumentRequis - RattrapageDocumentDepose
RattrapageDocumentRequis.hasMany(RattrapageDocumentDepose, { foreignKey: 'documentRequisId', as: 'documentsDeposes', onDelete: 'CASCADE' })
RattrapageDocumentDepose.belongsTo(RattrapageDocumentRequis, { as: 'documentRequis', foreignKey: 'documentRequisId', onDelete: 'CASCADE' })

// RattrapageInscription - RattrapageComiteVote (validation collégiale)
RattrapageInscription.hasMany(RattrapageComiteVote, { foreignKey: 'rattrapageInscriptionId', as: 'comiteVotes', onDelete: 'CASCADE' })
RattrapageComiteVote.belongsTo(RattrapageInscription, { as: 'rattrapageInscription', foreignKey: 'rattrapageInscriptionId', onDelete: 'CASCADE' })

// Utilisateur - RattrapageComiteVote (membre du comité)
Utilisateur.hasMany(RattrapageComiteVote, { foreignKey: 'membreId', as: 'comiteVotesRattrapage' })
RattrapageComiteVote.belongsTo(Utilisateur, { foreignKey: 'membreId', as: 'membre' })

// RattrapageInscription - Enseignant (enseignantGradientId : correcteur assigné pour la session)
Enseignant.hasMany(RattrapageInscription, { foreignKey: 'enseignantGradientId', as: 'rattrapagesInscriptionEnseignant' })
RattrapageInscription.belongsTo(Enseignant, { as: 'enseignantGradient', foreignKey: 'enseignantGradientId' })

// Rattrapage - Planning, Enseignant, Note
RattrapageSession.hasMany(RattrapagePlanning, { foreignKey: 'rattrapageSessionId', as: 'planning', onDelete: 'CASCADE' })
RattrapagePlanning.belongsTo(RattrapageSession, { as: 'rattrapageSession', foreignKey: 'rattrapageSessionId', onDelete: 'CASCADE' })

// RattrapagePlanning - Classe (filière concernée par ce samedi)
Classe.hasMany(RattrapagePlanning, { foreignKey: 'classeId', as: 'planningRattrapage' })
RattrapagePlanning.belongsTo(Classe, { as: 'classe', foreignKey: 'classeId', onDelete: 'CASCADE' })

// RattrapagePlanning - SalleDeClasse
SalleDeClasse.hasMany(RattrapagePlanning, { foreignKey: 'salleId', as: 'planningRattrapage' })
RattrapagePlanning.belongsTo(SalleDeClasse, { as: 'salle', foreignKey: 'salleId', onDelete: 'SET NULL' })

// RattrapagePlanning - Enseignant (désignation professeur par créneau)
RattrapagePlanning.hasMany(RattrapageEnseignant, { foreignKey: 'rattrapagePlanningId', as: 'enseignants', onDelete: 'CASCADE' })
RattrapageEnseignant.belongsTo(RattrapagePlanning, { as: 'rattrapagePlanning', foreignKey: 'rattrapagePlanningId', onDelete: 'CASCADE' })

// Enseignant - RattrapageEnseignant
Enseignant.hasMany(RattrapageEnseignant, { foreignKey: 'enseignantId', as: 'rattrapagesEnseignant' })
RattrapageEnseignant.belongsTo(Enseignant, { as: 'enseignant', foreignKey: 'enseignantId', onDelete: 'CASCADE' })

// Cours (UE) - RattrapageEnseignant
Cours.hasMany(RattrapageEnseignant, { foreignKey: 'ueId', as: 'rattrapagesEnseignantUe' })
RattrapageEnseignant.belongsTo(Cours, { as: 'ue', foreignKey: 'ueId', onDelete: 'SET NULL' })

// Cours (ECUE) - RattrapageEnseignant
Cours.hasMany(RattrapageEnseignant, { foreignKey: 'ecueId', as: 'rattrapagesEnseignantEcue' })
RattrapageEnseignant.belongsTo(Cours, { as: 'ecue', foreignKey: 'ecueId', onDelete: 'SET NULL' })

// RattrapageInscription - Note (historique notes rattrapage)
RattrapageInscription.hasMany(RattrapageNote, { foreignKey: 'rattrapageInscriptionId', as: 'notes', onDelete: 'CASCADE' })
RattrapageNote.belongsTo(RattrapageInscription, { as: 'rattrapageInscription', foreignKey: 'rattrapageInscriptionId', onDelete: 'CASCADE' })

// Utilisateur (étudiant) - RattrapageNote
Utilisateur.hasMany(RattrapageNote, { foreignKey: 'etudiantId', as: 'rattrapageNotes' })
RattrapageNote.belongsTo(Utilisateur, { as: 'etudiant', foreignKey: 'etudiantId', onDelete: 'CASCADE' })

// Cours (UE) - RattrapageNote
Cours.hasMany(RattrapageNote, { foreignKey: 'ueId', as: 'rattrapageNotes' })
RattrapageNote.belongsTo(Cours, { as: 'ue', foreignKey: 'ueId', onDelete: 'SET NULL' })

// Utilisateur (enseignant saisiPar) - RattrapageNote
Utilisateur.hasMany(RattrapageNote, { foreignKey: 'saisiPar', as: 'notesSaisiesRattrapage' })
RattrapageNote.belongsTo(Utilisateur, { as: 'saisiParUser', foreignKey: 'saisiPar', onDelete: 'SET NULL' })

// SessionCorrecteur — correcteurs désignés par cours pour une session de rattrapage

SessionExamen.hasMany(SessionCorrecteur, { foreignKey: 'sessionExamenId', as: 'correcteurs' })
SessionCorrecteur.belongsTo(SessionExamen, { as: 'sessionExamen', foreignKey: 'sessionExamenId' })
Cours.hasMany(SessionCorrecteur, { foreignKey: 'coursId', as: 'correcteursSession' })
SessionCorrecteur.belongsTo(Cours, { as: 'cours', foreignKey: 'coursId' })
Enseignant.hasMany(SessionCorrecteur, { foreignKey: 'enseignantId', as: 'correcteursSession' })
SessionCorrecteur.belongsTo(Enseignant, { as: 'enseignant', foreignKey: 'enseignantId' })

// PublicationNote - ListeNoteEvaluation
ListeNoteEvaluation.hasMany(PublicationNote, { foreignKey: 'listeNoteEvaluationId', as: 'publicationsNotes' })
PublicationNote.belongsTo(ListeNoteEvaluation, { as: 'listeNoteEvaluation', foreignKey: 'listeNoteEvaluationId' })

// PublicationNote - Utilisateur (publiePar)
Utilisateur.hasMany(PublicationNote, { foreignKey: 'publiePar', as: 'publicationsNotes' })
PublicationNote.belongsTo(Utilisateur, { as: 'publieParUtilisateur', foreignKey: 'publiePar' })

// DesignationMemoire - CursusApprenant
CursusApprenant.hasMany(DesignationMemoire, { foreignKey: 'cursusApprenantId', as: 'designationMemoire' })
DesignationMemoire.belongsTo(CursusApprenant, { foreignKey: 'cursusApprenantId', as: 'cursusApprenant' })

// DesignationMemoire - Utilisateur (superviseur)
Utilisateur.hasMany(DesignationMemoire, { foreignKey: 'superviseurId', as: 'designationsMemoire' })
DesignationMemoire.belongsTo(Utilisateur, { as: 'superviseur', foreignKey: 'superviseurId' })

// Bulletin associations
initBulletinAssociations();
