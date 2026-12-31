import { Request, Response } from "express";
import { CountOptions, FindOptions, InferAttributes, Op, Transaction } from "sequelize";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { Utilisateur } from "../models/Utilisateur";
import { PersonnelAdministratif } from "../models/PersonnelAdministratif";
import { Enseignant } from "../models/Enseignant";
import { Apprenant } from "../models/Apprenant";
import { ComiteOrientation } from "../models/ComiteOrientation";
import { Institution } from "../models/Institution";
import { CaissierBanque } from "../models/CaissierBanque";
import * as bcrypt from 'bcrypt';
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { IDGenerator } from "../../../core/helpers/IDGenerator";
import { Etablissement } from "../../etablissement/models/Etablissement";
import { QrTokenService } from "../../../core/services/QrTokenService";
import QRCode from "qrcode";
import * as path from "path";
import * as fs from "fs";
import { EnseignantBadgeService } from "../services/EnseignantBadgeService";
import { PersonnelMatriculeService } from "../services/PersonnelMatriculeService";
import { SiteUtilisateur } from "../models/SiteUtilisateur";
import jwt from "jsonwebtoken";
import { JWT_SECRET } from "../../../core/config/jwt";

export default class UtilisateurController {

    constructor() { }

    private static readonly rolesCreablesParSurveillant: RolesUtilisateur[] = [
        RolesUtilisateur.APPRENANT,
        RolesUtilisateur.ENSEIGNANT,
        RolesUtilisateur.PERSONNEL_ADMINISTRATIF,
        RolesUtilisateur.CAISSIER_BANQUE,
        RolesUtilisateur.COMITE_ORIENTATION,
        RolesUtilisateur.CABINET_COMPTABLE,
        RolesUtilisateur.RESSOURCES_HUMAINES,
        RolesUtilisateur.ESA_COMPTA,
        RolesUtilisateur.SECRETAIRE,
        RolesUtilisateur.SURVEILLANT,
        RolesUtilisateur.SUPERVISEUR_GENERAL,
    ];

    private static roleToFonction(role: string): string {
        const map: { [key: string]: string } = {
            [RolesUtilisateur.PERSONNEL_ADMINISTRATIF]: 'Personnel Administratif',
            [RolesUtilisateur.CAISSIER_BANQUE]: 'Caissier Banque',
            [RolesUtilisateur.COMITE_ORIENTATION]: "Comité d'Orientation",
            [RolesUtilisateur.CABINET_COMPTABLE]: 'Audit',
            [RolesUtilisateur.RESSOURCES_HUMAINES]: 'Ressources Humaines',
            [RolesUtilisateur.ESA_COMPTA]: 'Service Recouvrement',
            [RolesUtilisateur.SECRETAIRE]: 'Secrétaire',
            [RolesUtilisateur.SURVEILLANT]: 'Surveillant',
            [RolesUtilisateur.SUPERVISEUR_GENERAL]: 'Superviseur général',
        };
        return map[role] || role;
    }

    private static isUniqueViolation(error: any): boolean {
        return error?.name === 'SequelizeUniqueConstraintError'
            || error?.parent?.code === 'ER_DUP_ENTRY'
            || error?.original?.code === 'ER_DUP_ENTRY';
    }

    private static isMatriculeConflict(error: any): boolean {
        const champs = (error?.errors || [])
            .map((item: any) => String(item?.path || ''))
            .filter(Boolean);
        if (champs.length) {
            return champs.some((champ: string) => champ.toLowerCase().includes('matricule'));
        }
        const message = String(
            error?.parent?.sqlMessage
            || error?.original?.sqlMessage
            || error?.parent?.message
            || ''
        );
        return /matricule/i.test(message);
    }

    static async getSitesMoi(req: Request, res: Response): Promise<Response> {
        try {
            const role = req.utilisateurRole;
            if (role === RolesUtilisateur.ADMIN) {
                const sites = await Etablissement.findAll({ where: { actif: true }, order: [['nom', 'ASC']] });
                return res.status(200).json(sites);
            }
            if (
                role === RolesUtilisateur.SURVEILLANT
                && req.query.role === RolesUtilisateur.ENSEIGNANT
            ) {
                const sites = await Etablissement.findAll({ where: { actif: true }, order: [['nom', 'ASC']] });
                return res.status(200).json(sites);
            }
            const affectations = await SiteUtilisateur.findAll({
                where: { utilisateurId: req.utilisateurId! },
                attributes: ['etablissementId']
            });
            if (role === RolesUtilisateur.APPRENANT) {
                const utilisateur = await Utilisateur.findByPk(req.utilisateurId!, {
                    attributes: ['etablissementId']
                });
                const siteChoisi = Number(utilisateur?.etablissementId || req.etablissementId);
                if (Number.isSafeInteger(siteChoisi) && siteChoisi > 0) {
                    const sites = await Etablissement.findAll({
                        where: { id: siteChoisi, actif: true },
                        order: [['nom', 'ASC']]
                    });
                    return res.status(200).json(sites);
                }
                if (affectations.length === 0) {
                    const sites = await Etablissement.findAll({ where: { actif: true }, order: [['nom', 'ASC']] });
                    return res.status(200).json(sites);
                }
            }
            const siteIds = [...new Set([
                ...affectations.map(item => Number(item.etablissementId)),
                ...(role !== RolesUtilisateur.APPRENANT && req.etablissementId ? [Number(req.etablissementId)] : [])
            ])];
            const sites = siteIds.length
                ? await Etablissement.findAll({ where: { id: { [Op.in]: siteIds }, actif: true }, order: [['nom', 'ASC']] })
                : [];
            return res.status(200).json(sites);
        } catch (error) {
            console.error("Erreur récupération des sites affectés:", error);
            return res.status(500).json({ success: false, message: "Les sites affectés n’ont pas pu être chargés" });
        }
    }

    static async definirSiteActif(req: Request, res: Response): Promise<Response> {
        const etablissementId = Number(req.body?.etablissementId);
        if (!Number.isSafeInteger(etablissementId) || etablissementId <= 0) {
            return res.status(400).json({ success: false, message: "Identifiant de site invalide" });
        }
        try {
            const site = await Etablissement.findOne({ where: { id: etablissementId, actif: true } });
            if (!site) return res.status(404).json({ success: false, message: "Site inexistant ou inactif" });
            const utilisateur = await Utilisateur.findByPk(req.utilisateurId!);
            if (!utilisateur) return res.status(401).json({ success: false, message: "Utilisateur non trouvé" });
            const siteDejaChoisi = Number(utilisateur.etablissementId);
            if (req.utilisateurRole !== RolesUtilisateur.ADMIN) {
                const affectation = await SiteUtilisateur.findOne({
                    where: { utilisateurId: req.utilisateurId!, etablissementId }
                });
                if (!affectation) {
                    if (req.utilisateurRole !== RolesUtilisateur.APPRENANT) {
                        return res.status(403).json({ success: false, message: "Vous n’êtes pas affecté à ce site" });
                    }
                    // Un apprenant peut changer de site : on garantit une seule affectation
                    // en supprimant les anciennes lignes pointant vers un autre établissement.
                    await SiteUtilisateur.destroy({
                        where: {
                            utilisateurId: req.utilisateurId!,
                            etablissementId: { [Op.ne]: etablissementId }
                        }
                    });
                    await SiteUtilisateur.findOrCreate({
                        where: { utilisateurId: req.utilisateurId!, etablissementId },
                        defaults: { utilisateurId: req.utilisateurId!, etablissementId }
                    });
                }
            }
            if (
                req.utilisateurRole === RolesUtilisateur.APPRENANT
                && siteDejaChoisi !== etablissementId
            ) {
                await utilisateur.update({ etablissementId });
            }

            const accessToken = jwt.sign({
                exp: Math.floor(Date.now() / 1000) + 10 * 60 * 60,
                id: utilisateur.id,
                email: utilisateur.email,
                identifiant: utilisateur.identifiant,
                role: utilisateur.role,
                tokenVersion: utilisateur.tokenVersion,
                etablissementId
            }, JWT_SECRET);
            return res.status(200).json({ success: true, etablissementId, accessToken });
        } catch (error) {
            console.error("Erreur changement de site actif:", error);
            return res.status(500).json({ success: false, message: "Le site actif n’a pas pu être modifié" });
        }
    }

    private static async validerSites(ids: unknown): Promise<number[] | null> {
        if (!Array.isArray(ids) || ids.some(id => !Number.isSafeInteger(Number(id)) || Number(id) <= 0)) return null;
        const siteIds = [...new Set(ids.map(Number))];
        if (!siteIds.length) return [];
        const sites = await Etablissement.findAll({
            where: { id: { [Op.in]: siteIds }, actif: true },
            attributes: ['id']
        });
        return sites.length === siteIds.length ? siteIds : null;
    }

    private static async sitesAccessibles(req: Request): Promise<number[]> {
        const affectations = await SiteUtilisateur.findAll({
            where: { utilisateurId: req.utilisateurId! },
            attributes: ['etablissementId']
        });
        const siteIds = [...new Set([
            ...affectations.map(item => Number(item.etablissementId)),
            ...(req.etablissementId ? [Number(req.etablissementId)] : [])
        ])];
        if (!siteIds.length) return [];
        const sites = await Etablissement.findAll({
            where: { id: { [Op.in]: siteIds }, actif: true },
            attributes: ['id']
        });
        return sites.map(site => Number(site.id));
    }

    private static async utilisateurIdsPourSite(etablissementId: number): Promise<number[]> {
        const [affectations, utilisateursDirects] = await Promise.all([
            SiteUtilisateur.findAll({
                where: { etablissementId },
                attributes: ['utilisateurId']
            }),
            Utilisateur.findAll({
                where: { etablissementId },
                attributes: ['id']
            })
        ]);
        return [...new Set([
            ...affectations.map(item => Number(item.utilisateurId)),
            ...utilisateursDirects.map(item => Number(item.id))
        ])];
    }

    private static sitesDemandes(req: Request): unknown {
        if (req.body?.siteIds !== undefined) return req.body.siteIds;
        if (req.body?.etablissementIds !== undefined) return req.body.etablissementIds;
        const siteId = req.body?.etablissementId ?? req.etablissementId;
        return siteId ? [siteId] : [];
    }

    private static nombreSitesAutorise(role: RolesUtilisateur, siteIds: number[]): boolean {
        if (role === RolesUtilisateur.APPRENANT) return siteIds.length === 1;
        const rolesCentraux = [
            RolesUtilisateur.ADMIN,
            RolesUtilisateur.INSTITUTION,
            RolesUtilisateur.COMITE_ORIENTATION,
            RolesUtilisateur.SUPERVISEUR_GENERAL,
            RolesUtilisateur.CABINET_COMPTABLE,
        ];
        return rolesCentraux.includes(role) || siteIds.length > 0;
    }

    static async getAllUtilisateurs(req: Request, res: Response): Promise<Response> {
        const role = req.utilisateurRole;
        const rolesAutorises: RolesUtilisateur[] = [
            RolesUtilisateur.ADMIN,
            RolesUtilisateur.INSTITUTION,
            RolesUtilisateur.SECRETAIRE,
            RolesUtilisateur.SURVEILLANT,
        ];
        if (!rolesAutorises.includes(role as RolesUtilisateur)) {
            return res.status(403).json({ success: false })
        }
        const rawSiteId = req.query.etablissementId;
        const requestedSiteId = rawSiteId === undefined || rawSiteId === ''
            ? undefined
            : Number(rawSiteId);
        if (requestedSiteId !== undefined && (!Number.isSafeInteger(requestedSiteId) || requestedSiteId <= 0)) {
            return res.status(400).json({ success: false, message: "Identifiant de site invalide." });
        }

        let options: FindOptions<InferAttributes<Utilisateur>> = {
            attributes: ['id', 'nom', 'prenoms', 'identifiant', 'email', 'role', 'contact', 'photoDeProfil', 'dateVerificationEmail', 'compteActif', 'etablissementId', 'createdAt'],
            include: [
                Utilisateur.associations.apprenant,
                Utilisateur.associations.enseignant,
                Utilisateur.associations.personnelAdministratif,
                Utilisateur.associations.comiteOrientation,
                Utilisateur.associations.institution,
                Utilisateur.associations.caissierBanque,
                Utilisateur.associations.affectationsSites,
            ],
        }

        try {
            if (role === RolesUtilisateur.SURVEILLANT) {
                if (!req.utilisateurId) return res.status(403).json({ success: false });
                const comptesCrees = await SiteUtilisateur.findAll({
                    where: { affectePar: req.utilisateurId },
                    attributes: ['utilisateurId'],
                });
                const utilisateurIds = [...new Set(comptesCrees.map(item => item.utilisateurId))];
                if (utilisateurIds.length === 0) return res.status(200).send([]);
                if (requestedSiteId !== undefined) {
                    const site = await Etablissement.findOne({ where: { id: requestedSiteId, actif: true } });
                    if (!site) return res.status(400).json({ success: false, message: "Le site n’existe pas ou est inactif." });
                    const idsDuSite = await UtilisateurController.utilisateurIdsPourSite(requestedSiteId);
                    const idsAutorises = utilisateurIds.filter(id => idsDuSite.includes(Number(id)));
                    options.where = { id: { [Op.in]: idsAutorises } };
                } else {
                    options.where = { id: { [Op.in]: utilisateurIds } };
                }
            } else if (role === RolesUtilisateur.ADMIN) {
                if (requestedSiteId !== undefined) {
                    const site = await Etablissement.findOne({ where: { id: requestedSiteId, actif: true } });
                    if (!site) return res.status(400).json({ success: false, message: "Le site n’existe pas ou est inactif." });
                    const utilisateurIds = await UtilisateurController.utilisateurIdsPourSite(requestedSiteId);
                    options.where = { id: { [Op.in]: utilisateurIds } };
                }
            } else {
                const etablissementId = requestedSiteId ?? Number(req.etablissementId);
                if (!etablissementId) return res.status(200).send([]);
                const sitesAccessibles = await UtilisateurController.sitesAccessibles(req);
                if (!sitesAccessibles.includes(etablissementId)) {
                    return res.status(403).json({ success: false, message: "Vous n’êtes pas affecté à ce site." });
                }
                const affectations = await SiteUtilisateur.findAll({
                    where: { etablissementId },
                    attributes: ['utilisateurId'],
                    include: [{
                        association: SiteUtilisateur.associations.etablissement,
                        where: { actif: true },
                        required: true,
                        attributes: []
                    }]
                });
                const utilisateursDirects = await Utilisateur.findAll({
                    where: { etablissementId },
                    attributes: ['id']
                });
                options.where = {
                    id: {
                        [Op.in]: [...new Set([
                            ...affectations.map(item => Number(item.utilisateurId)),
                            ...utilisateursDirects.map(item => Number(item.id))
                        ])]
                    }
                };
            }
            const utilisateurs = await Utilisateur.findAll(options);
            return res.status(200).send(utilisateurs);
        } catch (error) {
            return res.status(500).json({ success: false, message: "Erreur interne du serveur" });
        }
    }

    static async modifierActivationCompte(req: Request, res: Response): Promise<Response> {
        const role = req.utilisateurRole;
        if (role !== RolesUtilisateur.ADMIN && role !== RolesUtilisateur.INSTITUTION) {
            return res.status(403).json({ success: false, message: "Réservé à l'administration" });
        }

        const utilisateurId = Number(req.params.id);
        const compteActif = req.body?.compteActif;
        if (!Number.isSafeInteger(utilisateurId) || utilisateurId <= 0 || typeof compteActif !== 'boolean') {
            return res.status(400).json({ success: false, message: "Identifiant ou état du compte invalide." });
        }
        if (!compteActif && utilisateurId === Number(req.utilisateurId)) {
            return res.status(400).json({ success: false, message: "Vous ne pouvez pas désactiver votre propre compte." });
        }

        try {
            const utilisateur = await Utilisateur.findByPk(utilisateurId);
            if (!utilisateur) {
                return res.status(404).json({ success: false, message: "Utilisateur non trouvé" });
            }

            if (role === RolesUtilisateur.INSTITUTION) {
                if ([RolesUtilisateur.ADMIN, RolesUtilisateur.INSTITUTION].includes(utilisateur.role)) {
                    return res.status(403).json({ success: false, message: "Une institution ne peut pas modifier l’activation d’un compte administrateur ou institution." });
                }
                const affectations = await SiteUtilisateur.findAll({
                    where: { utilisateurId },
                    attributes: ['etablissementId'],
                });
                const sitesUtilisateur = new Set([
                    ...affectations.map(affectation => Number(affectation.etablissementId)),
                    ...(utilisateur.etablissementId ? [Number(utilisateur.etablissementId)] : []),
                ]);
                const sitesAccessibles = new Set(await UtilisateurController.sitesAccessibles(req));
                if (
                    sitesUtilisateur.size === 0
                    || [...sitesUtilisateur].some(etablissementId => !sitesAccessibles.has(etablissementId))
                ) {
                    return res.status(403).json({ success: false, message: "Vous ne pouvez modifier que les comptes rattachés à vos sites." });
                }
            }

            if ((utilisateur.compteActif !== false) === compteActif) {
                return res.status(200).json({ success: true, data: { compteActif: utilisateur.compteActif !== false } });
            }

            await utilisateur.update({
                compteActif,
                tokenVersion: (Number(utilisateur.tokenVersion) || 0) + 1,
            });
            return res.status(200).json({ success: true, data: { compteActif } });
        } catch (error) {
            console.error("[Utilisateur] Impossible de modifier l’activation du compte", error);
            return res.status(500).json({ success: false, message: "L’état du compte n’a pas pu être modifié." });
        }
    }

    /**
     * GET /auth/utilisateurs/moi — Retourne l'utilisateur courant (celui dont le token est porteur).
     * Route explicite pour éviter la collision avec GET /:id qui interprèterait "moi" comme un identifiant.
     */
    static async getMoi(req: Request, res: Response): Promise<Response> {
        const utilisateurId = (req as any).utilisateurId;

        try {
            const utilisateur: Utilisateur | null = await Utilisateur.findByPk(utilisateurId, {
                attributes: ['id', 'nom', 'prenoms', 'identifiant', 'email', 'role', 'contact', 'photoDeProfil'],
                include: [Utilisateur.associations.apprenant, Utilisateur.associations.institution, Utilisateur.associations.caissierBanque]
            });

            if (!utilisateur) {
                return res.status(404).json({ success: false, message: "Utilisateur non trouvé" });
            }

            return res.status(200).json(utilisateur);
        } catch (error) {
            return res.status(500).json({ success: false, message: "Erreur interne du serveur" });
        }
    }

    static async getUtilisateur(req: Request, res: Response): Promise<Response> {
        let options: FindOptions<InferAttributes<Utilisateur>> = {}
        options = { 
            where: { id: (req as any).utilisateurId },
            attributes: ['nom', 'prenoms', 'identifiant', 'email', 'contact', 'photoDeProfil'],
            include: [Utilisateur.associations.apprenant, Utilisateur.associations.institution, Utilisateur.associations.caissierBanque]
        }

        try {
            const utilisateur: Utilisateur | null = await Utilisateur.findOne(options);

            if (utilisateur == null)
                return res.status(404).json({ success: false, message: "Utilisateur non trouve" });

            return res.status(200).send(utilisateur);
        } catch (error) {
            return res.status(500).json({ success: false, message: "Erreur interne du serveur" });
        }
    }

    static async updateUtilisateur(req: Request, res: Response): Promise<Response | null> {
        let options: FindOptions<InferAttributes<Utilisateur>> = { where: { id: (req as any).utilisateurId } }

        let utilisateur: Utilisateur | null = await Utilisateur.findOne(options);
        if (utilisateur != null) {
            let nomPrenomsAlreadyUsed: boolean = false
            if (utilisateur.nom != req.body.nom || utilisateur.prenoms != req.body.prenoms) {
                nomPrenomsAlreadyUsed = await Utilisateur.findOne({ where: { [Op.and]: [{ nom: req.body.nom }, { prenoms: req.body.prenoms }] } }) != null
            }

            if (nomPrenomsAlreadyUsed) {
                return res.status(400).json({ nomPrenomsAlreadyUsed: nomPrenomsAlreadyUsed });
            }

            await utilisateur.update({
                nom: req.body.nom,
                prenoms: req.body.prenoms,
                contact: req.body.contact,
            })
                .then(async (utilisateur) => {
                    return res.status(200).json({ success: true });
                })
                .catch((error) => {
                    return res.status(400).json({ success: false, message: "Erreur lors de la mise à jour" });
                });

            return null
        }
        else {
            return res.status(404).json({ success: false, message: "Utilisateur non trouvé" });
        }
    }

    static async adminUpdateUtilisateur(req: Request, res: Response): Promise<Response> {
        let transaction: Transaction | null = null;
        let transactionCommitted = false;
        let renamedStudentPhoto: { filename: string; previousFilename: string; previousPath: string } | null = null;
        try {
            const role = (req as any).utilisateurRole;
            if (role !== RolesUtilisateur.ADMIN && role !== RolesUtilisateur.INSTITUTION) {
                return res.status(403).json({ success: false, message: "Réservé à l'administration" });
            }

            const utilisateur = await Utilisateur.findByPk(req.params.id);
            if (!utilisateur) {
                return res.status(404).json({ success: false, message: "Utilisateur non trouvé" });
            }

            const userRole = req.body.role === undefined ? utilisateur.role : req.body.role as RolesUtilisateur;
            if (!Object.values(RolesUtilisateur).includes(userRole)) {
                return res.status(400).json({ success: false, message: "Rôle utilisateur invalide" });
            }
            if (
                role === RolesUtilisateur.INSTITUTION
                && (utilisateur.role === RolesUtilisateur.ADMIN
                    || utilisateur.role === RolesUtilisateur.INSTITUTION
                    || userRole === RolesUtilisateur.ADMIN
                    || userRole === RolesUtilisateur.INSTITUTION)
            ) {
                return res.status(403).json({ success: false, message: "Une institution ne peut pas modifier le rôle d’un compte administrateur ou institution." });
            }
            if (req.body.motDePasse && String(req.body.motDePasse).length < 6) {
                return res.status(400).json({ success: false, message: "Le nouveau mot de passe doit contenir au moins 6 caractères." });
            }

            const nom = req.body.nom === undefined ? utilisateur.nom : String(req.body.nom).trim();
            const prenoms = req.body.prenoms === undefined ? utilisateur.prenoms : String(req.body.prenoms).trim();
            const email = req.body.email === undefined ? utilisateur.email : String(req.body.email).trim();
            const identifiant = req.body.identifiant === undefined ? utilisateur.identifiant : String(req.body.identifiant).trim();
            if (!nom || !prenoms || !email || !identifiant) {
                return res.status(400).json({ success: false, message: "Nom, prénoms, email et identifiant sont obligatoires." });
            }

            const duplicate = await Utilisateur.findOne({
                where: {
                    id: { [Op.ne]: utilisateur.id },
                    [Op.or]: [
                        { email },
                        { identifiant },
                        { nom, prenoms },
                    ],
                },
            });
            if (duplicate) {
                const message = duplicate.email === email
                    ? "Cet email est déjà utilisé par un autre compte."
                    : duplicate.identifiant === identifiant
                        ? "Cet identifiant est déjà utilisé par un autre compte."
                        : "Ce nom et ces prénoms sont déjà utilisés par un autre compte.";
                return res.status(409).json({ success: false, message });
            }

            const affectationsActuelles = await SiteUtilisateur.findAll({
                where: { utilisateurId: utilisateur.id },
                attributes: ['etablissementId'],
            });
            const sitesActuels = [...new Set([
                ...affectationsActuelles.map(item => Number(item.etablissementId)),
                ...(utilisateur.etablissementId ? [Number(utilisateur.etablissementId)] : []),
            ])];
            const siteIdsDemandes = req.body.siteIds === undefined ? sitesActuels : req.body.siteIds;
            const siteIds = await UtilisateurController.validerSites(siteIdsDemandes);
            if (siteIds === null) {
                return res.status(400).json({ success: false, message: "Un site demandé n’existe pas ou est inactif." });
            }
            if (!UtilisateurController.nombreSitesAutorise(userRole, siteIds)) {
                return res.status(400).json({
                    success: false,
                    message: userRole === RolesUtilisateur.APPRENANT
                        ? "Un apprenant doit être rattaché à un seul site."
                        : "Ce profil doit être affecté à au moins un site.",
                });
            }
            if (role === RolesUtilisateur.INSTITUTION) {
                const sitesAccessibles = await UtilisateurController.sitesAccessibles(req);
                if (siteIds.some(etablissementId =>
                    !sitesAccessibles.includes(etablissementId) && !sitesActuels.includes(etablissementId)
                )) {
                    return res.status(403).json({ success: false, message: "Vous ne pouvez affecter ce compte qu’aux sites auxquels vous êtes affecté." });
                }
            }

            const rolesPersonnel = [
                RolesUtilisateur.PERSONNEL_ADMINISTRATIF,
                RolesUtilisateur.CABINET_COMPTABLE,
                RolesUtilisateur.RESSOURCES_HUMAINES,
                RolesUtilisateur.ESA_COMPTA,
                RolesUtilisateur.SECRETAIRE,
                RolesUtilisateur.SURVEILLANT,
                RolesUtilisateur.SUPERVISEUR_GENERAL,
            ];
            if (rolesPersonnel.includes(userRole) && !String(req.body.fonction || '').trim()) {
                return res.status(400).json({ success: false, message: "La fonction est obligatoire pour ce profil." });
            }
            if (userRole === RolesUtilisateur.APPRENANT && (!req.body.dateNaissance || !req.body.lieuNaissance)) {
                return res.status(400).json({ success: false, message: "La date et le lieu de naissance sont obligatoires pour un apprenant." });
            }

            if (req.file && userRole === RolesUtilisateur.APPRENANT) {
                const { EtudiantUploadStorageService } = await import(
                    "../../inscription/services/EtudiantUploadStorageService"
                );
                const apprenant = await Apprenant.findOne({
                    where: { utilisateurId: utilisateur.id },
                });
                renamedStudentPhoto = EtudiantUploadStorageService.renameUploadedStudentPhoto(req.file, {
                    id: Number(utilisateur.id),
                    nom,
                    prenoms,
                    matricule: apprenant?.matriculeEtudiant
                        || req.body.matriculeEtudiant
                        || req.body.matricule
                        || identifiant,
                });
            }

            transaction = await DatabaseConnection.getInstance().sequelize.transaction();
            const updateData: Record<string, unknown> = {
                nom,
                prenoms,
                email,
                identifiant,
                contact: req.body.contact === undefined ? utilisateur.contact : (req.body.contact || null),
                role: userRole,
                etablissementId: siteIds[0] || null,
            };
            if (req.body.motDePasse) updateData.motDePasse = bcrypt.hashSync(String(req.body.motDePasse), 12);
            if (req.file) updateData.photoDeProfil = req.file.filename;
            await utilisateur.update(updateData, { transaction });

            const updateProfile = async (
                model: any,
                fields: string[],
                defaults: Record<string, unknown> = {},
            ): Promise<any> => {
                const profileData: Record<string, unknown> = {};
                for (const field of fields) {
                    if (req.body[field] !== undefined) profileData[field] = req.body[field] === '' ? null : req.body[field];
                }
                if (req.file && model.rawAttributes.photo) profileData.photo = req.file.filename;
                let profile = await model.findOne({ where: { utilisateurId: utilisateur.id }, transaction });
                if (profile) {
                    if (Object.keys(profileData).length) await profile.update(profileData, { transaction });
                } else {
                    profile = await model.create({
                        ...defaults,
                        ...profileData,
                        utilisateurId: utilisateur.id,
                    }, { transaction });
                }
                return profile;
            };

            if (userRole === RolesUtilisateur.ENSEIGNANT) {
                const profile = await Enseignant.findOne({ where: { utilisateurId: utilisateur.id }, transaction });
                const teacherFields = [
                    'specialite', 'gradeAcademique', 'statut', 'fonctionAdministrative',
                    'anneeExperience', 'heureTheoriqueAnnuelle', 'heureReelleAnnuelle',
                    'cni', 'nifOtr', 'dateNaissance', 'lieuNaissance', 'sexe',
                    'nationalite', 'contact', 'plusHautDiplome', 'statutHandicap', 'natureHandicap',
                ] as const;
                type TeacherProfileField = typeof teacherFields[number] | 'photo';
                const teacherData: Partial<Record<TeacherProfileField, unknown>> = {};
                for (const field of teacherFields) {
                    if (req.body[field] !== undefined) teacherData[field] = req.body[field] === '' ? null : req.body[field];
                }
                if (req.file) teacherData.photo = req.file.filename;
                if (profile) {
                    for (const field of Object.keys(teacherData) as TeacherProfileField[]) {
                        profile.setDataValue(field, teacherData[field] as Enseignant[typeof field]);
                    }
                    await profile.save({ transaction });
                } else {
                    const etablissement = siteIds[0] ? await Etablissement.findByPk(siteIds[0], { transaction }) : null;
                    const etabCode = IDGenerator.deriveEtablissementCode(etablissement);
                    const siteCode = IDGenerator.deriveSiteCode(etablissement);
                    const matiereCode = IDGenerator.deriveMatiereCode(String(req.body.specialite || ''));
                    const matricule = await PersonnelMatriculeService.generer(
                        etabCode,
                        matiereCode,
                        siteCode,
                        Number(utilisateur.id),
                        'enseignant',
                        transaction,
                    );
                    await Enseignant.create({
                        utilisateurId: utilisateur.id,
                        ...((req.file?.filename || utilisateur.photoDeProfil)
                            ? { photo: req.file?.filename || utilisateur.photoDeProfil }
                            : {}),
                        matricule,
                        specialite: req.body.specialite || null,
                        gradeAcademique: req.body.gradeAcademique || null,
                        statut: req.body.statut || 'Permanent',
                        fonctionAdministrative: req.body.fonctionAdministrative || null,
                        anneeExperience: Number(req.body.anneeExperience) || 0,
                        heureTheoriqueAnnuelle: Number(req.body.heureTheoriqueAnnuelle) || 0,
                        heureReelleAnnuelle: Number(req.body.heureReelleAnnuelle) || 0,
                        cni: req.body.cni || null,
                        nifOtr: req.body.nifOtr || null,
                        dateNaissance: req.body.dateNaissance || null,
                        lieuNaissance: req.body.lieuNaissance || null,
                        sexe: req.body.sexe || 'M',
                        nationalite: req.body.nationalite || null,
                        contact: req.body.contact || null,
                        plusHautDiplome: req.body.plusHautDiplome || null,
                    }, { transaction });
                }
            } else if (userRole === RolesUtilisateur.APPRENANT) {
                await updateProfile(Apprenant, [
                    'dateNaissance', 'lieuNaissance', 'sexe', 'nationalite', 'cni',
                    'typePieceIdentite', 'numeroPiece', 'statutHandicap', 'natureHandicap',
                    'anneeObtentionBac', 'serieBac', 'anneePremiereInscription',
                    'nombreInscriptions', 'diplomePrepare',
                    'statutEtudiant', 'periode',
                ], {
                    dateNaissance: req.body.dateNaissance,
                    lieuNaissance: req.body.lieuNaissance,
                    sexe: req.body.sexe || 'M',
                    statutEtudiant: req.body.statutEtudiant || 'nouveau',
                    periode: req.body.periode || 'matin',
                    photo: utilisateur.photoDeProfil || null,
                });
            } else if (userRole === RolesUtilisateur.COMITE_ORIENTATION) {
                await updateProfile(ComiteOrientation, ['fonction', 'estPrescripteur'], {
                    fonction: req.body.fonction || UtilisateurController.roleToFonction(userRole),
                    estPrescripteur: Boolean(req.body.estPrescripteur),
                });
            } else if (userRole === RolesUtilisateur.CAISSIER_BANQUE) {
                await updateProfile(CaissierBanque, ['dateNaissance', 'lieuNaissance', 'fonction']);
            } else if (rolesPersonnel.includes(userRole)) {
                await updateProfile(PersonnelAdministratif, [
                    'fonction', 'statut', 'directionService', 'cni', 'nifOtr',
                    'dateNaissance', 'lieuNaissance', 'sexe', 'nationalite',
                    'contact', 'plusHautDiplome', 'statutHandicap', 'natureHandicap',
                ], {
                    fonction: req.body.fonction || UtilisateurController.roleToFonction(userRole),
                    statut: req.body.statut || 'Permanent',
                    etablissementId: siteIds[0] || null,
                });
            } else if (userRole === RolesUtilisateur.INSTITUTION) {
                await updateProfile(Institution, ['dateNaissance', 'lieuNaissance', 'fonction']);
            }

            if (req.body.siteIds !== undefined) {
                await SiteUtilisateur.destroy({ where: { utilisateurId: utilisateur.id }, transaction });
                if (siteIds.length) {
                    await SiteUtilisateur.bulkCreate(siteIds.map(etablissementId => ({
                        utilisateurId: utilisateur.id,
                        etablissementId,
                        affectePar: (req as any).utilisateurId || null,
                    })), { transaction });
                }
                if (rolesPersonnel.includes(userRole)) {
                    await PersonnelAdministratif.update(
                        { etablissementId: siteIds[0] || null },
                        { where: { utilisateurId: utilisateur.id }, transaction },
                    );
                }
            }

            await transaction.commit();
            transactionCommitted = true;

            let studentPhotoCopyWarning: string | undefined;
            if (req.file && userRole === RolesUtilisateur.APPRENANT) {
                try {
                    const { EtudiantUploadStorageService } = await import(
                        "../../inscription/services/EtudiantUploadStorageService"
                    );
                    const apprenant = await Apprenant.findOne({
                        where: { utilisateurId: utilisateur.id },
                    });
                    const treeFolders = await EtudiantUploadStorageService.resolveTreeFolders({
                        utilisateurId: utilisateur.id,
                        etablissementId: siteIds[0],
                    });
                    const storedPath = EtudiantUploadStorageService.copyLegacyStudentPhoto(
                        req.file.path,
                        {
                            id: Number(utilisateur.id),
                            nom,
                            prenoms,
                            matricule: apprenant?.matriculeEtudiant
                                || req.body.matriculeEtudiant
                                || req.body.matricule
                                || identifiant,
                        },
                        treeFolders,
                    );
                    console.info(`[APPRENANT_PHOTO][COPIE][OK] utilisateur=${utilisateur.id} fichier=${storedPath}`);
                } catch (copyError) {
                    studentPhotoCopyWarning = "Le compte est mis à jour, mais la copie de la photo dans le dossier étudiant a échoué.";
                    console.error(
                        `[APPRENANT_PHOTO][COPIE][ÉCHEC] utilisateur=${utilisateur.id}:`,
                        copyError,
                    );
                }
            }
            return res.status(200).json({
                success: true,
                message: "Compte et profil mis à jour.",
                ...(studentPhotoCopyWarning ? { studentPhotoCopyWarning } : {}),
            });
        } catch (error) {
            if (transaction && !transactionCommitted) {
                try {
                    await transaction.rollback();
                } catch (rollbackError) {
                    console.error("Erreur rollback mise à jour utilisateur:", rollbackError);
                }
            }
            if (renamedStudentPhoto && req.file) {
                try {
                    const { EtudiantUploadStorageService } = await import(
                        "../../inscription/services/EtudiantUploadStorageService"
                    );
                    EtudiantUploadStorageService.restoreUploadedStudentPhoto(req.file, renamedStudentPhoto);
                } catch (restoreError) {
                    console.error("[APPRENANT_PHOTO] Impossible de restaurer le fichier après échec:", restoreError);
                }
            }
            if (UtilisateurController.isUniqueViolation(error)) {
                return res.status(409).json({ success: false, message: "L’email, l’identifiant ou le matricule est déjà utilisé." });
            }
            console.error("Erreur mise à jour utilisateur:", error);
            return res.status(500).json({ success: false, message: "Erreur lors de la mise à jour du compte." });
        }
    }

    static async adminCreateUtilisateur(req: Request, res: Response): Promise<Response> {
        try {
            const role = (req as any).utilisateurRole;
            if (
                role !== RolesUtilisateur.ADMIN
                && role !== RolesUtilisateur.INSTITUTION
                && role !== RolesUtilisateur.SURVEILLANT
            ) {
                return res.status(403).json({ success: false, message: "Réservé à l'administration" });
            }

            const existe = await Utilisateur.findOne({
                where: {
                    [Op.or]: [
                        { email: req.body.email },
                        { identifiant: req.body.identifiant },
                        { nom: req.body.nom, prenoms: req.body.prenoms },
                    ]
                }
            });
            if (existe) {
                const champConflit = existe.email === req.body.email ? "Cet email" :
                    existe.identifiant === req.body.identifiant ? "Cet identifiant" :
                        "Ce nom et prénoms";
                return res.status(409).json({ success: false, message: `${champConflit} est déjà utilisé par un autre compte.` });
            }

            if (!req.body.motDePasse || req.body.motDePasse.length < 6) {
                return res.status(400).json({ success: false, message: "Mot de passe requis (min 6 caractères)" });
            }

            const userRole: RolesUtilisateur = req.body.role || RolesUtilisateur.APPRENANT;
            if (
                role === RolesUtilisateur.SURVEILLANT
                && !UtilisateurController.rolesCreablesParSurveillant.includes(userRole)
            ) {
                return res.status(403).json({
                    success: false,
                    message: "Un surveillant ne peut créer que des comptes apprenants, enseignants ou personnels non-administrateurs."
                });
            }
            if (
                role === RolesUtilisateur.INSTITUTION
                && [RolesUtilisateur.ADMIN, RolesUtilisateur.INSTITUTION].includes(userRole)
            ) {
                return res.status(403).json({
                    success: false,
                    message: "Une institution ne peut pas créer un compte administrateur ou institution."
                });
            }
            const siteIds = await UtilisateurController.validerSites(UtilisateurController.sitesDemandes(req));
            if (siteIds === null && (req.body.siteIds !== undefined || req.body.etablissementIds !== undefined || req.body.etablissementId || req.etablissementId)) {
                return res.status(400).json({ success: false, message: "Un site demandé n’existe pas ou est inactif" });
            }
            const affectations = siteIds || [];
            if ([RolesUtilisateur.INSTITUTION, RolesUtilisateur.SURVEILLANT].includes(role)) {
                if (!affectations.length) {
                    return res.status(400).json({
                        success: false,
                        message: "Sélectionnez au moins un site auquel vous êtes affecté."
                    });
                }
                const sitesAccessibles = role === RolesUtilisateur.SURVEILLANT && userRole === RolesUtilisateur.ENSEIGNANT
                    ? (await Etablissement.findAll({ where: { actif: true }, attributes: ['id'] }))
                        .map(site => Number(site.id))
                    : await UtilisateurController.sitesAccessibles(req);
                if (affectations.some(etablissementId => !sitesAccessibles.includes(etablissementId))) {
                    return res.status(403).json({
                        success: false,
                        message: "Vous ne pouvez créer un utilisateur que sur les sites qui vous sont affectés."
                    });
                }
            }
            if (!UtilisateurController.nombreSitesAutorise(userRole, affectations)) {
                return res.status(400).json({
                    success: false,
                    message: userRole === RolesUtilisateur.APPRENANT
                        ? "Un étudiant doit être rattaché à un site actif"
                        : "Ce profil doit être affecté à au moins un site"
                });
            }
            const photo = req.file;
            if (!photo) {
                return res.status(400).json({
                    success: false,
                    message: "Une photo de profil est obligatoire pour créer un compte utilisateur."
                });
            }

            // Création du profil lié selon le rôle
            // Hors apprenant/enseignant/parent → tous = PersonnelAdministratif (fonction = rôle)
            const isStaff = [
                RolesUtilisateur.PERSONNEL_ADMINISTRATIF,
                RolesUtilisateur.CAISSIER_BANQUE,
                RolesUtilisateur.COMITE_ORIENTATION,
                RolesUtilisateur.CABINET_COMPTABLE,
                RolesUtilisateur.RESSOURCES_HUMAINES,
                RolesUtilisateur.ESA_COMPTA,
                RolesUtilisateur.SECRETAIRE,
                RolesUtilisateur.SURVEILLANT,
                RolesUtilisateur.SUPERVISEUR_GENERAL,
            ].includes(userRole);
            const MAX_RETRIES = 5;
            let utilisateur!: Utilisateur;
            let enseignant: Enseignant | null = null;
            let personnel: PersonnelAdministratif | null = null;
            let enseignantBadge: { matricule: string; qrCode: string } | undefined;
            const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
            let transactionCommitted = false;

            try {
                utilisateur = await Utilisateur.create({
                    nom: req.body.nom,
                    prenoms: req.body.prenoms,
                    email: req.body.email,
                    identifiant: req.body.identifiant,
                    motDePasse: bcrypt.hashSync(req.body.motDePasse, 12),
                    role: userRole,
                    contact: req.body.contact || null,
                    photoDeProfil: photo.filename,
                    etablissementId: affectations[0] || null,
                }, { transaction });
                if (userRole === RolesUtilisateur.APPRENANT) {
                    const { EtudiantUploadStorageService } = await import(
                        "../../inscription/services/EtudiantUploadStorageService"
                    );
                    EtudiantUploadStorageService.renameUploadedStudentPhoto(photo, {
                        id: Number(utilisateur.id),
                        nom: utilisateur.nom,
                        prenoms: utilisateur.prenoms,
                        matricule: req.body.matriculeEtudiant
                            || req.body.matricule
                            || utilisateur.identifiant,
                    });
                    await utilisateur.update({ photoDeProfil: photo.filename }, { transaction });
                }
                if (affectations.length) {
                    await SiteUtilisateur.bulkCreate(affectations.map(etablissementId => ({
                        utilisateurId: utilisateur.id,
                        etablissementId,
                        affectePar: (req as any).utilisateurId || null
                    })), { transaction });
                }

                if (userRole === RolesUtilisateur.APPRENANT) {
                    await Apprenant.create({
                        utilisateurId: utilisateur.id,
                        photo: photo.filename,
                        dateNaissance: req.body.dateNaissance || new Date(),
                        lieuNaissance: req.body.lieuNaissance || '',
                        sexe: req.body.sexe || 'M',
                        nationalite: req.body.nationalite || null,
                        cni: req.body.cni || null,
                        statutEtudiant: req.body.statutEtudiant || 'nouveau',
                        periode: req.body.periode || 'matin',
                    }, { transaction });
                } else if (userRole === RolesUtilisateur.ENSEIGNANT) {
                    const matriculeSaisi = String(req.body.matricule || '').trim()
                    let matricule = matriculeSaisi || null

                    if (!matricule) {
                        const etabId = (req as any).etablissementId || req.body.etablissementId || null
                        let etablissement: Etablissement | null = null
                        if (etabId) {
                            etablissement = await Etablissement.findByPk(etabId)
                        }
                        const etabCode = IDGenerator.deriveEtablissementCode(etablissement)
                        const siteCode = IDGenerator.deriveSiteCode(etablissement)
                        const matiereCode = IDGenerator.deriveMatiereCode(req.body.specialite)
                        matricule = await PersonnelMatriculeService.generer(
                            etabCode,
                            matiereCode,
                            siteCode,
                            Number(utilisateur.id),
                            'enseignant',
                            transaction,
                        )
                    } else {
                        await PersonnelMatriculeService.reserver(
                            matricule,
                            Number(utilisateur.id),
                            'enseignant',
                            transaction,
                        )
                    }

                    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
                        try {
                            enseignant = await Enseignant.create({
                                utilisateurId: utilisateur.id,
                                photo: photo.filename,
                                specialite: req.body.specialite || null,
                                gradeAcademique: req.body.gradeAcademique || null,
                                matricule: matricule,
                                statut: req.body.statut || 'Permanent',
                                fonctionAdministrative: req.body.fonctionAdministrative || null,
                                anneeExperience: req.body.anneeExperience || 0,
                                cni: req.body.cni || null,
                                dateNaissance: req.body.dateNaissance || null,
                                lieuNaissance: req.body.lieuNaissance || null,
                                sexe: req.body.sexe || 'M',
                                nationalite: req.body.nationalite || null,
                                contact: req.body.contact || null,
                                plusHautDiplome: req.body.plusHautDiplome || null,
                            }, { transaction });
                            break
                        } catch (createErr: any) {
                            if (UtilisateurController.isUniqueViolation(createErr)
                                && UtilisateurController.isMatriculeConflict(createErr)
                                && !matriculeSaisi
                                && attempt < MAX_RETRIES - 1) {
                                const etabId = (req as any).etablissementId || req.body.etablissementId || null
                                let etablissement: Etablissement | null = null
                                if (etabId) {
                                    etablissement = await Etablissement.findByPk(etabId)
                                }
                                const etabCode = IDGenerator.deriveEtablissementCode(etablissement)
                                const siteCode = IDGenerator.deriveSiteCode(etablissement)
                                const matiereCode = IDGenerator.deriveMatiereCode(req.body.specialite)
                                matricule = await PersonnelMatriculeService.generer(
                                    etabCode,
                                    matiereCode,
                                    siteCode,
                                    Number(utilisateur.id),
                                    'enseignant',
                                    transaction,
                                )
                                continue
                            }
                            throw createErr
                        }
                    }

                    if (!enseignant) {
                        throw new Error("Le profil enseignant n'a pas été créé.");
                    }

                } else if (isStaff) {
                    const matriculeSaisi = String(req.body.matricule || '').trim()
                    let matricule = matriculeSaisi || null

                    if (!matricule) {
                        const etabId = (req as any).etablissementId || req.body.etablissementId || null
                        let etablissement: Etablissement | null = null
                        if (etabId) {
                            etablissement = await Etablissement.findByPk(etabId)
                        }
                        const etabCode = IDGenerator.deriveEtablissementCode(etablissement)
                        const siteCode = IDGenerator.deriveSiteCode(etablissement)
                        const serviceCode = IDGenerator.deriveServiceCode(req.body.directionService, userRole)
                        matricule = await PersonnelMatriculeService.generer(
                            etabCode,
                            serviceCode,
                            siteCode,
                            Number(utilisateur.id),
                            'personnel_administratif',
                            transaction,
                        )
                    } else {
                        await PersonnelMatriculeService.reserver(
                            matricule,
                            Number(utilisateur.id),
                            'personnel_administratif',
                            transaction,
                        )
                    }

                    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
                        try {
                            personnel = await PersonnelAdministratif.create({
                                utilisateurId: utilisateur.id,
                                fonction: req.body.fonction || UtilisateurController.roleToFonction(userRole),
                                matricule: matricule,
                                statut: req.body.statut || 'Permanent',
                                directionService: req.body.directionService || null,
                                cni: req.body.cni || null,
                                dateNaissance: req.body.dateNaissance || null,
                                lieuNaissance: req.body.lieuNaissance || null,
                                sexe: req.body.sexe || 'M',
                                nationalite: req.body.nationalite || null,
                            }, { transaction });
                            break
                        } catch (createErr: any) {
                            if (UtilisateurController.isUniqueViolation(createErr)
                                && UtilisateurController.isMatriculeConflict(createErr)
                                && !matriculeSaisi
                                && attempt < MAX_RETRIES - 1) {
                                const etabId = (req as any).etablissementId || req.body.etablissementId || null
                                let etablissement: Etablissement | null = null
                                if (etabId) {
                                    etablissement = await Etablissement.findByPk(etabId)
                                }
                                const etabCode = IDGenerator.deriveEtablissementCode(etablissement)
                                const siteCode = IDGenerator.deriveSiteCode(etablissement)
                                const serviceCode = IDGenerator.deriveServiceCode(req.body.directionService, userRole)
                                matricule = await PersonnelMatriculeService.generer(
                                    etabCode,
                                    serviceCode,
                                    siteCode,
                                    Number(utilisateur.id),
                                    'personnel_administratif',
                                    transaction,
                                )
                                continue
                            }
                            throw createErr
                        }
                    }

                    if (!personnel) {
                        throw new Error("Le profil du personnel n'a pas été créé.");
                    }
                }
                await transaction.commit();
                transactionCommitted = true;
            } catch (profileError: any) {
                if (!transactionCommitted) {
                    try {
                        await transaction.rollback();
                    } catch (rollbackError: any) {
                        console.error('[UtilisateurController] Rollback de création utilisateur impossible:', rollbackError?.message);
                    }
                }
                if (photo?.path) {
                    try {
                        fs.unlinkSync(photo.path);
                    } catch (cleanupError: any) {
                        console.warn('[UtilisateurController] Photo non supprimée après échec:', cleanupError?.message);
                    }
                }
                if (UtilisateurController.isUniqueViolation(profileError)) {
                    const champs = (profileError?.errors || []).map((e: any) => e.path).filter(Boolean).join(", ");
                    return res.status(409).json({
                        success: false,
                        message: champs
                            ? `Conflit de valeur unique sur : ${champs}. Cette valeur est déjà utilisée.`
                            : "Cette valeur est déjà utilisée par un autre compte."
                    });
                }
                console.error('Erreur création profil:', profileError?.message);
                return res.status(500).json({
                    success: false,
                    message: "Le compte n’a pas été créé : le profil associé n’a pas pu être enregistré. Vérifiez les informations saisies, puis réessayez.",
                });
            }

            let studentPhotoCopyWarning: string | undefined;
            if (userRole === RolesUtilisateur.APPRENANT) {
                try {
                    const { EtudiantUploadStorageService } = await import(
                        "../../inscription/services/EtudiantUploadStorageService"
                    );
                    const treeFolders = await EtudiantUploadStorageService.resolveTreeFolders({
                        utilisateurId: utilisateur.id,
                        etablissementId: affectations[0],
                    });
                    const storedPath = EtudiantUploadStorageService.copyLegacyStudentPhoto(
                        photo.path,
                        {
                            id: Number(utilisateur.id),
                            nom: utilisateur.nom,
                            prenoms: utilisateur.prenoms,
                            matricule: req.body.matriculeEtudiant
                                || req.body.matricule
                                || utilisateur.identifiant,
                        },
                        treeFolders,
                    );
                    console.info(`[APPRENANT_PHOTO][COPIE][OK] utilisateur=${utilisateur.id} fichier=${storedPath}`);
                } catch (error) {
                    studentPhotoCopyWarning = "Le compte est créé, mais la copie de la photo dans le dossier étudiant a échoué.";
                    console.error(
                        `[APPRENANT_PHOTO][COPIE][ÉCHEC] utilisateur=${utilisateur.id}:`,
                        error,
                    );
                }
            }

            if (userRole === RolesUtilisateur.ENSEIGNANT && enseignant) {
                try {
                    enseignantBadge = await EnseignantBadgeService.ensureIdentity(
                        enseignant,
                        (req as any).etablissementId || req.body.etablissementId || null,
                    );
                } catch (badgeError: any) {
                    console.error('Erreur génération badge enseignant:', badgeError?.message);
                }
            }

            if (isStaff && personnel) {
                try {
                    const dir: string = path.resolve(process.cwd(), 'storage', 'qr-codes', 'personnel')
                    if (!fs.existsSync(dir)) { fs.mkdirSync(dir, { recursive: true }) }
                    const userId = String(utilisateur.id)
                    const qrData = QrTokenService.signer(utilisateur.id)
                    const fileName = `${userId}.png`
                    const filePath = path.join(dir, fileName)
                    await QRCode.toFile(filePath, qrData, {
                        type: 'png', width: 600, margin: 4,
                        errorCorrectionLevel: 'M',
                        color: { dark: '#000000', light: '#ffffff' }
                    })
                    await personnel.update({ qrCode: fileName })
                } catch (qrError) { console.error('Erreur génération QR personnel:', qrError) }
            }

            let hikvisionEnrollmentQueued = false;
            let hikvisionEnrollmentWarning: string | undefined;
            if (userRole === RolesUtilisateur.ADMIN || userRole === RolesUtilisateur.ENSEIGNANT || isStaff) {
                try {
                    const { default: HikvisionEnrollmentService } = await import("../../inscription/services/HikvisionEnrollmentService");
                    const queuedCount = await HikvisionEnrollmentService.enqueueStaffProfile(Number(utilisateur.id));
                    hikvisionEnrollmentQueued = queuedCount > 0;
                    if (hikvisionEnrollmentQueued) {
                        setImmediate(() => {
                            void HikvisionEnrollmentService.processPending().catch(error => {
                                console.error(
                                    `[Hikvision] Traitement immédiat de l'enrôlement impossible pour l'utilisateur ${utilisateur.id}:`,
                                    error,
                                );
                            });
                        });
                    } else {
                        hikvisionEnrollmentWarning = "Aucun enrôlement n'a été planifié : vérifiez qu'un terminal Hikvision de type Personnel est actif sur le site et que le profil dispose d'une photo et d'un matricule ou identifiant valide.";
                    }
                } catch (error) {
                    console.error(`[Hikvision] Enrôlement non planifié pour le compte ${utilisateur.id}:`, error);
                    hikvisionEnrollmentWarning = "Le compte est créé, mais l’enrôlement Hikvision n’a pas pu être planifié.";
                }
            }

            return res.status(201).json({
                success: true,
                utilisateur,
                ...(studentPhotoCopyWarning ? { studentPhotoCopyWarning } : {}),
                ...(enseignantBadge ? { enseignant: enseignantBadge } : {}),
                ...(userRole === RolesUtilisateur.ADMIN || userRole === RolesUtilisateur.ENSEIGNANT || isStaff
                    ? { hikvisionEnrollmentQueued, ...(hikvisionEnrollmentWarning ? { hikvisionEnrollmentWarning } : {}) }
                    : {}),
            });
        } catch (error: any) {
            console.error("[UtilisateurController.adminCreateUtilisateur]", error?.name, error?.message, error?.parent?.sqlMessage || "");
            if (error?.name === "SequelizeUniqueConstraintError" || error?.parent?.code === "ER_DUP_ENTRY") {
                const champs = (error?.errors || []).map((e: any) => e.path).filter(Boolean).join(", ");
                return res.status(409).json({
                    success: false,
                    message: champs
                        ? `Conflit de valeur unique sur : ${champs}. Cette valeur est déjà utilisée.`
                        : "Cette valeur est déjà utilisée par un autre compte."
                });
            }
            return res.status(500).json({ success: false, message: "Erreur interne du serveur" });
        }
    }

    static async affecterSites(req: Request, res: Response): Promise<Response> {
        if ((req as any).utilisateurRole !== RolesUtilisateur.ADMIN) {
            return res.status(403).json({ success: false, message: "Réservé à l'administrateur" });
        }
        try {
            const utilisateur = await Utilisateur.findByPk(req.params.id);
            if (!utilisateur) return res.status(404).json({ success: false, message: "Utilisateur non trouvé" });
            const siteIds = await UtilisateurController.validerSites(req.body?.siteIds);
            if (siteIds === null && (!Array.isArray(req.body?.siteIds) || req.body.siteIds.length > 0)) {
                return res.status(400).json({ success: false, message: "Un ou plusieurs sites n’existent pas ou sont inactifs" });
            }
            const affectations = siteIds || [];
            if (!UtilisateurController.nombreSitesAutorise(utilisateur.role, affectations)) {
                return res.status(400).json({
                    success: false,
                    message: utilisateur.role === RolesUtilisateur.APPRENANT
                        ? "Un étudiant doit conserver exactement un site de rattachement"
                        : "Ce profil doit être affecté à au moins un site"
                });
            }

            await DatabaseConnection.getInstance().sequelize.transaction(async transaction => {
                await SiteUtilisateur.destroy({ where: { utilisateurId: utilisateur.id }, transaction });
                if (affectations.length) {
                    await SiteUtilisateur.bulkCreate(affectations.map(etablissementId => ({
                        utilisateurId: utilisateur.id,
                        etablissementId,
                        affectePar: (req as any).utilisateurId || null
                    })), { transaction });
                }
                await utilisateur.update({ etablissementId: affectations[0] || null }, { transaction });
            });

            return res.status(200).json({ success: true, utilisateurId: utilisateur.id, siteIds: affectations });
        } catch (error) {
            console.error("Erreur affectation des sites utilisateur:", error);
            return res.status(500).json({ success: false, message: "Les affectations de sites n’ont pas pu être enregistrées" });
        }
    }

    static async deleteUtilisateur(req: Request, res: Response): Promise<Response | null> {
        const role = (req as any).utilisateurRole;
        if (role !== RolesUtilisateur.ADMIN && role !== RolesUtilisateur.INSTITUTION) {
            return res.status(403).json({ success: false, message: "Réservé à l'administration" });
        }

        const userId = Number(req.params.id);
        if (!userId || isNaN(userId)) {
            return res.status(400).json({ success: false, message: "Identifiant utilisateur invalide" });
        }

        const requesterId = (req as any).utilisateurId;
        if (requesterId && Number(requesterId) === userId) {
            return res.status(400).json({ success: false, message: "Impossible de supprimer votre propre compte" });
        }

        const sequelize = DatabaseConnection.getInstance().sequelize;

        try {
            const utilisateur: Utilisateur | null = await Utilisateur.findByPk(userId);
            if (!utilisateur) {
                return res.status(404).json({ success: false, message: "Utilisateur non trouve" });
            }

            // COMPTES RÉFÉRENCÉS PAR LA GED — incident FK uploaderId.
            // Un compte auteur d'au moins un document GED ou d'une trace d'audit
            // ne peut pas être supprimé : la suppression casserait la traçabilité
            // des archives (et déclencherait une erreur de clé étrangère au
            // prochain affichage). Il faut d'abord réaffecter ces documents
            // (migration 034_ged_reparation_uploader_id / traitement ciblé).
            // Chaque vérification est isolée pour supporter les bases où les
            // tables GED n'existent pas encore (module non déployé, sync différé).
            const liensGED: string[] = [];
            const checksGED: { sql: string; label: string }[] = [
                { sql: 'SELECT COUNT(*) AS cnt FROM ged_documents WHERE uploaderId = :id', label: "document(s) GED dont ce compte est l'auteur" },
                { sql: 'SELECT COUNT(*) AS cnt FROM ged_audit_logs WHERE userId = :id', label: "trace(s) d'audit GED" },
            ];
            for (const check of checksGED) {
                try {
                    const [rows]: any = await sequelize.query(check.sql, { replacements: { id: userId } });
                    const count = rows?.[0]?.cnt || 0;
                    if (count > 0) {
                        liensGED.push(`${count} ${check.label}`);
                    }
                } catch (err: any) {
                    // Table manquante ou erreur de lecture : on ignore silencieusement
                    console.warn(`[deleteUtilisateur] Contrôle GED ignoré (${check.label}):`, err?.message || err);
                }
            }
            if (liensGED.length > 0) {
                return res.status(409).json({
                    success: false,
                    message: `Suppression impossible : ce compte est référencé par la GED (${liensGED.join(', ')}). Réaffectez d'abord ces documents, puis recommencez.`
                });
            }

            if (utilisateur.role === RolesUtilisateur.APPRENANT) {
                await sequelize.transaction(async (t) => {
                    const q = (sql: string, replacements: any = {}) => sequelize.query(sql, { replacements, transaction: t });
                    const [demandes]: any = await q('SELECT id FROM ins_demandes_inscription WHERE utilisateurId = :id', { id: userId });
                    const [cursus]: any = await q('SELECT id FROM ins_cursus_apprenants WHERE utilisateurId = :id', { id: userId });
                    const demandeIds = demandes.map((row: any) => row.id);
                    const cursusIds = cursus.map((row: any) => row.id);

                    if (cursusIds.length > 0) {
                        await q('DELETE FROM ins_cours_participants WHERE cursusApprenantId IN (:ids)', { ids: cursusIds });
                        await q('DELETE FROM ins_equivalences WHERE cursusApprenantId IN (:ids)', { ids: cursusIds });
                        await q('DELETE FROM ins_dispenses WHERE cursusApprenantId IN (:ids)', { ids: cursusIds });
                        await q('DELETE FROM ins_designation_memoires WHERE cursusApprenantId IN (:ids)', { ids: cursusIds });
                    }
                    if (demandeIds.length > 0) {
                        await q('DELETE FROM ins_prerequis_parcours_choisis WHERE parcoursChoisiId IN (SELECT id FROM ins_parcours_choisis WHERE demandeInscriptionId IN (:ids))', { ids: demandeIds });
                        await q('DELETE FROM ins_parcours_choisis WHERE demandeInscriptionId IN (:ids)', { ids: demandeIds });
                        await q('DELETE FROM ins_cours_choisis WHERE demandeInscriptionId IN (:ids)', { ids: demandeIds });
                        await q('DELETE FROM ins_reponses_inscription WHERE demandeInscriptionId IN (:ids)', { ids: demandeIds });
                        await q('DELETE FROM ins_pre_inscriptions WHERE demandeInscriptionId IN (:ids)', { ids: demandeIds });
                        await q('DELETE FROM ins_dossiers_demandes WHERE demandeId IN (:ids)', { ids: demandeIds });
                    }
                    await q('DELETE FROM scol_documents_delivres WHERE demandeId IN (SELECT id FROM scol_demandes_document WHERE etudiantId = :id)', { id: userId });
                    await q('DELETE FROM scol_journal_caisse WHERE demandeDocumentId IN (SELECT id FROM scol_demandes_document WHERE etudiantId = :id)', { id: userId });
                    await q('DELETE FROM scol_recus_caisse WHERE demandeDocumentId IN (SELECT id FROM scol_demandes_document WHERE etudiantId = :id)', { id: userId });
                    await q('DELETE FROM scol_demandes_document WHERE etudiantId = :id', { id: userId });
                    await q('DELETE FROM ins_cursus_apprenants WHERE utilisateurId = :id', { id: userId });
                    await q('DELETE FROM ins_demandes_inscription WHERE utilisateurId = :id', { id: userId });
                    await q('DELETE FROM ins_paiements_inscription WHERE utilisateurId = :id', { id: userId });
                    await q('DELETE FROM ins_bordereaux WHERE utilisateurId = :id', { id: userId });
                    await q('DELETE FROM ins_dossiers_etudiants WHERE utilisateurId = :id', { id: userId });
                    await q('DELETE FROM aut_apprenants WHERE utilisateurId = :id', { id: userId });
                    await q('DELETE FROM aut_user_permissions WHERE utilisateurId = :id', { id: userId });
                    await q('DELETE FROM aut_user_roles WHERE utilisateurId = :id', { id: userId });
                    await q('DELETE FROM aut_utilisateurs WHERE id = :id', { id: userId });
                });
                return res.status(200).json({ success: true, message: "Apprenant et données liées définitivement supprimés" });
            }

            // Tables "bloquantes" (NO ACTION / RESTRICT) liées à de la donnée métier
            // sensible (parents, bourse, réductions, bulletins, caisse) : on refuse plutôt que de
            // détruire silencieusement ces données. Ces cas demandent une purge manuelle.
            // Chaque vérification est isolée pour supporter les bases où certaines tables
            // n'existent pas encore (sync différé, module non déployé, etc.).
            const blockersChecks: { sql: string; label: string }[] = [
                { sql: 'SELECT COUNT(*) AS cnt FROM par_parents_enfants WHERE parentUtilisateurId = :id', label: 'lien(s) parent-enfant' },
                { sql: 'SELECT COUNT(*) AS cnt FROM brs_attributions WHERE valideParId = :id', label: 'attribution(s) de bourse' },
                { sql: 'SELECT COUNT(*) AS cnt FROM cpt_reductions_frais WHERE validePar = :id', label: 'réduction(s) de frais' },
                { sql: 'SELECT COUNT(*) AS cnt FROM ins_bulletins WHERE utilisateurId = :id', label: 'bulletin(s)' },
                { sql: 'SELECT COUNT(*) AS cnt FROM scol_clotures_caisse WHERE caissierId = :id', label: 'clôture(s) de caisse (anciennes)' },
                { sql: 'SELECT COUNT(*) AS cnt FROM scol_recus_caisse WHERE caissierId = :id', label: 'reçu(s) de caisse' },
            ];

            const liens: string[] = [];
            for (const check of blockersChecks) {
                try {
                    const [rows]: any = await sequelize.query(check.sql, { replacements: { id: userId } });
                    const count = rows?.[0]?.cnt || 0;
                    if (count > 0) {
                        liens.push(`${count} ${check.label}`);
                    }
                } catch (err: any) {
                    // Table manquante ou erreur de lecture : on ignore silencieusement
                    console.warn(`[deleteUtilisateur] Bloquant ignoré (${check.label}):`, err?.message || err);
                }
            }

            if (liens.length > 0) {
                return res.status(409).json({
                    success: false,
                    message: `Suppression impossible : cet utilisateur est lié à des données sensibles (${liens.join(', ')}). Un administrateur doit procéder à une purge manuelle ciblée.`
                });
            }

            await sequelize.transaction(async (t) => {
                const q = (sql: string, opts?: any) => sequelize.query(sql, { ...opts, transaction: t });

                // 1) Profils et leurs dépendances (supprime d'abord les lignes de profil
                //    pour que leurs enfants en SET NULL soient nettoyés, puis la ligne user).
                await q(`DELETE FROM aut_user_permissions WHERE utilisateurId = :id`, { replacements: { id: userId } });
                await q(`DELETE FROM aut_apprenants WHERE utilisateurId = :id`, { replacements: { id: userId } });
                await q(`DELETE FROM aut_enseignants WHERE utilisateurId = :id`, { replacements: { id: userId } });
                await q(`DELETE FROM aut_institutions WHERE utilisateurId = :id`, { replacements: { id: userId } });
                await q(`DELETE FROM aut_caissiers_banque WHERE utilisateurId = :id`, { replacements: { id: userId } });
                await q(`DELETE FROM aut_comite_orientations WHERE utilisateurId = :id`, { replacements: { id: userId } });
                await q(`DELETE FROM aut_personnel_administratif WHERE utilisateurId = :id`, { replacements: { id: userId } });
                await q(`DELETE FROM aut_user_roles WHERE utilisateurId = :id`, { replacements: { id: userId } });

                // 2) Suppression DÉFINITIVE de l'utilisateur (hard delete, ignore le soft delete)
                const [del]: any = await q(`DELETE FROM aut_utilisateurs WHERE id = :id`, { replacements: { id: userId } });
                if (!del || del.affectedRows === 0) {
                    throw new Error('USER_NOT_FOUND');
                }
            });

            return res.status(200).json({ success: true, message: "Utilisateur définitivement supprimé" });
        } catch (error: any) {
            if (error?.message === 'USER_NOT_FOUND') {
                return res.status(404).json({ success: false, message: "Utilisateur non trouve" });
            }
            // Erreur de clé étrangère (contrainte non couverte par le blocage ci-dessus)
            const code = error?.original?.code || error?.parent?.code || '';
            const codeNum = Number(error?.original?.errno || error?.parent?.errno || error?.original?.code || error?.parent?.code || 0);
            if (code === 'ER_ROW_IS_REFERENCED_2' || code === 'ER_ROW_IS_REFERENCED' || codeNum === 1451 || codeNum === 1217 || error?.name === 'SequelizeForeignKeyConstraintError') {
                return res.status(409).json({
                    success: false,
                    message: "Suppression impossible : l'utilisateur est référencé par d'autres données métier. L'administrateur doit procéder à une purge manuelle ciblée."
                });
            }
            console.error('Erreur suppression définitive utilisateur:', error?.message);
            return res.status(500).json({ success: false, message: "Erreur lors de la suppression" });
        }
    }

    static async getCount(req: Request, res: Response): Promise<Response | null> {
        let options: CountOptions<InferAttributes<Utilisateur>> = {}

        const rolesAutorises: RolesUtilisateur[] = [
            RolesUtilisateur.ADMIN,
            RolesUtilisateur.INSTITUTION,
            RolesUtilisateur.SECRETAIRE,
        ];
        if (!rolesAutorises.includes((req as any).utilisateurRole)) {
            return res.status(403).json({ success: false })
        }

        await Utilisateur.count(options)
            .then((value) => {
                return res.status(200).json({ success: true, count: value });
            })
            .catch((error) => {
                return res.status(500).json({ success: false, message: "Erreur lors du comptage" });
            });

        return null
    }
}
