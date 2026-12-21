import { Request, Response } from "express";
import { FindOptions, InferAttributes, Op } from "sequelize";
import fs from "fs";
import path from "path";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { TypesPaiement } from "../../../core/enums/TypesPaiement";
import { BORDEREAU_BANK_REFERENCES, Bordereau, banqueDepuisReferenceBancaire } from "../models/Bordereau";
import { Echeance } from "../models/Echeance";
import { Utilisateur } from "../../auth/models/Utilisateur";
import { Apprenant } from "../../auth/models/Apprenant";
import { DossierEtudiant } from "../models/DossierEtudiant";
import { DemandeInscription } from "../models/DemandeInscription";
import { Quitus } from "../models/Quitus";
import { PaiementInscription } from "../models/PaiementInscription";
import { Session } from "../models/Session";
import { ParcoursChoisi } from "../models/ParcoursChoisi";
import { CursusApprenant } from "../models/CursusApprenant";
import { CoursParticipant } from "../models/CoursParticipant";
import { Cours } from "../models/Cours";
import { RattrapageInscription } from "../models/RattrapageInscription";
import { EtatsCoursChoisi } from "../../../core/enums/EtatsCoursChoisi";
import { Etablissement } from "../../etablissement/models/Etablissement";
import { SiteUtilisateur } from "../../auth/models/SiteUtilisateur";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { IDGenerator } from "../../../core/helpers/IDGenerator";
import { DocumentPDFGenerator } from "../../../core/helpers/DocumentPDFGenerator";
import { ArchiveGedService } from "../../../core/services/ArchiveGedService";
import { EmailSender } from "../../../core/helpers/EmailSender";
import { creerEcritureComptable } from "../../comptabilite/helpers/ComptabiliteHelper";
import { PreInscription, EtatPreInscription } from "../models/PreInscription";
import { ReponseInscription } from "../models/ReponseInscription";
import { DemandeInscriptionCours } from "../models/DemandeInscriptionCours";
import { DossierStorageService } from "../services/DossierStorageService";
import { FolderAutoService } from "../../ged/services/FolderAutoService";
import { GenerateurCarteService } from "../services/GenerateurCarteService";
import { GenerateurEcheancierService, estModalitePaiement } from "../services/GenerateurEcheancierService";
import { attribuerNumeroSequenceBordereaux } from "../services/BordereauSequenceService";
import {
    creerConflitNumeroBordereau,
    enrichirConflitNumeroBordereau,
    estConflitUniqueNumeroBordereau,
    trouverBordereauAvecNumero,
} from "../services/BordereauNumeroUniciteService";
import { GenerateurEcheancierScolariteService } from "../services/GenerateurEcheancierScolariteService";
import { nombreEcheances } from "../services/GenerateurEcheancierSessionService";
import { ImputationService } from "../services/ImputationService";
import { SnapshotService } from "../services/SnapshotService";
import { TarifService } from "../services/TarifService";
import { DocGenGeneratorService } from "../../docgen/services/DocGenGeneratorService";
import { BordereauDossierService } from "../services/BordereauDossierService";
import { EtudiantUploadStorageService } from "../services/EtudiantUploadStorageService";
import { BordereauAffectationService } from "../services/BordereauAffectationService";
const bordereauBankReferenceSet = new Set<string>(BORDEREAU_BANK_REFERENCES);

export const isChoixFinalValue = (value: unknown): boolean => {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value === 1;
    if (typeof value === 'string') {
        const normalized = value.trim().toLowerCase();
        return normalized === '1' || normalized === 'true';
    }
    return false;
};

export const hasChoixFinal = (parcoursChoisis?: Array<{ choixFinal?: any; parcoursId?: number | string | null }> | null): boolean => {
    if (!Array.isArray(parcoursChoisis) || parcoursChoisis.length === 0) return false;

    if (parcoursChoisis.length === 1) return true;

    return parcoursChoisis.some(pc => isChoixFinalValue(pc?.choixFinal));
};

const BORDEREAU_INSCRIPTION_ACTIF_STATUTS = ['en_attente', 'en_saisie_comptable', 'valide', 'traite'] as const;

function getBordereauSiteWhere(req: Request): { etablissementId?: number } | null {
    const role = (req as any).utilisateurRole;
    if (role !== RolesUtilisateur.CABINET_COMPTABLE && role !== RolesUtilisateur.ESA_COMPTA) return {};
    const etablissementId = Number((req as any).etablissementId);
    return Number.isSafeInteger(etablissementId) && etablissementId > 0
        ? { etablissementId }
        : null;
}

function getAffectationBordereauWhere(role: unknown, utilisateurId: number): Record<string | symbol, unknown> | null {
    if (role === RolesUtilisateur.CABINET_COMPTABLE) {
        return {
            [Op.or]: [
                { statut: 'en_attente', auditAssigneAId: utilisateurId },
                { valideParId: utilisateurId },
                { statut: 'rejete' },
            ],
        };
    }
    if (role === RolesUtilisateur.ESA_COMPTA) {
        return {
            [Op.or]: [
                { statut: 'en_attente', auditAssigneAId: utilisateurId },
                {
                    statut: { [Op.in]: ['valide', 'en_saisie_comptable'] },
                    recouvrementAssigneAId: utilisateurId,
                },
                { statut: 'traite', saisiParId: utilisateurId },
                { statut: 'rejete' },
            ],
        };
    }
    return null;
}

function peutConsulterBordereaux(role: unknown): boolean {
    return [
        RolesUtilisateur.ADMIN,
        RolesUtilisateur.APPRENANT,
        RolesUtilisateur.CABINET_COMPTABLE,
        RolesUtilisateur.ESA_COMPTA,
    ].includes(role as RolesUtilisateur);
}

export const getParcoursFinal = <T extends { choixFinal?: any; parcoursId?: number | string | null }>(parcoursChoisis?: Array<T> | null): T | undefined => {
    if (!Array.isArray(parcoursChoisis) || parcoursChoisis.length === 0) return undefined;

    const explicit = parcoursChoisis.find(pc => isChoixFinalValue(pc?.choixFinal));
    if (explicit) return explicit;
    if (parcoursChoisis.length === 1) return parcoursChoisis[0];

    return undefined;
};

const enrichirBordereauxAvecDemandes = async (bordereaux: Bordereau[]): Promise<void> => {
    const utilisateurIds = [...new Set(
        bordereaux
            .map(bordereau => Number(bordereau.utilisateurId))
            .filter(id => Number.isSafeInteger(id) && id > 0)
    )]
    if (utilisateurIds.length === 0) return

    const demandes = await DemandeInscription.findAll({
        where: { utilisateurId: { [Op.in]: utilisateurIds } },
        attributes: ['id', 'utilisateurId', 'matricule', 'matriculeEtudiant', 'statutPipeline', 'typeDemande', 'modeFormation'],
        order: [['createdAt', 'DESC']],
    })
    const derniereDemandeParUtilisateur = new Map<number, DemandeInscription>()
    for (const demande of demandes) {
        const utilisateurId = Number(demande.utilisateurId)
        if (!derniereDemandeParUtilisateur.has(utilisateurId)) {
            derniereDemandeParUtilisateur.set(utilisateurId, demande)
        }
    }
    for (const bordereau of bordereaux) {
        const demande = derniereDemandeParUtilisateur.get(Number(bordereau.utilisateurId))
        if (demande) {
            bordereau.setDataValue('demandeInscription' as any, demande)
        }
    }
};

export default class BordereauController {

    constructor() { }

    static async getAllBordereaux(req: Request, res: Response): Promise<Response> {
        if (!peutConsulterBordereaux((req as any).utilisateurRole)) {
            return res.status(403).json({ success: false, message: "Accès réservé aux comptes concernés par les bordereaux." });
        }
        const role = (req as any).utilisateurRole;
        const requestedSite = req.query.etablissementId;
        let requestedSiteId: number | undefined;
        if (requestedSite !== undefined && requestedSite !== null && requestedSite !== '') {
            if (
                typeof requestedSite !== 'string'
                || !/^\d+$/.test(requestedSite)
                || !Number.isSafeInteger(Number(requestedSite))
                || Number(requestedSite) <= 0
            ) {
                return res.status(400).json({ success: false, message: "Identifiant du site invalide" });
            }

            requestedSiteId = Number(requestedSite);
            try {
                const site = await Etablissement.findOne({
                    where: { id: requestedSiteId, actif: true },
                    attributes: ['id'],
                });
                if (!site) {
                    return res.status(404).json({ success: false, message: "Site inexistant ou inactif" });
                }

                if (role !== RolesUtilisateur.ADMIN && requestedSiteId !== Number((req as any).etablissementId)) {
                    const affectation = await SiteUtilisateur.findOne({
                        where: {
                            utilisateurId: (req as any).utilisateurId,
                            etablissementId: requestedSiteId,
                        },
                        attributes: ['id'],
                    });
                    if (!affectation) {
                        return res.status(403).json({ success: false, message: "Vous n’êtes pas affecté à ce site." });
                    }
                }
            } catch (error) {
                console.error("Erreur vérification du site des bordereaux:", error);
                return res.status(500).json({ success: false, message: "Impossible de vérifier le site demandé." });
            }
        }

        const siteWhere = getBordereauSiteWhere(req);
        const cabinetSiteWhere = requestedSiteId
            ? { ...(siteWhere || {}), etablissementId: requestedSiteId }
            : siteWhere;
        if (!cabinetSiteWhere) {
            return res.status(403).json({ success: false, message: "Aucun site actif sélectionné" });
        }
        const page = Math.max(1, parseInt(req.query.page as string) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
        const offset = (page - 1) * limit;

        let options: FindOptions<InferAttributes<Bordereau>> = {
            where: cabinetSiteWhere,
            include: [
                { association: Bordereau.associations.echeance, include: [Echeance.associations.dossierEtudiant] },
                Bordereau.associations.utilisateur,
                Bordereau.associations.validePar,
                Bordereau.associations.quitus
            ]
        }

        if (role == RolesUtilisateur.APPRENANT) {
            options.where = { ...options.where, utilisateurId: (req as any).utilisateurId }
        }
        const etablissementId = Number((req as any).etablissementId);
        const hasActiveSite = Number.isSafeInteger(etablissementId) && etablissementId > 0;
        const siteScopeId = requestedSiteId || (hasActiveSite ? etablissementId : undefined);
        if (role === RolesUtilisateur.ESA_COMPTA) {
            if (siteScopeId) {
                options.where = { ...options.where, etablissementId: siteScopeId };
            }
        } else if (role === RolesUtilisateur.ADMIN && siteScopeId) {
            options.where = { ...options.where, etablissementId: siteScopeId };
        } else if (role === RolesUtilisateur.APPRENANT && siteScopeId) {
            options.where = { ...options.where, etablissementId: siteScopeId };
        }

        const affectationWhere = getAffectationBordereauWhere(role, Number((req as any).utilisateurId));
        if (affectationWhere) {
            options.where = { [Op.and]: [options.where, affectationWhere] } as any;
        }
        const statutsDemandes = (Array.isArray(req.query.statut)
            ? req.query.statut
            : [req.query.statut])
            .flatMap(statut => String(statut || '').split(','))
            .map(statut => statut.trim())
            .filter(Boolean);
        const rolePeutTraiterAudit = [
            RolesUtilisateur.CABINET_COMPTABLE,
            RolesUtilisateur.ESA_COMPTA,
            RolesUtilisateur.ADMIN,
        ].includes(role as RolesUtilisateur);
        const actualiseFileAudit = rolePeutTraiterAudit && statutsDemandes.includes('en_attente');
        if (statutsDemandes.length > 0 && !actualiseFileAudit) {
            options.where = {
                ...options.where,
                statut: statutsDemandes.length === 1
                    ? statutsDemandes[0]
                    : { [Op.in]: statutsDemandes },
            };
        }
        if (actualiseFileAudit) {
            const utilisateurId = Number((req as any).utilisateurId);
            const siteScope = siteScopeId;
            try {
                await BordereauAffectationService.actualiserPresenceEtRepartir(
                    'audit',
                    utilisateurId,
                    siteScope,
                );
            } catch (error) {
                console.error('[BORDEREAU][affectation audit]', error);
                return res.status(500).json({ success: false, message: "Impossible de répartir les bordereaux d'audit." });
            }
            const statutsArchives = statutsDemandes.filter(statut => statut !== 'en_attente');
            const filtreAudit = statutsArchives.length === 0
                ? { statut: 'en_attente', auditAssigneAId: utilisateurId }
                : {
                    [Op.or]: [
                        { statut: { [Op.in]: statutsArchives } },
                        { statut: 'en_attente', auditAssigneAId: utilisateurId },
                    ],
                };
            options.where = { [Op.and]: [options.where, filtreAudit] } as any;
        }

        if (req.query.echeanceId) {
            options.where = { ...options.where, echeanceId: req.query.echeanceId as string }
        }

        if (req.query.type) {
            const type = String(req.query.type);
            options.where = {
                [Op.and]: [
                    options.where,
                    {
                        [Op.or]: [
                            { type },
                            { '$echeance.type$': type },
                        ],
                    },
                ],
            } as any;
        }

        const recherche = typeof req.query.recherche === 'string'
            ? req.query.recherche.trim().slice(0, 100)
            : ''
        if (recherche) {
            const motif = `%${recherche}%`
            const termes = recherche.split(/\s+/).filter(Boolean)
            let utilisateurs: Utilisateur[]
            let dossiers: DossierEtudiant[]
            let demandes: DemandeInscription[]
            try {
                [utilisateurs, dossiers, demandes] = await Promise.all([
                    Utilisateur.findAll({
                        attributes: ['id'],
                        where: {
                            [Op.and]: termes.map(terme => ({
                                [Op.or]: [
                                    { nom: { [Op.like]: `%${terme}%` } },
                                    { prenoms: { [Op.like]: `%${terme}%` } },
                                    { identifiant: { [Op.like]: `%${terme}%` } },
                                ],
                            })),
                        },
                    }),
                    DossierEtudiant.findAll({
                        attributes: ['utilisateurId'],
                        where: { matricule: { [Op.like]: motif } },
                    }),
                    DemandeInscription.findAll({
                        attributes: ['utilisateurId'],
                        where: {
                            [Op.or]: [
                                { matricule: { [Op.like]: motif } },
                                { matriculeEtudiant: { [Op.like]: motif } },
                            ],
                        },
                    }),
                ])
            } catch (error) {
                console.error('Erreur recherche des bordereaux:', error)
                return res.status(500).json({ success: false, message: 'Erreur interne' })
            }
            const utilisateurIds = [...new Set([
                ...utilisateurs.map(utilisateur => Number(utilisateur.id)),
                ...dossiers.map(dossier => Number(dossier.utilisateurId)),
                ...demandes.map(demande => Number(demande.utilisateurId)),
            ].filter(id => Number.isSafeInteger(id) && id > 0))]
            const rechercheId = /^\d+$/.test(recherche) ? Number(recherche) : null
            options.where = {
                ...options.where,
                [Op.or]: [
                    { utilisateurId: { [Op.in]: utilisateurIds } },
                    { numeroBordereau: { [Op.like]: motif } },
                    ...(rechercheId ? [{ id: rechercheId }] : []),
                ],
            }
        }

        // Filters par année, niveau, parcours
        if (req.query.anneeAcademiqueId || req.query.niveauEtudeId || req.query.parcoursId) {
            const demandeWhere: any = { include: [] as any[] }
            const sessionWhere: any = {}

            if (req.query.anneeAcademiqueId) sessionWhere.anneeAcademiqueId = req.query.anneeAcademiqueId
            if (req.query.niveauEtudeId) sessionWhere.niveauEtudeId = req.query.niveauEtudeId

            if (Object.keys(sessionWhere).length > 0) {
                demandeWhere.include.push({
                    association: DemandeInscription.associations.session,
                    where: sessionWhere
                })
            }

            if (req.query.parcoursId) {
                demandeWhere.include.push({
                    association: DemandeInscription.associations.parcoursChoisis,
                    where: { choixFinal: true, parcoursId: req.query.parcoursId }
                })
            }

            const matchingDemandes = await DemandeInscription.findAll(demandeWhere)
            const utilisateurIds = [...new Set(matchingDemandes.map(d => d.utilisateurId))]

            if (utilisateurIds.length === 0) {
                return res.status(200).json({ data: [], pagination: { page, limit, total: 0, totalPages: 0 } });
            }

            options.where = { ...options.where, utilisateurId: utilisateurIds as any }
        }

        try {
            const { rows, count: total } = await Bordereau.findAndCountAll({ ...options, limit, offset });
            await attribuerNumeroSequenceBordereaux(rows)
            await enrichirBordereauxAvecDemandes(rows);

            return res.status(200).json({
                data: rows,
                pagination: {
                    page,
                    limit,
                    total,
                    totalPages: Math.ceil(total / limit)
                }
            });
        } catch (error) {
            console.error('Erreur', error);
            return res.status(500).json({ success: false, message: 'Erreur interne' });
        }
    }

    static async getBordereau(req: Request, res: Response): Promise<Response> {
        if (!peutConsulterBordereaux((req as any).utilisateurRole)) {
            return res.status(403).json({ success: false, message: "Accès réservé aux comptes concernés par les bordereaux." });
        }
        const cabinetSiteWhere = getBordereauSiteWhere(req);
        if (!cabinetSiteWhere) {
            return res.status(403).json({ success: false, message: "Aucun site actif sélectionné" });
        }
        let options: FindOptions<InferAttributes<Bordereau>> = {
            where: { id: req.params.id, ...cabinetSiteWhere },
            include: [
                { association: Bordereau.associations.echeance, include: [Echeance.associations.dossierEtudiant] },
                Bordereau.associations.utilisateur,
                Bordereau.associations.validePar,
                Bordereau.associations.quitus
            ]
        }

        if ((req as any).utilisateurRole == RolesUtilisateur.APPRENANT) {
            options.where = { ...options.where, utilisateurId: (req as any).utilisateurId }
        }
        const etablissementId = Number((req as any).etablissementId);
        if ((req as any).utilisateurRole === RolesUtilisateur.ESA_COMPTA) {
            if (!Number.isSafeInteger(etablissementId) || etablissementId <= 0) {
                return res.status(403).json({ success: false, message: "Aucun site actif sélectionné" });
            }
            options.where = { ...options.where, etablissementId };
        } else if ((req as any).utilisateurRole === RolesUtilisateur.ADMIN
            && Number.isSafeInteger(etablissementId) && etablissementId > 0) {
            options.where = { ...options.where, etablissementId };
        } else if ((req as any).utilisateurRole === RolesUtilisateur.APPRENANT
            && Number.isSafeInteger(etablissementId) && etablissementId > 0) {
            options.where = { ...options.where, etablissementId };
        }
        const affectationWhere = getAffectationBordereauWhere(
            (req as any).utilisateurRole,
            Number((req as any).utilisateurId),
        );
        if (affectationWhere) {
            options.where = { [Op.and]: [options.where, affectationWhere] } as any;
        }

        try {
            const bordereau: Bordereau | null = await Bordereau.findOne(options);

            if (bordereau == null)
                return res.status(404).json({ success: false, message: "Bordereau non trouvé" });

            await enrichirBordereauxAvecDemandes([bordereau]);

            return res.status(200).send(bordereau);
        } catch (error) {
            console.error('Erreur', error);
            return res.status(500).json({ success: false, message: 'Erreur interne' });
        }
    }

    static async createBordereau(req: Request, res: Response): Promise<Response | null> {
        const files: any = req.files
        const fichierFile = files?.['fichier']?.[0] as Express.Multer.File | undefined
        const nettoyerUpload = (): void => {
            if (!fichierFile) return
            try { EtudiantUploadStorageService.removeTemporaryUpload(fichierFile); }
            catch (error) { console.error('[BORDEREAU][create] Échec du nettoyage du téléversement:', error); }
        }
        if ((req as any).utilisateurRole != RolesUtilisateur.APPRENANT) {
            nettoyerUpload()
            return res.status(403).json({ success: false })
        }
        const etablissementId = Number((req as any).etablissementId);
        if (!Number.isSafeInteger(etablissementId) || etablissementId <= 0) {
            nettoyerUpload()
            return res.status(400).json({ success: false, message: "Aucun site actif sélectionné" });
        }

        const type = req.body.type
        if (type && !['inscription', 'scolarite', 'rattrapage'].includes(type)) {
            nettoyerUpload()
            return res.status(400).json({ success: false, message: "Type invalide (inscription, scolarite ou rattrapage)" });
        }

        let fichier: string | null = null
        if (fichierFile) {
            fichier = fichierFile.filename
        }

        if (fichier == null) {
            nettoyerUpload()
            return res.status(400).json({ success: false, message: "Fichier bordereau requis" });
        }

        const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
        let fichierStocke: string | null = null;
        try {
            let demandeCourante: DemandeInscription | null = null
            if (type === 'inscription') {
                const demandeId = Number(req.body.demandeId)
                if (Number.isSafeInteger(demandeId) && demandeId > 0) {
                    demandeCourante = await DemandeInscription.findOne({
                        where: { id: demandeId, utilisateurId: (req as any).utilisateurId },
                        attributes: ['id', 'createdAt', 'matricule', 'matriculeEtudiant', 'sessionId', 'etablissementId', 'typeDemande'],
                        transaction,
                        lock: transaction.LOCK.UPDATE,
                    })
                }

                // Les bordereaux rejetés ne sont pas actifs : un étudiant peut renvoyer
                // un nouveau bordereau après refus sans que l'ancien document bloque la
                // création du remplacement ni reste dans la file d'attente de validation.
                const whereClause: any = {
                    utilisateurId: (req as any).utilisateurId,
                    type: 'inscription',
                    statut: { [Op.in]: [...BORDEREAU_INSCRIPTION_ACTIF_STATUTS] },
                }
                if (demandeCourante?.createdAt) {
                    whereClause.createdAt = { [Op.gte]: new Date(demandeCourante.createdAt) }
                }

                const bordereauActif = await Bordereau.findOne({
                    where: whereClause,
                    order: [['createdAt', 'DESC']],
                    transaction,
                    lock: transaction.LOCK.UPDATE,
                })
                if (bordereauActif) {
                    await transaction.rollback();
                    nettoyerUpload()
                    return res.status(409).json({
                        success: false,
                        message: 'Un bordereau d\'inscription est déjà actif pour cette demande. Merci de ne pas le renvoyer.'
                    })
                }
            }

            let bordereau: Bordereau = new Bordereau();
            bordereau.type = type || null
            bordereau.echeanceId = null
            bordereau.utilisateurId = (req as any).utilisateurId
            bordereau.etablissementId = etablissementId
            bordereau.fichier = fichier
            bordereau.montant = req.body.montant ? Number(req.body.montant) : null
            const ocrBordereau = (req as any).ocrBordereau as {
                numeroBordereau: string | null;
                datePaiement: string | null;
                montant: number | null;
            } | undefined;
            bordereau.ocrNumeroBordereau = ocrBordereau?.numeroBordereau ?? null;
            bordereau.ocrDatePaiement = ocrBordereau?.datePaiement ?? null;
            bordereau.ocrMontant = ocrBordereau?.montant ?? null;
            bordereau.statut = 'en_attente'
            bordereau.dateSoumission = new Date()
            bordereau.modalite = req.body.modalite ?? '1x'
            bordereau.moyenPaiement = req.body.moyenPaiement ?? null
            bordereau.banque = req.body.banque ?? null

            await bordereau.save({ transaction })

            const utilisateur = await Utilisateur.findByPk((req as any).utilisateurId, {
                attributes: ['id', 'nom', 'prenoms'],
                transaction,
            });
            if (!utilisateur || !fichierFile) {
                throw new Error("Compte étudiant ou fichier téléversé introuvable pour le stockage du bordereau");
            }
            const dossierEtudiant = await DossierEtudiant.findOne({
                where: { utilisateurId: utilisateur.id },
                attributes: ['matricule'],
                transaction,
            });
            const identity = {
                id: Number(utilisateur.id),
                nom: utilisateur.nom,
                prenoms: utilisateur.prenoms,
                matricule: demandeCourante?.matriculeEtudiant
                    || dossierEtudiant?.matricule
                    || demandeCourante?.matricule,
            };
            const treeFolders = await EtudiantUploadStorageService.resolveTreeFolders({
                sessionId: demandeCourante?.sessionId,
                etablissementId: demandeCourante?.etablissementId || bordereau.etablissementId,
                demandeId: demandeCourante?.id,
                utilisateurId: utilisateur.id,
                typeDemande: demandeCourante?.typeDemande,
            });
            const dossierFichier = [
                type === 'inscription' ? 'INSCRIPTION' : (type || 'BORDEREAU').toUpperCase(),
                `DEMANDE_${demandeCourante?.id || bordereau.id}`,
            ];
            fichierStocke = EtudiantUploadStorageService.store(
                fichierFile,
                identity,
                treeFolders,
                'Bordereaux',
                dossierFichier,
            );
            bordereau.fichier = fichierStocke;
            await bordereau.save({ transaction });

            if (type === 'inscription') {
                try {
                    const demande = await DemandeInscription.findOne({
                        where: { utilisateurId: bordereau.utilisateurId },
                        order: [['createdAt', 'DESC']],
                        transaction,
                    });
                    if (demande && demande.statutPipeline === 'rejete') {
                        demande.statutPipeline = 'soumis';
                        demande.motifPipeline = null;
                        demande.soumissionComite = false;
                        await demande.save({ transaction });
                    }
                } catch (err) {
                    console.error('[BORDEREAU][create] Échec remise à soumis de la demande:', err);
                }
            }

            await transaction.commit();
            return res.status(201).send(bordereau);
        } catch (error) {
            await transaction.rollback();
            nettoyerUpload()
            if (fichierStocke) {
                try { EtudiantUploadStorageService.removeStoredFile(fichierStocke); }
                catch (cleanupError) {
                    console.error('[BORDEREAU][create] Échec du nettoyage du bordereau étudiant:', cleanupError);
                }
            }
            console.error('[BORDEREAU][create] Erreur création bordereau:', error);
            return res.status(400).json({ success: false, error: error });
        }
    }

    static async validerBordereau(req: Request, res: Response): Promise<Response | null> {
        const role = (req as any).utilisateurRole;
        if (role != RolesUtilisateur.CABINET_COMPTABLE && role != RolesUtilisateur.ADMIN) {
            return res.status(403).json({ success: false })
        }
        const cabinetSiteWhere = getBordereauSiteWhere(req);
        if (!cabinetSiteWhere) {
            return res.status(403).json({ success: false, message: "Aucun site actif sélectionné" });
        }

        // ── Transaction + verrou de ligne (anti double-soumission) ──
        // La route n'était pas transactionnelle : deux clics simultanés passaient les
        // garde-fous et le 2e appel explosait sur une contrainte unique (Duplicate entry).
        // On verrouille la ligne bordereau (SELECT ... FOR UPDATE) : le 2e appel attend
        // le commit du 1er puis voit le statut 'valide' → 400 "Bordereau déjà traité"
        // propre. Le commit intervient APRÈS le bordereau.save() final ; toute exception
        // pendant le traitement provoque un rollback global.
        const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
        let numeroBordereauEnCours = '';
        let utilisateurIdEnCours = 0;

        try {
            let bordereau: Bordereau | null = await Bordereau.findOne({
                where: { id: req.params.id, ...cabinetSiteWhere },
                transaction,
                lock: transaction.LOCK.UPDATE,
                include: [
                    { association: Bordereau.associations.echeance, include: [Echeance.associations.dossierEtudiant] },
                    Bordereau.associations.utilisateur
                ]
            });

            if (bordereau == null) {
                await transaction.rollback();
                return res.status(404).json({ success: false, message: "Bordereau non trouvé" });
            }

            if (bordereau.statut != 'en_attente') {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: "Bordereau déjà traité" });
            }
            if (role !== RolesUtilisateur.ADMIN && !BordereauAffectationService.estPrisEnChargePar(
                bordereau,
                'audit',
                Number((req as any).utilisateurId),
            )) {
                await transaction.rollback();
                return res.status(409).json({
                    success: false,
                    message: "Prenez en charge ce bordereau depuis la file d'audit avant de le valider.",
                });
            }

            const bordereauType = bordereau.type

            // Garde : les bordereaux de type 'rattrapage' sont traités exclusivement
            // par le workflow officiel (RattrapageWorkflowController.confirmerPaiement).
            // La validation classique n'a aucune branche dédiée pour ce type : elle
            // marquerait le bordereau 'valide' sans quitus ni mise à jour de la demande
            // (qui resterait 'impaye' → blocage du workflow). On refuse donc explicitement.
            if (bordereauType === 'rattrapage') {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: "Bordereau à traiter via le workflow de rattrapage" });
            }

            if (bordereauType === 'scolarite' && !bordereau.echeance) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: "Échéance associée introuvable" });
            }

            // ── Le numéro de bordereau et la date de paiement restent obligatoires. ──
            const refBancaire = typeof req.body.referenceBancaire === 'string' ? req.body.referenceBancaire.trim() : '';
            const numBordereau = typeof req.body.numeroBordereau === 'string' ? req.body.numeroBordereau.trim() : '';
            numeroBordereauEnCours = numBordereau;
            utilisateurIdEnCours = Number(bordereau.utilisateurId);
            const datePaiementStr = typeof req.body.datePaiement === 'string' ? req.body.datePaiement : '';

            if (!bordereauBankReferenceSet.has(refBancaire)) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: "Choisissez une référence bancaire valide." });
            }
            if (!numBordereau) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: "numeroBordereau requis" });
            }
            if (!datePaiementStr) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: "datePaiement requise" });
            }
            const datePaiement = new Date(datePaiementStr);
            if (isNaN(datePaiement.getTime())) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: "datePaiement invalide" });
            }

            // Une référence bancaire peut être réutilisée ; seul le numéro est unique.
            const doublon = await trouverBordereauAvecNumero(numBordereau, {
                excludeId: Number(bordereau.id),
                transaction,
            });
            if (doublon) {
                await transaction.rollback();
                return res.status(409).json(await enrichirConflitNumeroBordereau(
                    doublon,
                    numBordereau,
                    Number(utilisateurIdEnCours),
                ));
            }

            bordereau.statut = 'valide'
            bordereau.dateValidation = new Date()
            bordereau.valideParId = (req as any).utilisateurId
            bordereau.commentaire = req.body.commentaire ?? null
            BordereauAffectationService.effacerAffectation(bordereau, 'audit')

            bordereau.referenceBancaire = refBancaire
            bordereau.banque = banqueDepuisReferenceBancaire(refBancaire)
            bordereau.numeroBordereau = numBordereau
            bordereau.datePaiement = datePaiement

            // Flux définitif : l'Audit AUTHENTIFIE seulement. La saisie comptable
            // et l'imputation relèvent d'ESA-COMPTA (FinanceRouter.saisir) ; la
            // création de l'étudiant (matricule, cursus, cours, carte) est déclenchée
            // par la validation FINALE du comité (ComiteValidationController).
            await bordereau.save({ transaction })

            // Pipeline d'inscription (FLUX SÉQUENTIEL) : l'authentification du
            // bordereau par l'Audit place le dossier en attente de la saisie
            // ESA-COMPTA ('authentifie'). Le dossier reste BLOQUÉ pour le comité :
            // c'est la FIN de la saisie ESA (FinanceRouter.saisir) qui déclenche
            // la transmission automatique au comité d'orientation.
            const demande = await DemandeInscription.findOne({
                where: { utilisateurId: bordereau.utilisateurId },
                order: [['createdAt', 'DESC']],
                transaction,
                lock: transaction.LOCK.UPDATE,
            })
            if (demande && (!demande.statutPipeline || ['soumis', 'authentifie'].includes(demande.statutPipeline))) {
                demande.statutPipeline = 'authentifie'
                demande.soumissionComite = false
                await demande.save({ transaction })
            }

            // ── Commit de la transaction ──
            // Le 2e appel concurrent, bloqué sur le verrou de ligne, lit ensuite un
            // bordereau 'valide' → 400 "Bordereau déjà traité" propre.
            await transaction.commit();

            return res.status(200).send(bordereau);
        } catch (error) {
            // Si le rollback lui-même échoue, la transaction reste ouverte (locks) :
            // c'est une alerte opérationnelle qui doit être visible immédiatement.
            await transaction.rollback().catch(rbErr => console.error('[BORDEREAU][validation] ROLLBACK EN ÉCHEC — transaction possiblement orpheline:', rbErr));
            console.error("Erreur validation bordereau:", error);
            if (numeroBordereauEnCours && estConflitUniqueNumeroBordereau(error)) {
                try {
                    const doublon = await trouverBordereauAvecNumero(numeroBordereauEnCours);
                    if (doublon) {
                        return res.status(409).json(await enrichirConflitNumeroBordereau(
                            doublon,
                            numeroBordereauEnCours,
                            Number(utilisateurIdEnCours),
                        ));
                    }
                } catch (lookupError) {
                    console.error('[BORDEREAU][validation] Impossible de charger le propriétaire du numéro en conflit:', lookupError);
                }
            }
            return res.status(400).json({ success: false, message: (error as Error).message || "Erreur inconnue" });
        }
    }

    static async corrigerBordereauAudite(req: Request, res: Response): Promise<Response | null> {
        const role = (req as any).utilisateurRole;
        if (role !== RolesUtilisateur.CABINET_COMPTABLE && role !== RolesUtilisateur.ADMIN) {
            return res.status(403).json({ success: false, message: "Accès réservé au cabinet comptable" });
        }
        const cabinetSiteWhere = getBordereauSiteWhere(req);
        if (!cabinetSiteWhere) {
            return res.status(403).json({ success: false, message: "Aucun site actif sélectionné" });
        }

        const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
        let numeroBordereauEnCours = '';
        let utilisateurIdEnCours = 0;

        try {
            const bordereau = await Bordereau.findOne({
                where: { id: req.params.id, ...cabinetSiteWhere },
                transaction,
                lock: transaction.LOCK.UPDATE,
                include: [Bordereau.associations.utilisateur],
            });
            if (!bordereau) {
                await transaction.rollback();
                return res.status(404).json({ success: false, message: "Bordereau introuvable" });
            }

            if (!['valide', 'en_saisie_comptable', 'traite'].includes(bordereau.statut)) {
                await transaction.rollback();
                return res.status(409).json({
                    success: false,
                    message: "Seuls les bordereaux déjà audités peuvent être corrigés.",
                });
            }

            const numeroBordereau = typeof req.body.numeroBordereau === 'string'
                ? req.body.numeroBordereau.trim()
                : '';
            const datePaiementSaisie = typeof req.body.datePaiement === 'string'
                ? req.body.datePaiement.trim()
                : '';
            const referenceBancaireSaisie = req.body.referenceBancaire === undefined
                ? undefined
                : typeof req.body.referenceBancaire === 'string'
                    ? req.body.referenceBancaire.trim()
                    : null;
            numeroBordereauEnCours = numeroBordereau;
            utilisateurIdEnCours = Number(bordereau.utilisateurId);

            if (!numeroBordereau || numeroBordereau.length > 100) {
                await transaction.rollback();
                return res.status(400).json({
                    success: false,
                    message: "Le numéro de bordereau est obligatoire et limité à 100 caractères.",
                });
            }
            if (referenceBancaireSaisie === null || (referenceBancaireSaisie && referenceBancaireSaisie.length > 100)) {
                await transaction.rollback();
                return res.status(400).json({
                    success: false,
                    message: "La référence bancaire doit être une chaîne de 100 caractères maximum.",
                });
            }
            if (
                referenceBancaireSaisie
                && !bordereauBankReferenceSet.has(referenceBancaireSaisie)
                && referenceBancaireSaisie !== String(bordereau.referenceBancaire || '').trim()
            ) {
                await transaction.rollback();
                return res.status(400).json({
                    success: false,
                    message: "La référence bancaire sélectionnée n’est pas autorisée.",
                });
            }
            if (!/^\d{4}-\d{2}-\d{2}$/.test(datePaiementSaisie)) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: "Date de paiement invalide." });
            }
            const datePaiement = new Date(`${datePaiementSaisie}T00:00:00.000Z`);
            if (Number.isNaN(datePaiement.getTime()) || datePaiement.toISOString().slice(0, 10) !== datePaiementSaisie) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: "Date de paiement invalide." });
            }

            if (numeroBordereau !== String(bordereau.numeroBordereau || '').trim()) {
                const doublon = await trouverBordereauAvecNumero(numeroBordereau, {
                    excludeId: Number(bordereau.id),
                    transaction,
                });
                if (doublon) {
                    await transaction.rollback();
                    return res.status(409).json(await enrichirConflitNumeroBordereau(
                        doublon,
                        numeroBordereau,
                        Number(utilisateurIdEnCours),
                    ));
                }
            }

            bordereau.numeroBordereau = numeroBordereau;
            bordereau.datePaiement = datePaiement;
            if (referenceBancaireSaisie !== undefined) {
                bordereau.referenceBancaire = referenceBancaireSaisie;
            }
            await bordereau.save({ transaction });
            await transaction.commit();

            return res.status(200).json({ success: true, data: bordereau });
        } catch (error) {
            await transaction.rollback().catch(rbErr => console.error(
                '[BORDEREAU][correction audit] ROLLBACK EN ÉCHEC — transaction possiblement orpheline:',
                rbErr,
            ));
            console.error('[BORDEREAU][correction audit] Erreur:', error);

            if (numeroBordereauEnCours && estConflitUniqueNumeroBordereau(error)) {
                try {
                    const doublon = await trouverBordereauAvecNumero(numeroBordereauEnCours);
                    if (doublon) {
                        return res.status(409).json(await enrichirConflitNumeroBordereau(
                            doublon,
                            numeroBordereauEnCours,
                            Number(utilisateurIdEnCours),
                        ));
                    }
                } catch (lookupError) {
                    console.error('[BORDEREAU][correction audit] Impossible de charger le propriétaire du numéro en conflit:', lookupError);
                }
            }

            return res.status(500).json({
                success: false,
                message: "Impossible d'enregistrer la correction du bordereau.",
            });
        }
    }

    static async rejeterBordereau(req: Request, res: Response): Promise<Response | null> {
        const role = (req as any).utilisateurRole;
        if (role != RolesUtilisateur.CABINET_COMPTABLE && role != RolesUtilisateur.ADMIN) {
            return res.status(403).json({ success: false })
        }
        const cabinetSiteWhere = getBordereauSiteWhere(req);
        if (!cabinetSiteWhere) {
            return res.status(403).json({ success: false, message: "Aucun site actif sélectionné" });
        }

        // ── Transaction + verrou de ligne (anti double-soumission) ──
        // Même discipline que la validation : deux clics simultanés sur « Rejeter »
        // ne doivent produire QU'UNE SEULE décision. Le verrou bloque le 2e appel
        // jusqu'au commit du 1er, qui lit ensuite un bordereau 'rejete' → 400
        // "Bordereau déjà traité" propre.
        // Le rejet propage le motif à la demande d'inscription (statutPipeline='rejete',
        // motifPipeline) : le student re-téléverse un bordereau et re-soumet depuis
        // le wizard (mode correction), les étapes déjà validées sont conservées.
        const transaction = await DatabaseConnection.getInstance().sequelize.transaction();

        try {
            let bordereau: Bordereau | null = await Bordereau.findOne({
                where: { id: req.params.id, ...cabinetSiteWhere },
                transaction,
                lock: transaction.LOCK.UPDATE,
                include: [
                    { association: Bordereau.associations.echeance, include: [Echeance.associations.dossierEtudiant] },
                    Bordereau.associations.utilisateur
                ]
            });

            if (bordereau == null) {
                await transaction.rollback();
                return res.status(404).json({ success: false, message: "Bordereau non trouvé" });
            }

            if (bordereau.statut != 'en_attente') {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: "Bordereau déjà traité" });
            }
            if (role !== RolesUtilisateur.ADMIN && !BordereauAffectationService.estPrisEnChargePar(
                bordereau,
                'audit',
                Number((req as any).utilisateurId),
            )) {
                await transaction.rollback();
                return res.status(409).json({
                    success: false,
                    message: "Prenez en charge ce bordereau depuis la file d'audit avant de le rejeter.",
                });
            }

            const motif = typeof req.body.commentaire === 'string' ? req.body.commentaire.trim() : '';
            if (!motif) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: "Commentaire requis pour le rejet" });
            }

            bordereau.statut = 'rejete'
            bordereau.dateValidation = new Date()
            bordereau.valideParId = (req as any).utilisateurId
            bordereau.commentaire = motif
            BordereauAffectationService.effacerAffectation(bordereau, 'audit')

            await bordereau.save({ transaction })

            // Pipeline d'inscription (FLUX SÉQUENTIEL) : le rejet par l'Audit fait
            // repasser le dossier en 'rejete' (motif conservé) → l'étudiant re-soumet
            // une pièce valide (createBordereau remet alors le dossier à 'soumis').
            const demande = await DemandeInscription.findOne({
                where: { utilisateurId: bordereau.utilisateurId },
                order: [['createdAt', 'DESC']],
                transaction,
                lock: transaction.LOCK.UPDATE,
            })
            if (demande && (!demande.statutPipeline || ['soumis', 'authentifie'].includes(demande.statutPipeline))) {
                demande.statutPipeline = 'rejete'
                demande.motifPipeline = motif
                demande.soumissionComite = false
                await demande.save({ transaction })
            }

            await transaction.commit();

            // ── Notification de l'étudiant (non bloquante : après commit) ──
            // Le rejet est déjà durable ; si le SMTP échoue, on loggue sans faire
            // échouer la décision de l'Audit (retentative possible côté ops).
            const utilisateur = bordereau.utilisateur as any;
            if (utilisateur && utilisateur.email) {
                EmailSender.getInstance().sendBordereauRejete(
                    utilisateur.identifiant || utilisateur.email,
                    utilisateur.email,
                    motif
                ).catch((err) => {
                    console.error('[BORDEREAU][rejet] Échec envoi e-mail étudiant:', err);
                });
            }

            return res.status(200).send(bordereau);
        } catch (error) {
            await transaction.rollback().catch(rbErr => console.error('[BORDEREAU][rejet] ROLLBACK EN ÉCHEC — transaction possiblement orpheline:', rbErr));
            console.error("Erreur rejet bordereau:", error);
            return res.status(400).json({ success: false, message: (error as Error).message || "Erreur inconnue" });
        }
    }

    static async batchStatut(req: Request, res: Response): Promise<Response> {
        const role = (req as any).utilisateurRole;
        if (role != RolesUtilisateur.CABINET_COMPTABLE && role != RolesUtilisateur.ADMIN) {
            return res.status(403).json({ success: false })
        }
        const cabinetSiteWhere = getBordereauSiteWhere(req);
        if (!cabinetSiteWhere) {
            return res.status(403).json({ success: false, message: "Aucun site actif sélectionné" });
        }

        const { ids, statut, commentaire } = req.body;

        if (!ids || !Array.isArray(ids) || ids.length === 0) {
            return res.status(400).json({ success: false, message: "IDs requis" });
        }

        // Le batch ne permet que le rejet : la validation d'un bordereau d'inscription
        // déclenche la mise à jour du pipeline (statutPipeline='authentifie') et doit
        // rester un acte individuel et traçable de l'Audit.
        // Validation individuelle : PUT /bordereaux/:id/valider.
        // Rappel nouveau workflow : l'Audit authentifie seulement ; la création du
        // dossier étudiant relève du comité d'orientation, l'imputation d'ESA-COMPTA.
        if (statut === 'valide') {
            return res.status(400).json({
                success: false,
                message: "La validation en lot n'est pas autorisée : utilisez la validation individuelle (PUT /bordereaux/:id/valider)."
            });
        }

        if (statut !== 'rejete') {
            return res.status(400).json({ success: false, message: "Statut invalide. Seul 'rejete' est accepté en lot." });
        }

        const transaction = await DatabaseConnection.getInstance().sequelize.transaction();

        try {
            let count = 0;
            const traites: Bordereau[] = [];
            for (const id of ids) {
                const bordereau = await Bordereau.findOne({
                    where: { id, ...cabinetSiteWhere },
                    transaction,
                    lock: transaction.LOCK.UPDATE,
                    include: [Bordereau.associations.utilisateur]
                });
                if (!bordereau || bordereau.statut !== 'en_attente') continue;
                if (role !== RolesUtilisateur.ADMIN && !BordereauAffectationService.estAffecteA(
                    bordereau,
                    'audit',
                    Number((req as any).utilisateurId),
                )) {
                    await transaction.rollback();
                    return res.status(409).json({
                        success: false,
                        message: `Le bordereau ${id} n'est plus attribué à votre compte. Actualisez la file.`,
                    });
                }

                bordereau.statut = statut;
                bordereau.dateValidation = new Date();
                bordereau.valideParId = (req as any).utilisateurId;
                BordereauAffectationService.effacerAffectation(bordereau, 'audit');

                const motif = statut === 'rejete' ? (typeof commentaire === 'string' ? commentaire.trim() : '') || null : null;
                if (statut === 'rejete') {
                    // Typer le modèle : commentaire est déclaré `string`, la colonne
                    // accepte null en base (rejet en lot sans motif précisé).
                    bordereau.commentaire = motif as string;
                }

                await bordereau.save({ transaction });

                // ── Pipeline d'inscription (idem rejet individuel) ──
                // Le rejet en lot fait repasser la demande de l'étudiant en 'rejete'
                // avec le motif : le wizard proposera la reprise en mode correction.
                const demande = await DemandeInscription.findOne({
                    where: { utilisateurId: bordereau.utilisateurId },
                    order: [['createdAt', 'DESC']],
                    transaction,
                    lock: transaction.LOCK.UPDATE,
                })
                if (demande && (!demande.statutPipeline || ['soumis', 'authentifie'].includes(demande.statutPipeline))) {
                    demande.statutPipeline = 'rejete'
                    demande.motifPipeline = motif as string
                    demande.soumissionComite = false
                    await demande.save({ transaction })
                }

                traites.push(bordereau);
                count++;
            }

            await transaction.commit();

            // ── Notification des étudiants rejetés (non bloquante : après commit) ──
            for (const bordereau of traites) {
                const utilisateur = bordereau.utilisateur as any;
                if (utilisateur && utilisateur.email) {
                    EmailSender.getInstance().sendBordereauRejete(
                        utilisateur.identifiant || utilisateur.email,
                        utilisateur.email,
                        bordereau.commentaire || ''
                    ).catch((err) => {
                        console.error('[BORDEREAU][rejet-batch] Échec envoi e-mail étudiant:', err);
                    });
                }
            }

            return res.status(200).json({ success: true, count });
        } catch (error) {
            await transaction.rollback().catch(rbErr => console.error('[BORDEREAU][rejet-batch] ROLLBACK EN ÉCHEC — transaction possiblement orpheline:', rbErr));
            console.error('Erreur', error);
            return res.status(500).json({ success: false, message: 'Erreur interne' });
        }
    }

    static downloadBordereau(req: Request, res: Response): void {
        res.removeHeader('X-Frame-Options');
        if (!peutConsulterBordereaux((req as any).utilisateurRole)) {
            res.status(403).json({ success: false, message: "Accès réservé aux comptes concernés par les bordereaux." });
            return;
        }
        const cabinetSiteWhere = getBordereauSiteWhere(req);
        if (!cabinetSiteWhere) {
            res.status(403).json({ success: false, message: "Aucun site actif sélectionné" });
            return;
        }
        const role = (req as any).utilisateurRole;
        const affectationWhere = getAffectationBordereauWhere(role, Number((req as any).utilisateurId));
        const where: any = { id: req.params.id, ...cabinetSiteWhere };
        if (affectationWhere) where[Op.and] = [affectationWhere];
        Bordereau.findOne({ where }).then((bordereau) => {
            if (!bordereau || !bordereau.fichier) {
                res.status(404).json({ success: false, message: "Fichier non trouvé" })
                return
            }

            // Contrôle de propriété (anti-IDOR) : un apprenant ne peut télécharger
            // QUE son propre bordereau ; les autres rôles (staff) conservent l'accès total.
            if (role === RolesUtilisateur.APPRENANT && bordereau.utilisateurId !== (req as any).utilisateurId) {
                res.status(404).json({ success: false, message: "Bordereau non trouvé" })
                return
            }

            // Chercher d'abord dans le nouveau chemin (dossier étudiant), puis dans l'ancien
            let filePath = path.resolve(process.cwd(), bordereau.fichier)
            if (!fs.existsSync(filePath)) {
                filePath = path.resolve(process.cwd(), 'public/inscription/bordereaux', bordereau.fichier)
            }
            if (!fs.existsSync(filePath)) {
                res.status(404).json({ success: false, message: "Fichier introuvable sur le serveur" })
                return
            }

            const ext = (path.extname(bordereau.fichier) || '.pdf').toLowerCase()
            const mimeTypes: Record<string, string> = {
                '.pdf': 'application/pdf',
                '.png': 'image/png',
                '.jpg': 'image/jpeg',
                '.jpeg': 'image/jpeg',
                '.gif': 'image/gif',
                '.webp': 'image/webp',
                '.bmp': 'image/bmp',
            }
            const contentType = mimeTypes[ext] || 'application/octet-stream'

            res.setHeader('Content-Type', contentType)
            const downloadName = path.basename(filePath).replace(/["\\]/g, '_')
            res.setHeader('Content-Disposition', `inline; filename="${downloadName}"`)

            const stream = fs.createReadStream(filePath)
            stream.on('error', () => {
                res.status(500).json({ success: false, message: "Erreur lors de la lecture du fichier" })
            })
            stream.pipe(res)
        }).catch(() => {
            res.status(500).json({ success: false, error: "Erreur lors de la récupération du bordereau" })
        })
    }

    static async traiterBordereau(req: Request, res: Response): Promise<Response | null> {
        const role = (req as any).utilisateurRole
        if (role != RolesUtilisateur.CABINET_COMPTABLE && role != RolesUtilisateur.ADMIN) {
            return res.status(403).json({ success: false })
        }
        const cabinetSiteWhere = getBordereauSiteWhere(req);
        if (!cabinetSiteWhere) {
            return res.status(403).json({ success: false, message: "Aucun site actif sélectionné" });
        }

        const transaction = await DatabaseConnection.getInstance().sequelize.transaction()

        try {
            let bordereau: Bordereau | null = await Bordereau.findOne({
                where: { id: req.params.id, ...cabinetSiteWhere },
                transaction,
                lock: transaction.LOCK.UPDATE,
                include: [
                    { association: Bordereau.associations.echeance, include: [Echeance.associations.dossierEtudiant] },
                    Bordereau.associations.utilisateur
                ]
            })

            if (bordereau == null) {
                await transaction.rollback()
                return res.status(404).json({ success: false, message: "Bordereau non trouvé" })
            }

            if (bordereau.statut != 'en_attente') {
                await transaction.rollback()
                return res.status(400).json({ success: false, message: "Bordereau déjà traité" })
            }
            if (role !== RolesUtilisateur.ADMIN && !BordereauAffectationService.estPrisEnChargePar(
                bordereau,
                'audit',
                Number((req as any).utilisateurId),
            )) {
                await transaction.rollback();
                return res.status(409).json({
                    success: false,
                    message: "Prenez en charge ce bordereau depuis la file d'audit avant de le traiter.",
                });
            }

            const typeConstate = req.body.type
            if (!typeConstate || !['inscription', 'scolarite', 'rattrapage'].includes(typeConstate)) {
                await transaction.rollback()
                return res.status(400).json({ success: false, message: "Type requis (inscription, scolarite ou rattrapage)" })
            }

            const montantConstate = Number(req.body.montantConstate)
            if (!Number.isFinite(montantConstate) || montantConstate <= 0) {
                await transaction.rollback()
                return res.status(400).json({ success: false, message: "Montant constaté requis (positif)" })
            }

            bordereau.type = typeConstate
            bordereau.montant = montantConstate

            // ── Le numéro de bordereau et la date de paiement restent obligatoires. ──
            const refBancaire = typeof req.body.referenceBancaire === 'string' ? req.body.referenceBancaire.trim() : '';
            const numBordereau = typeof req.body.numeroBordereau === 'string' ? req.body.numeroBordereau.trim() : '';
            const datePaiementStr = typeof req.body.datePaiement === 'string' ? req.body.datePaiement : '';

            if (!bordereauBankReferenceSet.has(refBancaire)) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: "Choisissez une référence bancaire valide." });
            }
            if (!numBordereau) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: "numeroBordereau requis" });
            }
            if (!datePaiementStr) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: "datePaiement requise" });
            }
            const datePaiement = new Date(datePaiementStr);
            if (isNaN(datePaiement.getTime())) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: "datePaiement invalide" });
            }

            // Une référence bancaire peut être réutilisée ; seul le numéro est unique.
            // « 041 » et « 41 » sont considérés comme le même numéro.
            if (numBordereau) {
                const doublon = await trouverBordereauAvecNumero(numBordereau, {
                    excludeId: Number(bordereau.id),
                    transaction,
                });
                if (doublon) {
                    await transaction.rollback();
                    return res.status(400).json({ success: false, message: "Ce numéro de bordereau est déjà utilisé", details: { numeroBordereau: numBordereau } });
                }
            }

            bordereau.referenceBancaire = refBancaire;
            bordereau.banque = banqueDepuisReferenceBancaire(refBancaire);
            bordereau.numeroBordereau = numBordereau;
            bordereau.datePaiement = datePaiement;
            bordereau.statut = 'valide'
            bordereau.dateValidation = new Date()
            bordereau.valideParId = (req as any).utilisateurId
            bordereau.commentaire = req.body.commentaire ?? bordereau.commentaire
            BordereauAffectationService.effacerAffectation(bordereau, 'audit')

            await bordereau.save({ transaction })

            if (typeConstate === 'rattrapage') {
                const demandeRattrapage = await RattrapageInscription.findOne({
                    where: { bordereauId: bordereau.id },
                    transaction,
                    lock: transaction.LOCK.UPDATE,
                })

                if (!demandeRattrapage) {
                    await transaction.commit()
                    return res.status(200).json({
                        success: true,
                        data: bordereau,
                        lettrage: { surplus: montantConstate, lignes: [] },
                    })
                }

                await demandeRattrapage.update({
                    statutPaiement: 'paye',
                    paiementId: bordereau.id,
                }, { transaction })

                await transaction.commit()

                return res.status(200).json({
                    success: true,
                    data: bordereau,
                    lettrage: { surplus: 0, lignes: [] },
                })
            }

            if (typeConstate === 'inscription') {
                // ── NOUVEAU WORKFLOW ─────────────────────────────────────────
                // L'Audit AUTHENTIFIE seulement : constat du type et du montant
                // constaté, passage du bordereau à 'valide'. La création du dossier
                // étudiant (matricule final, cursus, cours participants, échéanciers)
                // est déclenchée par la validation du comité d'orientation
                // (ComiteValidationController), PAS ici. L'imputation comptable
                // relève de la saisie ESA-COMPTA (FinanceRouter.saisir), pas ici.

                // Pipeline d'inscription (FLUX SÉQUENTIEL) : l'authentification par
                // l'Audit met le dossier en attente de saisie SERVICE RECOUVREMENT
                // ('authentifie'), PAS de transmission directe au comité — voir
                // FinanceRouter.saisir qui transmet en fin de saisie.
                const demandePipeline = await DemandeInscription.findOne({
                    where: { utilisateurId: bordereau.utilisateurId },
                    order: [['createdAt', 'DESC']],
                    transaction,
                    lock: transaction.LOCK.UPDATE,
                })
                if (demandePipeline && (!demandePipeline.statutPipeline || ['soumis', 'authentifie'].includes(demandePipeline.statutPipeline))) {
                    demandePipeline.statutPipeline = 'authentifie'
                    demandePipeline.soumissionComite = false
                    await demandePipeline.save({ transaction })
                }

                await transaction.commit()
                return res.status(200).json({
                    success: true,
                    data: bordereau,
                    lettrage: { surplus: montantConstate, lignes: [] },
                })
            }

            // Bordereaux de scolarité : imputation sur les échéances du dossier
            // existant (flux historique conservé, hors workflow d'inscription).
            const resultatImputation = await ImputationService.imputerPourUtilisateur(
                bordereau.id,
                bordereau.utilisateurId,
                montantConstate,
                transaction
            )

            await transaction.commit()

            return res.status(200).json({
                success: true,
                data: bordereau,
                lettrage: resultatImputation,
            })
        } catch (error) {
            await transaction.rollback()
            console.error('[traiterBordereau]', error)
            return res.status(500).json({ success: false, message: 'Erreur interne du serveur' })
        }
    }
}
