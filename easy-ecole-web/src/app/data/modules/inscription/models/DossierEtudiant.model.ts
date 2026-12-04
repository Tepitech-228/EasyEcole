import { Utilisateur } from "../../auth/models/Utilisateur.model"
import { Echeance } from "./Echeance.model"
import { CoursParticipant } from "./CoursParticipant.model"

export class DossierEtudiant {
  declare id?: string
  declare utilisateurId?: string
  declare matricule?: string
  declare codeQR?: string
  declare photo?: string
  declare statut?: 'actif' | 'suspendu' | 'archive'
  declare modeFormation?: 'presentiel' | 'en_ligne'
  declare dateCreation?: Date
  declare fraisScolarite?: number
  declare fraisInscriptionSession?: number
  declare fraisScolariteSession?: number
  declare montantInscriptionPaye?: number
  declare montantScolaritePaye?: number
  declare modePaiement?: 'unique' | 'mensuel'
  declare nbMensualites?: number
  declare demarrageParcours?: Date
  declare cartePath?: string
  declare carteGeneree?: boolean
  declare utilisateur?: Utilisateur
  declare echeances?: Echeance[]
  declare coursParticipants?: CoursParticipant[]

  declare readonly createdAt?: Date
  declare readonly updatedAt?: Date
}
