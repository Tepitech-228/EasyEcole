import { Request, Response } from "express";
import { FindOptions, InferAttributes, Op } from "sequelize";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { Echeance } from "../models/Echeance";
import { DossierEtudiant } from "../models/DossierEtudiant";
import { GenerateurEcheancierService, estModalitePaiement, ModalitePaiement } from "../services/GenerateurEcheancierService";
import { GenerateurEcheancierScolariteService } from "../services/GenerateurEcheancierScolariteService";
import { VerificationPaiementService } from "../services/VerificationPaiementService";
import { Apprenant } from "../../auth/models/Apprenant";
import { ParentEnfant } from "../../parent/models/ParentEnfant";

export default class EcheanceController {

    constructor() { }

    static async getAllEcheances(req: Request, res: Response): Promise<Response> {
        let options: FindOptions<InferAttributes<Echeance>> = {
            include: [Echeance.associations.dossierEtudiant]
        }

        if ((req as any).utilisateurRole == RolesUtilisateur.APPRENANT) {
            options.include = [{
                association: Echeance.associations.dossierEtudiant,
                where: { utilisateurId: (req as any).utilisateurId }
            }]
        }

        if (req.query.dossierEtudiantId) {
            options.where = { dossierEtudiantId: req.query.dossierEtudiantId as string }
        }

        if (req.query.statut) {
            options.where = { ...options.where, statut: req.query.statut as string }
        }

        try {
            let echeances: Echeance[];
            echeances = await Echeance.findAll(options);

            return res.status(200).send(echeances);
        } catch (error) {
            console.error('Erreur', error);
            return res.status(500).json({ success: false, message: 'Erreur interne' });
        }
    }

    static async getEcheance(req: Request, res: Response): Promise<Response> {
        let options: FindOptions<InferAttributes<Echeance>> = {
            where: { id: req.params.id },
            include: [Echeance.associations.dossierEtudiant]
        }

        if ((req as any).utilisateurRole == RolesUtilisateur.APPRENANT) {
            options.include = [{
                association: Echeance.associations.dossierEtudiant,
                where: { utilisateurId: (req as any).utilisateurId }
            }]
        }

        try {
            const echeance: Echeance | null = await Echeance.findOne(options);

            if (echeance == null)
                return res.status(404).json({ success: false, message: "Échéance non trouvée" });

            return res.status(200).send(echeance);
        } catch (error) {
            console.error('Erreur', error);
            return res.status(500).json({ success: false, message: 'Erreur interne' });
        }
    }

    static async createEcheance(req: Request, res: Response): Promise<Response | null> {
        if ((req as any).utilisateurRole != RolesUtilisateur.INSTITUTION) {
            return res.status(403).json({ success: false })
        }

        const dossier = await DossierEtudiant.findByPk(req.body.dossierEtudiantId)
        if (dossier == null) {
            return res.status(404).json({ success: false, message: "Dossier étudiant non trouvé" });
        }

        let echeance: Echeance = new Echeance();
        echeance.dossierEtudiantId = req.body.dossierEtudiantId
        echeance.type = req.body.type
        echeance.numeroEcheance = req.body.numeroEcheance
        echeance.montant = req.body.montant
        echeance.devise = req.body.devise ?? 'XAF'
        echeance.dateLimite = req.body.dateLimite
        echeance.datePaiement = req.body.datePaiement ?? null
        echeance.statut = req.body.statut ?? 'impaye'
        echeance.moisConcerne = req.body.moisConcerne ?? null

        await echeance.save()
            .then(async (echeance) => {
                return res.status(201).send(echeance);
            })
            .catch((error) => {
                return res.status(400).json({ success: false, error: error });
            });

        return null
    }

    static async updateEcheance(req: Request, res: Response): Promise<Response | null> {
        if ((req as any).utilisateurRole != RolesUtilisateur.INSTITUTION) {
            return res.status(403).json({ success: false })
        }

        let echeance: Echeance | null = await Echeance.findByPk(req.params.id);
        if (echeance != null) {
            await echeance.update({
                type: req.body.type ?? echeance.type,
                montant: req.body.montant ?? echeance.montant,
                dateLimite: req.body.dateLimite ?? echeance.dateLimite,
                statut: req.body.statut ?? echeance.statut,
                moisConcerne: req.body.moisConcerne ?? echeance.moisConcerne,
            })
                .then(async (echeance) => {
                    return res.status(200).send(echeance);
                })
                .catch((error) => {
                    return res.status(400).json({ success: false, error: error });
                });
        }
        else {
            return res.status(404).json({ success: false, message: "Échéance non trouvée" });
        }

        return null
    }

    static async deleteEcheance(req: Request, res: Response): Promise<Response | null> {
        if ((req as any).utilisateurRole != RolesUtilisateur.INSTITUTION) {
            return res.status(403).json({ success: false })
        }

        let echeance: Echeance | null = await Echeance.findByPk(req.params.id);
        if (echeance) {
            await echeance.destroy()
                .then(() => {
                    return res.status(200).json({ success: true, message: "Échéance supprimée" });
                })
                .catch((error) => {
                    console.error('Erreur', error);
                    return res.status(500).json({ success: false, message: 'Erreur interne' });
                });
        }
        else {
            return res.status(404).json({ success: false, message: "Échéance non trouvée" });
        }

        return null
    }

    static async genererEcheances(req: Request, res: Response): Promise<Response | null> {
        if ((req as any).utilisateurRole != RolesUtilisateur.INSTITUTION) {
            return res.status(403).json({ success: false })
        }

        const dossier: DossierEtudiant | null = await DossierEtudiant.findByPk(req.params.dossierEtudiantId)
        if (dossier == null) {
            return res.status(404).json({ success: false, message: "Dossier étudiant non trouvé" });
        }

        // L'inscription reste une échéance unique, quelle que soit l'ancienne
        // modalité envoyée par les clients.
        //    Idempotent : on supprime d'abord les échéances d'inscription impayées.
        //    Une échéance payée ou partiellement payée ne peut pas être régénérée.
        const modalite = req.body?.modalite
        if (modalite) {
            if (!estModalitePaiement(modalite)) {
                return res.status(400).json({ success: false, message: "Modalité invalide (doit être '1x', '3x' ou '10x')" });
            }

            const echeanceInscriptionPayee = await Echeance.findOne({
                where: { dossierEtudiantId: dossier.id, type: 'inscription', statut: ['paye', 'partiel'] }
            })
            if (echeanceInscriptionPayee) {
                return res.status(400).json({ success: false, message: "Échéancier déjà en cours de paiement" });
            }

            const montantDossier = Number((dossier as any).montant)
            const montantTotal = Number.isFinite(montantDossier) && montantDossier > 0
                ? montantDossier
                : req.body?.montantTotal
            if (typeof montantTotal !== 'number' || !Number.isFinite(montantTotal) || montantTotal <= 0) {
                return res.status(400).json({ success: false, message: "Montant total requis (montantTotal) pour générer l'échéance d'inscription" });
            }

            await Echeance.destroy({
                where: { dossierEtudiantId: dossier.id, type: 'inscription', statut: ['impaye', 'en_retard'] }
            })

            const echeances = await GenerateurEcheancierService.generer(
                dossier,
                modalite as ModalitePaiement,
                undefined,
                montantTotal,
                dossier.demarrageParcours
            )

            return res.status(201).json({ success: true, modalite: '1x', echeances });
        }

        const montantScolarite = Number(dossier.fraisScolarite)
        if (!Number.isFinite(montantScolarite) || montantScolarite <= 0) {
            return res.status(400).json({ success: false, message: "Montant de scolarité invalide pour générer l'échéancier" });
        }

        const echeanceScolariteEngagee = await Echeance.findOne({
            where: { dossierEtudiantId: dossier.id, type: 'scolarite', statut: ['paye', 'partiel'] }
        })
        if (echeanceScolariteEngagee) {
            return res.status(400).json({ success: false, message: "Échéancier déjà en cours de paiement" });
        }

        await Echeance.destroy({
            where: { dossierEtudiantId: dossier.id, type: 'scolarite', statut: ['impaye', 'en_retard'] }
        })
        dossier.modePaiement = 'mensuel'
        dossier.nbMensualites = 10
        await dossier.save()

        const echeances = await GenerateurEcheancierScolariteService.generer(
            dossier,
            { montant: montantScolarite },
            undefined,
            dossier.demarrageParcours
        )
        return res.status(201).json({ success: true, echeances });
    }

    /**
     * GET /inscription/paiement/statut — statut de paiement de l'utilisateur
     * connecté (rôle APPRENANT ou PARENT).
     *
     * Renvoie :
     *   { statut, message, echeancesEnRetard, echeancesRestantes, montantRestant, prochaineEcheance }
     *
     * Pour un PARENT, le statut est agrégé sur l'ensemble des enfants rattachés
     * (rouge si un seul enfant est en retard, montant restant = somme sur tous les
     * enfants, prochaine échéance = la plus proche toutes filières confondues).
     */
    static async getStatutPaiement(req: Request, res: Response): Promise<Response> {
        const role = (req as any).utilisateurRole
        if (role !== RolesUtilisateur.APPRENANT && role !== RolesUtilisateur.PARENT) {
            return res.status(403).json({ success: false, message: "Accès réservé aux apprenants et aux parents" })
        }

        if (role === RolesUtilisateur.APPRENANT) {
            const resultat = await VerificationPaiementService.verifierEtEnrichir((req as any).utilisateurId)
            return res.status(200).json(resultat)
        }

        // ── PARENT : agrégation des enfants rattachés ──
        const relations = await ParentEnfant.findAll({
            where: { parentUtilisateurId: (req as any).utilisateurId },
            include: [{ model: Apprenant, as: 'apprenant', attributes: ['id', 'utilisateurId'] }]
        })
        const utilisateurIdsEnfants = [...new Set(
            relations
                .map(r => (r as any).apprenant?.utilisateurId)
                .filter((id: unknown): id is number => typeof id === 'number')
        )]

        if (utilisateurIdsEnfants.length === 0) {
            return res.status(200).json({
                statut: 'rouge',
                message: 'Aucun enfant rattaché à ce compte parent',
                echeancesEnRetard: 0,
                echeancesRestantes: [],
                montantRestant: 0,
                prochaineEcheance: null,
            })
        }

        const resultats = await Promise.all(
            utilisateurIdsEnfants.map(uid => VerificationPaiementService.verifierEtEnrichir(uid))
        )

        const statut = resultats.some(r => r.statut === 'rouge') ? 'rouge' : 'vert'
        const echeancesEnRetard = resultats.reduce((somme, r) => somme + r.echeancesEnRetard, 0)
        const montantRestant = resultats.reduce((somme, r) => somme + r.montantRestant, 0)
        const echeancesRestantes = resultats.flatMap(r => r.echeancesRestantes)

        const prochaines = resultats
            .map(r => r.prochaineEcheance)
            .filter((e): e is { dateLimite: string | Date, montant: number } => e != null)
            .sort((a, b) => new Date(a.dateLimite).getTime() - new Date(b.dateLimite).getTime())
        const prochaineEcheance = prochaines[0] ?? null

        const message = statut === 'rouge'
            ? 'Un ou plusieurs enfants ont des échéances en retard'
            : 'Accès autorisé'

        return res.status(200).json({
            statut,
            message,
            echeancesEnRetard,
            echeancesRestantes,
            montantRestant,
            prochaineEcheance,
        })
    }
}
