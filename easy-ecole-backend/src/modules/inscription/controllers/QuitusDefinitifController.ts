import { Request, Response } from "express";
import { Op, Transaction } from "sequelize";
import { IDGenerator } from "../../../core/helpers/IDGenerator";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { CursusApprenant } from "../models/CursusApprenant";
import { DossierEtudiant } from "../models/DossierEtudiant";
import { Quitus } from "../models/Quitus";
import { Utilisateur } from "../../auth/models/Utilisateur";
import SituationFinanciereService, { SituationFinanciere } from "../services/SituationFinanciereService";
import QuitusOfficielTemplateService from "../services/QuitusOfficielTemplateService";
import { estFinancierementSolde } from "../services/QuitusEligibiliteService";

interface QuitusEtudiant {
    dossierEtudiantId: number;
    utilisateurId: number;
    matricule: string;
    nomComplet: string;
    niveau: string;
    filiere: string;
    niveauFiliere: string;
    anneeAcademique: string;
    montantInscriptionPaye: number;
    montantScolaritePaye: number;
}

function getSiteActif(req: Request): number | null {
    const siteId = Number((req as any).etablissementId);
    return Number.isSafeInteger(siteId) && siteId > 0 ? siteId : null;
}

function verifierRole(req: Request, res: Response): boolean {
    const role = (req as any).utilisateurRole;
    if (role === RolesUtilisateur.ESA_COMPTA || role === RolesUtilisateur.ADMIN) return true;
    res.status(403).json({ success: false, message: "Accès réservé au service de recouvrement." });
    return false;
}

async function chargerDossier(
    dossierId: number,
    siteId: number,
    transaction?: Transaction,
    verrouiller = false,
): Promise<DossierEtudiant | null> {
    return DossierEtudiant.findOne({
        where: { id: dossierId, etablissementId: siteId },
        include: [
            DossierEtudiant.associations.utilisateur,
            DossierEtudiant.associations.echeances,
            DossierEtudiant.associations.etablissement,
        ],
        ...(transaction ? { transaction } : {}),
        ...(transaction && verrouiller ? { lock: transaction.LOCK.UPDATE } : {}),
    });
}

async function chargerCursusRecents(dossiers: DossierEtudiant[]): Promise<Map<number, CursusApprenant>> {
    const utilisateurIds = [...new Set(dossiers.map(dossier => Number(dossier.utilisateurId)))];
    if (utilisateurIds.length === 0) return new Map();

    const cursus = await CursusApprenant.findAll({
        where: { utilisateurId: { [Op.in]: utilisateurIds } },
        include: [
            CursusApprenant.associations.niveauEtude,
            CursusApprenant.associations.parcours,
            CursusApprenant.associations.anneeAcademique,
        ],
        order: [["createdAt", "DESC"]],
    });

    const parUtilisateur = new Map<number, CursusApprenant>();
    for (const item of cursus) {
        const utilisateurId = Number(item.utilisateurId);
        if (!parUtilisateur.has(utilisateurId)) parUtilisateur.set(utilisateurId, item);
    }
    return parUtilisateur;
}

function creerResume(
    dossier: DossierEtudiant,
    cursus?: CursusApprenant,
): QuitusEtudiant | null {
    if (!dossier.utilisateur) return null;

    const niveau = cursus?.niveauEtude?.libelle || "Niveau non renseigné";
    const filiere = cursus?.parcours?.titre || cursus?.intituleParcours || "Filière non renseignée";
    const anneeAcademique = cursus?.anneeAcademique?.libelle
        || dossier.etablissement?.anneeScolaireCourante
        || "Année académique non renseignée";

    return {
        dossierEtudiantId: Number(dossier.id),
        utilisateurId: Number(dossier.utilisateurId),
        matricule: dossier.matricule,
        nomComplet: `${dossier.utilisateur.nom} ${dossier.utilisateur.prenoms}`.trim(),
        niveau,
        filiere,
        niveauFiliere: `${niveau}, filière ${filiere}`,
        anneeAcademique,
        montantInscriptionPaye: 0,
        montantScolaritePaye: 0,
    };
}

async function resumerDossiersEligibles(dossiers: DossierEtudiant[]): Promise<QuitusEtudiant[]> {
    const cursusParUtilisateur = await chargerCursusRecents(dossiers);
    return dossiers.flatMap(dossier => {
        const situation = SituationFinanciereService.calculer(dossier);
        if (!estFinancierementSolde(situation)) return [];

        const resume = creerResume(
            dossier,
            cursusParUtilisateur.get(Number(dossier.utilisateurId)),
        );
        if (!resume) return [];
        resume.montantInscriptionPaye = situation.montantInscriptionPaye;
        resume.montantScolaritePaye = situation.montantScolaritePaye;
        return [resume];
    });
}

async function chargerEtudiantEligible(dossier: DossierEtudiant): Promise<QuitusEtudiant | null> {
    const situation = SituationFinanciereService.calculer(dossier);
    if (!estFinancierementSolde(situation)) return null;

    const cursusParUtilisateur = await chargerCursusRecents([dossier]);
    const resume = creerResume(
        dossier,
        cursusParUtilisateur.get(Number(dossier.utilisateurId)),
    );
    if (!resume) return null;
    resume.montantInscriptionPaye = situation.montantInscriptionPaye;
    resume.montantScolaritePaye = situation.montantScolaritePaye;
    return resume;
}

export default class QuitusDefinitifController {
    static async getEnAttente(req: Request, res: Response): Promise<Response> {
        if (!verifierRole(req, res)) return res;
        const siteId = getSiteActif(req);
        if (!siteId) return res.status(403).json({ success: false, message: "Aucun site actif sélectionné." });

        try {
            const [dossiers, quitusEmis] = await Promise.all([
                DossierEtudiant.findAll({
                    where: { etablissementId: siteId },
                    include: [
                        DossierEtudiant.associations.utilisateur,
                        DossierEtudiant.associations.echeances,
                        DossierEtudiant.associations.etablissement,
                    ],
                    order: [["matricule", "ASC"]],
                }),
                Quitus.findAll({
                    where: { statut: "valide", dossierEtudiantId: { [Op.ne]: null } },
                    attributes: ["dossierEtudiantId"],
                }),
            ]);

            const dossiersDejaEmis = new Set(quitusEmis.map(quitus => Number(quitus.dossierEtudiantId)));
            const eligibles = (await resumerDossiersEligibles(dossiers))
                .filter(etudiant => !dossiersDejaEmis.has(etudiant.dossierEtudiantId));

            return res.status(200).json(eligibles);
        } catch (error) {
            console.error("Erreur chargement de la file des quitus:", error);
            return res.status(500).json({ success: false, message: "Impossible de charger la file des quitus." });
        }
    }

    static async getDelivres(req: Request, res: Response): Promise<Response> {
        if (!verifierRole(req, res)) return res;
        const siteId = getSiteActif(req);
        if (!siteId) return res.status(403).json({ success: false, message: "Aucun site actif sélectionné." });

        try {
            const quitus = await Quitus.findAll({
                where: {
                    statut: "valide",
                    dossierEtudiantId: { [Op.ne]: null },
                },
                attributes: { exclude: ["contenuDocument"] },
                include: [{
                    association: Quitus.associations.dossierEtudiant,
                    where: { etablissementId: siteId },
                    include: [
                        DossierEtudiant.associations.utilisateur,
                        DossierEtudiant.associations.etablissement,
                    ],
                }, {
                    association: Quitus.associations.emisPar,
                }],
                order: [["dateEmission", "DESC"]],
            });
            const dossiers = quitus
                .map(item => item.dossierEtudiant)
                .filter((dossier): dossier is DossierEtudiant => dossier != null);
            const cursusParUtilisateur = await chargerCursusRecents(dossiers);
            const resultat = quitus.map(item => {
                const dossier = item.dossierEtudiant;
                const cursus = dossier
                    ? cursusParUtilisateur.get(Number(dossier.utilisateurId))
                    : undefined;
                const niveau = cursus?.niveauEtude?.libelle || "Niveau non renseigné";
                const filiere = cursus?.parcours?.titre || cursus?.intituleParcours || "Filière non renseignée";
                return {
                    id: item.id,
                    code: item.code,
                    dateEmission: item.dateEmission,
                    dossierEtudiantId: item.dossierEtudiantId,
                    dossierEtudiant: dossier ? {
                        matricule: dossier.matricule,
                        utilisateur: dossier.utilisateur ? {
                            nom: dossier.utilisateur.nom,
                            prenoms: dossier.utilisateur.prenoms,
                        } : undefined,
                    } : undefined,
                    niveauFiliere: `${niveau}, filière ${filiere}`,
                    anneeAcademique: cursus?.anneeAcademique?.libelle
                        || dossier?.etablissement?.anneeScolaireCourante
                        || "Année académique non renseignée",
                    emisPar: item.emisPar ? {
                        nom: item.emisPar.nom,
                        prenoms: item.emisPar.prenoms,
                    } : undefined,
                };
            });
            return res.status(200).json(resultat);
        } catch (error) {
            console.error("Erreur chargement des quitus délivrés:", error);
            return res.status(500).json({ success: false, message: "Impossible de charger les quitus délivrés." });
        }
    }

    static async visualiser(req: Request, res: Response): Promise<Response> {
        if (!verifierRole(req, res)) return res;
        const siteId = getSiteActif(req);
        const dossierId = Number(req.params.dossierId);
        if (!siteId) return res.status(403).json({ success: false, message: "Aucun site actif sélectionné." });
        if (!Number.isSafeInteger(dossierId) || dossierId <= 0) {
            return res.status(400).json({ success: false, message: "Dossier étudiant invalide." });
        }

        const transaction = await DossierEtudiant.sequelize!.transaction();
        try {
            const quitusExistant = await Quitus.findOne({
                where: { dossierEtudiantId: dossierId },
                include: [{
                    association: Quitus.associations.dossierEtudiant,
                    where: { etablissementId: siteId },
                }],
                transaction,
                lock: transaction.LOCK.UPDATE,
            });
            if (quitusExistant?.statut === "valide" && quitusExistant.contenuDocument) {
                await transaction.commit();
                return res.status(200).json({
                    id: quitusExistant.id,
                    code: quitusExistant.code,
                    contenuDocument: quitusExistant.contenuDocument,
                });
            }

            const dossier = await chargerDossier(dossierId, siteId, transaction, true);
            if (!dossier) {
                await transaction.rollback();
                return res.status(404).json({ success: false, message: "Dossier étudiant introuvable pour ce site." });
            }

            const resume = await chargerEtudiantEligible(dossier);
            if (!resume) {
                await transaction.rollback();
                return res.status(409).json({ success: false, message: "Le dossier n'est plus entièrement soldé." });
            }

            let quitus = await Quitus.findOne({
                where: { dossierEtudiantId: dossier.id },
                transaction,
                lock: transaction.LOCK.UPDATE,
            });
            if (quitus?.statut === "valide") {
                await transaction.rollback();
                return res.status(409).json({ success: false, message: "Ce quitus a déjà été délivré." });
            }

            if (quitus?.contenuDocument) {
                await transaction.commit();
                return res.status(200).json({
                    id: quitus.id,
                    code: quitus.code,
                    contenuDocument: quitus.contenuDocument,
                });
            }

            const dateEmission = quitus?.dateEmission || new Date();
            const emetteur = await Utilisateur.findByPk(Number((req as any).utilisateurId), {
                attributes: ["id", "nom", "prenoms"],
                transaction,
            });
            if (!emetteur) {
                await transaction.rollback();
                return res.status(404).json({ success: false, message: "Utilisateur émetteur introuvable." });
            }
            const contenuDocument = QuitusOfficielTemplateService.render({
                nomComplet: resume.nomComplet,
                emetteurNomComplet: `${emetteur.nom} ${emetteur.prenoms}`.trim(),
                matricule: resume.matricule,
                niveauFiliere: resume.niveauFiliere,
                anneeAcademique: resume.anneeAcademique,
                dateDelivrance: dateEmission,
            });

            if (quitus) {
                await quitus.update({ contenuDocument }, { transaction });
            } else {
                quitus = await Quitus.create({
                    code: `QTS-${IDGenerator.getInstance().generateNumeroPaiement()}`,
                    dateEmission,
                    statut: "genere",
                    dossierEtudiantId: dossier.id,
                    contenuDocument,
                }, { transaction });
            }

            await transaction.commit();
            return res.status(200).json({
                id: quitus.id,
                code: quitus.code,
                contenuDocument: quitus.contenuDocument,
            });
        } catch (error) {
            if (!(transaction as Transaction & { finished?: string }).finished) await transaction.rollback();
            console.error("Erreur préparation du quitus:", error);
            return res.status(500).json({ success: false, message: "Impossible de préparer le quitus." });
        }
    }

    static async delivrer(req: Request, res: Response): Promise<Response> {
        if (!verifierRole(req, res)) return res;
        const siteId = getSiteActif(req);
        const dossierId = Number(req.params.dossierId);
        if (!siteId) return res.status(403).json({ success: false, message: "Aucun site actif sélectionné." });
        if (!Number.isSafeInteger(dossierId) || dossierId <= 0) {
            return res.status(400).json({ success: false, message: "Dossier étudiant invalide." });
        }

        const transaction = await DossierEtudiant.sequelize!.transaction();
        try {
            const dossier = await chargerDossier(dossierId, siteId, transaction, true);
            if (!dossier) {
                await transaction.rollback();
                return res.status(404).json({ success: false, message: "Dossier étudiant introuvable pour ce site." });
            }
            if (!(await chargerEtudiantEligible(dossier))) {
                await transaction.rollback();
                return res.status(409).json({ success: false, message: "Le dossier n'est plus entièrement soldé." });
            }

            const quitus = await Quitus.findOne({
                where: { dossierEtudiantId: dossier.id },
                transaction,
                lock: transaction.LOCK.UPDATE,
            });
            if (!quitus || !quitus.contenuDocument) {
                await transaction.rollback();
                return res.status(409).json({ success: false, message: "Visualisez le quitus avant de confirmer sa délivrance." });
            }
            if (quitus.statut === "valide") {
                await transaction.commit();
                return res.status(200).json(quitus);
            }

            await quitus.update({
                statut: "valide",
                emisParUtilisateurId: Number((req as any).utilisateurId),
            }, { transaction });
            await transaction.commit();
            return res.status(200).json(quitus);
        } catch (error) {
            if (!(transaction as Transaction & { finished?: string }).finished) await transaction.rollback();
            console.error("Erreur délivrance du quitus:", error);
            return res.status(500).json({ success: false, message: "Impossible d'enregistrer la délivrance du quitus." });
        }
    }
}
