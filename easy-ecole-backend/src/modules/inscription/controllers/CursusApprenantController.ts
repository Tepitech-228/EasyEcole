import { Request, Response } from "express";
import { CountOptions, FindOptions, InferAttributes, literal, Op } from "sequelize";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { CursusApprenant } from "../models/CursusApprenant";
import { Utilisateur } from "../../auth/models/Utilisateur";
import { SiteUtilisateur } from "../../auth/models/SiteUtilisateur";
import { DemandeInscription } from "../models/DemandeInscription";
import { Cours } from "../models/Cours";
import { Parcours } from "../models/Parcours";
import { NiveauEtude } from "../models/NiveauEtude";
import { DossierEtudiant } from "../models/DossierEtudiant";
import { CoursParticipant } from "../models/CoursParticipant";
import { DemandeInscriptionCours } from "../models/DemandeInscriptionCours";
import { CoursStatutService } from '../services/CoursStatutService';
import { Ecue } from "../models/Ecue";
import { Enseignant } from "../../auth/models/Enseignant";

export default class CursusApprenantController {

    constructor() { }

    private static getSiteScope(req: Request): number | null | undefined {
        const role = (req as any).utilisateurRole;
        if (
            role === RolesUtilisateur.ADMIN ||
            role === RolesUtilisateur.CABINET_COMPTABLE ||
            role === RolesUtilisateur.COMITE_ORIENTATION
        ) {
            return null;
        }

        if (role === RolesUtilisateur.APPRENANT) {
            return null;
        }

        const siteId = Number((req as any).etablissementId);
        return Number.isSafeInteger(siteId) && siteId > 0 ? siteId : undefined;
    }

    static async getAllCursusApprenant(req: Request, res: Response): Promise<Response> {
        try {
            const page = Math.max(1, parseInt(req.query.page as string) || 1);
            const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
            const offset = (page - 1) * limit;

            let where: any = {};
            let apprenantWhere: any = {};

            if ((req.query.anneeAcademiqueId as string)) {
                where.anneeAcademiqueId = req.query.anneeAcademiqueId;
            }
            if ((req.query.niveauEtudeId as string)) {
                where.niveauEtudeId = req.query.niveauEtudeId;
            }
            if ((req.query.parcoursId as string)) {
                where.parcoursId = req.query.parcoursId;
            }
            if ((req.query.classeId as string)) {
                where.classeId = req.query.classeId;
            }
            if (req.query.latestPerStudent === 'true') {
                where.id = {
                    [Op.in]: literal(
                        '(SELECT MAX(id) FROM `ins_cursus_apprenants` WHERE `deletedAt` IS NULL GROUP BY `utilisateurId`)'
                    )
                };
            }
            if ((req.query.search as string)) {
                apprenantWhere = {
                    [Op.or]: [
                        { nom: { [Op.substring]: req.query.search } },
                        { prenoms: { [Op.substring]: req.query.search } }
                    ]
                };
            }

            if ((req as any).utilisateurRole == RolesUtilisateur.APPRENANT) {
                where.utilisateurId = (req as any).utilisateurId;
            } else {
                const siteScope = CursusApprenantController.getSiteScope(req);
                if (siteScope === undefined) {
                    return res.status(403).json({ success: false, message: "Aucun site actif autorisé" });
                }
                if (siteScope !== null) {
                    where.etablissementId = siteScope;
                }
            }

            const include: any[] = [
                {
                    association: CursusApprenant.associations.utilisateur,
                    include: [
                        { association: Utilisateur.associations.apprenant },
                        {
                            association: 'dossiersEtudiants',
                            ...(where.etablissementId ? { where: { etablissementId: where.etablissementId } } : {}),
                            required: false
                        }
                    ],
                    where: Object.keys(apprenantWhere).length > 0 ? apprenantWhere : undefined,
                    required: Object.keys(apprenantWhere).length > 0
                },
                CursusApprenant.associations.parcours,
                CursusApprenant.associations.classe,
                CursusApprenant.associations.anneeAcademique,
                CursusApprenant.associations.niveauEtude,
                CursusApprenant.associations.etablissement
            ];

            const { count, rows } = await CursusApprenant.findAndCountAll({
                where,
                include,
                order: [['createdAt', 'DESC']],
                limit,
                offset,
                distinct: true
            });

            const totalPages = Math.ceil(count / limit);

            return res.status(200).json({
                data: rows,
                pagination: { page, limit, total: count, totalPages }
            });
        } catch (error) {
            console.error('Erreur', error);
            return res.status(500).json({ success: false, message: 'Erreur interne' });
        }
    }

    static async getEtudiantsPourReaffectation(req: Request, res: Response): Promise<Response> {
        try {
            const page = Math.max(1, parseInt(req.query.page as string) || 1);
            const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
            const offset = (page - 1) * limit;
            const activeSiteId = Number((req as any).etablissementId);
            const siteScope = Number.isSafeInteger(activeSiteId) && activeSiteId > 0
                ? activeSiteId
                : CursusApprenantController.getSiteScope(req);
            if (siteScope === undefined) {
                return res.status(403).json({ success: false, message: "Aucun site actif autorisé" });
            }

            const utilisateurWhere: any = { role: RolesUtilisateur.APPRENANT };
            if (siteScope !== null) {
                const [affectations, cursusDuSite, dossiersDuSite] = await Promise.all([
                    SiteUtilisateur.findAll({
                        where: { etablissementId: siteScope },
                        attributes: ['utilisateurId'],
                        raw: true
                    }),
                    CursusApprenant.findAll({
                        where: { etablissementId: siteScope },
                        attributes: ['utilisateurId'],
                        group: ['utilisateurId'],
                        raw: true
                    }),
                    DossierEtudiant.findAll({
                        where: { etablissementId: siteScope },
                        attributes: ['utilisateurId'],
                        group: ['utilisateurId'],
                        raw: true
                    })
                ]);
                const utilisateursDuSite = Array.from(new Set([
                    ...affectations.map((item: any) => Number(item.utilisateurId)),
                    ...cursusDuSite.map((item: any) => Number(item.utilisateurId)),
                    ...dossiersDuSite.map((item: any) => Number(item.utilisateurId))
                ]));
                utilisateurWhere[Op.or] = [
                    { etablissementId: siteScope },
                    { id: { [Op.in]: utilisateursDuSite } }
                ];
            }

            const search = String(req.query.search || '').trim();
            if (search) {
                utilisateurWhere[Op.and] = [{
                    [Op.or]: [
                        { nom: { [Op.substring]: search } },
                        { prenoms: { [Op.substring]: search } },
                        { identifiant: { [Op.substring]: search } }
                    ]
                }];
            }

            const { count, rows } = await Utilisateur.findAndCountAll({
                where: utilisateurWhere,
                attributes: ['id', 'nom', 'prenoms', 'identifiant', 'role', 'etablissementId'],
                order: [['nom', 'ASC'], ['prenoms', 'ASC'], ['id', 'ASC']],
                limit,
                offset,
                distinct: true
            });

            const utilisateurIds = rows.map(utilisateur => Number(utilisateur.id));
            const cursusParUtilisateur = new Map<number, CursusApprenant>();
            if (utilisateurIds.length) {
                const whereCursus: any = { utilisateurId: { [Op.in]: utilisateurIds } };
                if (siteScope !== null) whereCursus.etablissementId = siteScope;
                const cursusRows = await CursusApprenant.findAll({
                    where: whereCursus,
                    include: [
                        CursusApprenant.associations.parcours,
                        CursusApprenant.associations.classe,
                        CursusApprenant.associations.anneeAcademique,
                        CursusApprenant.associations.niveauEtude,
                        CursusApprenant.associations.demandeInscription
                    ],
                    order: [['id', 'DESC']]
                });
                cursusRows.forEach(cursus => {
                    const utilisateurId = Number(cursus.utilisateurId);
                    if (!cursusParUtilisateur.has(utilisateurId)) {
                        cursusParUtilisateur.set(utilisateurId, cursus);
                    }
                });
            }

            return res.status(200).json({
                data: rows.map(utilisateur => ({
                    utilisateurId: utilisateur.id,
                    utilisateur,
                    cursus: cursusParUtilisateur.get(Number(utilisateur.id)) || null
                })),
                pagination: {
                    page,
                    limit,
                    total: count,
                    totalPages: Math.ceil(count / limit)
                }
            });
        } catch (error) {
            console.error('Erreur récupération des étudiants pour réaffectation:', error);
            return res.status(500).json({ success: false, message: 'Erreur interne' });
        }
    }

    static async getCoursChoisisCursusApprenant(req: Request, res: Response): Promise<Response> {
        if ((req as any).utilisateurRole != RolesUtilisateur.APPRENANT) {
            return res.status(403).json({ success: false })
        }

        try {
            // Récupérer le cursus actif de l'étudiant
            const cursusWhere: any = {
                utilisateurId: (req as any).utilisateurId
            };
            if (req.params.id) cursusWhere.id = req.params.id;

            const cursusOptions: FindOptions<InferAttributes<CursusApprenant>> = {
                where: cursusWhere,
                include: [
                    CursusApprenant.associations.parcours,
                    CursusApprenant.associations.classe,
                    CursusApprenant.associations.anneeAcademique,
                    CursusApprenant.associations.niveauEtude
                ],
                order: [['createdAt', 'DESC']],
                limit: 1
            };

            const cursusApprenant = await CursusApprenant.findOne(cursusOptions);

            if (!cursusApprenant) {
                return res.status(200).send(null);
            }

            // Récupérer les CoursParticipants (cours liés à l'étudiant après inscription)
            const coursParticipants = await CoursParticipant.findAll({
                where: {
                    utilisateurId: (req as any).utilisateurId,
                    cursusApprenantId: cursusApprenant.id
                },
                include: [{
                    association: CoursParticipant.associations.cours,
                    include: [
                        { association: Cours.associations.enseignant, include: [Enseignant.associations.utilisateur] },
                        Cours.associations.classe,
                        { association: Cours.associations.parcours, include: [Parcours.associations.niveauEtude] },
                        {
                            association: Cours.associations.ecues,
                            include: [{
                                association: Ecue.associations.enseignant,
                                include: [Enseignant.associations.utilisateur]
                            }]
                        }
                    ]
                }]
            });

            // Récupérer aussi les cours choisis pendant l'inscription (si pas encore validés)
            const coursChoisis = await DemandeInscriptionCours.findAll({
                where: { demandeInscriptionId: cursusApprenant.demandeInscriptionId },
                include: [{
                    association: DemandeInscriptionCours.associations.cours,
                    include: [
                        { association: Cours.associations.enseignant, include: [Enseignant.associations.utilisateur] },
                        Cours.associations.classe,
                        { association: Cours.associations.parcours, include: [Parcours.associations.niveauEtude] },
                        {
                            association: Cours.associations.ecues,
                            include: [{
                                association: Ecue.associations.enseignant,
                                include: [Enseignant.associations.utilisateur]
                            }]
                        }
                    ]
                }]
            });

            return res.status(200).send({
                cursusApprenant,
                coursParticipants,
                coursChoisis
            });
        } catch (error) {
            console.error('Erreur', error);
            return res.status(500).json({ success: false, message: 'Erreur interne' });
        }
    }

    static async getCursusApprenant(req: Request, res: Response): Promise<Response> {
        try {
            const where: any = { id: req.params.id };
            const role = (req as any).utilisateurRole;

            if (role === RolesUtilisateur.APPRENANT) {
                where.utilisateurId = (req as any).utilisateurId;
            } else {
                const siteScope = CursusApprenantController.getSiteScope(req);
                if (siteScope === undefined) {
                    return res.status(403).json({ success: false, message: "Aucun site actif autorisé" });
                }
                if (siteScope !== null) {
                    where.etablissementId = siteScope;
                }
            }

            const cursusApprenant: CursusApprenant | null = await CursusApprenant.findOne({ where });

            if (cursusApprenant == null)
                return res.status(404).json({ success: false, message: "CursusApprenant non trouvée" });

            return res.status(200).send(cursusApprenant);
        } catch (error) {
            console.error('Erreur', error);
            return res.status(500).json({ success: false, message: 'Erreur interne' });
        }
    }

    static async createCursusApprenant(req: Request, res: Response): Promise<Response | null> {

        if ((req as any).utilisateurRole == RolesUtilisateur.APPRENANT) {
            return res.status(403).json({ success: false })
        }

        const siteScope = CursusApprenantController.getSiteScope(req);
        if (siteScope === undefined) {
            return res.status(403).json({ success: false, message: "Aucun site actif autorisé" });
        }

        let cursusApprenant: CursusApprenant = new CursusApprenant();
        cursusApprenant.externe = req.body.externe
        cursusApprenant.etablissementId = siteScope ?? req.body.etablissementId
        cursusApprenant.intituleParcours = req.body.intituleParcours
        cursusApprenant.parcoursId = req.body.parcoursId
        cursusApprenant.classeId = req.body.classeId
        cursusApprenant.anneeAcademiqueId = req.body.anneeAcademiqueId
        cursusApprenant.niveauEtudeId = req.body.niveauEtudeId
        cursusApprenant.demandeInscriptionId = req.body.demandeInscriptionId
        cursusApprenant.utilisateurId = req.body.utilisateurId

        await cursusApprenant.save()
            .then((cursusApprenant) => {
                return res.status(201).send(cursusApprenant);
            })
            .catch((error) => {
                return res.status(400).json({ success: false, error: error });
            });

        return null
    }

    static async updateCursusApprenant(req: Request, res: Response): Promise<Response | null> {
        if ((req as any).utilisateurRole == RolesUtilisateur.APPRENANT) {
            return res.status(403).json({ success: false })
        }

        const siteScope = CursusApprenantController.getSiteScope(req);
        if (siteScope === undefined) {
            return res.status(403).json({ success: false, message: "Aucun site actif autorisé" });
        }

        const where: any = { id: req.params.id };
        if (siteScope !== null) where.etablissementId = siteScope;

        let cursusApprenant: CursusApprenant | null = await CursusApprenant.findOne({ where });
        if (cursusApprenant != null) {

            await cursusApprenant.update({
                externe: req.body.externe,
                etablissementId: siteScope ?? req.body.etablissementId,
                intituleParcours: req.body.intituleParcours,
                parcoursId: req.body.parcoursId,
                classeId: req.body.classeId,
                anneeAcademiqueId: req.body.anneeAcademiqueId,
                niveauEtudeId: req.body.niveauEtudeId,
                demandeInscriptionId: req.body.demandeInscriptionId,
            })
                .then(async (cursusApprenant) => {
                    return res.status(200).send(cursusApprenant);
                })
                .catch((error) => {
                    return res.status(400).json({ success: false, error: error });
                });
        }
        else {
            return res.status(404).json({ success: false, message: "CursusApprenant non trouvée" });
        }

        return null
    }

    static async reaffecterFiliere(req: Request, res: Response): Promise<Response> {
        const cursusId = Number(req.params.id);
        const parcoursIdFourni = req.body?.parcoursId !== undefined
            && req.body?.parcoursId !== null
            && String(req.body.parcoursId).trim() !== '';
        const niveauEtudeIdFourni = req.body?.niveauEtudeId !== undefined
            && req.body?.niveauEtudeId !== null
            && String(req.body.niveauEtudeId).trim() !== '';
        const parcoursId = parcoursIdFourni ? Number(req.body.parcoursId) : null;
        const niveauEtudeId = niveauEtudeIdFourni ? Number(req.body.niveauEtudeId) : null;
        if (
            !Number.isSafeInteger(cursusId) || cursusId <= 0
            || (!parcoursIdFourni && !niveauEtudeIdFourni)
            || (parcoursIdFourni && (!Number.isSafeInteger(Number(parcoursId)) || Number(parcoursId) <= 0))
            || (niveauEtudeIdFourni && (!Number.isSafeInteger(Number(niveauEtudeId)) || Number(niveauEtudeId) <= 0))
        ) {
            return res.status(400).json({ success: false, message: "Identifiant de cursus, de filière ou de niveau invalide" });
        }

        const siteScope = CursusApprenantController.getSiteScope(req);
        if (siteScope === undefined) {
            return res.status(403).json({ success: false, message: "Aucun site actif autorisé" });
        }

        const transaction = await CursusApprenant.sequelize!.transaction();
        try {
            const where: any = { id: cursusId };
            if (siteScope !== null) where.etablissementId = siteScope;

            const cursus = await CursusApprenant.findOne({
                where,
                include: [
                    CursusApprenant.associations.parcours,
                    CursusApprenant.associations.niveauEtude,
                    CursusApprenant.associations.demandeInscription
                ],
                transaction,
                lock: transaction.LOCK.UPDATE
            });
            if (!cursus) {
                await transaction.rollback();
                return res.status(404).json({ success: false, message: "Cursus actif introuvable" });
            }

            const cursusActif = await CursusApprenant.findOne({
                where: { utilisateurId: cursus.utilisateurId },
                order: [['id', 'DESC']],
                transaction
            });
            if (!cursusActif || cursusActif.id !== cursus.id) {
                await transaction.rollback();
                return res.status(409).json({ success: false, message: "Seul le cursus actif de l'étudiant peut être réaffecté" });
            }

            const parcoursCible = parcoursIdFourni
                ? await Parcours.findByPk(parcoursId!, { transaction })
                : cursus.parcours;
            if (!parcoursCible) {
                await transaction.rollback();
                return res.status(404).json({ success: false, message: "Filière cible introuvable" });
            }
            if (
                siteScope !== null
                && parcoursCible.etablissementId !== null
                && parcoursCible.etablissementId !== siteScope
            ) {
                await transaction.rollback();
                return res.status(403).json({ success: false, message: "Cette filière n'est pas disponible pour votre établissement" });
            }
            const cycleActuel = cursus.parcours?.type;
            const cycleCible = parcoursCible.type;
            if (!cycleActuel || !cycleCible) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: "Le cycle de la filière actuelle ou cible est invalide." });
            }
            const niveauCible = niveauEtudeIdFourni
                ? await NiveauEtude.findByPk(niveauEtudeId!, { transaction })
                : null;
            if (niveauEtudeIdFourni && !niveauCible) {
                await transaction.rollback();
                return res.status(404).json({ success: false, message: "Niveau d'étude cible introuvable" });
            }
            const niveauAChanger = !!niveauCible && Number(niveauCible.id) !== Number(cursus.niveauEtudeId);
            if (niveauAChanger && (!cursus.demandeInscriptionId || !cursus.demandeInscription)) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: "Le niveau ne peut être modifié que pour un étudiant ayant une demande d'inscription." });
            }
            const cycleNiveauActuel = this.getCycleNiveau(cursus.niveauEtude?.libelle || '');
            if (
                cycleActuel !== cycleCible
                && !niveauCible
                && cycleNiveauActuel !== cycleCible
            ) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: "Un niveau compatible doit être choisi lors d'un changement de cycle." });
            }
            if (niveauCible) {
                const cycleNiveau = this.getCycleNiveau(niveauCible.libelle);
                if (!cycleNiveau || cycleNiveau !== cycleCible) {
                    await transaction.rollback();
                    return res.status(400).json({ success: false, message: "Le niveau doit correspondre au cycle de la filière." });
                }
            }
            const parcoursAChanger = Number(cursus.parcoursId) !== Number(parcoursCible.id);
            if (!parcoursAChanger && !niveauAChanger) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: "Aucune modification de filière ou de niveau n'a été sélectionnée." });
            }

            await cursus.update({
                parcoursId: parcoursCible.id,
                intituleParcours: parcoursCible.titre,
                niveauEtudeId: niveauCible?.id || cursus.niveauEtudeId,
                classeId: null
            }, { transaction });
            await cursus.reload({
                include: [CursusApprenant.associations.parcours],
                transaction
            });
            await transaction.commit();

            return res.status(200).json({
                success: true,
                message: "Filière et/ou niveau de l'étudiant mis à jour",
                data: cursus
            });
        } catch (error) {
            await transaction.rollback();
            console.error("Erreur lors de la réaffectation de filière", error);
            return res.status(500).json({ success: false, message: "Erreur interne lors de la réaffectation" });
        }
    }

    private static getCycleNiveau(libelle: string): string | null {
        const niveau = String(libelle || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .trim()
            .toLowerCase();
        if (/^licence\s*[1-3]\b/.test(niveau)) return 'LICENCE';
        if (/^master\s*[12]\b/.test(niveau)) return 'MASTER';
        if (/^mba\s*[12]\b/.test(niveau)) return 'MBA';
        return null;
    }

    static async deleteCursusApprenant(req: Request, res: Response): Promise<Response | null> {
        if ((req as any).utilisateurRole == RolesUtilisateur.APPRENANT) {
            return res.status(403).json({ success: false })
        }

        const siteScope = CursusApprenantController.getSiteScope(req);
        if (siteScope === undefined) {
            return res.status(403).json({ success: false, message: "Aucun site actif autorisé" });
        }

        const where: any = { id: req.params.id };
        if (siteScope !== null) where.etablissementId = siteScope;

        let cursusApprenant: CursusApprenant | null = await CursusApprenant.findOne({ where });
        if (cursusApprenant) {
            await cursusApprenant.destroy()
                .then(() => {
                    return res.status(200).json({ success: true, message: "CursusApprenant supprimée" });
                })
                .catch((error) => {
                    console.error('Erreur', error);
                    return res.status(500).json({ success: false, message: 'Erreur interne' });
                });
        }
        else {
            return res.status(404).json({ success: false, message: "CursusApprenant non trouvée" });
        }

        return null
    }

    static async getStatutsCours(req: Request, res: Response): Promise<Response> {
      try {
        const utilisateurId = (req as any).utilisateurId;

        const cursus = await CursusApprenant.findOne({
          where: { utilisateurId },
          order: [['createdAt', 'DESC']]
        });

        if (!cursus) {
          return res.status(404).json({ success: false, message: "Aucun cursus trouvé" });
        }

        const resultats = await CoursStatutService.getStatutsCours(cursus.id);
        return res.status(200).send(resultats);
      } catch (error) {
        return res.status(500).json({ success: false, error });
      }
    }

    static async getCount(req: Request, res: Response): Promise<Response | null> {
        if ((req as any).utilisateurRole == RolesUtilisateur.APPRENANT) {
            return res.status(403).json({ success: false })
        }

        const siteScope = CursusApprenantController.getSiteScope(req);
        if (siteScope === undefined) {
            return res.status(403).json({ success: false, message: "Aucun site actif autorisé" });
        }

        const options: CountOptions<InferAttributes<CursusApprenant>> = siteScope === null
            ? {}
            : { where: { etablissementId: siteScope } };

        await CursusApprenant.count(options)
            .then((value) => {
                return res.status(200).json({ success: true, count: value });
            })
            .catch((error) => {
                console.error('Erreur', error);
                return res.status(500).json({ success: false, message: 'Erreur interne' });
            });

        return null
    }
}