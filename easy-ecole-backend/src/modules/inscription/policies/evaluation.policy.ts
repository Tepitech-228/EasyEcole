import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";

export enum EvaluationAction {
    CREER = 'CREER',
    SAISIR = 'SAISIR',
    IMPORTER = 'IMPORTER',
    PUBLIER_EVAL = 'PUBLIER_EVAL',
    PUBLIER_NOTES = 'PUBLIER_NOTES',
    CORRIGER = 'CORRIGER',
}

export interface EvaluationPolicyUser {
    role: RolesUtilisateur;
    enseignantId?: number | null;
}

export interface EvaluationPolicyContext {
    etablissementId: number | null;
    coursEnseignantId?: number | null;
    ecueEnseignantId?: number | null;
    categorie?: string | null;
}

function estAdministration(user: EvaluationPolicyUser): boolean {
    return user.role === RolesUtilisateur.ADMIN || user.role === RolesUtilisateur.INSTITUTION;
}

function peutCreerPvSecretariat(user: EvaluationPolicyUser): boolean {
    return user.role === RolesUtilisateur.SECRETAIRE
        || user.role === RolesUtilisateur.SUPERVISEUR_GENERAL;
}

function estEnseignantConcerne(user: EvaluationPolicyUser, context: EvaluationPolicyContext): boolean {
    if (user.role !== RolesUtilisateur.ENSEIGNANT || user.enseignantId == null) return false;
    return Number(context.coursEnseignantId) === Number(user.enseignantId)
        || Number(context.ecueEnseignantId) === Number(user.enseignantId);
}

export function canOnEvaluation(
    user: EvaluationPolicyUser,
    evaluation: EvaluationPolicyContext,
    action: EvaluationAction,
    activeEtablissementId?: number | null
): boolean {
    if (
        activeEtablissementId == null
        || evaluation.etablissementId == null
        || Number(activeEtablissementId) !== Number(evaluation.etablissementId)
    ) {
        return false;
    }

    switch (action) {
        case EvaluationAction.CREER:
            return peutCreerPvSecretariat(user)
                || user.role === RolesUtilisateur.ADMIN
                || (
                    estEnseignantConcerne(user, evaluation)
                    && String(evaluation.categorie || '').toLowerCase() === 'devoir'
                );
        case EvaluationAction.SAISIR:
        case EvaluationAction.IMPORTER:
        case EvaluationAction.PUBLIER_NOTES:
            return estAdministration(user) || estEnseignantConcerne(user, evaluation);
        case EvaluationAction.PUBLIER_EVAL:
            return estAdministration(user) || user.role === RolesUtilisateur.SECRETAIRE;
        case EvaluationAction.CORRIGER:
            return estAdministration(user);
        default:
            return false;
    }
}
