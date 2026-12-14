export interface PointageEcheanceFinanciere {
  id?: number;
  numeroEcheance: number;
  type: 'inscription' | 'scolarite';
  mois: string;
  montant: number;
  montantPaye: number;
  resteAPayer: number;
  devise: string;
  dateLimite: string;
  statut: 'impaye' | 'paye' | 'en_retard' | 'partiel';
  estPaye: boolean;
  enRetard: boolean;
}

export interface PointageSituationFinanciere {
  sommeGlobale: number;
  montantProgramme?: number;
  montantNonProgramme?: number;
  montantPaye: number;
  resteAPayer: number;
  montantAttenduDate?: number;
  montantExigibleImpayé?: number;
  montantRetard?: number;
  statutDetail?: 'situation_non_configuree' | 'a_jour' | 'aucun_paiement' | 'paiement_partiel' | 'en_retard' | 'tres_en_retard' | 'frais_inscription_impayes';
  statutPointage?: 'rouge' | 'vert' | 'bleu';
  messagePointage?: string;
  fraisInscriptionSession?: number;
  fraisScolariteSession?: number;
  montantInscriptionPaye?: number;
  montantScolaritePaye?: number;
  resteInscriptionSession?: number;
  resteScolariteSession?: number;
  estAJour: boolean;
  echeancesEnRetard: number;
  echeancesPayees: number;
  echeancesTotales: number;
  moisEnCours: PointageEcheanceFinanciere | null;
  echeancesInscription?: PointageEcheanceFinanciere[];
  echeances: PointageEcheanceFinanciere[];
  modeCalcul?: 'echeancier' | 'recouvrement';
  dateRecouvrement?: string;
}
