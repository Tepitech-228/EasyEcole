import { RolesUtilisateur } from "../../../enums/RolesUtilisateur";
import { Apprenant } from "./Apprenant.model";
import { CaissierBanque } from "./CaissierBanque.model";
import { Institution } from "./Institution.model";
import { CursusApprenant } from "../../inscription/models/CursusApprenant.model";

export class Utilisateur {
  declare id?: string
  declare nom?: string
  declare prenoms?: string
  declare identifiant?: string
  declare email?: string
  declare motDePasse?: string
  declare role?: RolesUtilisateur
  declare etablissementId?: number | null
  declare contact?: string
  /** Habilitation à prescrire des UE/ECUE supplémentaires (profil comité). */
  declare estPrescripteur?: boolean
  declare photoDeProfil?: string
  declare dateVerificationEmail?: Date
  declare compteActif?: boolean

  declare apprenant?: Apprenant
  declare institution?: Institution
  declare caissier?: CaissierBanque
  declare cursusApprenant?: CursusApprenant[]

  declare readonly createdAt?: Date
  declare readonly updatedAt?: Date
}