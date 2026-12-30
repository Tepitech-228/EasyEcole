import { Request, Response } from "express";
import { createHash } from "crypto";
import { CountOptions, FindOptions, InferAttributes, Op, literal, fn, col } from "sequelize";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { JoursSemaine } from "../../../core/enums/JoursSemaine";
import { EtatsDePresence } from "../../../core/enums/EtatsDePresence";
import { Seance } from "../models/Seance";
import { Cours } from "../models/Cours";
import { Classe } from "../models/Classe";
import { Enseignant } from "../../auth/models/Enseignant";
import { SalleDeClasse } from "../models/SalleDeClasse";
import { CursusApprenant } from "../models/CursusApprenant";
import { Utilisateur } from "../../auth/models/Utilisateur";
import { NotificationHelper } from "../../../core/helpers/NotificationHelper";
import { EmailSender } from "../../../core/helpers/EmailSender";
import { ListeNoteEvaluation } from "../models/ListeNoteEvaluation";
import { NoteEvaluation } from "../models/NoteEvaluation";
import { CoursParticipant } from "../models/CoursParticipant";
import { PresenceCoursParticipant } from "../models/PresenceCoursParticipant";
import { Presence } from "../models/Presence";
import { RhEmploye } from "../../rh/models/RhEmploye";
import { RhContratEnseignant } from "../../rh/models/RhContratEnseignant";
import { Pointage } from "../models/Pointage";
import { Apprenant } from "../../auth/models/Apprenant";
import { ParentEnfant } from "../../parent/models/ParentEnfant";
import { SiteUtilisateur } from "../../auth/models/SiteUtilisateur";
import { SeancePointage } from "../models/SeancePointage";
import { ApprobationEmploiDuTemps } from "../models/ApprobationEmploiDuTemps";
import { Etablissement } from "../../etablissement/models/Etablissement";
import { getSurveillantSiteId } from "../../../core/helpers/SurveillantSiteScope";
import { normaliserHeureDebut } from "../services/SeancePointageRulesService";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";

function dateIso(value: unknown): string {
    return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function minutes(value: unknown): number {
    const [hours, mins] = String(value).slice(0, 5).split(":").map(Number);
    return hours * 60 + mins;
}

export default class SeanceController {

    constructor() { }

    private static peutGererPlanning(req: Request): boolean {
        const role = (req as any).utilisateurRole;
        return role === RolesUtilisateur.SUPERVISEUR_GENERAL || role === RolesUtilisateur.ADMIN;
    }

    private static peutDeciderPlanning(req: Request): boolean {
        const role = (req as any).utilisateurRole;
        return role === RolesUtilisateur.INSTITUTION || role === RolesUtilisateur.ADMIN;
    }

    private static baseIncludes() {
        return [
            { association: Seance.associations.etablissement },
            {
                association: Seance.associations.cours,
                include: [Cours.associations.etablissement, { association: Cours.associations.classe, required: false }]
            },
            { association: Seance.associations.enseignant, include: [Enseignant.associations.utilisateur] },
            { association: Seance.associations.salleDeClasse, required: false },
            { association: Seance.associations.creneau, required: false },
            { association: Seance.associations.classeGroupe, required: false },
            { association: Seance.associations.niveauEtude, required: false },
            { association: Seance.associations.parcours, required: false },
            { association: Seance.associations.anneeAcademique, required: false },
            { association: Seance.associations.semestreAcademique, required: false },
        ];
    }

    private static siteActifId(req: Request): number | null {
        const etablissementId = Number((req as any).etablissementId);
        return Number.isSafeInteger(etablissementId) && etablissementId > 0 ? etablissementId : null;
    }

    private static async sitePlanningId(req: Request, requestedSiteId?: unknown): Promise<number | null> {
        const activeSiteId = SeanceController.siteActifId(req);
        if (requestedSiteId === undefined || requestedSiteId === null || requestedSiteId === '') {
            return activeSiteId;
        }

        const etablissementId = Number(requestedSiteId);
        if (!Number.isSafeInteger(etablissementId) || etablissementId <= 0) return null;
        if (etablissementId === activeSiteId) return etablissementId;

        const site = await Etablissement.findOne({
            where: { id: etablissementId, actif: true },
            attributes: ['id'],
        });
        if (!site) return null;
        if ((req as any).utilisateurRole === RolesUtilisateur.ADMIN) return etablissementId;
        if (!req.utilisateurId) return null;

        const affectation = await SiteUtilisateur.findOne({
            where: { utilisateurId: req.utilisateurId, etablissementId },
            attributes: ['id'],
        });
        return affectation ? etablissementId : null;
    }

    private static async chargerEmpreintePlanning(etablissementId: number, transaction?: any): Promise<{ empreinte: string; nombreSeances: number }> {
        const seances = await Seance.findAll({
            where: { etablissementId },
            attributes: [
                'id', 'titre', 'jourSemaine', 'salle', 'dateDebut', 'dateFin', 'heureDebut', 'heureFin',
                'description', 'coursId', 'enseignantId', 'salleDeClasseId', 'regime', 'creneauId',
                'classeGroupeId', 'niveauEtudeId', 'parcoursId', 'anneeAcademiqueId', 'semestreAcademiqueId'
            ],
            order: [['id', 'ASC']],
            transaction,
            ...(transaction ? { lock: transaction.LOCK.UPDATE } : {}),
        });
        const date = (value: unknown): string => value instanceof Date
            ? value.toISOString().slice(0, 10)
            : String(value ?? '').slice(0, 10);
        const heure = (value: unknown): string => String(value ?? '').slice(0, 8);
        const contenu = seances.map(seance => ({
            id: Number(seance.id),
            titre: seance.titre ?? null,
            jourSemaine: seance.jourSemaine,
            salle: seance.salle,
            dateDebut: date(seance.dateDebut),
            dateFin: date(seance.dateFin),
            heureDebut: heure(seance.heureDebut),
            heureFin: heure(seance.heureFin),
            description: seance.description ?? null,
            coursId: Number(seance.coursId),
            enseignantId: Number(seance.enseignantId),
            salleDeClasseId: seance.salleDeClasseId ?? null,
            regime: seance.regime ?? null,
            creneauId: seance.creneauId ?? null,
            classeGroupeId: seance.classeGroupeId ?? null,
            niveauEtudeId: seance.niveauEtudeId ?? null,
            parcoursId: seance.parcoursId ?? null,
            anneeAcademiqueId: seance.anneeAcademiqueId ?? null,
            semestreAcademiqueId: seance.semestreAcademiqueId ?? null,
        }));
        return {
            empreinte: createHash('sha256').update(JSON.stringify(contenu)).digest('hex'),
            nombreSeances: seances.length,
        };
    }

    static async getApprobationsEmploiDuTemps(req: Request, res: Response): Promise<Response> {
        const role = req.utilisateurRole;
        if (![RolesUtilisateur.INSTITUTION, RolesUtilisateur.ADMIN, RolesUtilisateur.SUPERVISEUR_GENERAL].includes(role as RolesUtilisateur)) {
            return res.status(403).json({ success: false, message: "Accès réservé à la direction et au pilotage pédagogique" });
        }
        try {
            const etablissementId = await SeanceController.sitePlanningId(req, req.query.etablissementId);
            if (etablissementId === null) {
                return res.status(403).json({ success: false, message: "Le site demandé n’est pas accessible." });
            }
            const approbations = await ApprobationEmploiDuTemps.findAll({
                where: { etablissementId },
                order: [['id', 'DESC']],
                limit: 50,
            });
            const courante = approbations[0];
            if (courante?.statut === 'en_attente') {
                const { empreinte } = await SeanceController.chargerEmpreintePlanning(etablissementId);
                if (empreinte !== courante.empreintePlanning) {
                    await courante.update({
                        statut: 'obsolet',
                        commentaire: "Le planning a été modifié après sa soumission.",
                    });
                    courante.statut = 'obsolet';
                    courante.commentaire = "Le planning a été modifié après sa soumission.";
                }
            }
            const apercu = courante?.statut === 'en_attente'
                ? await Seance.findAll({
                    where: { etablissementId },
                    include: [
                        { association: Seance.associations.cours },
                        { association: Seance.associations.enseignant, include: [Enseignant.associations.utilisateur] },
                        { association: Seance.associations.salleDeClasse, required: false },
                    ],
                    order: [['dateDebut', 'ASC'], ['heureDebut', 'ASC']],
                })
                : [];
            return res.status(200).json({ success: true, data: approbations, apercu });
        } catch (error) {
            console.error("[Seance] Impossible de charger les approbations d'emploi du temps", error);
            return res.status(500).json({ success: false, message: "Impossible de charger le suivi des approbations" });
        }
    }

    static async soumettreEmploiDuTemps(req: Request, res: Response): Promise<Response> {
        if (!SeanceController.peutGererPlanning(req)) {
            return res.status(403).json({ success: false, message: "Soumission réservée au superviseur général ou à l'administrateur" });
        }
        try {
            const etablissementId = await SeanceController.sitePlanningId(req, req.body.etablissementId);
            if (etablissementId === null) {
                return res.status(403).json({ success: false, message: "Le site demandé n’est pas accessible." });
            }
            const { empreinte, nombreSeances } = await SeanceController.chargerEmpreintePlanning(etablissementId);
            if (nombreSeances === 0) {
                return res.status(409).json({ success: false, message: "Ajoutez au moins une séance avant de soumettre l'emploi du temps." });
            }
            const derniere = await ApprobationEmploiDuTemps.findOne({
                where: { etablissementId },
                order: [['id', 'DESC']],
            });
            if (derniere?.statut === 'en_attente' && derniere.empreintePlanning === empreinte) {
                return res.status(409).json({ success: false, message: "Cet emploi du temps est déjà en attente d'approbation." });
            }
            if (derniere?.statut === 'en_attente') {
                await derniere.update({ statut: 'obsolet', commentaire: "Le planning a été modifié après sa soumission." });
            }
            const approbation = await ApprobationEmploiDuTemps.create({
                etablissementId,
                statut: 'en_attente',
                empreintePlanning: empreinte,
                soumisPar: Number(req.utilisateurId),
                soumisLe: new Date(),
                traitePar: null,
                traiteLe: null,
                commentaire: null,
                publieLe: null,
            });
            return res.status(201).json({ success: true, data: approbation, nombreSeances });
        } catch (error) {
            console.error("[Seance] Impossible de soumettre l'emploi du temps", error);
            return res.status(500).json({ success: false, message: "Impossible de soumettre l'emploi du temps à la direction" });
        }
    }

    static async approuverEmploiDuTemps(req: Request, res: Response): Promise<Response> {
        if (!SeanceController.peutDeciderPlanning(req)) {
            return res.status(403).json({ success: false, message: "Seul le Directeur ou un administrateur peut approuver et publier l'emploi du temps" });
        }
        try {
            const etablissementId = await SeanceController.sitePlanningId(req, req.body.etablissementId);
            if (etablissementId === null) {
                return res.status(403).json({ success: false, message: "Le site demandé n’est pas accessible." });
            }
            const result = await DatabaseConnection.getInstance().sequelize.transaction(async transaction => {
                const approbation = await ApprobationEmploiDuTemps.findByPk(req.params.id, {
                    transaction,
                    lock: transaction.LOCK.UPDATE,
                });
                if (!approbation || Number(approbation.etablissementId) !== etablissementId) {
                    return { status: 404 as const, body: { success: false, message: "Demande d'approbation introuvable." } };
                }
                if (approbation.statut !== 'en_attente') {
                    return { status: 409 as const, body: { success: false, message: "Cette demande n'est plus en attente d'approbation." } };
                }
                const { empreinte, nombreSeances } = await SeanceController.chargerEmpreintePlanning(etablissementId, transaction);
                if (nombreSeances === 0 || empreinte !== approbation.empreintePlanning) {
                    await approbation.update({
                        statut: 'obsolet',
                        commentaire: "Le planning a changé depuis sa soumission. Il doit être soumis de nouveau.",
                    }, { transaction });
                    return { status: 409 as const, body: { success: false, message: "Le planning a changé depuis sa soumission. Soumettez-le de nouveau." } };
                }
                const maintenant = new Date();
                await Seance.update({ publieeLe: maintenant }, { where: { etablissementId }, transaction });
                await approbation.update({
                    statut: 'publie',
                    traitePar: Number(req.utilisateurId),
                    traiteLe: maintenant,
                    commentaire: null,
                    publieLe: maintenant,
                }, { transaction });
                return {
                    status: 200 as const,
                    approbationId: approbation.id,
                    soumisPar: Number(approbation.soumisPar),
                };
            });
            if ('body' in result) return res.status(result.status).json(result.body);
            let notifications: {
                enseignantsNotifies: number;
                etudiantsNotifies: number;
                parentsNotifies: number;
                superviseursCibles: number;
                superviseursNotifies: number;
                emailsSuperviseursEnvoyes: number;
                emailsSuperviseursEchoues: number;
            } | null = null;
            let avertissement: string | undefined;
            try {
                notifications = await SeanceController.notifierPublicationEmploiDuTemps(etablissementId, result.soumisPar);
                if (notifications.superviseursCibles === 0) {
                    avertissement = "Aucun superviseur général n'est associé à ce site pour recevoir la notification.";
                } else if (notifications.emailsSuperviseursEchoues > 0) {
                    avertissement = "L'emploi du temps est publié, mais un ou plusieurs courriels au superviseur général n'ont pas pu être envoyés.";
                }
            } catch (error) {
                console.error("[Seance] L'emploi du temps est publié, mais les notifications n'ont pas toutes été envoyées", error);
                avertissement = "L'emploi du temps est publié, mais une partie des notifications n'a pas pu être envoyée.";
            }
            return res.status(200).json({
                success: true,
                message: "Emploi du temps approuvé et publié automatiquement.",
                approbationId: result.approbationId,
                notifications,
                avertissement,
            });
        } catch (error) {
            console.error("[Seance] Impossible d'approuver l'emploi du temps", error);
            return res.status(500).json({ success: false, message: "Impossible d'approuver et publier l'emploi du temps" });
        }
    }

    static async demanderCorrectionEmploiDuTemps(req: Request, res: Response): Promise<Response> {
        if (!SeanceController.peutDeciderPlanning(req)) {
            return res.status(403).json({ success: false, message: "Seul le Directeur ou un administrateur peut demander une correction" });
        }
        const commentaire = String(req.body.commentaire || '').trim();
        if (!commentaire || commentaire.length > 1000) {
            return res.status(400).json({ success: false, message: "Un commentaire de correction (1 à 1000 caractères) est requis." });
        }
        try {
            const etablissementId = await SeanceController.sitePlanningId(req, req.body.etablissementId);
            if (etablissementId === null) {
                return res.status(403).json({ success: false, message: "Le site demandé n’est pas accessible." });
            }
            const result = await DatabaseConnection.getInstance().sequelize.transaction(async transaction => {
                const approbation = await ApprobationEmploiDuTemps.findByPk(req.params.id, {
                    transaction,
                    lock: transaction.LOCK.UPDATE,
                });
                if (!approbation || Number(approbation.etablissementId) !== etablissementId) {
                    return { status: 404 as const, body: { success: false, message: "Demande d'approbation introuvable." } };
                }
                if (approbation.statut !== 'en_attente') {
                    return { status: 409 as const, body: { success: false, message: "Cette demande n'est plus en attente de décision." } };
                }
                await approbation.update({
                    statut: 'a_corriger',
                    traitePar: Number(req.utilisateurId),
                    traiteLe: new Date(),
                    commentaire,
                }, { transaction });
                return { status: 200 as const };
            });
            if ('body' in result) return res.status(result.status).json(result.body);
            return res.status(200).json({ success: true });
        } catch (error) {
            console.error("[Seance] Impossible d'enregistrer la demande de correction", error);
            return res.status(500).json({ success: false, message: "Impossible d'enregistrer la demande de correction" });
        }
    }

    private static async scopeApprenantSeances(utilisateurId: number): Promise<any> {
        const cursus = await CursusApprenant.findAll({
            where: { utilisateurId },
            include: [{ association: 'demandeInscription', include: [{ association: 'cours' }] }]
        });
        const coursIds = cursus.flatMap(cursusApprenant =>
            (cursusApprenant as any).demandeInscription?.cours?.map((cours: any) => cours.id) ?? []
        );
        const classeIds = [...new Set(cursus
            .map(cursusApprenant => Number(cursusApprenant.classeId))
            .filter(classeId => Number.isSafeInteger(classeId) && classeId > 0))];
        return {
            coursId: { [Op.in]: coursIds },
            [Op.or]: [
                { classeGroupeId: null },
                ...(classeIds.length > 0 ? [{ classeGroupeId: { [Op.in]: classeIds } }] : []),
            ],
        };
    }

    private static filtrerSeancesDuSite(where: any, etablissementId: number | null): void {
        if (etablissementId !== null) where.etablissementId = etablissementId;
    }

    private static async verifierAffectationSite(
        req: Request,
        coursId: number | string,
        enseignantId: number | string,
        siteId: number | null = SeanceController.siteActifId(req)
    ): Promise<string | null> {
        if (siteId === null) {
            return "Sélectionnez un site avant de gérer l'emploi du temps.";
        }

        const cours = await Cours.findByPk(coursId, { attributes: ["id"] });
        if (!cours) return "Le cours sélectionné est introuvable.";

        const enseignant = await Enseignant.findByPk(enseignantId, { attributes: ['utilisateurId'] });
        if (!enseignant) return "L'enseignant sélectionné est introuvable.";

        const affectation = await SiteUtilisateur.findOne({
            where: { utilisateurId: enseignant.utilisateurId, etablissementId: siteId },
            attributes: ['id']
        });
        return affectation ? null : "L'enseignant n'est pas affecté au site sélectionné.";
    }

    private static async resoudreClasseGroupeId(
        coursId: number | string | undefined,
        classeGroupeId?: number | string | null
    ): Promise<number | null> {
        if (classeGroupeId) {
            const id = Number(classeGroupeId);
            return Number.isSafeInteger(id) && id > 0 ? id : null;
        }
        if (!coursId) return null;
        const cours = await Cours.findByPk(coursId, { attributes: ["id", "classeId"] });
        const id = Number(cours?.classeId);
        return Number.isSafeInteger(id) && id > 0 ? id : null;
    }

    private static async verifierClasseGroupeSite(
        classeGroupeId: number | null,
        etablissementId: number
    ): Promise<string | null> {
        if (!classeGroupeId) return "Une classe doit être associée à chaque séance.";
        const classe = await Classe.findOne({
            where: {
                id: classeGroupeId,
                [Op.or]: [{ etablissementId }, { etablissementId: null }],
            },
            attributes: ["id"],
        });
        return classe ? null : "La classe sélectionnée n'est pas accessible sur le site actif.";
    }

    static async getAllSeances(req: Request, res: Response): Promise<Response> {
        let options: FindOptions<InferAttributes<Seance>> = { include: SeanceController.baseIncludes() }

        try {
            let seances: Seance[];
            const role = (req as any).utilisateurRole;
            if (role === RolesUtilisateur.APPRENANT) {
                options.where = {
                    ...(options.where as any ?? {}),
                    ...await SeanceController.scopeApprenantSeances(Number((req as any).utilisateurId)),
                };
            } else if (role === RolesUtilisateur.ENSEIGNANT) {
                const enseignant = await Enseignant.findOne({ where: { utilisateurId: (req as any).utilisateurId } });
                if (enseignant) {
                    if (options.where) {
                        (options.where as any).enseignantId = enseignant.id;
                    } else {
                        options.where = { enseignantId: enseignant.id } as any;
                    }
                } else {
                    options.where = { enseignantId: -1 } as any;
                }
            }

            const where = (options.where || {}) as any;
            if (role === RolesUtilisateur.SURVEILLANT) {
                const siteId = await getSurveillantSiteId(req);
                if (!siteId) return res.status(403).json({ success: false, message: "Aucun site actif autorisé pour ce surveillant" });
                SeanceController.filtrerSeancesDuSite(where, siteId);
            } else if (![RolesUtilisateur.ENSEIGNANT, RolesUtilisateur.SUPERVISEUR_GENERAL, RolesUtilisateur.ADMIN].includes(role)) {
                SeanceController.filtrerSeancesDuSite(where, SeanceController.siteActifId(req));
            }
            if (!SeanceController.peutGererPlanning(req)) {
                where.publieeLe = { [Op.ne]: null };
            }
            options.where = where;
            seances = await Seance.findAll(options);
            return res.status(200).send(seances);
        } catch (error) {
            console.error('Erreur', error);
            return res.status(500).json({ success: false, message: 'Erreur interne' });
        }
    }

    static async getSeance(req: Request, res: Response): Promise<Response> {
        let options: FindOptions<InferAttributes<Seance>> = {}
        options = { where: { id: req.params.id }, include: SeanceController.baseIncludes() }

        // Un enseignant ne peut voir que ses propres séances
        if ((req as any).utilisateurRole == RolesUtilisateur.ENSEIGNANT) {
            const enseignant = await Enseignant.findOne({ where: { utilisateurId: (req as any).utilisateurId } });
            if (enseignant) {
                (options.where as any).enseignantId = enseignant.id;
            } else {
                (options.where as any).enseignantId = -1;
            }
        }
        else if ((req as any).utilisateurRole === RolesUtilisateur.APPRENANT) {
            options.where = {
                ...(options.where as any),
                ...await SeanceController.scopeApprenantSeances(Number((req as any).utilisateurId)),
            } as any;
        }

        try {
            const role = (req as any).utilisateurRole;
            if (role === RolesUtilisateur.SURVEILLANT) {
                const siteId = await getSurveillantSiteId(req);
                if (!siteId) return res.status(403).json({ success: false, message: "Aucun site actif autorisé pour ce surveillant" });
                SeanceController.filtrerSeancesDuSite(options.where as any, siteId);
            } else {
                const requestedSiteId = req.query.etablissementId;
                const siteId = await SeanceController.sitePlanningId(req, requestedSiteId);
                if (requestedSiteId !== undefined && !siteId) {
                    return res.status(403).json({ success: false, message: "Le site demandé n’est pas accessible." });
                }
                SeanceController.filtrerSeancesDuSite(options.where as any, siteId);
            }
            if (!SeanceController.peutGererPlanning(req)) {
                (options.where as any).publieeLe = { [Op.ne]: null };
            }
            const seance: Seance | null = await Seance.findOne(options);

            if (seance == null)
                return res.status(404).json({ success: false, message: "Seance non trouvée" });

            return res.status(200).send(seance);
        } catch (error) {
            console.error('Erreur', error);
            return res.status(500).json({ success: false, message: 'Erreur interne' });
        }
    }

    static async getPlanning(req: Request, res: Response): Promise<Response> {
        const semaineDebut = req.query.semaineDebut as string;
        const semaineFin = req.query.semaineFin as string;
        const filtreEnseignantId = req.query.enseignantId as string | undefined;
        const filtreClasseId = req.query.classeId as string | undefined;
        const filtreCreneauId = req.query.creneauId as string | undefined;
        const filtreRegime = req.query.regime as string | undefined;
        const filtreAnneeAcademiqueId = req.query.anneeAcademiqueId as string | undefined;
        const filtreClasseGroupeId = req.query.classeGroupeId as string | undefined;

        if (!semaineDebut || !semaineFin) {
            return res.status(400).json({ success: false, message: "Paramètres semaineDebut et semaineFin requis" });
        }

        const debut = new Date(semaineDebut);
        const fin = new Date(semaineFin);

        if (isNaN(debut.getTime()) || isNaN(fin.getTime())) {
            return res.status(400).json({ success: false, message: "Paramètres semaineDebut et semaineFin invalides" });
        }

        try {
            let options: FindOptions<InferAttributes<Seance>> = {
                include: SeanceController.baseIncludes(),
                where: {
                    dateDebut: { [Op.lte]: fin },
                    dateFin: { [Op.gte]: debut }
                }
            };

            const role = (req as any).utilisateurRole;
            if (role === RolesUtilisateur.APPRENANT) {
                options.where = {
                    ...(options.where as any),
                    ...await SeanceController.scopeApprenantSeances(Number((req as any).utilisateurId)),
                } as any;
            } else if (role === RolesUtilisateur.ENSEIGNANT) {
                const enseignant = await Enseignant.findOne({ where: { utilisateurId: (req as any).utilisateurId } });
                if (enseignant) {
                    (options.where as any).enseignantId = enseignant.id;
                } else {
                    (options.where as any).enseignantId = -1;
                }
            } else {
                if (filtreEnseignantId) {
                    (options.where as any).enseignantId = filtreEnseignantId;
                }
                if (filtreCreneauId) {
                    (options.where as any).creneauId = filtreCreneauId;
                }
                if (filtreRegime) {
                    (options.where as any).regime = filtreRegime;
                }
                if (filtreAnneeAcademiqueId) {
                    (options.where as any).anneeAcademiqueId = filtreAnneeAcademiqueId;
                }
                if (filtreClasseGroupeId) {
                    (options.where as any).classeGroupeId = filtreClasseGroupeId;
                }
                if (filtreClasseId) {
                    const coursDeLaClasse = await Cours.findAll({ where: { classeId: filtreClasseId }, attributes: ['id'] });
                    if (coursDeLaClasse.length > 0) {
                        const coursIds = coursDeLaClasse.map(c => c.id);
                        (options.where as any).coursId = { [Op.in]: coursIds };
                    }
                }
            }

            if (role === RolesUtilisateur.SURVEILLANT) {
                const siteId = await getSurveillantSiteId(req);
                if (!siteId) return res.status(403).json({ success: false, message: "Aucun site actif autorisé pour ce surveillant" });
                SeanceController.filtrerSeancesDuSite(options.where as any, siteId);
            } else {
                const requestedSiteId = req.query.etablissementId;
                const siteId = await SeanceController.sitePlanningId(req, requestedSiteId);
                if (requestedSiteId !== undefined && !siteId) {
                    return res.status(403).json({ success: false, message: "Le site demandé n’est pas accessible." });
                }
                SeanceController.filtrerSeancesDuSite(options.where as any, siteId);
            }
            if (!SeanceController.peutGererPlanning(req)) {
                (options.where as any).publieeLe = { [Op.ne]: null };
            }
            const seances = await Seance.findAll(options);
            const events: any[] = [];

            const dayMap: Record<string, number> = {
                [JoursSemaine.LUNDI]: 1,
                [JoursSemaine.MARDI]: 2,
                [JoursSemaine.MERCREDI]: 3,
                [JoursSemaine.JEUDI]: 4,
                [JoursSemaine.VENDREDI]: 5,
                [JoursSemaine.SAMEDI]: 6,
                [JoursSemaine.DIMANCHE]: 0,
            };

            for (const seance of seances) {
                const targetDay = dayMap[seance.jourSemaine];
                // Ignorer les séances dont le jour n'est pas reconnu
                if (targetDay === undefined) continue;

                const seanceDebut = new Date(seance.dateDebut);
                const seanceFin = new Date(seance.dateFin);

                if (isNaN(seanceDebut.getTime()) || isNaN(seanceFin.getTime())) continue;

                let current = new Date(Math.max(debut.getTime(), seanceDebut.getTime()));
                const end = new Date(Math.min(fin.getTime(), seanceFin.getTime()));

                while (current <= end) {
                    if (current.getDay() === targetDay) {
                        events.push({
                            id: seance.id + '-' + current.toISOString().split('T')[0],
                            seanceId: seance.id,
                            titre: seance.titre,
                            date: current.toISOString().split('T')[0],
                            jourSemaine: seance.jourSemaine,
                            heureDebut: seance.heureDebut,
                            heureFin: seance.heureFin,
                            salle: seance.salle,
                            salleDeClasseId: seance.salleDeClasseId,
                            salleDeClasse: seance.salleDeClasse,
                            description: seance.description,
                            coursId: seance.coursId,
                            cours: seance.cours,
                            volumeHoraire: (seance as any).cours?.volumeHoraire ?? null,
                            enseignantId: seance.enseignantId,
                            enseignant: seance.enseignant,
                            regime: seance.regime,
                            creneauId: seance.creneauId,
                            creneau: seance.creneau,
                            classeGroupeId: seance.classeGroupeId ?? (seance as any).cours?.classeId ?? null,
                            classeGroupe: seance.classeGroupe ?? (seance as any).cours?.classe ?? null,
                            niveauEtudeId: seance.niveauEtudeId,
                            niveauEtude: seance.niveauEtude,
                            parcoursId: seance.parcoursId,
                            parcours: seance.parcours,
                            anneeAcademiqueId: seance.anneeAcademiqueId,
                            anneeAcademique: seance.anneeAcademique,
                            semestreAcademiqueId: seance.semestreAcademiqueId,
                            semestreAcademique: seance.semestreAcademique,
                            etablissementId: seance.etablissementId ?? (seance as any).cours?.etablissementId,
                            etablissement: (seance as any).etablissement ?? (seance as any).cours?.etablissement,
                            publieeLe: seance.publieeLe,
                        });
                    }
                    current.setDate(current.getDate() + 1);
                }
            }

            const pointages = events.length
                ? await SeancePointage.findAll({
                    where: {
                        seanceId: { [Op.in]: [...new Set(events.map(event => event.seanceId))] },
                        date: { [Op.between]: [semaineDebut, semaineFin] },
                    },
                })
                : [];
            const pointagesParSeanceEtDate = new Map(
                pointages.map(pointage => [`${pointage.seanceId}-${dateIso(pointage.date)}`, pointage])
            );
            const aujourdHui = new Date().toISOString().slice(0, 10);
            const heureActuelle = new Date().toISOString().slice(11, 16);
            for (const event of events) {
                const pointage = pointagesParSeanceEtDate.get(`${event.seanceId}-${event.date}`);
                event.pointage = pointage ? {
                    heureDebutReelle: pointage.heureDebutReelle,
                    heureDebutEffective: pointage.heureDebutReelle
                        ? normaliserHeureDebut(pointage.heureDebutReelle, event.heureDebut)
                        : null,
                    heureFinReelle: pointage.heureFinReelle,
                    motifDepart: pointage.motifDepart,
                } : null;
                if (pointage?.heureFinReelle) {
                    event.statutPointage = minutes(pointage.heureFinReelle) < minutes(event.heureFin)
                        ? "termine_en_avance"
                        : "termine";
                } else if (pointage?.heureDebutReelle) {
                    event.statutPointage = minutes(pointage.heureDebutReelle) > minutes(event.heureDebut)
                        ? "en_retard"
                        : "en_cours";
                } else if (event.date < aujourdHui || (event.date === aujourdHui && heureActuelle >= String(event.heureFin).slice(0, 5))) {
                    event.statutPointage = "absent";
                } else if (event.date === aujourdHui && heureActuelle >= String(event.heureDebut).slice(0, 5)) {
                    event.statutPointage = "en_retard";
                } else {
                    event.statutPointage = "a_venir";
                }
            }

            return res.status(200).send(events);
        } catch (error) {
            console.error('[Planning] Erreur lors de la récupération du planning:', error);
            return res.status(500).json({ success: false, message: 'Erreur lors de la récupération du planning', error });
        }
    }

    /** Volume prévu, consommé et restant par UE pour le pilotage SG. */
    static async getVolumesHoraires(req: Request, res: Response): Promise<Response> {
        try {
            const coursWhere: any = {}
            const etablissementId = SeanceController.siteActifId(req)
            if (etablissementId !== null) coursWhere.etablissementId = etablissementId
            if (req.query.coursId) coursWhere.id = req.query.coursId
            if (req.query.classeId) coursWhere.classeId = req.query.classeId
            const cours = await Cours.findAll({ where: coursWhere, attributes: ['id', 'code', 'intitule', 'volumeHoraire'] })
            const result = await Promise.all(cours.map(async (ue) => {
                const seances = await Seance.findAll({
                    where: {
                        coursId: ue.id,
                        ...(etablissementId === null ? {} : { etablissementId }),
                    },
                    attributes: ['id', 'enseignantId', 'jourSemaine', 'dateDebut', 'dateFin', 'heureDebut', 'heureFin'],
                })
                const consomme = await SeanceController.heuresEffectuees(seances)
                const prevu = Number(ue.volumeHoraire || 0)
                return {
                    coursId: ue.id,
                    code: ue.code,
                    intitule: ue.intitule,
                    volumeHoraire: prevu,
                    volumeConsomme: Math.round(consomme * 100) / 100,
                    volumeRestant: Math.max(0, Math.round((prevu - consomme) * 100) / 100),
                    depassement: consomme > prevu && prevu > 0
                }
            }))
            return res.status(200).json(result)
        } catch (error) {
            return res.status(500).json({ success: false, message: 'Erreur lors du calcul des volumes horaires' })
        }
    }

    /** Suivi SG des prestataires : contrat mensuel, heures planifiées et pointages. */
    static async getVolumesEnseignants(req: Request, res: Response): Promise<Response> {
        try {
            const month = String(req.query.mois || new Date().toISOString().slice(0, 7))
            const semestre = req.query.semestre ? String(req.query.semestre) : null
            const debut = `${month}-01`
            const fin = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).toISOString().slice(0, 10)
            const etablissementId = SeanceController.siteActifId(req)
            const seances = await Seance.findAll({
                where: {
                    dateDebut: { [Op.lte]: fin },
                    dateFin: { [Op.gte]: debut },
                    ...(etablissementId === null ? {} : { etablissementId }),
                },
                include: [{ association: Seance.associations.enseignant, include: [Enseignant.associations.utilisateur] }, { association: Seance.associations.cours }]
            })
            const result = new Map<number, any>()
            for (const seance of seances) {
                if (semestre && String((seance as any).cours?.semestre) !== semestre) continue
                const enseignant = (seance as any).enseignant
                if (!enseignant) continue
                const utilisateurId = Number(enseignant.utilisateurId)
                const current = result.get(utilisateurId) || { enseignantId: enseignant.id, utilisateurId, nom: enseignant.utilisateur ? `${enseignant.utilisateur.prenoms} ${enseignant.utilisateur.nom}` : '', heuresPlanifiees: 0, heuresEffectuees: 0, seances: 0, seancesPointees: 0 }
                const heures = await SeanceController.heuresEffectuees([seance])
                current.heuresPlanifiees += SeanceController.dureeEnHeures(seance.heureDebut, seance.heureFin)
                current.heuresEffectuees += heures
                current.seances++
                if (heures > 0) current.seancesPointees++
                result.set(utilisateurId, current)
            }
            const rows = await Promise.all(Array.from(result.values()).map(async row => {
                const employe = await RhEmploye.findOne({ where: { utilisateurId: row.utilisateurId } })
                const contrat = employe ? await RhContratEnseignant.findOne({ where: { employeId: employe.id, statut: 'actif' }, order: [['dateDebut', 'DESC']] }) : null
                const contratHeures = Number(contrat?.volumeHoraireMensuel || 0)
                return { ...row, heuresPlanifiees: Math.round(row.heuresPlanifiees * 100) / 100, heuresEffectuees: Math.round(row.heuresEffectuees * 100) / 100, volumeHoraireMensuel: contratHeures, heuresRestantes: Math.max(0, Math.round((contratHeures - row.heuresEffectuees) * 100) / 100), pointages: row.seancesPointees, absences: Math.max(0, row.seances - row.seancesPointees) }
            }))
            return res.status(200).json({ mois: month, semestre, data: rows })
        } catch (error) {
            return res.status(500).json({ success: false, message: 'Erreur lors du suivi horaire des enseignants' })
        }
    }

    /** Séances commencées sans pointage enseignant : suivi SG en temps réel. */
    static async getRetardsEnseignants(req: Request, res: Response): Promise<Response> {
        try {
            const now = new Date()
            const today = now.toISOString().split('T')[0]
            const heure = now.toISOString().slice(11, 19)
            const etablissementId = SeanceController.siteActifId(req)
            const seances = await Seance.findAll({
                where: {
                    dateDebut: { [Op.lte]: today },
                    dateFin: { [Op.gte]: today },
                    heureDebut: { [Op.lte]: heure },
                    ...(etablissementId === null ? {} : { etablissementId }),
                },
                include: [{ association: Seance.associations.cours }, { association: Seance.associations.enseignant, include: [Enseignant.associations.utilisateur] }]
            })
            const seanceIds = seances.map(seance => seance.id)
            const [pointagesSeance, pointages] = await Promise.all([
                seanceIds.length
                    ? SeancePointage.findAll({ where: { seanceId: { [Op.in]: seanceIds }, date: today }, attributes: ['seanceId', 'heureDebutReelle'] })
                    : Promise.resolve([]),
                Pointage.findAll({ where: { date: today }, attributes: ['utilisateurId', 'heureArrivee'] })
            ])
            const pointagesSeanceParSeance = new Map(pointagesSeance.map(p => [Number(p.seanceId), p]))
            const pointagesParUtilisateur = new Map(pointages.map(p => [Number(p.utilisateurId), p]))
            const result = seances.map(seance => {
                const utilisateurId = Number((seance as any).enseignant?.utilisateur?.id)
                const pointageSeance = pointagesSeanceParSeance.get(Number(seance.id))
                const pointage = pointagesParUtilisateur.get(utilisateurId)
                const fin = String(seance.heureFin)
                const arrivee = pointageSeance?.heureDebutReelle
                    ? String(pointageSeance.heureDebutReelle).slice(0, 8)
                    : pointage ? String(pointage.heureArrivee).slice(0, 8) : null
                const debut = String(seance.heureDebut).slice(0, 8)
                const statut = arrivee
                    ? (arrivee > debut ? 'en_retard' : 'pointe')
                    : (heure > fin ? 'absent' : 'en_retard')
                return {
                    seanceId: seance.id,
                    cours: (seance as any).cours?.intitule,
                    enseignant: (seance as any).enseignant?.utilisateur,
                    heureDebut: seance.heureDebut,
                    heureFin: seance.heureFin,
                    heureArrivee: arrivee,
                    sourcePointage: pointageSeance?.heureDebutReelle ? 'seance' : pointage ? 'qr' : null,
                    statut
                }
            }).filter(item => item.statut !== 'pointe')
            return res.status(200).json(result)
        } catch (error) {
            return res.status(500).json({ success: false, message: 'Erreur lors du suivi des retards' })
        }
    }

    private static dureeEnHeures(debut: any, fin: any): number {
        const toMinutes = (value: any) => {
            const parts = String(value).slice(0, 5).split(':').map(Number)
            return parts[0] * 60 + parts[1]
        }
        return Math.max(0, (toMinutes(fin) - toMinutes(debut)) / 60)
    }

    /** Compte le chevauchement des séances avec le pointage de séance, puis le pointage QR complet en secours. */
    private static async heuresEffectuees(seances: any[]): Promise<number> {
        if (!seances.length) return 0
        const dates = seances.flatMap(seance => [new Date(seance.dateDebut), new Date(seance.dateFin)])
        const debut = new Date(Math.min(...dates.map(date => date.getTime()))).toISOString().slice(0, 10)
        const fin = new Date(Math.max(...dates.map(date => date.getTime()))).toISOString().slice(0, 10)
        const seanceIds = Array.from(new Set(seances.map(seance => Number(seance.id)).filter(Boolean)))
        const utilisateurIds = Array.from(new Set(seances.map(seance => Number(seance.enseignant?.utilisateurId || seance.enseignantId)).filter(Boolean)))
        const [pointagesSeance, pointages] = await Promise.all([
            seanceIds.length
                ? SeancePointage.findAll({ where: { seanceId: { [Op.in]: seanceIds }, date: { [Op.between]: [debut, fin] } }, attributes: ['seanceId', 'date', 'heureDebutReelle', 'heureFinReelle', 'motifDepart'] })
                : Promise.resolve([]),
            Pointage.findAll({ where: { utilisateurId: { [Op.in]: utilisateurIds }, date: { [Op.between]: [debut, fin] } }, attributes: ['utilisateurId', 'date', 'heureArrivee', 'heureDepart'] })
        ])
        const indexSeance = new Map(pointagesSeance.map(pointage => [`${pointage.seanceId}|${dateIso(pointage.date)}`, pointage]))
        const indexQR = new Map(pointages.map(pointage => [`${pointage.utilisateurId}|${dateIso(pointage.date)}`, pointage]))
        let total = 0
        for (const seance of seances) {
            for (const date = new Date(seance.dateDebut); date <= new Date(seance.dateFin); date.setUTCDate(date.getUTCDate() + 1)) {
                const jour = String(((date.getUTCDay() + 6) % 7) + 1)
                if (jour !== String(seance.jourSemaine)) continue
                const jourIso = date.toISOString().slice(0, 10)
                const pointageSeance = indexSeance.get(`${seance.id}|${jourIso}`) as any
                if (pointageSeance?.heureDebutReelle && pointageSeance?.heureFinReelle) {
                    const debutPrevu = SeanceController.minutes(seance.heureDebut)
                    const finPrevue = SeanceController.minutes(seance.heureFin)
                    const debutEffectif = Math.max(SeanceController.minutes(pointageSeance.heureDebutReelle), SeanceController.minutes(seance.heureDebut))
                    const finEffective = Math.min(SeanceController.minutes(pointageSeance.heureFinReelle), SeanceController.minutes(seance.heureFin))
                    const dureeEffective = Math.max(0, Math.min(finPrevue - debutPrevu, finEffective - debutEffectif))
                    total += dureeEffective / 60
                    continue
                }
                const cle = `${seance.enseignant?.utilisateurId || seance.enseignantId}|${jourIso}`
                const pointage = indexQR.get(cle) as any
                if (pointage?.heureArrivee && pointage?.heureDepart) {
                    const debutPrevu = SeanceController.minutes(seance.heureDebut)
                    const finPrevue = SeanceController.minutes(seance.heureFin)
                    const debutEffectif = Math.max(SeanceController.minutes(pointage.heureArrivee), SeanceController.minutes(seance.heureDebut))
                    const finEffective = Math.min(SeanceController.minutes(pointage.heureDepart), SeanceController.minutes(seance.heureFin))
                    const dureeEffective = Math.max(0, Math.min(finPrevue - debutPrevu, finEffective - debutEffectif))
                    total += dureeEffective / 60
                }
            }
        }
        return total
    }

    private static minutes(value: any): number {
        const [heures, minutes] = String(value).slice(0, 5).split(':').map(Number)
        return heures * 60 + minutes
    }

    private static async getTeacherAttendanceStatus(enseignantId: number, utilisateurId: number, etablissementId: number | null): Promise<object> {
        const now = new Date()
        const today = now.toISOString().slice(0, 10)
        const dayNumber = now.getUTCDay() || 7
        const heureActuelle = now.toISOString().slice(11, 19)
        const seances = await Seance.findAll({
            where: {
                enseignantId,
                jourSemaine: String(dayNumber),
                dateDebut: { [Op.lte]: today },
                dateFin: { [Op.gte]: today },
                ...(etablissementId === null ? {} : { etablissementId }),
            },
            attributes: ['id', 'heureDebut', 'heureFin'],
            order: [['heureDebut', 'ASC']]
        })
        const premiereSeance = seances[0]
        if (!premiereSeance) return { statut: 'aucun_cours' }

        const [pointageSeance, pointage] = await Promise.all([
            SeancePointage.findOne({
                where: { seanceId: premiereSeance.id, date: today, utilisateurId },
                attributes: ['heureDebutReelle', 'heureFinReelle']
            }),
            Pointage.findOne({
                where: { utilisateurId, date: today },
                attributes: ['heureArrivee']
            })
        ])
        const heureDebut = String(premiereSeance.heureDebut).slice(0, 8)
        const heureFin = String(premiereSeance.heureFin).slice(0, 8)
        const heureDebutReelle = pointageSeance?.heureDebutReelle ? String(pointageSeance.heureDebutReelle).slice(0, 8) : null
        const heureFinReelle = pointageSeance?.heureFinReelle ? String(pointageSeance.heureFinReelle).slice(0, 8) : null
        const heureArrivee = heureDebutReelle || (pointage ? String(pointage.heureArrivee).slice(0, 8) : null)

        let statut: string
        if (heureArrivee) {
            statut = heureArrivee > heureDebut ? 'en_retard' : 'a_heure'
        } else if (heureActuelle >= heureFin) {
            statut = 'absent'
        } else if (heureActuelle >= heureDebut) {
            statut = 'en_retard'
        } else {
            statut = 'a_pointer'
        }
        return {
            statut,
            heureDebut,
            heureFin,
            heureArrivee,
            heureDebutReelle,
            heureFinReelle,
            sourcePointage: heureDebutReelle ? 'seance' : pointage ? 'qr' : null
        }
    }

    static async checkConflits(req: Request, res: Response): Promise<Response> {
        try {
            const siteId = await SeanceController.sitePlanningId(req, req.body.etablissementId);
            if (siteId === null) {
                return res.status(403).json({ success: false, message: "Sélectionnez un site autorisé pour vérifier les conflits." });
            }
            const conflits = await SeanceController.verifierConflits(
                { ...req.body, etablissementId: siteId },
                req.body.excludeId
            );
            return res.status(200).send(conflits);
        } catch (error) {
            console.error('Erreur', error);
            return res.status(500).json({ success: false, message: 'Erreur interne' });
        }
    }

    private static async verifierConflits(data: any, excludeId?: string): Promise<any[]> {
        const conflits: any[] = [];
        const jourSemaine = data.jourSemaine;
        const heureDebut = data.heureDebut;
        const heureFin = data.heureFin;
        const dateDebut = data.dateDebut;
        const dateFin = data.dateFin;
        const salle = data.salle;
        const enseignantId = data.enseignantId;
        const coursId = data.coursId;
        const classeGroupeId = data.classeGroupeId;

        const whereOverlap: any = {
            jourSemaine: jourSemaine,
            heureDebut: { [Op.lt]: heureFin },
            heureFin: { [Op.gt]: heureDebut },
            dateDebut: { [Op.lte]: dateFin },
            dateFin: { [Op.gte]: dateDebut },
        };
        if (data.etablissementId) whereOverlap.etablissementId = data.etablissementId;

        if (excludeId) {
            whereOverlap.id = { [Op.ne]: excludeId };
        }

        const includes = [
            Seance.associations.cours,
            { association: Seance.associations.enseignant, include: [Enseignant.associations.utilisateur] },
            Seance.associations.salleDeClasse,
        ];

        // Enseignant conflict
        if (enseignantId) {
            const enseignantConflits = await Seance.findAll({
                where: { ...whereOverlap, enseignantId },
                include: includes
            });
            for (const s of enseignantConflits) {
                conflits.push({
                    type: 'enseignant',
                    message: `L'enseignant est déjà occupé : ${s.titre || 'Séance'} le ${s.jourSemaine} de ${s.heureDebut} à ${s.heureFin}`,
                    seance: s
                });
            }
        }

        // Room conflict
        if (salle) {
            const salleConflits = await Seance.findAll({
                where: { ...whereOverlap, salle },
                include: includes
            });
            for (const s of salleConflits) {
                conflits.push({
                    type: 'salle',
                    message: `La salle "${s.salle}" est déjà réservée : ${s.titre || 'Séance'} de ${s.heureDebut} à ${s.heureFin}`,
                    seance: s
                });
            }
        }

        // Groupe/classe conflict via classeGroupeId (le groupe = une Classe)
        if (classeGroupeId) {
            const groupeConflits = await Seance.findAll({
                where: { ...whereOverlap, classeGroupeId },
                include: includes
            });
            for (const s of groupeConflits) {
                conflits.push({
                    type: 'classe',
                    message: `Conflit pour le groupe/classe : ${s.titre || 'Séance'} (${s.cours?.intitule || '?'}) de ${s.heureDebut} à ${s.heureFin}`,
                    seance: s
                });
            }
        }

        // Class conflict (via le cours → classe)
        if (coursId) {
            const cours = await Cours.findByPk(coursId, { attributes: ['classeId'] });
            if (cours && cours.classeId) {
                const coursMemeClasse = await Cours.findAll({
                    where: { classeId: cours.classeId },
                    attributes: ['id']
                });
                const coursIds = coursMemeClasse.map(c => c.id);
                if (coursIds.length > 0) {
                    const classeConflits = await Seance.findAll({
                        where: { ...whereOverlap, coursId: { [Op.in]: coursIds } },
                        include: includes
                    });
                    for (const s of classeConflits) {
                        conflits.push({
                            type: 'classe',
                            message: `Conflit pour la classe : ${s.titre || 'Séance'} (${s.cours?.intitule || '?'}) de ${s.heureDebut} à ${s.heureFin}`,
                            seance: s
                        });
                    }
                }
            }
        }

        return conflits;
    }

    static async createGroupedSeances(req: Request, res: Response): Promise<Response> {
        if (!SeanceController.peutGererPlanning(req)) {
            return res.status(403).json({ success: false, message: "Réservé au superviseur général ou à l'administrateur" });
        }

        const classeGroupeIds = req.body.classeGroupeIds;
        if (!Array.isArray(classeGroupeIds) || classeGroupeIds.length < 2) {
            return res.status(400).json({ success: false, message: "Sélectionnez au moins deux classes pour une séance groupée." });
        }

        const ids = classeGroupeIds.map(Number);
        if (ids.some(id => !Number.isSafeInteger(id) || id <= 0) || new Set(ids).size !== ids.length) {
            return res.status(400).json({ success: false, message: "La sélection des classes est invalide." });
        }

        const etablissementId = await SeanceController.sitePlanningId(req, req.body.etablissementId);
        if (etablissementId === null) {
            return res.status(403).json({ success: false, message: "Le site demandé n’est pas accessible." });
        }

        const erreurSite = await SeanceController.verifierAffectationSite(
            req,
            req.body.coursId,
            req.body.enseignantId,
            etablissementId
        );
        if (erreurSite) return res.status(400).json({ success: false, message: erreurSite });

        for (const classeGroupeId of ids) {
            const erreurClasse = await SeanceController.verifierClasseGroupeSite(classeGroupeId, etablissementId);
            if (erreurClasse) return res.status(400).json({ success: false, message: erreurClasse });
        }

        const conflits = (await Promise.all(ids.map(classeGroupeId =>
            SeanceController.verifierConflits({
                ...req.body,
                etablissementId,
                classeGroupeId,
            })
        ))).flat();
        if (conflits.length > 0) {
            return res.status(409).json({
                success: false,
                message: "Conflits détectés",
                conflits,
            });
        }

        const seances = ids.map(classeGroupeId => ({
            titre: req.body.titre,
            etablissementId,
            jourSemaine: req.body.jourSemaine,
            salle: req.body.salle || null,
            dateDebut: req.body.dateDebut,
            dateFin: req.body.dateFin,
            heureDebut: req.body.heureDebut,
            heureFin: req.body.heureFin,
            publieeLe: null,
            description: req.body.description,
            coursId: req.body.coursId,
            enseignantId: req.body.enseignantId,
            salleDeClasseId: req.body.salleDeClasseId || null,
            regime: req.body.regime ?? null,
            creneauId: req.body.creneauId ?? null,
            classeGroupeId,
            niveauEtudeId: req.body.niveauEtudeId ?? null,
            parcoursId: req.body.parcoursId ?? null,
            anneeAcademiqueId: req.body.anneeAcademiqueId ?? null,
            semestreAcademiqueId: req.body.semestreAcademiqueId ?? null,
        }));

        try {
            const created = await DatabaseConnection.getInstance().sequelize.transaction(transaction =>
                Seance.bulkCreate(seances, { transaction, validate: true })
            );
            return res.status(201).send(created);
        } catch (error) {
            console.error("Erreur lors de la création de séances groupées", error);
            return res.status(400).json({ success: false, message: "Les séances groupées n’ont pas pu être enregistrées." });
        }
    }

    static async createSeance(req: Request, res: Response): Promise<Response | null> {
        if (!SeanceController.peutGererPlanning(req)) {
            return res.status(403).json({ success: false, message: "Réservé au superviseur général ou à l'administrateur" });
        }

        const etablissementId = await SeanceController.sitePlanningId(req, req.body.etablissementId);
        if (etablissementId === null) {
            return res.status(403).json({ success: false, message: "Le site demandé n’est pas accessible." });
        }

        const erreurSite = await SeanceController.verifierAffectationSite(
            req,
            req.body.coursId,
            req.body.enseignantId,
            etablissementId
        );
        if (erreurSite) return res.status(400).json({ success: false, message: erreurSite });

        const classeGroupeId = await SeanceController.resoudreClasseGroupeId(
            req.body.coursId,
            req.body.classeGroupeId
        );
        const erreurClasse = await SeanceController.verifierClasseGroupeSite(classeGroupeId, etablissementId);
        if (erreurClasse) return res.status(400).json({ success: false, message: erreurClasse });

        const conflits = await SeanceController.verifierConflits({
            ...req.body,
            etablissementId,
            classeGroupeId,
        });
        if (conflits.length > 0) {
            return res.status(409).json({
                success: false,
                message: "Conflits détectés",
                conflits
            });
        }

        let seance: Seance = new Seance();
        seance.titre = req.body.titre
        seance.etablissementId = etablissementId
        seance.jourSemaine = req.body.jourSemaine
        seance.salle = req.body.salle || null
        seance.dateDebut = req.body.dateDebut
        seance.dateFin = req.body.dateFin
        seance.heureDebut = req.body.heureDebut
        seance.heureFin = req.body.heureFin
        seance.publieeLe = null
        seance.description = req.body.description
        seance.coursId = req.body.coursId
        seance.enseignantId = req.body.enseignantId
        seance.salleDeClasseId = req.body.salleDeClasseId || null
        // Nouveaux champs de la planification
        seance.regime = req.body.regime ?? null
        seance.creneauId = req.body.creneauId ?? null
        seance.classeGroupeId = classeGroupeId
        seance.niveauEtudeId = req.body.niveauEtudeId ?? null
        seance.parcoursId = req.body.parcoursId ?? null
        seance.anneeAcademiqueId = req.body.anneeAcademiqueId ?? null
        seance.semestreAcademiqueId = req.body.semestreAcademiqueId ?? null

        await seance.save()
            .then((seance) => res.status(201).send(seance))
            .catch((error) => res.status(400).json({ success: false, error }));
        return null
    }

    static async updateSeance(req: Request, res: Response): Promise<Response | null> {
        if (!SeanceController.peutGererPlanning(req)) {
            return res.status(403).json({ success: false, message: "Réservé au superviseur général ou à l'administrateur" });
        }

        const etablissementId = await SeanceController.sitePlanningId(req, req.body.etablissementId);
        if (etablissementId === null) {
            return res.status(403).json({ success: false, message: "Le site demandé n’est pas accessible." });
        }
        const seanceWhere: any = { id: req.params.id, etablissementId };
        let seance: Seance | null = await Seance.findOne({ where: seanceWhere });
        if (seance != null) {
            const erreurSite = await SeanceController.verifierAffectationSite(
                req,
                req.body.coursId ?? seance.coursId,
                req.body.enseignantId ?? seance.enseignantId,
                etablissementId
            );
            if (erreurSite) return res.status(400).json({ success: false, message: erreurSite });

            const coursId = req.body.coursId ?? seance.coursId;
            const coursChange = req.body.coursId !== undefined
                && String(req.body.coursId) !== String(seance.coursId);
            const classeGroupeId = await SeanceController.resoudreClasseGroupeId(
                coursId,
                req.body.classeGroupeId || (coursChange ? null : seance.classeGroupeId)
            );
            const erreurClasse = await SeanceController.verifierClasseGroupeSite(classeGroupeId, etablissementId);
            if (erreurClasse) return res.status(400).json({ success: false, message: erreurClasse });

            const conflits = await SeanceController.verifierConflits(
                { ...req.body, etablissementId, classeGroupeId },
                req.params.id
            );
            if (conflits.length > 0) {
                return res.status(409).json({
                    success: false,
                    message: "Conflits détectés",
                    conflits
                });
            }

            await seance.update({
                titre: req.body.titre,
                jourSemaine: req.body.jourSemaine,
                salle: req.body.salle === undefined ? seance.salle : req.body.salle || null,
                dateDebut: req.body.dateDebut,
                dateFin: req.body.dateFin,
                heureDebut: req.body.heureDebut,
                heureFin: req.body.heureFin,
                description: req.body.description,
                coursId: req.body.coursId,
                enseignantId: req.body.enseignantId,
                salleDeClasseId: req.body.salleDeClasseId || null,
                // Nouveaux champs de la planification
                regime: req.body.regime ?? seance.regime,
                creneauId: req.body.creneauId ?? seance.creneauId,
                classeGroupeId,
                niveauEtudeId: req.body.niveauEtudeId ?? seance.niveauEtudeId,
                parcoursId: req.body.parcoursId ?? seance.parcoursId,
                anneeAcademiqueId: req.body.anneeAcademiqueId ?? seance.anneeAcademiqueId,
                semestreAcademiqueId: req.body.semestreAcademiqueId ?? seance.semestreAcademiqueId,
                publieeLe: null,
            })
            await SeanceController.notifierModification(seance)
            return res.status(200).send(seance)
        }
        else {
            return res.status(404).json({ success: false, message: "Seance non trouvée" });
        }

        return null
    }

    private static async notifierModification(seance: Seance): Promise<void> {
        const full = await Seance.findByPk(seance.id, {
            include: [
                { association: Seance.associations.cours },
                { association: Seance.associations.enseignant, include: [Enseignant.associations.utilisateur] }
            ]
        })
        const userIds = new Set<number>()
        const enseignantUtilisateurId = Number((full as any)?.enseignant?.utilisateur?.id)
        if (enseignantUtilisateurId) userIds.add(enseignantUtilisateurId)
        const classeId = Number(full?.classeGroupeId ?? (full as any)?.cours?.classeId)
        if (classeId) {
            const cursus = await CursusApprenant.findAll({ where: { classeId }, attributes: ['utilisateurId'] })
            for (const item of cursus) {
                userIds.add(Number(item.utilisateurId))
                const apprenant = await Apprenant.findOne({ where: { utilisateurId: item.utilisateurId }, attributes: ['id'] })
                if (apprenant) {
                    const parents = await ParentEnfant.findAll({ where: { apprenantId: apprenant.id }, attributes: ['parentUtilisateurId'] })
                    parents.forEach(parent => userIds.add(Number(parent.parentUtilisateurId)))
                }
            }
        }
        if (userIds.size) {
            await NotificationHelper.envoyerNotificationMultiples(
                Array.from(userIds),
                'edt_modifie',
                'Emploi du temps modifié',
                `La séance ${(full as any)?.cours?.intitule || full?.titre || ''} a été modifiée. Consultez votre planning.`,
                false
            )
        }
    }

    static async deleteSeance(req: Request, res: Response): Promise<Response | null> {
        if (!SeanceController.peutGererPlanning(req)) {
            return res.status(403).json({ success: false, message: "Réservé au superviseur général ou à l'administrateur" });
        }

        const etablissementId = await SeanceController.sitePlanningId(req, req.query.etablissementId);
        if (etablissementId === null) {
            return res.status(403).json({ success: false, message: "Le site demandé n’est pas accessible." });
        }
        const seanceWhere: any = { id: req.params.id, etablissementId };
        let seance: Seance | null = await Seance.findOne({ where: seanceWhere });
        if (seance) {
            try {
                await seance.destroy();
                return res.status(200).json({ success: true, message: "Séance supprimée" });
            } catch (error) {
                console.error("[Seance] Impossible de supprimer la séance", error);
                return res.status(500).json({ success: false, message: "La séance n'a pas pu être supprimée." });
            }
        }
        else {
            return res.status(404).json({ success: false, message: "Seance non trouvée" });
        }

        return null
    }

    static async getCount(req: Request, res: Response): Promise<Response | null> {
        const options: CountOptions<InferAttributes<Seance>> = {}

        if ((req as any).utilisateurRole !== RolesUtilisateur.INSTITUTION && (req as any).utilisateurRole !== RolesUtilisateur.ADMIN && (req as any).utilisateurRole !== RolesUtilisateur.SUPERVISEUR_GENERAL) {
            return res.status(403).json({ success: false, message: "Réservé à l'institution" });
        }

        const etablissementId = SeanceController.siteActifId(req);
        if (etablissementId !== null) {
            options.where = { etablissementId } as any;
        }

        await Seance.count(options)
            .then((value) => {
                return res.status(200).json({ success: true, count: value });
            })
            .catch((error) => {
                console.error('Erreur', error);
                return res.status(500).json({ success: false, message: 'Erreur interne' });
            });

        return null
    }

    static async publierEmploiDuTemps(req: Request, res: Response): Promise<Response> {
        return res.status(409).json({
            success: false,
            message: "La publication est automatique après approbation du Directeur. Soumettez d'abord l'emploi du temps à la validation.",
        });
    }

    private static async notifierPublicationEmploiDuTemps(etablissementId: number, soumisPar?: number): Promise<{
        enseignantsNotifies: number;
        etudiantsNotifies: number;
        parentsNotifies: number;
        superviseursCibles: number;
        superviseursNotifies: number;
        emailsSuperviseursEnvoyes: number;
        emailsSuperviseursEchoues: number;
    }> {
        const seances = await Seance.findAll({
            where: { etablissementId },
            include: [
                { association: Seance.associations.cours },
                { association: Seance.associations.enseignant, include: [Enseignant.associations.utilisateur] }
            ]
        });
        const enseignantsNotifications: {
            id: number;
            nom: string;
            email: string;
            nbSeances: number;
            seances: Seance[];
        }[] = [];
        const etudiantsNotifications: { id: number; nom: string; nbSeances: number }[] = [];

        for (const seance of seances) {
            const enseignant = (seance as any).enseignant;
            const utilisateur = enseignant?.utilisateur;
            if (utilisateur?.id) {
                let notificationEnseignant = enseignantsNotifications.find(item => item.id === utilisateur.id);
                if (!notificationEnseignant) {
                    notificationEnseignant = {
                        id: utilisateur.id,
                        nom: `${utilisateur.prenoms || ''} ${utilisateur.nom || ''}`.trim(),
                        email: utilisateur.email || '',
                        nbSeances: 0,
                        seances: [],
                    };
                    enseignantsNotifications.push(notificationEnseignant);
                }
                notificationEnseignant.nbSeances++;
                notificationEnseignant.seances.push(seance);
            }

            const cours = (seance as any).cours;
            const classeId = Number(seance.classeGroupeId ?? cours?.classeId);
            if (classeId) {
                const cursusList = await CursusApprenant.findAll({
                    where: { classeId },
                    include: [{ association: CursusApprenant.associations.utilisateur }]
                });
                for (const cursus of cursusList) {
                    const user = (cursus as any).utilisateur;
                    if (user?.id) {
                        const existing = etudiantsNotifications.find(e => e.id === user.id);
                        if (existing) {
                            existing.nbSeances++;
                        } else {
                            etudiantsNotifications.push({
                                id: user.id,
                                nom: `${user.prenoms} ${user.nom}`,
                                nbSeances: 1
                            });
                        }
                    }
                }
            }
        }

        const enseignantIds = enseignantsNotifications.map(e => e.id);
        const etudiantIds = etudiantsNotifications.map(e => e.id);
        const apprenants = await Apprenant.findAll({
            where: { utilisateurId: { [Op.in]: etudiantIds } },
            attributes: ['id', 'utilisateurId']
        });
        const parents = apprenants.length
            ? await ParentEnfant.findAll({
                where: { apprenantId: { [Op.in]: apprenants.map(a => a.id) } },
                attributes: ['parentUtilisateurId']
            })
            : [];
        const parentIds = Array.from(new Set(parents.map(parent => Number(parent.parentUtilisateurId))));
        const affectations = await SiteUtilisateur.findAll({
            where: { etablissementId },
            attributes: ['utilisateurId'],
        });
        const superviseurCandidats = Array.from(new Set([
            ...affectations.map(affectation => Number(affectation.utilisateurId)),
            ...(soumisPar ? [Number(soumisPar)] : []),
        ].filter(id => Number.isSafeInteger(id) && id > 0)));
        const superviseurs = superviseurCandidats.length
            ? await Utilisateur.findAll({
                where: {
                    role: RolesUtilisateur.SUPERVISEUR_GENERAL,
                    [Op.or]: [
                        { etablissementId },
                        { id: { [Op.in]: superviseurCandidats } },
                    ],
                },
                attributes: ['id', 'nom', 'prenoms', 'email'],
            })
            : [];
        let superviseursNotifies = 0;
        let emailsSuperviseursEnvoyes = 0;
        let emailsSuperviseursEchoues = 0;

        if (enseignantIds.length > 0) {
            await NotificationHelper.envoyerNotificationMultiples(
                enseignantIds,
                'edt_publie',
                'Emploi du temps publié',
                `Votre emploi du temps a été mis à jour. ${enseignantsNotifications.find(e => enseignantIds.includes(e.id))?.nbSeances || 0} séance(s).`,
                false
            );
        }
        for (const enseignant of enseignantsNotifications) {
            await SeanceController.notifierEnseignantParEmail(enseignant);
        }
        if (etudiantIds.length > 0) {
            await NotificationHelper.envoyerNotificationMultiples(
                etudiantIds,
                'edt_publie',
                'Emploi du temps publié',
                "Votre emploi du temps a été mis à jour. Consultez-le dans la rubrique Cours.",
                false
            );
        }
        if (parentIds.length > 0) {
            await NotificationHelper.envoyerNotificationMultiples(
                parentIds,
                'edt_publie',
                'Emploi du temps publié',
                "L’emploi du temps de votre enfant a été publié ou mis à jour. Consultez son planning.",
                false
            );
        }
        const lienDirection = '/direction/emplois-du-temps';
        const messageSuperviseur = "L'emploi du temps de votre site a été approuvé et publié. Consultez le planning dans le pôle Direction.";
        const emailSender = EmailSender.getInstance();
        const frontendUrl = (process.env.FRONTEND_URL || 'https://easyecole.esaecole.com').replace(/\/$/, '');
        for (const superviseur of superviseurs) {
            try {
                await NotificationHelper.envoyerNotification(
                    Number(superviseur.id),
                    'edt_publie',
                    'Emploi du temps publié',
                    messageSuperviseur,
                    lienDirection,
                );
                superviseursNotifies++;
            } catch (error) {
                console.error(`[Seance] Notification de publication non remise au superviseur ${superviseur.id}`, error);
            }

            if (!superviseur.email || !emailSender.isConfigured()) {
                emailsSuperviseursEchoues++;
                console.warn(`[Seance][email] Courriel au superviseur ${superviseur.id} non envoyé : adresse absente ou service non configuré.`);
                continue;
            }
            try {
                await emailSender.sendMail({
                    to: superviseur.email,
                    subject: 'ESA ECOLE : emploi du temps publié',
                    html: `<p>Bonjour,</p>
                        <p>${messageSuperviseur}</p>
                        <p><a href="${frontendUrl}${lienDirection}">Voir l’emploi du temps dans le pôle Direction</a></p>`,
                });
                emailsSuperviseursEnvoyes++;
            } catch (error) {
                emailsSuperviseursEchoues++;
                console.error(`[Seance][email] Échec du courriel de publication au superviseur ${superviseur.id}`, error);
            }
        }
        return {
            enseignantsNotifies: enseignantIds.length,
            etudiantsNotifies: etudiantIds.length,
            parentsNotifies: parentIds.length,
            superviseursCibles: superviseurs.length,
            superviseursNotifies,
            emailsSuperviseursEnvoyes,
            emailsSuperviseursEchoues,
        };
    }

    private static async notifierEnseignantParEmail(enseignant: {
        nom: string;
        email: string;
        nbSeances: number;
        seances: Seance[];
    }): Promise<void> {
        if (!enseignant.email) {
            console.warn(`[Seance][email] adresse manquante pour l'enseignant ${enseignant.nom || '(sans nom)'}`);
            return;
        }

        const sender = EmailSender.getInstance();
        if (!sender.isConfigured()) {
            console.warn(`[Seance][email] service d'e-mail non configuré; notification non envoyée à ${enseignant.email}`);
            return;
        }

        const jours: Record<string, string> = {
            [JoursSemaine.LUNDI]: 'Lundi',
            [JoursSemaine.MARDI]: 'Mardi',
            [JoursSemaine.MERCREDI]: 'Mercredi',
            [JoursSemaine.JEUDI]: 'Jeudi',
            [JoursSemaine.VENDREDI]: 'Vendredi',
            [JoursSemaine.SAMEDI]: 'Samedi',
            [JoursSemaine.DIMANCHE]: 'Dimanche',
        };
        const formatDate = (value: unknown): string => {
            const [year, month, day] = dateIso(value).split('-');
            return year && month && day ? `${day}/${month}/${year}` : String(value || '');
        };
        const detailsSeances = enseignant.seances.map(seance => {
            const cours = (seance as any).cours;
            const periode = `${formatDate(seance.dateDebut)} au ${formatDate(seance.dateFin)}`;
            return [
                `- ${cours?.intitule || seance.titre || 'Séance sans intitulé'}`,
                `${jours[String(seance.jourSemaine)] || seance.jourSemaine}`,
                `${String(seance.heureDebut).slice(0, 5)}-${String(seance.heureFin).slice(0, 5)}`,
                `salle ${seance.salle || 'non précisée'}`,
                `du ${periode}`,
            ].join(' | ');
        }).join('\n');

        try {
            await sender.sendMail({
                from: `Easy Ecole <${process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@easyecole.com'}>`,
                to: enseignant.email,
                encoding: 'UTF-8',
                subject: 'Emploi du temps publié',
                text: `Bonjour ${enseignant.nom || 'Enseignant'},\n\nVotre emploi du temps vient d'être publié. Vous avez ${enseignant.nbSeances} séance(s) programmée(s) :\n\n${detailsSeances}\n\nConsultez votre agenda dans Easy Ecole.\n\nCordialement,\nEasy Ecole`,
            });
        } catch (error) {
            console.error(`[Seance][email] échec d'envoi à ${enseignant.email}:`, error);
        }
    }

    static async getTeacherDashboard(req: Request, res: Response): Promise<Response> {
        try {
            const utilisateurId = (req as any).utilisateurId;
            const enseignant = await Enseignant.findOne({ where: { utilisateurId } });
            if (!enseignant) {
                return res.status(403).json({ success: false, message: "Enseignant non trouvé" });
            }

            const enseignantId = enseignant.id as any;
            const etablissementId = SeanceController.siteActifId(req);
            const pointageDuJour = await SeanceController.getTeacherAttendanceStatus(
                Number(enseignant.id),
                Number(utilisateurId),
                etablissementId
            );

            const coursWhere = {
                enseignantId,
                ...(etablissementId === null ? {} : { etablissementId }),
            };
            const nbCoursAssignes = await Cours.count({ where: coursWhere });

            const now = new Date();
            const dayOfWeek = now.getDay();
            const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
            const weekStart = new Date(now);
            weekStart.setDate(now.getDate() + mondayOffset);
            weekStart.setHours(0, 0, 0, 0);
            const weekEnd = new Date(weekStart);
            weekEnd.setDate(weekStart.getDate() + 6);
            weekEnd.setHours(23, 59, 59, 999);

            const seancesASemaine = await Seance.findAll({
                where: {
                    enseignantId,
                    dateDebut: { [Op.lte]: weekEnd },
                    dateFin: { [Op.gte]: weekStart },
                    ...(etablissementId === null ? {} : { etablissementId }),
                },
                include: [
                    { association: Seance.associations.cours },
                    Seance.associations.salleDeClasse
                ],
                order: [['jourSemaine', 'ASC'], ['heureDebut', 'ASC']]
            });

            const coursIds = await Cours.findAll({
                where: coursWhere,
                attributes: ['id']
            }).then(c => c.map(c => c.id));

            const listes = coursIds.length > 0
                ? await ListeNoteEvaluation.findAll({
                    where: { coursId: { [Op.in]: coursIds }, statutGestion: 'publie' },
                    attributes: ['id', 'coursId'],
                    include: [{ association: ListeNoteEvaluation.associations.cours, required: true }],
                })
                : [];
            const listeIds = listes.map(liste => Number(liste.id));
            const notesPubliees = listeIds.length > 0
                ? await NoteEvaluation.findAll({
                    where: {
                        listeNoteEvaluationId: { [Op.in]: listeIds },
                        note: { [Op.ne]: null },
                    },
                    attributes: ['listeNoteEvaluationId', [fn('COUNT', col('id')), 'total']],
                    group: ['listeNoteEvaluationId'],
                    raw: true,
                })
                : [];
            const participantsParCours = coursIds.length > 0
                ? await CoursParticipant.findAll({
                    where: { coursId: { [Op.in]: coursIds } },
                    attributes: ['coursId', [fn('COUNT', col('id')), 'total']],
                    group: ['coursId'],
                    raw: true,
                })
                : [];
            const notesPublieesParListe = new Map<number, number>(
                (notesPubliees as any[]).map(row => [Number(row.listeNoteEvaluationId), Number(row.total)])
            );
            const participantsByCourse = new Map<number, number>(
                (participantsParCours as any[]).map(row => [Number(row.coursId), Number(row.total)])
            );
            const evaluationsSansNotes = listes.filter(liste => {
                const totalParticipants = participantsByCourse.get(Number(liste.coursId)) || 0;
                const totalNotes = notesPublieesParListe.get(Number(liste.id)) || 0;
                return totalParticipants > totalNotes;
            });

            const dernieresNotesSaisies = await NoteEvaluation.findAll({
                where: {
                    note: { [Op.ne]: null },
                    listeNoteEvaluationId: { [Op.in]: listeIds }
                },
                include: [
                    { association: NoteEvaluation.associations.listeNoteEvaluation, include: [{ association: ListeNoteEvaluation.associations.cours }] },
                    { association: NoteEvaluation.associations.coursParticipant }
                ],
                order: [['createdAt', 'DESC']],
                limit: 5
            });

            const tauxAbsenteisme: any[] = [];
            for (const coursId of coursIds) {
                const cours = await Cours.findByPk(coursId, { attributes: ['id', 'intitule', 'code'] });
                if (!cours) continue;

                const coursParticipantIds = await CoursParticipant.findAll({
                    where: { coursId },
                    attributes: ['id']
                }).then(cp => cp.map(c => c.id));

                if (coursParticipantIds.length === 0) continue;

                const totalPresences = await PresenceCoursParticipant.count({
                    where: {
                        coursParticipantId: { [Op.in]: coursParticipantIds },
                        etatDePresence: {
                            [Op.in]: [
                                EtatsDePresence.PRESENT,
                                EtatsDePresence.ABSENT,
                                EtatsDePresence.ABSENCE_JUSTIFIEE,
                            ],
                        },
                    }
                });

                const absences = await PresenceCoursParticipant.count({
                    where: {
                        coursParticipantId: { [Op.in]: coursParticipantIds },
                        etatDePresence: { [Op.in]: ['absent', 'absence_justifiee'] }
                    }
                });

                const taux = totalPresences > 0 ? Math.round((absences / totalPresences) * 100 * 100) / 100 : 0;
                tauxAbsenteisme.push({
                    coursId: cours.id,
                    coursCode: (cours as any).code,
                    coursIntitule: (cours as any).intitule,
                    totalPresences,
                    absences,
                    taux
                });
            }

            return res.status(200).json({
                nbCoursAssignes,
                pointageDuJour,
                seancesASemaine,
                evaluationsSansNotes: evaluationsSansNotes.length,
                dernieresNotesSaisies,
                tauxAbsenteisme
            });
        } catch (error) {
            return res.status(500).json({ success: false, error });
        }
    }
}
