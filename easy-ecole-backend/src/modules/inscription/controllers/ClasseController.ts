import { Request, Response } from "express";
import { CountOptions, FindOptions, InferAttributes, Op } from "sequelize";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { Classe } from "../models/Classe";
import { AnneeAcademique } from "../models/AnneeAcademique";
import { Parcours } from "../models/Parcours";
import { NiveauEtude } from "../models/NiveauEtude";
import { DossierStorageService } from "../services/DossierStorageService";

export default class ClasseController {

    constructor() { }

    static async getAllClasses(req: Request, res: Response): Promise<Response> {
        let options: FindOptions<InferAttributes<Classe>> = {
            include: [
                { association: Classe.associations.niveauEtude },
                { association: Classe.associations.parcours },
                { association: Classe.associations.etablissement }
            ]
        }
        if(req.query.niveauEtudeId) {
            options.where = { niveauEtudeId: req.query.niveauEtudeId as string }
        }
        if (req.query.parcoursId) {
            options.where = { ...(options.where ?? {}), parcoursId: req.query.parcoursId as string }
        }
        if (req.query.option) {
            options.where = { ...(options.where ?? {}), option: req.query.option as string }
        }
        if (req.query.etablissementId) {
            options.where = {
                ...(options.where ?? {}),
                [Op.or]: [
                    { etablissementId: req.query.etablissementId as string },
                    { etablissementId: null },
                ],
            }
        }

        try {
            let classes: Classe[];
            classes = await Classe.findAll(options);

            return res.status(200).send(classes);
        } catch (error) {
            console.error('Erreur', error);
            return res.status(500).json({ success: false, message: 'Erreur interne' });
        }
    }

    static async getClasse(req: Request, res: Response): Promise<Response> {
        let options: FindOptions<InferAttributes<Classe>> = {
            where: { id: req.params.id },
            include: [
                { association: Classe.associations.niveauEtude },
                { association: Classe.associations.parcours },
                { association: Classe.associations.etablissement }
            ]
        }

        try {
            const classe: Classe | null = await Classe.findOne(options);

            if (classe == null)
                return res.status(404).json({ success: false, message: "Classe non trouvée" });

            return res.status(200).send(classe);
        } catch (error) {
            console.error('Erreur', error);
            return res.status(500).json({ success: false, message: 'Erreur interne' });
        }
    }

    static async createClasse(req: Request, res: Response): Promise<Response | null> {

        if ((req as any).utilisateurRole == RolesUtilisateur.APPRENANT) {
            return res.status(403).json({ success: false })
        }

        let existing: Classe | null = await Classe.findOne({ where: { libelle: req.body.libelle } });

        if (existing != null) {
            return res.status(400).json({ success: false, alreadyExists: true });
        }
        else {
            let classe: Classe = new Classe();
            classe.libelle = req.body.libelle
            classe.description = req.body.description
            classe.option = req.body.option ?? null
            classe.niveauEtudeId = req.body.niveauEtudeId || null
            classe.parcoursId = req.body.parcoursId || null
            const etablissementId = Number(req.body.etablissementId ?? req.etablissementId)
            classe.etablissementId = Number.isSafeInteger(etablissementId) && etablissementId > 0
                ? etablissementId
                : null

            await classe.save()
                .then(async (classe) => {
                    const reloaded = await Classe.findByPk(classe.id, {
                        include: [
                            { association: Classe.associations.niveauEtude },
                            { association: Classe.associations.parcours },
                            { association: Classe.associations.etablissement }
                        ]
                    });

                    // Créer le squelette dossier pour chaque année académique existante
                    if (reloaded?.parcours && reloaded?.niveauEtude) {
                        try {
                            const annees = await AnneeAcademique.findAll();
                            for (const annee of annees) {
                                DossierStorageService.creerSqueletteClasse(
                                    annee,
                                    reloaded.parcours,
                                    reloaded,
                                    reloaded.niveauEtude,
                                );
                            }
                        } catch (dirError) {
                            console.error("Erreur création dossier classe:", dirError);
                        }
                    }

                    return res.status(201).send(reloaded);
                })
                .catch((error) => {
                    return res.status(400).json({ success: false, error: error });
                });
        }

        return null
    }

    static async updateClasse(req: Request, res: Response): Promise<Response | null> {
        let options: FindOptions<InferAttributes<Classe>> = {}
        if ((req as any).utilisateurRole == RolesUtilisateur.APPRENANT) {
            return res.status(403).json({ success: false })
        }
        else if ((req as any).utilisateurRole == RolesUtilisateur.INSTITUTION || (req as any).utilisateurRole == RolesUtilisateur.ADMIN) {
            options = { where: { id: req.params.id } }
        }

        let classe: Classe | null = await Classe.findOne(options);
        if (classe != null) {

            await classe.update({
                libelle: req.body.libelle,
                description: req.body.description,
                option: req.body.option ?? null,
                niveauEtudeId: req.body.niveauEtudeId || null,
                parcoursId: req.body.parcoursId || null,
                etablissementId: req.body.etablissementId !== undefined
                    ? req.body.etablissementId
                    : classe.etablissementId,
            })
                .then(async () => {
                    const reloaded = await Classe.findByPk(classe!.id, {
                        include: [
                            { association: Classe.associations.niveauEtude },
                            { association: Classe.associations.parcours },
                            { association: Classe.associations.etablissement }
                        ]
                    });
                    return res.status(200).send(reloaded);
                })
                .catch((error) => {
                    return res.status(400).json({ success: false, error: error });
                });
        }
        else {
            return res.status(404).json({ success: false, message: "Classe non trouvée" });
        }

        return null
    }

    static async deleteClasse(req: Request, res: Response): Promise<Response | null> {
        let options: FindOptions<InferAttributes<Classe>> = {}
        if ((req as any).utilisateurRole == RolesUtilisateur.APPRENANT) {
            return res.status(403).json({ success: false })
        }
        else if ((req as any).utilisateurRole == RolesUtilisateur.INSTITUTION || (req as any).utilisateurRole == RolesUtilisateur.ADMIN) {
            options = { where: { id: req.params.id } }
        }

        let classe: Classe | null = await Classe.findOne({ where: { id: req.params.id } });
        if (classe) {
            await classe.destroy()
                .then(() => {
                    return res.status(200).json({ success: true, message: "Classe supprimée" });
                })
                .catch((error) => {
                    console.error('Erreur', error);
                    return res.status(500).json({ success: false, message: 'Erreur interne' });
                });
        }
        else {
            return res.status(404).json({ success: false, message: "Classe non trouvée" });
        }

        return null
    }

    static async getCount(req: Request, res: Response): Promise<Response | null> {
        let options: CountOptions<InferAttributes<Classe>> = {}

        if ((req as any).utilisateurRole == RolesUtilisateur.APPRENANT) {
            return res.status(403).json({ success: false })
        }

        await Classe.count(options)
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