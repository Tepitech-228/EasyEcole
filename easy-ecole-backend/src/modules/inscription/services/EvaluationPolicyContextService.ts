import { Request } from "express";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { Enseignant } from "../../auth/models/Enseignant";
import { Cours } from "../models/Cours";
import { Ecue } from "../models/Ecue";
import { ListeNoteEvaluation } from "../models/ListeNoteEvaluation";
import {
    EvaluationPolicyContext,
    EvaluationPolicyUser,
} from "../policies/evaluation.policy";

function etablissementDuCours(cours: Cours | null): number | null {
    if (!cours) return null;
    const direct = Number(cours.etablissementId);
    if (Number.isSafeInteger(direct) && direct > 0) return direct;
    const viaClasse = Number((cours as any).classe?.etablissementId);
    return Number.isSafeInteger(viaClasse) && viaClasse > 0 ? viaClasse : null;
}

export class EvaluationPolicyContextService {
    static async getUser(req: Request): Promise<EvaluationPolicyUser> {
        const role = req.utilisateurRole as RolesUtilisateur;
        let enseignantId: number | null = null;

        if (role === RolesUtilisateur.ENSEIGNANT && req.utilisateurId != null) {
            const enseignant = await Enseignant.findOne({
                where: { utilisateurId: req.utilisateurId },
                attributes: ['id'],
            });
            enseignantId = enseignant ? Number(enseignant.id) : null;
        }

        return { role, enseignantId };
    }

    static async getContext(
        evaluation: Pick<ListeNoteEvaluation, 'coursId' | 'ecueId'>,
        categorie?: string | null,
        enseignantId?: number | null
    ): Promise<EvaluationPolicyContext> {
        const [cours, ecue] = await Promise.all([
            Cours.findByPk(evaluation.coursId, {
                include: [{
                    association: Cours.associations.classe,
                    attributes: ['etablissementId'],
                    required: false,
                }],
            }),
            evaluation.ecueId
                ? Ecue.findOne({
                    where: {
                        id: evaluation.ecueId,
                        coursId: evaluation.coursId,
                        ...(enseignantId != null ? { enseignantId } : {}),
                    },
                    attributes: ['id', 'enseignantId'],
                })
                : Promise.resolve(null),
        ]);

        return {
            etablissementId: etablissementDuCours(cours),
            coursEnseignantId: cours?.enseignantId != null ? Number(cours.enseignantId) : null,
            ecueEnseignantId: ecue?.enseignantId != null
                ? Number(ecue.enseignantId)
                : ecue && enseignantId != null
                    ? Number(enseignantId)
                    : null,
            categorie,
        };
    }

    static buildContext(
        cours: Cours,
        ecue: Ecue | null,
        categorie?: string | null
    ): EvaluationPolicyContext {
        return {
            etablissementId: etablissementDuCours(cours),
            coursEnseignantId: cours.enseignantId != null ? Number(cours.enseignantId) : null,
            ecueEnseignantId: ecue?.enseignantId != null ? Number(ecue.enseignantId) : null,
            categorie,
        };
    }
}
