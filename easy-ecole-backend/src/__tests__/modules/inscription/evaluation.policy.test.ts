import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import {
    EvaluationAction,
    EvaluationPolicyContext,
    EvaluationPolicyUser,
    canOnEvaluation,
} from "../../../modules/inscription/policies/evaluation.policy";

const actions = Object.values(EvaluationAction);
const roles = Object.values(RolesUtilisateur);

function expectedAuthorization(
    role: RolesUtilisateur,
    action: EvaluationAction,
    enseignantConcerne: boolean,
    categorie: string = 'devoir'
): boolean {
    const administration = role === RolesUtilisateur.ADMIN || role === RolesUtilisateur.INSTITUTION;
    switch (action) {
        case EvaluationAction.CREER:
            return role === RolesUtilisateur.SECRETAIRE
                || role === RolesUtilisateur.SUPERVISEUR_GENERAL
                || role === RolesUtilisateur.ADMIN
                || (role === RolesUtilisateur.ENSEIGNANT && enseignantConcerne && categorie === 'devoir');
        case EvaluationAction.SAISIR:
        case EvaluationAction.IMPORTER:
        case EvaluationAction.PUBLIER_NOTES:
            return administration || (role === RolesUtilisateur.ENSEIGNANT && enseignantConcerne);
        case EvaluationAction.PUBLIER_EVAL:
            return administration || role === RolesUtilisateur.SECRETAIRE;
        case EvaluationAction.CORRIGER:
            return administration;
        default:
            return false;
    }
}

describe('evaluation.policy', () => {
    const context: EvaluationPolicyContext = {
        etablissementId: 3,
        coursEnseignantId: 10,
        ecueEnseignantId: 20,
        categorie: 'devoir',
    };

    it.each(
        roles.flatMap(role => actions.map(action => ({
            role,
            action,
            expected: expectedAuthorization(role, action, true),
        })))
    )('autorise $role pour $action selon la matrice attendue', ({ role, action, expected }) => {
        const user: EvaluationPolicyUser = {
            role,
            enseignantId: role === RolesUtilisateur.ENSEIGNANT ? 20 : null,
        };

        expect(canOnEvaluation(user, context, action, 3)).toBe(expected);
    });

    it.each(actions)('refuse %s lorsque le site actif ne correspond pas', action => {
        expect(canOnEvaluation(
            { role: RolesUtilisateur.ADMIN, enseignantId: null },
            context,
            action,
            4
        )).toBe(false);
    });

    it('autorise un enseignant affecté à l’ECUE à publier ses notes', () => {
        expect(canOnEvaluation(
            { role: RolesUtilisateur.ENSEIGNANT, enseignantId: 20 },
            context,
            EvaluationAction.PUBLIER_NOTES,
            3
        )).toBe(true);
    });

    it('refuse un enseignant non concerné pour la saisie', () => {
        expect(canOnEvaluation(
            { role: RolesUtilisateur.ENSEIGNANT, enseignantId: 99 },
            context,
            EvaluationAction.SAISIR,
            3
        )).toBe(false);
    });

    it('refuse à un enseignant la création d’un examen même lorsqu’il est concerné', () => {
        expect(canOnEvaluation(
            { role: RolesUtilisateur.ENSEIGNANT, enseignantId: 20 },
            { ...context, categorie: 'examen' },
            EvaluationAction.CREER,
            3
        )).toBe(false);
    });

    it('autorise un admin à créer un devoir ou un examen', () => {
        expect(canOnEvaluation(
            { role: RolesUtilisateur.ADMIN, enseignantId: null },
            { ...context, categorie: 'devoir' },
            EvaluationAction.CREER,
            3
        )).toBe(true);
        expect(canOnEvaluation(
            { role: RolesUtilisateur.ADMIN, enseignantId: null },
            { ...context, categorie: 'examen' },
            EvaluationAction.CREER,
            3
        )).toBe(true);
    });

    it('autorise le secrétariat général à publier une évaluation uniquement', () => {
        expect(canOnEvaluation(
            { role: RolesUtilisateur.SECRETAIRE, enseignantId: null },
            context,
            EvaluationAction.PUBLIER_EVAL,
            3
        )).toBe(true);
        expect(canOnEvaluation(
            { role: RolesUtilisateur.SECRETAIRE, enseignantId: null },
            context,
            EvaluationAction.PUBLIER_NOTES,
            3
        )).toBe(false);
    });
});
