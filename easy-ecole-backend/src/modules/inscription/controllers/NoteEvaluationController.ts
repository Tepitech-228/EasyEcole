import { Request, Response } from "express";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { NoteEvaluation } from "../models/NoteEvaluation";
import { CoursParticipant } from "../models/CoursParticipant";
import { ListeNoteEvaluation } from "../models/ListeNoteEvaluation";
import { Enseignant } from "../../auth/models/Enseignant";
import { AuditNote } from "../../bulletins/models/AuditNote";
import { validateNoteValue, validateBulkNotesInput, ValidationError } from "../../../core/validators/noteValidators";
import { SemestreAcademiqueService } from "../services/SemestreAcademiqueService";
import { SemestreAcademique } from "../models/SemestreAcademique";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { Cours } from "../models/Cours";
import { Op, Transaction } from "sequelize";
import { BulletinNoteRefreshService } from "../../bulletins/services/BulletinNoteRefreshService";
import { Ecue } from "../models/Ecue";
import { EvaluationAction, canOnEvaluation } from "../policies/evaluation.policy";
import { EvaluationPolicyContextService } from "../services/EvaluationPolicyContextService";

async function creerAudit(
    noteEvaluationId: number,
    ancienneNote: number | null,
    nouvelleNote: number | null,
    modifiePar: number,
    motif?: string,
    transaction?: Transaction,
    action = 'modification_note'
) {
    if (ancienneNote === nouvelleNote && action === 'modification_note') return;
    await AuditNote.create({
        noteEvaluationId,
        ancienneNote,
        nouvelleNote,
        modifiePar,
        motif: motif || null,
        action
    }, { transaction });
}

function isPositiveInteger(value: unknown): boolean {
    const numberValue = Number(value);
    return Number.isInteger(numberValue) && numberValue > 0;
}

class PublishedNoteError extends Error {}
class NoteLockedError extends Error {}
class EvaluationClosedError extends Error {}
class CorrectionForbiddenError extends Error {}

async function enseignantAutorise(req: Request, evaluation: ListeNoteEvaluation): Promise<boolean> {
    if (req.utilisateurRole !== RolesUtilisateur.ENSEIGNANT) return true;
    if (!req.etablissementId) return false;
    const enseignant = await Enseignant.findOne({ where: { utilisateurId: req.utilisateurId! } });
    const cours = await Cours.findByPk(evaluation.coursId, {
        include: [{
            association: Cours.associations.classe,
            where: { etablissementId: req.etablissementId },
            required: false
        }]
    });
    if (
        !enseignant
        || !cours
        || (
            Number(cours.etablissementId) !== Number(req.etablissementId)
            && Number(cours.classe?.etablissementId) !== Number(req.etablissementId)
        )
    ) return false;
    if (Number(cours.enseignantId) === Number(enseignant.id)) return true;
    if (!evaluation.ecueId) return false;
    const affectationEcue = await Ecue.findOne({
        where: { id: evaluation.ecueId, coursId: evaluation.coursId, enseignantId: enseignant.id },
        attributes: ['id']
    });
    return !!affectationEcue;
}

function evaluationOuvertePourSaisie(evaluation: ListeNoteEvaluation): { autorisee: boolean; message?: string } {
    if (evaluation.statutGestion !== 'publie') return { autorisee: false, message: "L’évaluation n’est pas publiée" };
    const blocageTemporaireExpire = evaluation.saisieBloquee
      && evaluation.saisieBloqueeJusqua
      && Date.now() >= new Date(evaluation.saisieBloqueeJusqua).getTime();
    if (evaluation.saisieBloquee && !blocageTemporaireExpire) {
        return { autorisee: false, message: evaluation.motifBlocage || "La saisie de cette évaluation est bloquée" };
    }
    if (evaluation.verrouillageDefinitif) return { autorisee: false, message: "Cette évaluation est clôturée définitivement" };
    if (evaluation.dateLimiteSaisie && Date.now() > new Date(evaluation.dateLimiteSaisie).getTime()) {
        return { autorisee: false, message: "Le délai de saisie des notes est expiré" };
    }
    return { autorisee: true };
}

function fenetreCorrectionOuverte(evaluation: ListeNoteEvaluation): boolean {
    return evaluation.statutGestion === 'publie'
        && !evaluation.verrouillageDefinitif
        && !!evaluation.fenetreCorrectionJusqua
        && Date.now() <= new Date(evaluation.fenetreCorrectionJusqua).getTime();
}

export default class NoteEvaluationController {

    constructor() { }

    private static async getSemesterLockState(evaluation: any): Promise<{ allowed: boolean; reason?: string }> {
        const course = await evaluation.getCours?.();
        if (!course?.parcoursId) {
            return { allowed: true };
        }

        const semester = await SemestreAcademique.findOne({
            where: {
                parcoursId: course.parcoursId,
                anneeAcademiqueId: evaluation.anneeAcademiqueId,
                codeSemestre: course.semestre || 'semestre1'
            },
            order: [['id', 'DESC']]
        });

        return SemestreAcademiqueService.canWriteNotes((semester as any)?.statut);
    }

    static async getAll(req: Request, res: Response): Promise<Response> {
        try {
            const { listeNoteEvaluationId, coursParticipantId } = req.query;
            const where: any = {};
            if (listeNoteEvaluationId) where.listeNoteEvaluationId = listeNoteEvaluationId;
            if (coursParticipantId) where.coursParticipantId = coursParticipantId;

            const include: any[] = [
                { association: NoteEvaluation.associations.coursParticipant }
            ];

            // Un étudiant ne voit que ses notes publiées et les notes de ses propres évaluations publiées.
            if ((req as any).utilisateurRole == RolesUtilisateur.APPRENANT) {
                const coursParticipants = await CoursParticipant.findAll({
                    where: { utilisateurId: (req as any).utilisateurId },
                    attributes: ['id']
                });
                where.coursParticipantId = { [require('sequelize').Op.in]: coursParticipants.map(cp => cp.id) };
                where.statut = 'publie';
                if (!req.etablissementId) where.id = -1;
                include.push({
                    association: NoteEvaluation.associations.listeNoteEvaluation,
                    required: true,
                    where: { statutGestion: 'publie' },
                    include: [{
                        association: ListeNoteEvaluation.associations.cours,
                        required: true,
                        include: [{
                            association: Cours.associations.classe,
                            where: { etablissementId: req.etablissementId },
                            required: true
                        }]
                    }, ListeNoteEvaluation.associations.ecue]
                });
            }
            // Un enseignant voit les notes de ses cours directs et des ECUE qui lui sont affectés.
            else if ((req as any).utilisateurRole == RolesUtilisateur.ENSEIGNANT) {
                const enseignant = await Enseignant.findOne({ where: { utilisateurId: (req as any).utilisateurId } });
                if (enseignant) {
                    const [coursDirects, ecuesAffectes] = await Promise.all([
                        Cours.findAll({ where: { enseignantId: enseignant.id }, attributes: ['id'] }),
                        Ecue.findAll({ where: { enseignantId: enseignant.id }, attributes: ['id'] })
                    ]);
                    include.push({
                        association: NoteEvaluation.associations.listeNoteEvaluation,
                        required: true,
                        where: {
                            statutGestion: 'publie',
                            [Op.or]: [
                                { coursId: { [Op.in]: coursDirects.map(cours => cours.id) } },
                                { ecueId: { [Op.in]: ecuesAffectes.map(ecue => ecue.id) } }
                            ]
                        },
                        include: [{
                            association: ListeNoteEvaluation.associations.cours,
                            required: true,
                            include: [{
                                association: Cours.associations.classe,
                                where: { etablissementId: req.etablissementId },
                                required: true
                            }]
                        }, ListeNoteEvaluation.associations.ecue]
                    });
                } else {
                    where.id = -1;
                }
                if (!req.etablissementId) where.id = -1;
            } else if (req.utilisateurRole !== RolesUtilisateur.SUPERVISEUR_GENERAL) {
                if (!req.etablissementId) {
                    where.id = -1;
                } else {
                    include.push({
                        association: NoteEvaluation.associations.listeNoteEvaluation,
                        required: true,
                        where: { statutGestion: 'publie' },
                        include: [{
                            association: ListeNoteEvaluation.associations.cours,
                            required: true,
                            include: [{
                                association: Cours.associations.classe,
                                where: { etablissementId: req.etablissementId },
                                required: true
                            }]
                        }, ListeNoteEvaluation.associations.ecue]
                    });
                }
            }

            const notes = await NoteEvaluation.findAll({
                where,
                include
            });

            return res.status(200).json(notes);
        } catch (error) {
            console.error("Erreur getAll:", error);
            return res.status(500).json({ success: false, message: "Erreur lors de la récupération des notes" });
        }
    }

    static async getOne(req: Request, res: Response): Promise<Response> {
        try {
            const note = await NoteEvaluation.findByPk(req.params.id, {
                include: [
                    { association: NoteEvaluation.associations.coursParticipant },
                    {
                        association: NoteEvaluation.associations.listeNoteEvaluation,
                        include: [{
                            association: ListeNoteEvaluation.associations.cours,
                            include: [{ association: Cours.associations.classe }]
                        }]
                    }
                ]
            });

            if (!note) {
                return res.status(404).json({ success: false, message: "Note non trouvée" });
            }

            // Un étudiant ne peut voir que ses propres notes
            if ((req as any).utilisateurRole == RolesUtilisateur.APPRENANT) {
                const coursParticipant = (note as any).coursParticipant;
                const classe = (note as any).listeNoteEvaluation?.cours?.classe;
                if (!coursParticipant || Number(coursParticipant.utilisateurId) !== Number((req as any).utilisateurId)
                    || note.statut !== 'publie'
                    || (note as any).listeNoteEvaluation?.statutGestion !== 'publie'
                    || !req.etablissementId
                    || Number(classe?.etablissementId) !== Number(req.etablissementId)) {
                    return res.status(403).json({ success: false, message: "Vous n'avez pas accès à cette note" });
                }
            }
            // Un enseignant ne peut voir que les notes de ses propres cours
            else if ((req as any).utilisateurRole == RolesUtilisateur.ENSEIGNANT) {
                const enseignant = await Enseignant.findOne({ where: { utilisateurId: (req as any).utilisateurId } });
                const cours = (note as any).listeNoteEvaluation?.cours;
                if (!enseignant || !cours || Number(cours.enseignantId) !== Number(enseignant.id)
                    || (note as any).listeNoteEvaluation?.statutGestion !== 'publie'
                    || !req.etablissementId
                    || Number(cours.classe?.etablissementId) !== Number(req.etablissementId)) {
                    return res.status(403).json({ success: false, message: "Vous n'êtes pas l'enseignant de ce cours" });
                }
            } else if (req.utilisateurRole !== RolesUtilisateur.SUPERVISEUR_GENERAL) {
                const classe = (note as any).listeNoteEvaluation?.cours?.classe;
                if (!req.etablissementId || !classe || Number(classe.etablissementId) !== Number(req.etablissementId)) {
                    return res.status(404).json({ success: false, message: "Note non trouvée" });
                }
            }

            return res.status(200).json(note);
        } catch (error) {
            console.error("Erreur getOne:", error);
            return res.status(500).json({ success: false, message: "Erreur lors de la récupération de la note" });
        }
    }

    static async upsert(req: Request, res: Response): Promise<Response> {
        try {
            const { listeNoteEvaluationId, coursParticipantId, note, motif, statutSpecial } = req.body;
            const noteProvided = Object.prototype.hasOwnProperty.call(req.body || {}, 'note');
            const statutSpecialNormalise = typeof statutSpecial === 'string'
                ? statutSpecial.trim().toUpperCase()
                : null;
            if (statutSpecialNormalise && !['ABSENT', 'DISPENSE', 'DEFAILLANT'].includes(statutSpecialNormalise)) {
                return res.status(400).json({ success: false, message: "Statut spécial invalide" });
            }

            let noteValidee: number | null = null;
            try {
                noteValidee = statutSpecialNormalise ? null : validateNoteValue(note);
            } catch (error) {
                if (error instanceof ValidationError) return res.status(400).json({ success: false, message: error.message });
                throw error;
            }

            if (!isPositiveInteger(listeNoteEvaluationId) || !isPositiveInteger(coursParticipantId)) {
                return res.status(400).json({ success: false, message: "listeNoteEvaluationId et coursParticipantId requis" });
            }

            const evaluation = await ListeNoteEvaluation.findByPk(listeNoteEvaluationId);
            if (!evaluation) {
                return res.status(404).json({ success: false, message: "Évaluation non trouvée" });
            }
            const policyUser = await EvaluationPolicyContextService.getUser(req);
            const policyContext = await EvaluationPolicyContextService.getContext(
                evaluation,
                null,
                policyUser.enseignantId
            );
            if (!canOnEvaluation(policyUser, policyContext, EvaluationAction.SAISIR, req.etablissementId)) {
                return res.status(403).json({ success: false, message: "Vous n’êtes pas autorisé à saisir les notes de cette évaluation" });
            }
            const evaluationCheck = evaluationOuvertePourSaisie(evaluation);
            if (!evaluationCheck.autorisee) {
                return res.status(409).json({ success: false, message: evaluationCheck.message });
            }

            const correctionOuverte = fenetreCorrectionOuverte(evaluation);
            const semesterCheck: { allowed: boolean; reason?: string } = correctionOuverte
                ? { allowed: true }
                : await NoteEvaluationController.getSemesterLockState(evaluation as any);
            if (!semesterCheck.allowed) {
                return res.status(409).json({ success: false, message: semesterCheck.reason });
            }

            const participant = await CoursParticipant.findByPk(coursParticipantId);
            if (!participant) {
                return res.status(404).json({ success: false, message: "Participant non trouvé" });
            }
            if (Number(participant.coursId) !== Number(evaluation.coursId)) {
                return res.status(400).json({ success: false, message: "Le participant n’appartient pas au cours de cette évaluation." });
            }

            const result = await DatabaseConnection.getInstance().sequelize.transaction(async transaction => {
                const currentEvaluation = await ListeNoteEvaluation.findByPk(listeNoteEvaluationId, {
                    transaction,
                    lock: transaction.LOCK.UPDATE
                });
                if (!currentEvaluation || !evaluationOuvertePourSaisie(currentEvaluation).autorisee) throw new EvaluationClosedError();
                const existing = await NoteEvaluation.findOne({
                    where: { listeNoteEvaluationId, coursParticipantId },
                    transaction,
                    lock: transaction.LOCK.UPDATE
                });
                if (existing?.verrouillee) throw new NoteLockedError();
                if (existing?.statut === 'publie') {
                    if (!fenetreCorrectionOuverte(currentEvaluation)) throw new PublishedNoteError();
                    if (!canOnEvaluation(policyUser, policyContext, EvaluationAction.CORRIGER, req.etablissementId)) {
                        throw new CorrectionForbiddenError();
                    }
                }

                if (existing) {
                    const ancienneNote = existing.note;
                    existing.note = noteProvided ? noteValidee : existing.note;
                    existing.statutSpecial = statutSpecialNormalise as any;
                    await existing.save({ transaction });
                    await creerAudit(existing.id as number, ancienneNote, existing.note, req.utilisateurId!, motif, transaction);
                    return { note: existing, created: false };
                }

                const newNote = await NoteEvaluation.create({
                    listeNoteEvaluationId: Number(listeNoteEvaluationId),
                    coursParticipantId: Number(coursParticipantId),
                    note: noteValidee,
                    statutSpecial: statutSpecialNormalise as any
                }, { transaction });
                await creerAudit(newNote.id as number, null, newNote.note, req.utilisateurId!, motif, transaction, 'saisie_initiale');
                return { note: newNote, created: true };
            });
            let actualisation = { brouillonsActualises: 0, bulletinsPubliesARegenerer: 0 };
            let avertissement: string | undefined;
            try {
                actualisation = await BulletinNoteRefreshService.actualiserBulletinsBrouillon(
                    evaluation,
                    [Number(coursParticipantId)]
                );
                if (actualisation.bulletinsPubliesARegenerer > 0) {
                    avertissement = "La note est enregistrée. Un bulletin publié doit être régénéré puis republié par l’administration.";
                }
            } catch (error) {
                console.error("[Notes] Mise à jour des bulletins brouillon impossible après saisie", error);
                avertissement = "La note est enregistrée, mais les bulletins brouillon n’ont pas pu être actualisés.";
            }
            return res.status(result.created ? 201 : 200).json({
                ...result.note.toJSON(),
                actualisationBulletins: actualisation,
                avertissement
            });
        } catch (error) {
            if (error instanceof PublishedNoteError) {
                return res.status(409).json({ success: false, message: "Une note publiée ne peut être modifiée que pendant une fenêtre de correction autorisée" });
            }
            if (error instanceof NoteLockedError) {
                return res.status(409).json({ success: false, message: "Cette note est verrouillée" });
            }
            if (error instanceof EvaluationClosedError) {
                return res.status(409).json({ success: false, message: "L’évaluation n’est plus ouverte à la saisie" });
            }
            if (error instanceof CorrectionForbiddenError) {
                return res.status(403).json({ success: false, message: "La correction d’une note publiée est réservée à l’administration et à l’Institution" });
            }
            console.error("Erreur upsert:", error);
            return res.status(500).json({ success: false, message: "Erreur lors de la sauvegarde de la note" });
        }
    }

    static async bulkUpsert(req: Request, res: Response): Promise<Response> {
        try {
            const { listeNoteEvaluationId, notes } = req.body;
            try {
                validateBulkNotesInput(req.body);
            } catch (error) {
                if (error instanceof ValidationError) return res.status(400).json({ success: false, message: error.message });
                throw error;
            }
            if (!isPositiveInteger(listeNoteEvaluationId)) return res.status(400).json({ success: false, message: "listeNoteEvaluationId invalide" });
            const ids: number[] = [];
            const noteValues = new Map<number, number | null>();
            const specialValues = new Map<number, 'ABSENT' | 'DISPENSE' | 'DEFAILLANT' | null>();
            try {
                for (const item of notes) {
                    const id = (item as any).coursParticipantId;
                    if (!isPositiveInteger(id)) return res.status(400).json({ success: false, message: "coursParticipantId invalide" });
                    const participantId = Number(id);
                    if (noteValues.has(participantId)) return res.status(400).json({ success: false, message: "Un participant ne peut apparaître qu’une fois." });
                    ids.push(participantId);
                    const special = typeof (item as any).statutSpecial === 'string'
                        ? String((item as any).statutSpecial).trim().toUpperCase()
                        : null;
                    if (special && !['ABSENT', 'DISPENSE', 'DEFAILLANT'].includes(special)) {
                        return res.status(400).json({ success: false, message: "Statut spécial invalide" });
                    }
                    specialValues.set(participantId, special as any);
                    noteValues.set(participantId, special ? null : validateNoteValue((item as any).note));
                }
            } catch (error) {
                if (error instanceof ValidationError) return res.status(400).json({ success: false, message: error.message });
                throw error;
            }

            const evaluation = await ListeNoteEvaluation.findByPk(listeNoteEvaluationId);
            if (!evaluation) {
                return res.status(404).json({ success: false, message: "Évaluation non trouvée" });
            }
            const policyUser = await EvaluationPolicyContextService.getUser(req);
            const policyContext = await EvaluationPolicyContextService.getContext(
                evaluation,
                null,
                policyUser.enseignantId
            );
            if (!canOnEvaluation(policyUser, policyContext, EvaluationAction.SAISIR, req.etablissementId)) {
                return res.status(403).json({ success: false, message: "Vous n’êtes pas autorisé à saisir les notes de cette évaluation" });
            }
            const evaluationCheck = evaluationOuvertePourSaisie(evaluation);
            if (!evaluationCheck.autorisee) {
                return res.status(409).json({ success: false, message: evaluationCheck.message });
            }
            const correctionOuverte = fenetreCorrectionOuverte(evaluation);
            const semesterCheck: { allowed: boolean; reason?: string } = correctionOuverte
                ? { allowed: true }
                : await NoteEvaluationController.getSemesterLockState(evaluation as any);
            if (!semesterCheck.allowed) {
                return res.status(409).json({ success: false, message: semesterCheck.reason });
            }

            // Vérifier si l'évaluation a déjà des notes publiées
            const participants = ids.length ? await CoursParticipant.findAll({
                where: { id: { [Op.in]: ids }, coursId: evaluation.coursId },
                attributes: ['id']
            }) : [];
            if (participants.length !== ids.length) {
                return res.status(400).json({ success: false, message: "Un participant n’existe pas ou n’appartient pas au cours de cette évaluation." });
            }

            const result = await DatabaseConnection.getInstance().sequelize.transaction(async transaction => {
                const currentEvaluation = await ListeNoteEvaluation.findByPk(listeNoteEvaluationId, {
                    transaction,
                    lock: transaction.LOCK.UPDATE
                });
                if (!currentEvaluation || !evaluationOuvertePourSaisie(currentEvaluation).autorisee) throw new EvaluationClosedError();
                const existing = await NoteEvaluation.findAll({
                    where: { listeNoteEvaluationId, coursParticipantId: { [Op.in]: ids } },
                    transaction,
                    lock: transaction.LOCK.UPDATE
                });
                if (existing.some(note => note.verrouillee)) throw new NoteLockedError();
                if (existing.some(note => note.statut === 'publie')) {
                    if (!fenetreCorrectionOuverte(currentEvaluation)) throw new PublishedNoteError();
                    if (!canOnEvaluation(policyUser, policyContext, EvaluationAction.CORRIGER, req.etablissementId)) {
                        throw new CorrectionForbiddenError();
                    }
                }
                const existingByParticipant = new Map(existing.map(note => [Number(note.coursParticipantId), note]));
                const saved: NoteEvaluation[] = [];

                for (const participantId of ids) {
                    const noteValue = noteValues.get(participantId) ?? null;
                    const current = existingByParticipant.get(participantId);
                    if (current) {
                        const oldValue = current.note;
                        current.note = noteValue;
                        current.statutSpecial = specialValues.get(participantId) as any;
                        await current.save({ transaction });
                        await creerAudit(current.id!, oldValue, current.note, req.utilisateurId!, undefined, transaction);
                        saved.push(current);
                    } else {
                        const created = await NoteEvaluation.create({
                            listeNoteEvaluationId: Number(listeNoteEvaluationId),
                            coursParticipantId: participantId,
                            note: noteValue,
                            statutSpecial: specialValues.get(participantId) as any
                        }, { transaction });
                        await creerAudit(created.id!, null, created.note, req.utilisateurId!, undefined, transaction, 'saisie_initiale');
                        saved.push(created);
                    }
                }

                return saved;
            });
            let actualisation = { brouillonsActualises: 0, bulletinsPubliesARegenerer: 0 };
            let avertissement: string | undefined;
            try {
                actualisation = await BulletinNoteRefreshService.actualiserBulletinsBrouillon(
                    evaluation,
                    ids
                );
                if (actualisation.bulletinsPubliesARegenerer > 0) {
                    avertissement = "Les notes sont enregistrées. Un ou plusieurs bulletins publiés doivent être régénérés puis republiés par l’administration.";
                }
            } catch (error) {
                console.error("[Notes] Mise à jour des bulletins brouillon impossible après saisie groupée", error);
                avertissement = "Les notes sont enregistrées, mais les bulletins brouillon n’ont pas pu être actualisés.";
            }
            return res.status(200).json({
                success: true,
                count: result.length,
                data: result,
                actualisationBulletins: actualisation,
                avertissement
            });
        } catch (error) {
            if (error instanceof PublishedNoteError) {
                return res.status(409).json({ success: false, message: "Des notes publiées ne peuvent être modifiées que pendant une fenêtre de correction autorisée" });
            }
            if (error instanceof NoteLockedError) {
                return res.status(409).json({ success: false, message: "Une ou plusieurs notes sont verrouillées" });
            }
            if (error instanceof EvaluationClosedError) {
                return res.status(409).json({ success: false, message: "L’évaluation n’est plus ouverte à la saisie" });
            }
            if (error instanceof CorrectionForbiddenError) {
                return res.status(403).json({ success: false, message: "La correction d’une note publiée est réservée à l’administration et à l’Institution" });
            }
            console.error("Erreur bulkUpsert:", error);
            return res.status(500).json({ success: false, message: "Erreur lors de la sauvegarde des notes" });
        }
    }

    private static async setNoteLock(req: Request, res: Response, verrouillee: boolean): Promise<Response> {
        if (req.utilisateurRole !== RolesUtilisateur.SUPERVISEUR_GENERAL) {
            return res.status(403).json({ success: false, message: "Accès refusé" });
        }
        if (!isPositiveInteger(req.params.id)) {
            return res.status(400).json({ success: false, message: "Identifiant de note invalide" });
        }
        const motif = typeof req.body?.motif === 'string' ? req.body.motif.trim() : '';
        if (!motif) {
            return res.status(400).json({ success: false, message: "Le motif est obligatoire" });
        }
        const note = await NoteEvaluation.findByPk(req.params.id);
        if (!note) return res.status(404).json({ success: false, message: "Note non trouvée" });

        await DatabaseConnection.getInstance().sequelize.transaction(async transaction => {
            const current = await NoteEvaluation.findByPk(req.params.id, {
                transaction,
                lock: transaction.LOCK.UPDATE
            });
            if (!current) return;
            if (Boolean(current.verrouillee) === verrouillee) return;
            current.verrouillee = verrouillee;
            await current.save({ transaction });
            await creerAudit(
                current.id as number,
                current.note,
                current.note,
                req.utilisateurId!,
                motif,
                transaction,
                verrouillee ? 'blocage_note' : 'deblocage_note'
            );
        });
        return res.status(200).json({ success: true, message: verrouillee ? "Note bloquée" : "Note débloquée" });
    }

    static async bloquer(req: Request, res: Response): Promise<Response> {
        try {
            return await NoteEvaluationController.setNoteLock(req, res, true);
        } catch (error) {
            console.error("Erreur bloquer:", error);
            return res.status(500).json({ success: false, message: "Erreur lors du blocage de la note" });
        }
    }

    static async debloquer(req: Request, res: Response): Promise<Response> {
        try {
            return await NoteEvaluationController.setNoteLock(req, res, false);
        } catch (error) {
            console.error("Erreur debloquer:", error);
            return res.status(500).json({ success: false, message: "Erreur lors du déblocage de la note" });
        }
    }

    static async delete(req: Request, res: Response): Promise<Response> {
        try {
            if (req.utilisateurRole !== RolesUtilisateur.ENSEIGNANT && req.utilisateurRole !== RolesUtilisateur.ADMIN) {
                return res.status(403).json({ success: false, message: "Accès refusé" });
            }

            if (!isPositiveInteger(req.params.id)) {
                return res.status(400).json({ success: false, message: "Identifiant de note invalide" });
            }
            const note = await NoteEvaluation.findByPk(req.params.id);
            if (!note) {
                return res.status(404).json({ success: false, message: "Note non trouvée" });
            }

            if (note.statut === 'publie') {
                return res.status(409).json({ success: false, message: "Impossible de supprimer une note publiée." });
            }

            const [evaluation, participant] = await Promise.all([
                ListeNoteEvaluation.findByPk(note.listeNoteEvaluationId),
                CoursParticipant.findByPk(note.coursParticipantId)
            ]);
            if (!evaluation || !participant) {
                return res.status(409).json({ success: false, message: "La note est liée à une évaluation ou un participant introuvable." });
            }
            if (Number(participant.coursId) !== Number(evaluation.coursId)) {
                return res.status(409).json({ success: false, message: "La note ne correspond pas au cours de son évaluation." });
            }
            const evaluationCheck = evaluationOuvertePourSaisie(evaluation);
            if (!evaluationCheck.autorisee) {
                return res.status(409).json({ success: false, message: evaluationCheck.message });
            }
            if (!(await enseignantAutorise(req, evaluation))) {
                return res.status(403).json({ success: false, message: "Vous n'êtes pas l'enseignant de ce cours" });
            }
            const semesterCheck = await NoteEvaluationController.getSemesterLockState(evaluation as any);
            if (!semesterCheck.allowed) {
                return res.status(409).json({ success: false, message: semesterCheck.reason });
            }

            await DatabaseConnection.getInstance().sequelize.transaction(async transaction => {
                const currentEvaluation = await ListeNoteEvaluation.findByPk(evaluation.id, {
                    transaction,
                    lock: transaction.LOCK.UPDATE
                });
                if (!currentEvaluation || !evaluationOuvertePourSaisie(currentEvaluation).autorisee) throw new EvaluationClosedError();
                const current = await NoteEvaluation.findByPk(req.params.id, {
                    transaction,
                    lock: transaction.LOCK.UPDATE
                });
                if (!current) return;
                if (current.statut === 'publie') throw new PublishedNoteError();
                if (current.verrouillee) throw new NoteLockedError();
                await current.destroy({ transaction });
                await creerAudit(current.id as number, current.note, null, req.utilisateurId!, req.body?.motif, transaction, 'suppression_note');
            });
            return res.status(200).json({ success: true, message: "Note supprimée" });
        } catch (error) {
            if (error instanceof EvaluationClosedError) {
                return res.status(409).json({ success: false, message: "L’évaluation n’est plus ouverte à la saisie" });
            }
            if (error instanceof NoteLockedError) {
                return res.status(409).json({ success: false, message: "Cette note est verrouillée" });
            }
            if (error instanceof PublishedNoteError) {
                return res.status(409).json({ success: false, message: "Impossible de supprimer une note publiée." });
            }
            console.error("Erreur delete:", error);
            return res.status(500).json({ success: false, message: "Erreur lors de la suppression de la note" });
        }
    }
}
