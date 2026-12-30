import { Request, Response } from "express";
import { Op } from "sequelize";
import { RhEmploye } from "../models/RhEmploye";
import { Utilisateur } from "../../auth/models/Utilisateur";

const CHAMPS_AUTORISES = ['matricule', 'nom', 'prenoms', 'dateEmbauche', 'salaireBase', 'tauxHoraireNormal', 'tauxHoraireSupplementaire', 'niveauProfessionnel', 'qualification', 'grilleSalariale', 'numeroFiscal', 'tauxFiscal', 'numeroCompte', 'banque', 'statut', 'departementId', 'posteId', 'typeContratId', 'utilisateurId'];

const extraireChamps = (o: Record<string, unknown>): any =>
    Object.fromEntries(CHAMPS_AUTORISES.filter(k => o[k] !== undefined).map(k => [k, o[k]]));

export default class RhEmployeController {

  static async getAll(req: Request, res: Response): Promise<Response> {
    try {
      const data = await RhEmploye.findAll({ include: [RhEmploye.associations.poste, RhEmploye.associations.departement, RhEmploye.associations.typeContrat] });
      const utilisateurIds = data.map(employe => Number(employe.utilisateurId));
      const utilisateurs = utilisateurIds.length
        ? await Utilisateur.findAll({
          where: { id: { [Op.in]: utilisateurIds } },
          attributes: ["id", "nom", "prenoms"]
        })
        : [];
      const utilisateursParId = new Map(utilisateurs.map(utilisateur => [Number(utilisateur.id), utilisateur]));
      return res.status(200).send(data.map(employe => {
        const utilisateur = utilisateursParId.get(Number(employe.utilisateurId));
        return {
          ...employe.toJSON(),
          nom: employe.nom || utilisateur?.nom || "",
          prenoms: employe.prenoms || utilisateur?.prenoms || ""
        };
      }));
    } catch (error) {
      console.error(error);
      return res.status(500).json({ success: false, message: 'Erreur interne serveur' });
    }
  }

  static async get(req: Request, res: Response): Promise<Response> {
    try {
      const data = await RhEmploye.findOne({ where: { id: req.params.id }, include: [RhEmploye.associations.poste, RhEmploye.associations.departement, RhEmploye.associations.typeContrat] });
      if (!data) return res.status(404).json({ success: false, message: "Employé non trouvé" });
      return res.status(200).send(data);
    } catch (error) {
      console.error(error);
      return res.status(500).json({ success: false, message: 'Erreur interne serveur' });
    }
  }

  static async create(req: Request, res: Response): Promise<Response> {
    try {
      // Matricule auto-généré si non saisi (plus de saisie manuelle obligatoire)
      const champs = extraireChamps(req.body);
      if (!champs.matricule) {
        const year = new Date().getFullYear();
        const count = await RhEmploye.count();
        let candidate = `EMP-${year}-${String(count + 1).padStart(4, '0')}`;
        for (let attempt = 0; attempt < 5; attempt++) {
          const exists = await RhEmploye.findOne({ where: { matricule: candidate } as any });
          if (!exists) break;
          candidate = `EMP-${year}-${String(count + 1 + attempt + 1).padStart(4, '0')}`;
        }
        champs.matricule = candidate;
      }
      const data = await RhEmploye.create(champs);
      return res.status(201).send(data);
    } catch (error) {
      console.error(error);
      return res.status(400).json({ success: false, message: 'Erreur interne serveur' });
    }
  }

  static async update(req: Request, res: Response): Promise<Response> {
    for (const field of ['tauxHoraireNormal', 'tauxHoraireSupplementaire']) {
      if (req.body[field] === undefined) continue;
      const value = Number(req.body[field]);
      if (!Number.isFinite(value) || value < 0) {
        return res.status(400).json({ success: false, message: "Les taux horaires doivent être des montants positifs ou nuls." });
      }
      req.body[field] = value;
    }
    try {
      const data = await RhEmploye.findByPk(req.params.id);
      if (!data) return res.status(404).json({ success: false, message: "Employé non trouvé" });
      await data.update(extraireChamps(req.body));
      return res.status(200).send(data);
    } catch (error) {
      console.error(error);
      return res.status(400).json({ success: false, message: 'Erreur interne serveur' });
    }
  }

  static async delete(req: Request, res: Response): Promise<Response> {
    try {
      const data = await RhEmploye.findByPk(req.params.id);
      if (!data) return res.status(404).json({ success: false, message: "Employé non trouvé" });
      await data.destroy();
      return res.status(200).json({ success: true, message: "Employé supprimé" });
    } catch (error) {
      console.error('Erreur suppression employé:', error);
      return res.status(500).json({ success: false, message: 'Erreur interne serveur' });
    }
  }

  static async getCount(req: Request, res: Response): Promise<Response> {
    try {
      const count = await RhEmploye.count();
      return res.status(200).json({ success: true, count });
    } catch (error) {
      console.error('Erreur comptage employés:', error);
      return res.status(500).json({ success: false, message: 'Erreur interne serveur' });
    }
  }
}
