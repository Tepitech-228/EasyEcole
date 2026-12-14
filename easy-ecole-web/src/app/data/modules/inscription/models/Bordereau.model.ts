import { Utilisateur } from "../../auth/models/Utilisateur.model"
import { DemandeInscription } from "./DemandeInscription.model"
import { Echeance } from "./Echeance.model"
import { Quitus } from "./Quitus.model"
import { TypeOperationBordereau } from "./TypeOperationBordereau.model"

export const BORDEREAU_BANK_REFERENCES = [
  'ORABANK-TG116',
  'IB BANK -TG024',
  'ECOBANK TG055',
] as const

export type BanqueBordereau = 'ib_bank' | 'ecobank' | 'orabank'

/** Chaque référence bancaire est rattachée à l'une des 3 banques. */
export const BORDEREAU_BANQUE_PAR_REFERENCE: Record<string, BanqueBordereau> = {
  'ORABANK-TG116': 'orabank',
  'IB BANK -TG024': 'ib_bank',
  'ECOBANK TG055': 'ecobank',
}

export function banqueDepuisReferenceBancaire(reference?: string | null): BanqueBordereau | null {
  if (!reference) return null
  return BORDEREAU_BANQUE_PAR_REFERENCE[reference.trim()] || null
}

export class Bordereau {
  declare id?: string
  declare type?: 'inscription' | 'scolarite' | 'rattrapage'
  declare echeanceId?: string
  declare utilisateurId?: string
  declare fichier?: string
  declare montant?: number
  declare modalite?: '1x' | '3x' | '10x'
  declare referenceBancaire?: string
  declare statut?: 'en_attente' | 'valide' | 'rejete' | 'en_saisie_comptable' | 'traite'
  declare statutPaiement?: 'pending' | 'saisi' | 'finalise'
  declare dateSoumission?: Date
  declare dateValidation?: Date | null
  declare datePaiement?: Date | null
  declare dateSaisieComptable?: Date | null
  declare valideParId?: string | null
  declare saisiParId?: string | number | null
  declare auditAssigneAId?: number | null
  declare auditAssigneLe?: Date | null
  declare auditPrisEnChargeLe?: Date | null
  declare recouvrementAssigneAId?: number | null
  declare recouvrementAssigneLe?: Date | null
  declare recouvrementPrisEnChargeLe?: Date | null
  declare commentaire?: string
  declare quitusId?: string | null
  declare typeOperationId?: number | null
  declare typeOperation?: TypeOperationBordereau
  declare numeroBordereau?: string | null
  declare ocrNumeroBordereau?: string | null
  declare ocrDatePaiement?: string | null
  declare ocrMontant?: number | null
  declare numeroSequence?: number
  declare moyenPaiement?: 'virement' | 'especes' | 'mobile_money' | 'cheque' | 'autre' | 'depot_banque' | null
  declare banque?: 'ib_bank' | 'ecobank' | 'orabank' | null
  declare echeance?: Echeance
  declare utilisateur?: Utilisateur
  declare demandeInscription?: DemandeInscription
  declare validePar?: Utilisateur
  declare saisiPar?: Utilisateur
  declare quitus?: Quitus

  declare readonly createdAt?: Date
  declare readonly updatedAt?: Date
}
