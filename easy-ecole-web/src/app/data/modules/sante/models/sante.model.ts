export interface SanteAnneeAcademique {
  id: number;
  libelle: string;
}

export interface SanteEtudiant {
  id: number;
  nom: string;
  prenoms: string;
  identifiant: string;
  matricule: string | null;
  dossierSanteId: number | null;
  misAJourLe: string | null;
}

export interface SanteConsultation {
  id: number;
  dateConsultation: string;
  type: 'consultation' | 'incident' | 'visite' | 'traitement_preventif' | 'traitement_curatif';
  motif: string;
  symptomes: string | null;
  diagnostic: string | null;
  soinsEffectues: string | null;
  medicamentAdministre: string | null;
  consignesSuivi: string | null;
  prochaineDate: string | null;
}

export interface SanteVaccination {
  id: number;
  vaccin: string;
  dose: string | null;
  dateAdministration: string;
  prochaineDate: string | null;
  observations: string | null;
}

export interface SanteDossier {
  id: number;
  utilisateurId: number;
  etablissementId: number;
  groupeSanguin: string | null;
  antecedentsMedicaux: string | null;
  allergies: string | null;
  maladiesChroniques: string | null;
  medecinReferent: string | null;
  contactMedecin: string | null;
  contactUrgenceNom: string | null;
  contactUrgenceLien: string | null;
  contactUrgenceTelephone: string | null;
  consignesUrgence: string | null;
  updatedAt: string;
}

export interface SanteDossierDetail {
  dossier: SanteDossier;
  etudiant: { id: number; nom: string; prenoms: string; identifiant: string } | null;
  anneeAcademique: SanteAnneeAcademique;
  consultations: SanteConsultation[];
  vaccinations: SanteVaccination[];
}

export interface SanteRapportAnnuel {
  anneeAcademique: SanteAnneeAcademique;
  dossiersSante: number;
  consultations: number;
  incidents: number;
  vaccinations: number;
}

export interface SanteResume {
  dossierId: number;
  apprenantId: number | null;
  nom: string;
  prenoms: string;
  etablissementId: number;
  groupeSanguin: string | null;
  allergies: string | null;
  maladiesChroniques: string | null;
  contactUrgenceNom: string | null;
  contactUrgenceLien: string | null;
  contactUrgenceTelephone: string | null;
  consignesUrgence: string | null;
  updatedAt: string;
}
