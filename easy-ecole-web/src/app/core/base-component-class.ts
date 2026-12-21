import { RolesUtilisateur } from "../data/enums/RolesUtilisateur"
import { Utilisateur } from "../data/modules/auth/models/Utilisateur.model"
import { RolesValueType } from "../data/types/RolesValueType"
import { JwtTokenService } from "./services/jwt-token.service"
import { LocalStorageService } from "./services/local-storage.service"

export class BaseComponentClass {
    private jwtTokenService: JwtTokenService = new JwtTokenService()
    static utilisateur: Utilisateur = new Utilisateur()
    rolesValue: RolesValueType = { isApprenant: false, isInstitution: false, isEnseignant: false, isCaissierBanque: false, isPersonnelAdministratif: false, isRessourcesHumaines: false, isCabinetComptable: false, isEsacompta: false, isComiteOrientation: false, isAdmin: false, isParent: false, isSecretaire: false, isSurveillant: false, isSuperviseurGeneral: false, isServiceEvaluations: false }

    constructor() {
        if(BaseComponentClass.utilisateur.role == undefined) {
            const token = localStorage.getItem(LocalStorageService.AUTH_TOKEN)
            if (token) {
                this.jwtTokenService.setToken(token)
                this.jwtTokenService.decodeToken()
                if (!this.jwtTokenService.isTokenExpired()) {
                    BaseComponentClass.utilisateur = this.jwtTokenService.getDecodeToken() as Utilisateur
                    this.getRoles()
                }
            }
        }
        else {
            this.getRoles()
        }
    }

    private getRoles(): void {
        const role: RolesUtilisateur | undefined = BaseComponentClass.utilisateur.role
        this.rolesValue = { isApprenant: false, isInstitution: false, isEnseignant: false, isCaissierBanque: false, isPersonnelAdministratif: false, isRessourcesHumaines: false, isCabinetComptable: false, isEsacompta: false, isComiteOrientation: false, isAdmin: false, isParent: false, isSecretaire: false, isSurveillant: false, isSuperviseurGeneral: false, isServiceEvaluations: false }

        switch (role) {
            case RolesUtilisateur.APPRENANT:
                this.rolesValue.isApprenant = true
                break;

            case RolesUtilisateur.INSTITUTION:
                this.rolesValue.isInstitution = true
                break;

            case RolesUtilisateur.ENSEIGNANT:
                this.rolesValue.isEnseignant = true
                break;

            case RolesUtilisateur.CAISSIER_BANQUE:
                this.rolesValue.isCaissierBanque = true
                break;

            case RolesUtilisateur.PERSONNEL_ADMINISTRATIF:
                this.rolesValue.isPersonnelAdministratif = true
                break;

            case RolesUtilisateur.RESSOURCES_HUMAINES:
                this.rolesValue.isRessourcesHumaines = true
                break;

            case RolesUtilisateur.CABINET_COMPTABLE:
                this.rolesValue.isCabinetComptable = true
                break;

            case RolesUtilisateur.ESA_COMPTA:
                this.rolesValue.isEsacompta = true
                break;

            case RolesUtilisateur.COMITE_ORIENTATION:
                this.rolesValue.isComiteOrientation = true
                break;

            case RolesUtilisateur.ADMIN:
                this.rolesValue.isAdmin = true
                break;

            case RolesUtilisateur.PARENT:
                this.rolesValue.isParent = true
                break;

            case RolesUtilisateur.SECRETAIRE:
                this.rolesValue.isSecretaire = true
                break;

            case RolesUtilisateur.SURVEILLANT:
                this.rolesValue.isSurveillant = true
                break;

            case RolesUtilisateur.SUPERVISEUR_GENERAL:
                this.rolesValue.isSuperviseurGeneral = true
                break;

            case RolesUtilisateur.SERVICE_EVALUATIONS:
                this.rolesValue.isServiceEvaluations = true
                break;

            default:
                this.rolesValue = { isApprenant: false, isInstitution: false, isEnseignant: false, isCaissierBanque: false, isPersonnelAdministratif: false, isRessourcesHumaines: false, isCabinetComptable: false, isEsacompta: false, isComiteOrientation: false, isAdmin: false, isParent: false, isSecretaire: false, isSurveillant: false, isSuperviseurGeneral: false, isServiceEvaluations: false }
                break;
        }
    }
}