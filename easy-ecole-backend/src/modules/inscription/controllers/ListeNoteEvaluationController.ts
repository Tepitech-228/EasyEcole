import { Request, Response } from "express";
import { col, CountOptions, FindOptions, fn, InferAttributes, Op } from "sequelize";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { Enseignant } from "../../auth/models/Enseignant";
import { Cours } from "../models/Cours";
import { Classe } from "../models/Classe";
import { Parcours } from "../models/Parcours";
import { TypeNoteEvaluation } from "../models/TypeNoteEvaluation";
import { ListeNoteEvaluation } from "../models/ListeNoteEvaluation";
import { NoteEvaluation } from "../models/NoteEvaluation";
import { CoursParticipant } from "../models/CoursParticipant";
import { CursusApprenant } from "../models/CursusApprenant";
import { DemandeInscription } from "../models/DemandeInscription";
import { Seance } from "../models/Seance";
import { Etablissement } from "../../etablissement/models/Etablissement";
import { EchelleNote } from "../../bulletins/models/EchelleNote";
import * as ExcelJS from "exceljs";
import * as fs from "fs";
import { validateEvaluationInput, ValidationError } from "../../../core/validators/noteValidators";
import { PvDevoirService } from "../services/PvDevoirService";
import { AuditEvaluation } from "../../bulletins/models/AuditEvaluation";
import { AuditNote } from "../../bulletins/models/AuditNote";
import { Notification } from "../../elearning/models/Notification";
import { Ecue } from "../models/Ecue";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { validateNoteValue, ValidationError as NoteValidationError } from "../../../core/validators/noteValidators";
import { BulletinNoteRefreshService } from "../../bulletins/services/BulletinNoteRefreshService";
import { EvaluationAction, canOnEvaluation } from "../policies/evaluation.policy";
import { EvaluationPolicyContextService } from "../services/EvaluationPolicyContextService";
import { DemandeCorrection } from "../models/DemandeCorrection";

const NOM_ETABLISSEMENT_DEFAUT = 'Université des Sciences et Technologies (UST)';
const PV_SHEET_NAME = 'PV Notes';
const PV_HEADER_ROW = 9; // Ligne d'en-tête du tableau — NE PAS CHANGER (utilisée par importPv)

async function coursVisibles(req: Request): Promise<number[] | null> {
    if (req.utilisateurRole === RolesUtilisateur.ADMIN && !req.etablissementId) return null;
    if (!req.etablissementId) return [];

    if (req.utilisateurRole === RolesUtilisateur.ADMIN
        || req.utilisateurRole === RolesUtilisateur.INSTITUTION) {
        const cours = await Cours.findAll({
            where: {
                [Op.or]: [
                    { etablissementId: req.etablissementId },
                    { '$classe.etablissementId$': req.etablissementId }
                ]
            },
            attributes: ['id'],
            include: [{
                association: Cours.associations.classe,
                required: false,
                attributes: []
            }]
        });
        return cours.map(item => Number(item.id));
    }

    let coursIds: number[] | undefined;
    if (req.utilisateurRole === RolesUtilisateur.ENSEIGNANT) {
        const enseignant = await Enseignant.findOne({ where: { utilisateurId: req.utilisateurId! } });
        if (!enseignant) return [];
        const [coursDirects, ecuesAffectes] = await Promise.all([
            Cours.findAll({ where: { enseignantId: enseignant.id }, attributes: ['id'] }),
            Ecue.findAll({ where: { enseignantId: enseignant.id }, attributes: ['coursId'] })
        ]);
        coursIds = [...new Set([
            ...coursDirects.map(item => Number(item.id)),
            ...ecuesAffectes.map(item => Number(item.coursId))
        ])];
    }
    else if (req.utilisateurRole === RolesUtilisateur.APPRENANT) {
        const participants = await CoursParticipant.findAll({
            where: { utilisateurId: req.utilisateurId! },
            attributes: ['coursId']
        });
        coursIds = [...new Set(participants.map(item => Number(item.coursId)))];
    }
    const cours = await Cours.findAll({
        where: coursIds ? { id: { [Op.in]: coursIds } } : {},
        attributes: ['id'],
        include: [{
            association: Cours.associations.classe,
            where: { etablissementId: req.etablissementId },
            required: true,
            attributes: []
        }]
    });
    return cours.map(item => Number(item.id));
}

async function filtreEvaluationsVisibles(req: Request): Promise<Record<string, unknown> | null> {
    const visibleCourseIds = await coursVisibles(req);
    if (visibleCourseIds === null) return null;
    if (req.utilisateurRole !== RolesUtilisateur.ENSEIGNANT) {
        return { coursId: { [Op.in]: visibleCourseIds } };
    }

    const enseignant = await Enseignant.findOne({ where: { utilisateurId: req.utilisateurId! } });
    if (!enseignant) {
        return { [Op.or]: [{ coursId: { [Op.in]: [] } }, { ecueId: { [Op.in]: [] } }] };
    }

    const [coursDirects, ecuesAffectes] = await Promise.all([
        Cours.findAll({ where: { enseignantId: enseignant.id }, attributes: ['id'] }),
        Ecue.findAll({ where: { enseignantId: enseignant.id }, attributes: ['id', 'coursId'] })
    ]);
    const visibleIds = new Set(visibleCourseIds);
    const coursDirectsVisibles = coursDirects
        .map(cours => Number(cours.id))
        .filter(coursId => visibleIds.has(coursId));
    const ecuesVisibles = ecuesAffectes
        .filter(ecue => visibleIds.has(Number(ecue.coursId)))
        .map(ecue => Number(ecue.id));

    return {
        [Op.or]: [
            { coursId: { [Op.in]: coursDirectsVisibles } },
            { ecueId: { [Op.in]: ecuesVisibles } }
        ]
    };
}

async function exigerEvaluationVisible(req: Request, res: Response, evaluationId: number): Promise<ListeNoteEvaluation | null> {
    const filtreVisibilite = await filtreEvaluationsVisibles(req);
    const evaluation = await ListeNoteEvaluation.findOne({
        where: { id: evaluationId, ...(filtreVisibilite || {}) }
    });
    if (!evaluation) {
        res.status(404).json({ success: false, message: "Évaluation non trouvée" });
        return null;
    }
    return evaluation;
}

function estSuperviseur(req: Request): boolean {
    return req.utilisateurRole === RolesUtilisateur.SUPERVISEUR_GENERAL;
}

function peutGererEvaluations(req: Request): boolean {
    return req.utilisateurRole === RolesUtilisateur.INSTITUTION
        || req.utilisateurRole === RolesUtilisateur.ADMIN;
}

function evaluationOuvertePourSaisie(evaluation: ListeNoteEvaluation): boolean {
    const blocageTemporaireExpire = evaluation.saisieBloquee
        && evaluation.saisieBloqueeJusqua
        && Date.now() >= new Date(evaluation.saisieBloqueeJusqua).getTime();
    return evaluation.statutGestion === 'publie'
        && (!evaluation.saisieBloquee || !!blocageTemporaireExpire)
        && !evaluation.verrouillageDefinitif
        && (!evaluation.dateLimiteSaisie || Date.now() <= new Date(evaluation.dateLimiteSaisie).getTime());
}

function fenetreCorrectionOuverte(evaluation: ListeNoteEvaluation): boolean {
    return evaluation.statutGestion === 'publie'
        && !evaluation.verrouillageDefinitif
        && !!evaluation.fenetreCorrectionJusqua
        && Date.now() <= new Date(evaluation.fenetreCorrectionJusqua).getTime();
}

export default class ListeNoteEvaluationController {

    constructor() { }

    static async getAllListesNoteEvaluation(req: Request, res: Response): Promise<Response> {
        try {
            const filtreVisibilite = await filtreEvaluationsVisibles(req);
            const where: any = { ...(filtreVisibilite || {}) };
            if (req.utilisateurRole === RolesUtilisateur.ENSEIGNANT || req.utilisateurRole === RolesUtilisateur.APPRENANT) {
                where.statutGestion = 'publie';
            }
            const include: any[] = [
                ListeNoteEvaluation.associations.typeNoteEvaluation,
                ListeNoteEvaluation.associations.anneeAcademique,
                {
                    association: ListeNoteEvaluation.associations.cours,
                    required: true,
                    include: [
                        Cours.associations.classe,
                        { association: Cours.associations.enseignant, include: [Enseignant.associations.utilisateur] },
                        { association: Cours.associations.parcours, include: [Parcours.associations.niveauEtude] }
                    ]
                },
                ListeNoteEvaluation.associations.ecue
            ];
            if (req.utilisateurRole === RolesUtilisateur.APPRENANT) {
                const participantIds = await CoursParticipant.findAll({
                    where: { utilisateurId: req.utilisateurId! },
                    attributes: ['id']
                });
                include.push({
                    association: ListeNoteEvaluation.associations.notesEvaluation,
                    required: false,
                    where: {
                        coursParticipantId: { [Op.in]: participantIds.map(item => item.id) },
                        statut: 'publie'
                    }
                });
            } else {
                include.push({
                    association: ListeNoteEvaluation.associations.notesEvaluation,
                    required: false
                });
            }
            const listesNoteEvaluation = await ListeNoteEvaluation.findAll({ where, include });
            return res.status(200).send(listesNoteEvaluation);
        } catch (error) {
            console.error("Erreur récupération listes évaluation:", error);
            return res.status(500).json({ success: false, message: "Erreur lors de la récupération des listes" });
        }
    }

    static async getPvSummary(req: Request, res: Response): Promise<Response> {
        try {
            const filtreVisibilite = await filtreEvaluationsVisibles(req);
            const where: any = { ...(filtreVisibilite || {}) };
            if (req.utilisateurRole === RolesUtilisateur.ENSEIGNANT || req.utilisateurRole === RolesUtilisateur.APPRENANT) {
                where.statutGestion = 'publie';
            }

            const evaluations = await ListeNoteEvaluation.findAll({
                where,
                include: [
                    ListeNoteEvaluation.associations.typeNoteEvaluation,
                    ListeNoteEvaluation.associations.anneeAcademique,
                    {
                        association: ListeNoteEvaluation.associations.cours,
                        required: true,
                        include: [
                            Cours.associations.classe,
                            { association: Cours.associations.enseignant, include: [Enseignant.associations.utilisateur] },
                            { association: Cours.associations.parcours, include: [Parcours.associations.niveauEtude] }
                        ]
                    },
                    ListeNoteEvaluation.associations.ecue
                ]
            });

            const evaluationIds = evaluations.map(evaluation => Number(evaluation.id));
            const noteCounts = evaluationIds.length
                ? await NoteEvaluation.findAll({
                    attributes: [
                        'listeNoteEvaluationId',
                        [fn('COUNT', col('id')), 'notesSaisiesCount']
                    ],
                    where: {
                        listeNoteEvaluationId: { [Op.in]: evaluationIds },
                        note: { [Op.ne]: null }
                    },
                    group: ['listeNoteEvaluationId']
                })
                : [];
            const notesSaisiesParEvaluation = new Map(
                noteCounts.map(note => [
                    Number(note.listeNoteEvaluationId),
                    Number(note.get('notesSaisiesCount'))
                ])
            );

            return res.status(200).send(evaluations.map(evaluation => ({
                ...evaluation.get({ plain: true }),
                notesSaisiesCount: notesSaisiesParEvaluation.get(Number(evaluation.id)) || 0
            })));
        } catch (error) {
            console.error("Erreur récupération résumé des PV:", error);
            return res.status(500).json({ success: false, message: "Erreur lors du chargement des PV" });
        }
    }

    static async getListeNoteEvaluation(req: Request, res: Response): Promise<Response> {
        try {
            const filtreVisibilite = await filtreEvaluationsVisibles(req);
            const where: any = { id: req.params.id, ...(filtreVisibilite || {}) };
            if (req.utilisateurRole === RolesUtilisateur.ENSEIGNANT || req.utilisateurRole === RolesUtilisateur.APPRENANT) {
                where.statutGestion = 'publie';
            }
            const noteInclude: any = {
                association: ListeNoteEvaluation.associations.notesEvaluation,
                include: [NoteEvaluation.associations.coursParticipant]
            };
            if (req.utilisateurRole === RolesUtilisateur.APPRENANT) {
                const participants = await CoursParticipant.findAll({
                    where: { utilisateurId: req.utilisateurId! },
                    attributes: ['id']
                });
                noteInclude.where = {
                    coursParticipantId: { [Op.in]: participants.map(item => item.id) },
                    statut: 'publie'
                };
            }
            const listeNoteEvaluation = await ListeNoteEvaluation.findOne({
                where,
                include: [
                    ListeNoteEvaluation.associations.typeNoteEvaluation,
                    {
                        association: ListeNoteEvaluation.associations.cours,
                        include: [
                            Cours.associations.classe,
                            { association: Cours.associations.enseignant, include: [Enseignant.associations.utilisateur] },
                            { association: Cours.associations.parcours, include: [Parcours.associations.niveauEtude] }
                        ]
                    },
                    ListeNoteEvaluation.associations.ecue,
                    noteInclude
                ]
            });

            if (listeNoteEvaluation == null)
                return res.status(404).json({ success: false, message: "ListeNoteEvaluation non trouvée" });

            return res.status(200).send(listeNoteEvaluation);
        } catch (error) {
            console.error("Erreur récupération évaluation:", error);
            return res.status(500).json({ success: false, message: "Erreur lors de la récupération de l'évaluation" });
        }
    }

    static async verifierDoublonPv(req: Request, res: Response): Promise<Response> {
        const { anneeAcademiqueId, semestre, classeId, coursId, ecueId, typeNoteEvaluationId } = req.query;
        if (!anneeAcademiqueId || !classeId || !coursId || !ecueId || !typeNoteEvaluationId) {
            return res.status(400).json({ success: false, message: "Tous les identifiants du PV sont requis" });
        }
        const type = await TypeNoteEvaluation.findByPk(Number(typeNoteEvaluationId));
        if (!type) return res.status(404).json({ success: false, existe: false, message: "Type de PV introuvable" });
        const candidates = await ListeNoteEvaluation.findAll({
            where: {
                coursId: Number(coursId),
                ecueId: Number(ecueId),
                anneeAcademiqueId: Number(anneeAcademiqueId)
            },
            include: [ListeNoteEvaluation.associations.typeNoteEvaluation]
        });
        const existing = candidates.find((item: any) =>
            String(item.typeNoteEvaluation?.categorie || '').toLowerCase()
            === String(type.categorie || '').toLowerCase()
        );
        return res.status(200).json({
            existe: !!existing,
            pvId: existing ? existing.id : null,
            message: existing ? "Ce PV existe déjà pour cette matière, cette classe et cet semestre" : "Aucun doublon trouvé"
        });
    }

    static async creerPvEnLot(req: Request, res: Response): Promise<Response> {
        if (req.utilisateurRole !== RolesUtilisateur.SECRETAIRE
            && req.utilisateurRole !== RolesUtilisateur.SUPERVISEUR_GENERAL) {
            return res.status(403).json({ success: false, message: "Création en lot réservée au Secrétariat ou au SG" });
        }
        const { anneeAcademiqueId, semestre, classeId, typeNoteEvaluationId, date, heureDebut, heureFin } = req.body;
        if (!anneeAcademiqueId || !classeId || !typeNoteEvaluationId) {
            return res.status(400).json({ success: false, message: "Année, classe et type de PV sont requis" });
        }
        if (!req.etablissementId) {
            return res.status(403).json({ success: false, message: "Aucun site actif sélectionné" });
        }
        const classe = await Classe.findByPk(Number(classeId), { attributes: ['id', 'etablissementId'] });
        if (!classe) {
            return res.status(404).json({ success: false, message: "Classe introuvable" });
        }
        if (Number(classe.etablissementId) !== Number(req.etablissementId)) {
            return res.status(403).json({ success: false, message: "Cette classe n’appartient pas au site actif" });
        }
        const type = await TypeNoteEvaluation.findByPk(Number(typeNoteEvaluationId));
        if (!type) return res.status(400).json({ success: false, message: "Type de PV introuvable" });
        const categorie = String(type.categorie || '').toLowerCase();
        if (!['devoir', 'examen'].includes(categorie)) {
            return res.status(400).json({ success: false, message: "Seuls les types Devoir et Examen sont autorisés" });
        }

        const coursWhere: any = {
            classeId: Number(classeId),
            etablissementId: Number(req.etablissementId)
        };
        if (semestre) coursWhere.semestre = semestre;
        const cours = await Cours.findAll({ where: coursWhere, attributes: ['id', 'intitule', 'enseignantId'] });
        const coursIds = cours.map(item => Number(item.id));
        const ecues = await Ecue.findAll({
            where: { coursId: { [Op.in]: coursIds } },
            attributes: ['id', 'coursId', 'enseignantId']
        });
        const ecueIds = ecues.map(item => Number(item.id));
        const creees: any[] = [];
        const existants: any[] = [];
        for (const ecue of ecues) {
            const coursCourant = cours.find(item => Number(item.id) === Number(ecue.coursId));
            if (!coursCourant) continue;
            const candidates = await ListeNoteEvaluation.findAll({
                where: {
                    coursId: Number(coursCourant.id),
                    ecueId: Number(ecue.id),
                    anneeAcademiqueId: Number(anneeAcademiqueId)
                },
                include: [ListeNoteEvaluation.associations.typeNoteEvaluation]
            });
            const existing = candidates.find((item: any) =>
                String(item.typeNoteEvaluation?.categorie || '').toLowerCase() === categorie
            );
            if (existing) {
                existants.push({ coursId: coursCourant.id, ecueId: ecue.id, pvId: existing.id, matiere: coursCourant.intitule });
                continue;
            }
            const pv = await ListeNoteEvaluation.create({
                date: date || new Date(),
                dateLimiteSaisie: null,
                heureDebut: heureDebut || '08:00',
                heureFin: heureFin || '10:00',
                commentaire: '',
                poidsTypeNoteEvaluation: categorie === 'devoir' ? 40 : 60,
                typeNoteEvaluationId: Number(typeNoteEvaluationId),
                coursId: Number(coursCourant.id),
                ecueId: Number(ecue.id),
                enseignantId: ecue.enseignantId || coursCourant.enseignantId || null,
                anneeAcademiqueId: Number(anneeAcademiqueId),
                creeParId: req.utilisateurId || null,
                creeParRole: req.utilisateurRole || null,
                statutGestion: 'brouillon'
            } as any);
            await AuditEvaluation.create({
                evaluationId: pv.id,
                effectuePar: req.utilisateurId!,
                action: 'creation_pv_lot',
                ancienneValeur: null,
                nouvelleValeur: JSON.stringify({ type: categorie, classeId, coursId: coursCourant.id })
            });
            if (categorie === 'examen' && (ecue.enseignantId || coursCourant.enseignantId)) {
                const enseignantId = ecue.enseignantId || coursCourant.enseignantId;
                const enseignant = await Enseignant.findByPk(Number(enseignantId));
                if (enseignant?.utilisateurId) {
                    await Notification.create({
                        utilisateurId: enseignant.utilisateurId,
                        evaluationId: pv.id,
                        type: 'evaluation_pv_examen_cree',
                        titre: 'PV EXAMEN créé',
                        message: `Un PV EXAMEN a été créé pour ${coursCourant.intitule}.`,
                        lien: `/cours/notes/${pv.id}/saisie`,
                        lu: false
                    });
                }
            }
            creees.push({ coursId: coursCourant.id, ecueId: ecue.id, pvId: pv.id, matiere: coursCourant.intitule });
        }
        return res.status(201).json({
            success: true,
            creees,
            dejaExistants: existants,
            rapport: { crees: creees.length, dejaExistants: existants.length, total: coursIds.length }
        });
    }

    static async createListeNoteEvaluation(req: Request, res: Response): Promise<Response> {

        const estEnseignant = req.utilisateurRole === RolesUtilisateur.ENSEIGNANT;
        if (estEnseignant && !req.etablissementId) {
            return res.status(403).json({ success: false, message: "Aucun site actif sélectionné" });
        }

        try {
            validateEvaluationInput(req.body);
        } catch (e) {
            if (e instanceof ValidationError) {
                return res.status(400).json({ success: false, message: e.message });
            }
            throw e;
        }

        if (!Number.isSafeInteger(Number(req.body.ecueId)) || Number(req.body.ecueId) <= 0) {
            return res.status(400).json({ success: false, message: "Un ECUE valide doit être associé à l’évaluation" });
        }

        try {
            let listeNoteEvaluation: ListeNoteEvaluation = new ListeNoteEvaluation();
            listeNoteEvaluation.date = req.body.date
            const type = await TypeNoteEvaluation.findByPk(req.body.typeNoteEvaluationId);
            if (!type) {
                return res.status(400).json({ success: false, message: "Type d'évaluation introuvable" });
            }
            if (estEnseignant && String(type.categorie).toLowerCase() !== 'devoir') {
                return res.status(403).json({ success: false, message: "Un enseignant peut créer un devoir, mais pas un examen" });
            }
            const dateEvaluation = new Date(req.body.date);
            if (Number.isNaN(dateEvaluation.getTime())) {
                const estExamen = String(type.categorie).toLowerCase() === 'examen'
                    || String(type.libelle).toLowerCase().includes('examen');
                return res.status(400).json({
                    success: false,
                    message: estExamen ? "Date d'examen invalide" : "Date d'évaluation invalide"
                });
            }
            const cours = await Cours.findByPk(req.body.coursId, {
                include: [{
                    association: Cours.associations.classe,
                    attributes: ['id', 'etablissementId'],
                    required: false,
                }],
            });
            if (!cours) return res.status(400).json({ success: false, message: "Cours introuvable" });
            if (!cours.classeId) {
                return res.status(400).json({
                    success: false,
                    message: "Cette UE est un cours catalogue non lié à une classe. Sélectionnez une UE associée à une classe."
                });
            }
            if (
                req.etablissementId
                && req.utilisateurRole
                && [RolesUtilisateur.SECRETAIRE, RolesUtilisateur.SUPERVISEUR_GENERAL, RolesUtilisateur.ADMIN].includes(req.utilisateurRole as RolesUtilisateur)
            ) {
                const siteCours = Number(cours.etablissementId)
                    || Number((cours as any).classe?.etablissementId);
                if (!Number.isSafeInteger(siteCours) || siteCours !== Number(req.etablissementId)) {
                    return res.status(403).json({ success: false, message: "Ce cours n’appartient pas au site actif" });
                }
            }
            const ecue = await Ecue.findByPk(req.body.ecueId);
            if (!ecue || Number(ecue.coursId) !== Number(cours.id)) {
                return res.status(400).json({ success: false, message: "L’ECUE sélectionné n’appartient pas au cours choisi" });
            }
            const policyUser = await EvaluationPolicyContextService.getUser(req);
            const policyContext = EvaluationPolicyContextService.buildContext(cours, ecue, String(type.categorie));
            if (!canOnEvaluation(policyUser, policyContext, EvaluationAction.CREER, req.etablissementId)) {
                const message = estEnseignant && String(type.categorie).toLowerCase() !== 'devoir'
                    ? "Un enseignant peut créer un devoir, mais pas un examen"
                    : "Vous n’êtes pas autorisé à créer une évaluation pour cette UE sur ce site";
                return res.status(403).json({ success: false, message });
            }
            const candidates = await ListeNoteEvaluation.findAll({
                where: {
                    coursId: req.body.coursId,
                    ecueId: req.body.ecueId,
                    anneeAcademiqueId: req.body.anneeAcademiqueId
                },
                include: [ListeNoteEvaluation.associations.typeNoteEvaluation]
            });
            const existing = candidates.find((item: any) =>
                String(item.typeNoteEvaluation?.categorie || '').toLowerCase()
                === String(type.categorie || '').toLowerCase()
            );
            if (existing) {
                return res.status(400).json({ success: false, alreadyExists: true });
            }
            listeNoteEvaluation.heureDebut = req.body.heureDebut
            listeNoteEvaluation.heureFin = req.body.heureFin
            listeNoteEvaluation.commentaire = req.body.commentaire
            listeNoteEvaluation.typeNoteEvaluationId = req.body.typeNoteEvaluationId
            listeNoteEvaluation.poidsTypeNoteEvaluation = req.body.poidsTypeNoteEvaluation
            listeNoteEvaluation.coursId = req.body.coursId
            listeNoteEvaluation.ecueId = ecue.id
            listeNoteEvaluation.enseignantId = ecue.enseignantId || cours.enseignantId
            listeNoteEvaluation.anneeAcademiqueId = req.body.anneeAcademiqueId
            listeNoteEvaluation.creeParId = req.utilisateurId || null
            listeNoteEvaluation.creeParRole = req.utilisateurRole || null
            listeNoteEvaluation.datePublication = estEnseignant ? new Date() : null
            listeNoteEvaluation.dateLimiteSaisie = null
            listeNoteEvaluation.statutGestion = estEnseignant ? 'publie' : 'brouillon'

            await listeNoteEvaluation.save();
            if (listeNoteEvaluation.id != null && req.utilisateurId != null) await AuditEvaluation.create({
                evaluationId: listeNoteEvaluation.id,
                effectuePar: req.utilisateurId!,
                action: 'creation_pv',
                ancienneValeur: null,
                nouvelleValeur: JSON.stringify({
                    type: String(type.categorie || '').toLowerCase(),
                    creeParRole: req.utilisateurRole,
                    creeParId: req.utilisateurId
                })
            });
            if (String(type.categorie || '').toLowerCase() === 'examen' && listeNoteEvaluation.enseignantId) {
                const enseignant = await Enseignant.findByPk(listeNoteEvaluation.enseignantId);
                if (enseignant?.utilisateurId) {
                    await Notification.create({
                        utilisateurId: enseignant.utilisateurId,
                        evaluationId: listeNoteEvaluation.id,
                        type: 'evaluation_pv_examen_cree',
                        titre: 'PV EXAMEN créé',
                        message: `Un PV EXAMEN a été créé pour ${cours.intitule}.`,
                        lien: `/cours/notes/${listeNoteEvaluation.id}/saisie`,
                        lu: false
                    });
                }
            }
            return res.status(201).send(listeNoteEvaluation);
        } catch (error) {
            console.error("Erreur création évaluation:", error);
            return res.status(500).json({ success: false, message: "Erreur lors de la création de l'évaluation" });
        }
    }

    static async updateListeNoteEvaluation(req: Request, res: Response): Promise<Response> {
        if (!peutGererEvaluations(req)) return res.status(403).json({ success: false, message: "Modification réservée à l’administration et au Secrétariat général" });
        const listeNoteEvaluation = await ListeNoteEvaluation.findByPk(req.params.id);
        if (listeNoteEvaluation != null) {
            if (listeNoteEvaluation.statutGestion !== 'brouillon') {
                return res.status(409).json({ success: false, message: "Une évaluation publiée ne peut plus être modifiée ici" });
            }
            try {
                let enseignantId = listeNoteEvaluation.enseignantId;
                if (req.body.ecueId !== undefined) {
                    const coursId = req.body.coursId ?? listeNoteEvaluation.coursId;
                    const ecue = await Ecue.findByPk(req.body.ecueId);
                    if (!ecue || Number(ecue.coursId) !== Number(coursId)) {
                        return res.status(400).json({ success: false, message: "L’ECUE sélectionné n’appartient pas au cours choisi" });
                    }
                    const cours = await Cours.findByPk(coursId);
                    enseignantId = ecue.enseignantId || cours?.enseignantId || null;
                }
                await listeNoteEvaluation.update({
                    date: req.body.date,
                    heureDebut: req.body.heureDebut,
                    heureFin: req.body.heureFin,
                    commentaire: req.body.commentaire,
                    typeNoteEvaluationId: req.body.typeNoteEvaluationId,
                    poidsTypeNoteEvaluation: req.body.poidsTypeNoteEvaluation,
                    coursId: req.body.coursId,
                    ...(req.body.ecueId !== undefined ? { ecueId: req.body.ecueId, enseignantId } : {})
                });
                return res.status(200).send(listeNoteEvaluation);
            } catch (error) {
                console.error("Erreur mise à jour évaluation:", error);
                return res.status(400).json({ success: false, message: "Erreur lors de la mise à jour" });
            }
        } else {
            return res.status(404).json({ success: false, message: "ListeNoteEvaluation non trouvée" });
        }
    }

    static async deleteListeNoteEvaluation(req: Request, res: Response): Promise<Response> {
        if (!peutGererEvaluations(req)) return res.status(403).json({ success: false, message: "Suppression réservée à l’administration et au Secrétariat général" });

        let listeNoteEvaluation: ListeNoteEvaluation | null = await ListeNoteEvaluation.findOne({ where: { id: req.params.id } });
        if (listeNoteEvaluation) {
            if (listeNoteEvaluation.statutGestion !== 'brouillon') {
                return res.status(409).json({ success: false, message: "Seule une évaluation en brouillon peut être supprimée" });
            }
            try {
                await listeNoteEvaluation.destroy();
                return res.status(200).json({ success: true, message: "ListeNoteEvaluation supprimée" });
            } catch (error) {
                console.error("Erreur suppression évaluation:", error);
                return res.status(500).json({ success: false, message: "Erreur lors de la suppression" });
            }
        } else {
            return res.status(404).json({ success: false, message: "ListeNoteEvaluation non trouvée" });
        }
    }

    static async publier(req: Request, res: Response): Promise<Response> {
            try {
                if (!Number.isSafeInteger(Number(req.params.id)) || Number(req.params.id) <= 0) {
                    return res.status(400).json({ success: false, message: "Identifiant d’évaluation invalide" });
                }
                const sequelize = DatabaseConnection.getInstance().sequelize;
                const result = await sequelize.transaction(async transaction => {
                    const evaluation = await ListeNoteEvaluation.findByPk(req.params.id, {
                        transaction,
                        lock: transaction.LOCK.UPDATE
                    });
                    if (!evaluation) return { status: 404 as const, body: { success: false, message: "Évaluation non trouvée" } };
                    const policyUser = await EvaluationPolicyContextService.getUser(req);
                    const policyContext = await EvaluationPolicyContextService.getContext(
                        evaluation,
                        null,
                        policyUser.enseignantId
                    );
                    if (!canOnEvaluation(policyUser, policyContext, EvaluationAction.PUBLIER_EVAL, req.etablissementId)) {
                        return { status: 403 as const, body: { success: false, message: "Vous n’êtes pas autorisé à publier cette évaluation sur ce site" } };
                    }
                    if (evaluation.statutGestion !== 'brouillon') {
                        return { status: 409 as const, body: { success: false, message: "Seule une évaluation en brouillon peut être publiée" } };
                    }

                    const cours = await Cours.findByPk(evaluation.coursId, { transaction });
                    if (!cours) return { status: 409 as const, body: { success: false, message: "Le cours associé à cette évaluation est introuvable" } };
                    const [classe, type, participants, enseignant] = await Promise.all([
                        cours.classeId ? Classe.findByPk(cours.classeId, { transaction }) : Promise.resolve(null),
                        TypeNoteEvaluation.findByPk(evaluation.typeNoteEvaluationId, { transaction }),
                        CoursParticipant.findAll({ where: { coursId: cours.id }, attributes: ['utilisateurId'], transaction }),
                        cours.enseignantId ? Enseignant.findByPk(cours.enseignantId, { transaction }) : Promise.resolve(null)
                    ]);

                    const datePublication = new Date();
                    const dateLimiteSaisie = new Date(datePublication);
                    dateLimiteSaisie.setUTCDate(dateLimiteSaisie.getUTCDate() + 14);
                    evaluation.statutGestion = 'publie';
                    evaluation.datePublication = datePublication;
                    evaluation.dateLimiteSaisie = dateLimiteSaisie;
                    evaluation.fenetreCorrectionJusqua = null;
                    await evaluation.save({ transaction });
                    await AuditEvaluation.create({
                        evaluationId: evaluation.id,
                        effectuePar: req.utilisateurId!,
                        action: 'publication',
                        motif: req.body?.motif || null,
                        ancienneValeur: 'brouillon',
                        nouvelleValeur: JSON.stringify({ statut: 'publie', datePublication, dateLimiteSaisie })
                    }, { transaction });

                    const destinatations = new Map<number, string>();
                    if (enseignant?.utilisateurId) destinatations.set(Number(enseignant.utilisateurId), 'evaluation_publiee_professeur');
                    for (const participant of participants) {
                        destinatations.set(Number(participant.utilisateurId), 'evaluation_publiee_etudiant');
                    }
                    const classeNom = (classe as any)?.libelle || 'Classe';
                    const dateLimite = dateLimiteSaisie.toISOString();
                    const messages = [...destinatations.entries()].map(([utilisateurId, typeNotification]) => ({
                        utilisateurId,
                        evaluationId: Number(evaluation.id),
                        type: typeNotification,
                        titre: `${type?.libelle || 'Évaluation'} publiée`,
                        message: `${type?.libelle || 'Évaluation'} pour ${cours.intitule}, classe ${classeNom}. Publication officielle le ${datePublication.toISOString()}; saisie des notes jusqu’au ${dateLimite}.`,
                        lien: `/cours/notes/${evaluation.id}/saisie`,
                        lu: false
                    }));
                    if (messages.length) await Notification.bulkCreate(messages, { transaction, ignoreDuplicates: true });
                    return { status: 200 as const, body: { success: true, evaluation } };
                });
                return res.status(result.status).json(result.body);
            } catch (error) {
                console.error("Erreur publication évaluation:", error);
                return res.status(500).json({ success: false, message: "L’évaluation n’a pas pu être publiée" });
            }
        }

        static async envoyer(req: Request, res: Response): Promise<Response> {
            if (!Number.isSafeInteger(Number(req.params.id)) || Number(req.params.id) <= 0) {
                return res.status(400).json({ success: false, message: "Identifiant d’évaluation invalide" });
            }
            try {
                const evaluation = await ListeNoteEvaluation.findByPk(req.params.id, {
                    include: [ListeNoteEvaluation.associations.notesEvaluation]
                });
                if (!evaluation) return res.status(404).json({ success: false, message: "PV non trouvé" });
                if (evaluation.statutGestion !== 'brouillon' && evaluation.statutGestion !== 'retourne') {
                    return res.status(409).json({ success: false, message: "Ce PV ne peut pas être envoyé dans son état actuel" });
                }

                const cours = await Cours.findByPk(evaluation.coursId);
                if (!cours) return res.status(409).json({ success: false, message: "Cours associé introuvable" });
                const participants = await CoursParticipant.findAll({
                    where: { coursId: evaluation.coursId },
                    attributes: ['id']
                });
                const notes = await NoteEvaluation.findAll({
                    where: {
                        listeNoteEvaluationId: evaluation.id,
                        coursParticipantId: { [Op.in]: participants.map(item => Number(item.id)) }
                    },
                    attributes: ['coursParticipantId', 'note', 'statutSpecial']
                });
                const notesMap = new Map(notes.map(note => [Number(note.coursParticipantId), note]));
                const manquants = participants
                    .filter(participant => {
                        const note = notesMap.get(Number(participant.id));
                        return !note || (!note.statutSpecial && (note.note == null || Number.isNaN(Number(note.note))));
                    })
                    .map(participant => Number(participant.id));
                if (manquants.length) {
                    return res.status(400).json({
                        success: false,
                        code: 'NOTES_INCOMPLETES',
                        message: "Tous les étudiants doivent avoir une note ou un statut spécial avant l’envoi",
                        participantsManquants: manquants
                    });
                }

                evaluation.statutGestion = 'en_attente';
                evaluation.dateEnvoi = new Date();
                evaluation.dateLimiteDepot = evaluation.dateLimiteDepot || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
                evaluation.motifRetour = null;
                await evaluation.save();
                await AuditEvaluation.create({
                    evaluationId: evaluation.id,
                    effectuePar: req.utilisateurId!,
                    action: 'envoi_pv',
                    ancienneValeur: 'brouillon',
                    nouvelleValeur: 'en_attente'
                });
                return res.status(200).json({ success: true, evaluation });
            } catch (error) {
                console.error("Erreur envoi PV:", error);
                return res.status(500).json({ success: false, message: "Le PV n’a pas pu être envoyé" });
            }
        }

        static async valider(req: Request, res: Response): Promise<Response> {
            if (req.utilisateurRole !== RolesUtilisateur.SERVICE_EVALUATIONS && req.utilisateurRole !== RolesUtilisateur.ADMIN) {
                return res.status(403).json({ success: false, message: "Validation réservée au Service Évaluations" });
            }
            try {
                const evaluation = await ListeNoteEvaluation.findByPk(req.params.id);
                if (!evaluation) return res.status(404).json({ success: false, message: "PV non trouvé" });
                if (evaluation.statutGestion !== 'en_attente') {
                    return res.status(409).json({ success: false, message: "Seul un PV EN ATTENTE peut être validé" });
                }
                evaluation.statutGestion = 'valide';
                evaluation.dateValidation = new Date();
                evaluation.verrouillageDefinitif = true;
                await evaluation.save();
                await NoteEvaluation.update(
                    { verrouillee: true, statut: 'publie' },
                    { where: { listeNoteEvaluationId: evaluation.id } }
                );
                await AuditEvaluation.create({
                    evaluationId: evaluation.id,
                    effectuePar: req.utilisateurId!,
                    action: 'validation_pv',
                    ancienneValeur: 'en_attente',
                    nouvelleValeur: 'valide'
                });
                return res.status(200).json({ success: true, evaluation });
            } catch (error) {
                console.error("Erreur validation PV:", error);
                return res.status(500).json({ success: false, message: "Le PV n’a pas pu être validé" });
            }
        }

        static async retourner(req: Request, res: Response): Promise<Response> {
            if (req.utilisateurRole !== RolesUtilisateur.SERVICE_EVALUATIONS && req.utilisateurRole !== RolesUtilisateur.ADMIN) {
                return res.status(403).json({ success: false, message: "Retour réservé au Service Évaluations" });
            }
            const motif = typeof req.body?.motif === 'string' ? req.body.motif.trim() : '';
            if (!motif) return res.status(400).json({ success: false, message: "Le motif du retour est obligatoire" });
            try {
                const evaluation = await ListeNoteEvaluation.findByPk(req.params.id);
                if (!evaluation) return res.status(404).json({ success: false, message: "PV non trouvé" });
                if (evaluation.statutGestion !== 'en_attente') {
                    return res.status(409).json({ success: false, message: "Seul un PV EN ATTENTE peut être retourné" });
                }
                evaluation.statutGestion = 'retourne';
                evaluation.motifRetour = motif;
                evaluation.verrouillageDefinitif = false;
                await evaluation.save();
                await AuditEvaluation.create({
                    evaluationId: evaluation.id,
                    effectuePar: req.utilisateurId!,
                    action: 'retour_pv',
                    motif,
                    ancienneValeur: 'en_attente',
                    nouvelleValeur: 'retourne'
                });
                return res.status(200).json({ success: true, evaluation });
            } catch (error) {
                console.error("Erreur retour PV:", error);
                return res.status(500).json({ success: false, message: "Le PV n’a pas pu être retourné" });
            }
        }

        static async archiver(req: Request, res: Response): Promise<Response> {
            if (req.utilisateurRole !== RolesUtilisateur.SERVICE_EVALUATIONS && req.utilisateurRole !== RolesUtilisateur.ADMIN) {
                return res.status(403).json({ success: false, message: "Archivage réservé au Service Évaluations" });
            }
            try {
                const evaluation = await ListeNoteEvaluation.findByPk(req.params.id);
                if (!evaluation) return res.status(404).json({ success: false, message: "PV non trouvé" });
                if (evaluation.statutGestion !== 'valide') {
                    return res.status(409).json({ success: false, message: "Seul un PV validé peut être archivé" });
                }
                evaluation.statutGestion = 'archive';
                await evaluation.save();
                await AuditEvaluation.create({
                    evaluationId: evaluation.id,
                    effectuePar: req.utilisateurId!,
                    action: 'archive_pv',
                    ancienneValeur: 'valide',
                    nouvelleValeur: 'archive'
                });
                return res.status(200).json({ success: true, evaluation });
            } catch (error) {
                console.error("Erreur archivage PV:", error);
                return res.status(500).json({ success: false, message: "Le PV n’a pas pu être archivé" });
            }
        }

        static async getCorrections(req: Request, res: Response): Promise<Response> {
            try {
                const where: any = {};
                if (req.query.statut) where.statut = String(req.query.statut);
                const corrections = await DemandeCorrection.findAll({
                    where,
                    order: [['createdAt', 'DESC']]
                });
                return res.status(200).json(corrections);
            } catch (error) {
                console.error("Erreur liste corrections:", error);
                return res.status(500).json({ success: false, message: "Les corrections n’ont pas pu être chargées" });
            }
        }

        static async demanderCorrection(req: Request, res: Response): Promise<Response> {
            const { pvId, noteId, ancienneValeur, nouvelleValeur, motif, justificatif } = req.body;
            if (!Number.isSafeInteger(Number(pvId)) || !Number.isSafeInteger(Number(noteId))) {
                return res.status(400).json({ success: false, message: "PV et note sont requis" });
            }
            if (!motif?.trim()) return res.status(400).json({ success: false, message: "Le motif est obligatoire" });
            if (!justificatif?.trim()) return res.status(400).json({ success: false, message: "Le justificatif est obligatoire" });
            const nouvelle = Number(nouvelleValeur);
            if (!['ABSENT', 'DISPENSE', 'DEFAILLANT'].includes(String(nouvelleValeur).toUpperCase()) && (Number.isNaN(nouvelle) || nouvelle < 0 || nouvelle > 20)) {
                return res.status(400).json({ success: false, message: "La nouvelle valeur doit être une note de 0 à 20 ou un statut spécial" });
            }
            try {
                const pv = await ListeNoteEvaluation.findByPk(Number(pvId));
                if (!pv) return res.status(404).json({ success: false, message: "PV non trouvé" });
                if (pv.statutGestion === 'archive') {
                    return res.status(409).json({ success: false, message: "Une correction sur PV ARCHIVÉ est interdite" });
                }
                const note = await NoteEvaluation.findByPk(Number(noteId));
                if (!note || Number(note.listeNoteEvaluationId) !== Number(pvId)) {
                    return res.status(404).json({ success: false, message: "Note du PV introuvable" });
                }
                const demande = await DemandeCorrection.create({
                    pvId: Number(pvId),
                    noteId: Number(noteId),
                    ancienneValeur: String(ancienneValeur),
                    nouvelleValeur: String(nouvelleValeur),
                    motif: String(motif).trim(),
                    justificatif: String(justificatif).trim(),
                    statut: 'EN_ATTENTE',
                    demandeurId: req.utilisateurId!
                });
                await AuditEvaluation.create({
                    evaluationId: pv.id,
                    effectuePar: req.utilisateurId!,
                    action: 'demande_correction',
                    motif: String(motif).trim(),
                    ancienneValeur: String(ancienneValeur),
                    nouvelleValeur: String(nouvelleValeur)
                });
                return res.status(201).json({ success: true, demande });
            } catch (error) {
                console.error("Erreur demande correction:", error);
                return res.status(500).json({ success: false, message: "La demande de correction n’a pas pu être créée" });
            }
        }

        static async approuverCorrection(req: Request, res: Response): Promise<Response> {
            if (req.utilisateurRole !== RolesUtilisateur.INSTITUTION && req.utilisateurRole !== RolesUtilisateur.ADMIN) {
                return res.status(403).json({ success: false, message: "Seul le Directeur peut approuver cette correction" });
            }
            try {
                const demande = await DemandeCorrection.findByPk(req.params.id);
                if (!demande) return res.status(404).json({ success: false, message: "Demande introuvable" });
                if (demande.statut !== 'EN_ATTENTE') return res.status(409).json({ success: false, message: "Cette demande n’est plus en attente" });
                demande.statut = 'APPROUVEE';
                demande.approbateurId = req.utilisateurId!;
                await demande.save();
                return res.status(200).json({ success: true, demande });
            } catch (error) {
                console.error("Erreur approbation correction:", error);
                return res.status(500).json({ success: false, message: "La correction n’a pas pu être approuvée" });
            }
        }

        static async executerCorrection(req: Request, res: Response): Promise<Response> {
            if (req.utilisateurRole !== RolesUtilisateur.SERVICE_EVALUATIONS && req.utilisateurRole !== RolesUtilisateur.ADMIN) {
                return res.status(403).json({ success: false, message: "Seul le Service Évaluations peut exécuter la correction" });
            }
            try {
                const demande = await DemandeCorrection.findByPk(req.params.id);
                if (!demande) return res.status(404).json({ success: false, message: "Demande introuvable" });
                if (demande.statut !== 'APPROUVEE') return res.status(409).json({ success: false, message: "La correction doit être approuvée avant exécution" });
                if (Number(demande.approbateurId) === Number(req.utilisateurId)) {
                    return res.status(403).json({ success: false, message: "La même personne ne peut pas approuver et exécuter la correction" });
                }
                const pv = await ListeNoteEvaluation.findByPk(demande.pvId);
                const note = await NoteEvaluation.findByPk(demande.noteId);
                if (!pv || !note) return res.status(404).json({ success: false, message: "PV ou note introuvable" });
                if (pv.statutGestion === 'archive') return res.status(409).json({ success: false, message: "PV ARCHIVÉ : correction interdite" });

                const nouvelle = String(demande.nouvelleValeur).toUpperCase();
                if (['ABSENT', 'DISPENSE', 'DEFAILLANT'].includes(nouvelle)) {
                    note.note = null;
                    note.statutSpecial = nouvelle as any;
                } else {
                    const valeur = Number(nouvelle);
                    if (valeur < 0 || valeur > 20) return res.status(400).json({ success: false, message: "Valeur corrigée hors limite" });
                    note.note = valeur;
                    note.statutSpecial = null;
                }
                note.verrouillee = false;
                await note.save();
                pv.statutGestion = 'en_attente';
                pv.verrouillageDefinitif = false;
                pv.dateValidation = null;
                await pv.save();
                demande.statut = 'EXECUTEE';
                demande.executeurId = req.utilisateurId!;
                await demande.save();
                await AuditEvaluation.create({
                    evaluationId: pv.id,
                    effectuePar: req.utilisateurId!,
                    action: 'execution_correction',
                    ancienneValeur: demande.ancienneValeur,
                    nouvelleValeur: demande.nouvelleValeur
                });
                return res.status(200).json({ success: true, demande, pv, note });
            } catch (error) {
                console.error("Erreur exécution correction:", error);
                return res.status(500).json({ success: false, message: "La correction n’a pas pu être exécutée" });
            }
        }

        private static async changerBlocage(req: Request, res: Response, bloquer: boolean): Promise<Response> {
            if (!estSuperviseur(req)) return res.status(403).json({ success: false, message: "Action réservée au Superviseur général" });
            const motif = typeof req.body?.motif === 'string' ? req.body.motif.trim() : '';
            if (!motif) return res.status(400).json({ success: false, message: "Un motif est requis pour cette action" });
            try {
                if (!Number.isSafeInteger(Number(req.params.id)) || Number(req.params.id) <= 0) {
                    return res.status(400).json({ success: false, message: "Identifiant d’évaluation invalide" });
                }
                const evaluation = await exigerEvaluationVisible(req, res, Number(req.params.id));
                if (!evaluation) return res;
                if (evaluation.verrouillageDefinitif && !bloquer) {
                    return res.status(409).json({ success: false, message: "Une évaluation clôturée définitivement ne peut pas être rouverte" });
                }
                const oldValue = JSON.stringify({
                    saisieBloquee: evaluation.saisieBloquee,
                    saisieBloqueeJusqua: evaluation.saisieBloqueeJusqua,
                    fenetreCorrectionJusqua: evaluation.fenetreCorrectionJusqua,
                    motifBlocage: evaluation.motifBlocage
                });
                let saisieBloqueeJusqua: Date | null = null;
                if (bloquer && req.body?.saisieBloqueeJusqua) {
                    saisieBloqueeJusqua = new Date(req.body.saisieBloqueeJusqua);
                    if (Number.isNaN(saisieBloqueeJusqua.getTime()) || saisieBloqueeJusqua.getTime() <= Date.now()) {
                        return res.status(400).json({ success: false, message: "La date de réouverture doit être valide et future" });
                    }
                }
                evaluation.saisieBloquee = bloquer;
                evaluation.saisieBloqueeJusqua = saisieBloqueeJusqua;
                if (bloquer) evaluation.fenetreCorrectionJusqua = null;
                evaluation.motifBlocage = bloquer ? motif : null;
                evaluation.bloqueePar = bloquer ? req.utilisateurId! : null;
                await evaluation.save();
                await AuditEvaluation.create({
                    evaluationId: evaluation.id,
                    effectuePar: req.utilisateurId!,
                    action: bloquer ? 'blocage_evaluation' : 'deblocage_evaluation',
                    motif,
                    ancienneValeur: oldValue,
                    nouvelleValeur: JSON.stringify({
                        saisieBloquee: evaluation.saisieBloquee,
                        saisieBloqueeJusqua: evaluation.saisieBloqueeJusqua,
                        fenetreCorrectionJusqua: evaluation.fenetreCorrectionJusqua,
                        motifBlocage: evaluation.motifBlocage
                    })
                });
                const cours = await Cours.findByPk(evaluation.coursId);
                const enseignant = cours?.enseignantId ? await Enseignant.findByPk(cours.enseignantId) : null;
                if (enseignant?.utilisateurId) {
                    await Notification.create({
                        utilisateurId: Number(enseignant.utilisateurId),
                        evaluationId: Number(evaluation.id),
                        type: bloquer ? 'evaluation_saisie_bloquee' : 'evaluation_saisie_debloquee',
                        titre: bloquer ? 'Saisie des notes suspendue' : 'Saisie des notes réouverte',
                        message: bloquer
                            ? `La saisie est suspendue. Motif : ${motif}${saisieBloqueeJusqua ? ` Réouverture prévue le ${saisieBloqueeJusqua.toISOString()}.` : ''}`
                            : `La saisie des notes est réouverte. Motif : ${motif}`,
                        lien: `/cours/notes/${evaluation.id}/saisie`,
                        lu: false
                    });
                }
                return res.status(200).json({ success: true, evaluation });
            } catch (error) {
                console.error("Erreur blocage évaluation:", error);
                return res.status(500).json({ success: false, message: "L’état de blocage n’a pas pu être modifié" });
            }
        }

        static async bloquerSaisie(req: Request, res: Response): Promise<Response> {
            return this.changerBlocage(req, res, true);
        }

        static async debloquerSaisie(req: Request, res: Response): Promise<Response> {
            return this.changerBlocage(req, res, false);
        }

        static async cloturerDefinitivement(req: Request, res: Response): Promise<Response> {
            if (!estSuperviseur(req)) return res.status(403).json({ success: false, message: "Clôture réservée au Superviseur général" });
            const motif = typeof req.body?.motif === 'string' ? req.body.motif.trim() : '';
            if (!motif) return res.status(400).json({ success: false, message: "Un motif est requis pour la clôture définitive" });
            try {
                if (!Number.isSafeInteger(Number(req.params.id)) || Number(req.params.id) <= 0) {
                    return res.status(400).json({ success: false, message: "Identifiant d’évaluation invalide" });
                }
                const evaluation = await exigerEvaluationVisible(req, res, Number(req.params.id));
                if (!evaluation) return res;
                if (evaluation.verrouillageDefinitif) return res.status(409).json({ success: false, message: "Cette évaluation est déjà clôturée définitivement" });
                const ancienneValeur = JSON.stringify({
                    saisieBloquee: evaluation.saisieBloquee,
                    saisieBloqueeJusqua: evaluation.saisieBloqueeJusqua,
                    verrouillageDefinitif: false
                });
                evaluation.saisieBloquee = true;
                evaluation.saisieBloqueeJusqua = null;
                evaluation.fenetreCorrectionJusqua = null;
                evaluation.verrouillageDefinitif = true;
                evaluation.motifBlocage = motif;
                evaluation.bloqueePar = req.utilisateurId!;
                await evaluation.save();
                await AuditEvaluation.create({
                    evaluationId: evaluation.id,
                    effectuePar: req.utilisateurId!,
                    action: 'cloture_definitive',
                    motif,
                    ancienneValeur,
                    nouvelleValeur: JSON.stringify({
                        saisieBloquee: true,
                        saisieBloqueeJusqua: null,
                        fenetreCorrectionJusqua: null,
                        verrouillageDefinitif: true
                    })
                });
                return res.status(200).json({ success: true, evaluation });
            } catch (error) {
                console.error("Erreur clôture évaluation:", error);
                return res.status(500).json({ success: false, message: "L’évaluation n’a pas pu être clôturée" });
            }
        }

        static async prolongerDelai(req: Request, res: Response): Promise<Response> {
            if (!estSuperviseur(req)) return res.status(403).json({ success: false, message: "Prolongation réservée au Superviseur général" });
            const motif = typeof req.body?.motif === 'string' ? req.body.motif.trim() : '';
            const dateLimite = new Date(req.body?.dateLimiteSaisie);
            if (!motif || Number.isNaN(dateLimite.getTime()) || dateLimite.getTime() <= Date.now()) {
                return res.status(400).json({ success: false, message: "Une nouvelle échéance future et un motif sont requis" });
            }
            try {
                if (!Number.isSafeInteger(Number(req.params.id)) || Number(req.params.id) <= 0) {
                    return res.status(400).json({ success: false, message: "Identifiant d’évaluation invalide" });
                }
                const evaluation = await exigerEvaluationVisible(req, res, Number(req.params.id));
                if (!evaluation) return res;
                if (evaluation.verrouillageDefinitif) return res.status(409).json({ success: false, message: "Une évaluation clôturée définitivement ne peut pas être prolongée" });
                const ancienneValeur = evaluation.dateLimiteSaisie?.toISOString() || null;
                evaluation.dateLimiteSaisie = dateLimite;
                if (evaluation.fenetreCorrectionJusqua && new Date(evaluation.fenetreCorrectionJusqua).getTime() > Date.now()) {
                    evaluation.fenetreCorrectionJusqua = dateLimite;
                }
                await evaluation.save();
                await AuditEvaluation.create({
                    evaluationId: evaluation.id,
                    effectuePar: req.utilisateurId!,
                    action: 'prolongation_delai',
                    motif,
                    ancienneValeur,
                    nouvelleValeur: dateLimite.toISOString()
                });
                const cours = await Cours.findByPk(evaluation.coursId);
                if (cours?.enseignantId) {
                    const enseignant = await Enseignant.findByPk(cours.enseignantId);
                    if (enseignant?.utilisateurId) {
                        await Notification.create({
                            utilisateurId: Number(enseignant.utilisateurId),
                            evaluationId: Number(evaluation.id),
                            type: 'evaluation_delai_prolonge',
                            titre: 'Délai de saisie prolongé',
                            message: `Le délai de saisie a été prolongé jusqu’au ${dateLimite.toISOString()}. Motif : ${motif}`,
                            lien: `/cours/notes/${evaluation.id}/saisie`,
                            lu: false
                        });
                    }
                }
                return res.status(200).json({ success: true, evaluation });
            } catch (error) {
                console.error("Erreur prolongation délai:", error);
                return res.status(500).json({ success: false, message: "Le délai n’a pas pu être prolongé" });
            }
        }

        static async ouvrirFenetreCorrection(req: Request, res: Response): Promise<Response> {
            if (!estSuperviseur(req)) return res.status(403).json({ success: false, message: "Action réservée au Superviseur général" });
            const motif = typeof req.body?.motif === 'string' ? req.body.motif.trim() : '';
            const dateLimite = new Date(req.body?.dateLimiteSaisie);
            if (!motif || Number.isNaN(dateLimite.getTime()) || dateLimite.getTime() <= Date.now()) {
                return res.status(400).json({ success: false, message: "Un motif et une échéance future sont requis" });
            }
            try {
                if (!Number.isSafeInteger(Number(req.params.id)) || Number(req.params.id) <= 0) {
                    return res.status(400).json({ success: false, message: "Identifiant d’évaluation invalide" });
                }
                const evaluation = await exigerEvaluationVisible(req, res, Number(req.params.id));
                if (!evaluation) return res;
                if (evaluation.statutGestion !== 'publie') {
                    return res.status(409).json({ success: false, message: "Seule une évaluation publiée peut être rouverte pour correction" });
                }
                if (evaluation.verrouillageDefinitif) {
                    return res.status(409).json({ success: false, message: "Une évaluation clôturée définitivement ne peut pas être rouverte" });
                }

                const ancienneValeur = JSON.stringify({
                    saisieBloquee: evaluation.saisieBloquee,
                    saisieBloqueeJusqua: evaluation.saisieBloqueeJusqua,
                    fenetreCorrectionJusqua: evaluation.fenetreCorrectionJusqua,
                    dateLimiteSaisie: evaluation.dateLimiteSaisie
                });
                evaluation.saisieBloquee = false;
                evaluation.saisieBloqueeJusqua = null;
                evaluation.fenetreCorrectionJusqua = dateLimite;
                evaluation.motifBlocage = null;
                evaluation.bloqueePar = null;
                evaluation.dateLimiteSaisie = dateLimite;
                await evaluation.save();
                await AuditEvaluation.create({
                    evaluationId: evaluation.id,
                    effectuePar: req.utilisateurId!,
                    action: 'fenetre_correction_reclamation',
                    motif,
                    ancienneValeur,
                    nouvelleValeur: JSON.stringify({
                        saisieBloquee: false,
                        fenetreCorrectionJusqua: dateLimite,
                        dateLimiteSaisie: dateLimite
                    })
                });
                const cours = await Cours.findByPk(evaluation.coursId);
                const enseignant = cours?.enseignantId ? await Enseignant.findByPk(cours.enseignantId) : null;
                if (enseignant?.utilisateurId) {
                    await Notification.create({
                        utilisateurId: Number(enseignant.utilisateurId),
                        evaluationId: Number(evaluation.id),
                        type: 'evaluation_correction_reclamation',
                        titre: 'Correction de notes autorisée',
                        message: `La saisie des notes de l’évaluation ${cours?.intitule || ''} est réouverte jusqu’au ${dateLimite.toISOString()} pour traiter une réclamation. Motif : ${motif}`,
                        lien: `/cours/notes/${evaluation.id}/saisie`,
                        lu: false
                    });
                }
                return res.status(200).json({ success: true, evaluation });
            } catch (error) {
                console.error("Erreur ouverture fenêtre de correction:", error);
                return res.status(500).json({ success: false, message: "La fenêtre de correction n’a pas pu être ouverte" });
            }
        }

        static async getSuivi(req: Request, res: Response): Promise<Response> {
            if (!estSuperviseur(req)) return res.status(403).json({ success: false, message: "Suivi réservé au Superviseur général" });
            try {
                const filtreVisibilite = await filtreEvaluationsVisibles(req);
                const evaluations = await ListeNoteEvaluation.findAll({
                    where: filtreVisibilite || {},
                    include: [
                        ListeNoteEvaluation.associations.typeNoteEvaluation,
                        ListeNoteEvaluation.associations.anneeAcademique,
                        ListeNoteEvaluation.associations.ecue,
                        { association: ListeNoteEvaluation.associations.cours, include: [
                            Cours.associations.classe,
                            { association: Cours.associations.enseignant, include: [Enseignant.associations.utilisateur] }
                        ] },
                        { association: ListeNoteEvaluation.associations.notesEvaluation }
                    ],
                    order: [['datePublication', 'DESC'], ['id', 'DESC']]
                });
                const data = await Promise.all(evaluations.map(async evaluation => {
                    const participants = await CoursParticipant.findAll({
                        where: { coursId: evaluation.coursId },
                        include: [{
                            association: CoursParticipant.associations.cursusApprenant,
                            where: { anneeAcademiqueId: evaluation.anneeAcademiqueId },
                            required: true,
                            attributes: []
                        }],
                        attributes: ['id']
                    });
                    const participantIds = new Set(participants.map(item => Number(item.id)));
                    const saisies = (evaluation.notesEvaluation || []).filter(item =>
                        item.note !== null && participantIds.has(Number(item.coursParticipantId))
                    ).length;
                    return {
                        id: evaluation.id,
                        statut: evaluation.statutGestion,
                        datePublication: evaluation.datePublication,
                        dateLimiteSaisie: evaluation.dateLimiteSaisie,
                        saisieBloquee: evaluation.saisieBloquee,
                        saisieBloqueeJusqua: evaluation.saisieBloqueeJusqua,
                        fenetreCorrectionJusqua: evaluation.fenetreCorrectionJusqua,
                        verrouillageDefinitif: evaluation.verrouillageDefinitif,
                        participants: participantIds.size,
                        notesSaisies: saisies,
                        progression: participantIds.size ? Math.round(saisies * 100 / participantIds.size) : 100,
                        cours: evaluation.cours,
                        typeNoteEvaluation: evaluation.typeNoteEvaluation
                    };
                }));
                return res.status(200).json(data);
            } catch (error) {
                console.error("Erreur suivi évaluations:", error);
                return res.status(500).json({ success: false, message: "Le suivi des évaluations n’a pas pu être chargé" });
            }
        }

        static async getAudit(req: Request, res: Response): Promise<Response> {
            if (!estSuperviseur(req)) return res.status(403).json({ success: false, message: "Historique réservé au Superviseur général" });
            try {
                if (!Number.isSafeInteger(Number(req.params.id)) || Number(req.params.id) <= 0) {
                    return res.status(400).json({ success: false, message: "Identifiant d’évaluation invalide" });
                }
                const evaluation = await exigerEvaluationVisible(req, res, Number(req.params.id));
                if (!evaluation) return res;
                const audit = await AuditEvaluation.findAll({
                    where: { evaluationId: evaluation.id },
                    order: [['createdAt', 'DESC']]
                });
                return res.status(200).json(audit);
            } catch (error) {
                console.error("Erreur historique évaluation:", error);
                return res.status(500).json({ success: false, message: "L’historique n’a pas pu être chargé" });
            }
        }

    static async getCount(req: Request, res: Response): Promise<Response> {
        try {
            const visibleCourseIds = await coursVisibles(req);
            if (visibleCourseIds !== null && !visibleCourseIds.length) {
                return res.status(403).json({ success: false });
            }
            const filtreVisibilite = await filtreEvaluationsVisibles(req);
            const options: CountOptions<InferAttributes<ListeNoteEvaluation>> = {
                where: filtreVisibilite || {}
            };
            const value = await ListeNoteEvaluation.count(options);
            return res.status(200).json({ success: true, count: value });
        } catch (error) {
            console.error("Erreur comptage évaluations:", error);
            return res.status(500).json({ success: false, message: "Erreur lors du comptage" });
        }
    }

    static async exportPv(req: Request, res: Response): Promise<Response> {
        try {
            if ((req as any).utilisateurRole === RolesUtilisateur.APPRENANT) {
                return res.status(403).json({ success: false, message: "Vous n'avez pas le droit d'exporter un procès-verbal de notes" })
            }

            const evaluationId = Number(req.params.id)
            if (!Number.isSafeInteger(evaluationId) || evaluationId <= 0) {
                return res.status(400).json({ success: false, message: "Identifiant d’évaluation invalide" })
            }
            const evaluation = await exigerEvaluationVisible(req, res, evaluationId)
            if (!evaluation) return res.status(404).json({ success: false, message: "Évaluation non trouvée" })
            const format = (req.query.format as string || 'excel').toLowerCase()

            if (format === 'pdf') {
                const pdfBuffer = await PvDevoirService.exportPdf(evaluationId)
                res.setHeader('Content-Type', 'application/pdf')
                res.setHeader('Content-Disposition', `attachment; filename="PV_Devoir_${evaluationId}_${new Date().toISOString().split('T')[0]}.pdf"`)
                res.send(pdfBuffer)
                return res
            }

            const excelBuffer = await PvDevoirService.exportExcel(evaluationId)
            res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
            res.setHeader('Content-Disposition', `attachment; filename="PV_Devoir_${evaluationId}_${new Date().toISOString().split('T')[0]}.xlsx"`)
            res.send(excelBuffer)
            return res
        } catch (error) {
            console.error("Erreur export PV:", error);
            if (error instanceof Error && error.message.includes("non trouvée"))
                return res.status(404).json({ success: false, message: error.message })
            return res.status(500).json({ success: false, message: "Erreur lors de l'export du PV" })
        }
    }

    static async importPv(req: Request, res: Response): Promise<Response> {
        try {
            if (!req.file) {
                return res.status(400).json({ success: false, message: "Aucun fichier fourni" })
            }

            const evaluation = await exigerEvaluationVisible(req, res, Number(req.params.id))

            if (!evaluation) {
                return res.status(404).json({ success: false, message: "Évaluation non trouvée" })
            }
            const policyUser = await EvaluationPolicyContextService.getUser(req);
            const policyContext = await EvaluationPolicyContextService.getContext(
                evaluation,
                null,
                policyUser.enseignantId
            );
            if (!canOnEvaluation(policyUser, policyContext, EvaluationAction.IMPORTER, req.etablissementId)) {
                if (req.file?.path) fs.unlink(req.file.path, () => {})
                return res.status(403).json({ success: false, message: "Vous n’êtes pas autorisé à importer les notes de cette évaluation" })
            }
            if (
                !evaluationOuvertePourSaisie(evaluation)
            ) {
                if (req.file?.path) fs.unlink(req.file.path, () => {})
                return res.status(409).json({ success: false, message: "Cette évaluation n’est pas ouverte à la saisie" })
            }

            const participants = await CoursParticipant.findAll({
                where: { coursId: evaluation.coursId },
                include: [
                    {
                        association: CoursParticipant.associations.utilisateur,
                        attributes: ['nom', 'prenoms', 'identifiant'],
                        required: true,
                    },
                    {
                        association: CoursParticipant.associations.cursusApprenant,
                        where: { anneeAcademiqueId: evaluation.anneeAcademiqueId },
                        include: [{ association: CursusApprenant.associations.demandeInscription }],
                        required: true,
                    }
                ]
            })

            const results: { matricule: string, nom: string, note: number | null, status: string }[] = []
            const errors: string[] = []

            const importedParticipantIds: number[] = []

            const enregistrerNote = async (participant: any, note: number): Promise<boolean> => {
                let valeur: number | null
                try {
                    valeur = validateNoteValue(note)
                } catch (error) {
                    if (error instanceof NoteValidationError) return false
                    throw error
                }
                return DatabaseConnection.getInstance().sequelize.transaction(async transaction => {
                    const currentEvaluation = await ListeNoteEvaluation.findByPk(evaluation.id, {
                        transaction,
                        lock: transaction.LOCK.UPDATE
                    })
                    if (
                        !currentEvaluation
                        || !evaluationOuvertePourSaisie(currentEvaluation)
                    ) return false
                    const existingNote = await NoteEvaluation.findOne({
                        where: { listeNoteEvaluationId: evaluation.id, coursParticipantId: participant.id },
                        transaction,
                        lock: transaction.LOCK.UPDATE
                    })
                    if (existingNote?.verrouillee) return false
                    if (existingNote?.statut === 'publie' && !fenetreCorrectionOuverte(currentEvaluation)) return false
                    if (existingNote) {
                        const ancienneNote = existingNote.note
                        existingNote.note = valeur
                        await existingNote.save({ transaction })
                        if (ancienneNote !== valeur) {
                            await AuditNote.create({
                                noteEvaluationId: existingNote.id,
                                ancienneNote,
                                nouvelleNote: valeur,
                                modifiePar: req.utilisateurId!,
                                motif: 'Import du procès-verbal',
                                action: 'modification_note'
                            }, { transaction })
                        }
                    } else {
                        const created = await NoteEvaluation.create({
                            listeNoteEvaluationId: Number(evaluation.id),
                            coursParticipantId: Number(participant.id),
                            note: valeur
                        }, { transaction })
                        await AuditNote.create({
                            noteEvaluationId: created.id,
                            ancienneNote: null,
                            nouvelleNote: valeur,
                            modifiePar: req.utilisateurId!,
                            motif: 'Import du procès-verbal',
                            action: 'saisie_initiale'
                        }, { transaction })
                    }
                    return true
                })
            }

            const estPdf = (req.file!.path || '').toLowerCase().endsWith('.pdf')

            if (estPdf) {
                let notesExtraites: Map<number, number>
                try {
                    notesExtraites = await PvDevoirService.extraireNotesPdf(req.file!.path, participants)
                } catch (e) {
                    if (req.file?.path) fs.unlink(req.file.path, () => {})
                    console.error("Erreur lecture PDF:", e);
                    return res.status(400).json({ success: false, message: "Impossible de lire le fichier PDF : " + ((e as Error).message || 'format invalide') })
                }

                for (const p of participants) {
                    const pd = p as any
                    const nom = `${pd.utilisateur?.nom} ${pd.utilisateur?.prenoms}`.trim()
                    const ref = (pd.cursusApprenant?.demandeInscription?.matricule || pd.utilisateur?.identifiant || '').toString().trim()
                    const note = notesExtraites.get(Number(p.id))

                    if (note === undefined) {
                        results.push({ matricule: ref, nom, note: null, status: 'Ignoré (note non trouvée dans le PDF)' })
                        continue
                    }

                    const saved = await enregistrerNote(p, note)
                    if (saved) importedParticipantIds.push(Number(p.id))
                    results.push({ matricule: ref, nom, note, status: saved ? '✓ Importée' : 'Non importée (note verrouillée ou saisie fermée)' })
                }
            } else {
                const workbook = new ExcelJS.Workbook()
                await workbook.xlsx.readFile(req.file.path)

                const sheet = workbook.getWorksheet('PV Notes') || workbook.getWorksheet('PV Devoir')
                if (!sheet) {
                    return res.status(400).json({ success: false, message: "Format de fichier invalide : onglet 'PV Notes' ou 'PV Devoir' introuvable" })
                }

                const headerRow = 9

                // Détecter le format via l'en-tête ligne 9 : ancien (B='Matricule', note en D) vs nouveau (B='Nom...', note en G)
                const headerColB = (sheet.getCell(`B${headerRow}`).value?.toString() || '').toLowerCase()
                const isNewFormat = headerColB.includes('nom')

                for (let rowNum = headerRow + 1; rowNum <= headerRow + participants.length; rowNum++) {
                    let identifiantRef = ''
                    let nom = ''
                    let noteValue: any = null

                    if (isNewFormat) {
                        nom = sheet.getCell(`B${rowNum}`).value?.toString().trim() || ''
                        identifiantRef = sheet.getCell(`E${rowNum}`).value?.toString().trim() || ''
                        noteValue = sheet.getCell(`G${rowNum}`).value
                    } else {
                        identifiantRef = sheet.getCell(`B${rowNum}`).value?.toString().trim() || ''
                        nom = sheet.getCell(`C${rowNum}`).value?.toString().trim() || ''
                        noteValue = sheet.getCell(`D${rowNum}`).value
                    }

                    if (!identifiantRef && !nom) continue

                    const participant = participants.find(p => {
                        const pd = p as any
                        const pRef = (pd.cursusApprenant?.demandeInscription?.matricule || pd.utilisateur?.identifiant || '').toString().trim().toLowerCase()
                        const pNom = `${pd.utilisateur?.nom} ${pd.utilisateur?.prenoms}`.trim().toLowerCase()
                        return (!!identifiantRef && pRef === identifiantRef.toLowerCase()) || (!!nom && pNom === nom.toLowerCase())
                    })

                    if (!participant) {
                        errors.push(`Ligne ${rowNum}: Étudiant non trouvé (${identifiantRef || nom})`)
                        results.push({ matricule: identifiantRef, nom, note: null, status: 'Étudiant non trouvé' })
                        continue
                    }

                    if (noteValue === undefined || noteValue === null || noteValue === '') {
                        results.push({ matricule: identifiantRef, nom, note: null, status: 'Ignoré (note vide)' })
                        continue
                    }

                    const note = parseFloat(noteValue as string)

                    if (isNaN(note) || note < 0 || note > 20) {
                        errors.push(`Ligne ${rowNum}: Note invalide pour ${identifiantRef || nom} (${noteValue})`)
                        results.push({ matricule: identifiantRef, nom, note: null, status: 'Note invalide' })
                        continue
                    }

                    const saved = await enregistrerNote(participant, note)
                    if (saved) importedParticipantIds.push(Number(participant.id))
                    results.push({ matricule: identifiantRef, nom, note, status: saved ? '✓ Importée' : 'Non importée (note verrouillée ou saisie fermée)' })
                }
            }

            const importedCount = results.filter(r => r.status === '✓ Importée').length
            const errorCount = errors.length
            let actualisationBulletins = { brouillonsActualises: 0, bulletinsPubliesARegenerer: 0 }
            let avertissement: string | undefined
            if (importedParticipantIds.length > 0) {
                try {
                    actualisationBulletins = await BulletinNoteRefreshService.actualiserBulletinsBrouillon(
                        evaluation,
                        importedParticipantIds
                    )
                    if (actualisationBulletins.bulletinsPubliesARegenerer > 0) {
                        avertissement = "Les notes sont importées. Un ou plusieurs bulletins publiés doivent être régénérés puis republiés par l’administration."
                    }
                } catch (error) {
                    console.error("[PV] Mise à jour des bulletins brouillon impossible après import", error)
                    avertissement = "Les notes sont importées, mais les bulletins brouillon n’ont pas pu être actualisés."
                }
            }

            if (req.file?.path) {
                fs.unlink(req.file.path, () => {})
            }

            return res.status(200).json({
                success: true,
                importedCount,
                errorCount,
                details: results,
                actualisationBulletins,
                avertissement,
                errors: errors.length > 0 ? errors : undefined
            })
        } catch (error) {
            if (req.file?.path) {
                fs.unlink(req.file.path, () => {})
            }
            console.error("Erreur import PV:", error);
            return res.status(500).json({ success: false, message: "Erreur lors de l'import du PV" })
        }
    }
}
