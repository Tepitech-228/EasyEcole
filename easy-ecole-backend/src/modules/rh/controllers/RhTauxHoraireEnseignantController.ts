import { Op } from "sequelize";
import { Request, Response } from "express";
import { RhTauxHoraireEnseignant } from "../models/RhTauxHoraireEnseignant";
import { RhEmploye } from "../models/RhEmploye";
import { NiveauEtude } from "../../inscription/models/NiveauEtude";
import { Enseignant } from "../../auth/models/Enseignant";

export default class RhTauxHoraireEnseignantController {
  static async getAll(_req: Request, res: Response): Promise<Response> {
    try {
      return res.status(200).send(await RhTauxHoraireEnseignant.findAll({
        where: { niveauProfesseur: { [Op.ne]: null } },
        order: [["niveauProfesseur", "ASC"], ["niveauEtudeId", "ASC"]],
      }));
    } catch (error) {
      console.error("Erreur de lecture des taux enseignants:", error);
      return res.status(500).json({ success: false, message: "Les taux enseignants n’ont pas pu être chargés." });
    }
  }

  static async getOptions(_req: Request, res: Response): Promise<Response> {
    try {
      const [niveaux, employes] = await Promise.all([
        NiveauEtude.findAll({ attributes: ["id", "libelle"], order: [["libelle", "ASC"]] }),
        RhEmploye.findAll({ where: { statut: "actif" }, attributes: ["utilisateurId", "nom", "prenoms"] }),
      ]);
      const utilisateurIds = employes.map(employe => Number(employe.utilisateurId));
      const enseignants = utilisateurIds.length
        ? await Enseignant.findAll({
          where: { utilisateurId: { [Op.in]: utilisateurIds } },
          attributes: ["utilisateurId", "plusHautDiplome", "nifOtr"],
          include: [{
            association: Enseignant.associations.utilisateur,
            attributes: ["nom", "prenoms"],
            required: true
          }]
        })
        : [];
      return res.status(200).json({
        niveaux,
        enseignantUtilisateurIds: enseignants.map(enseignant => Number(enseignant.utilisateurId)),
        enseignants: enseignants.map(enseignant => ({
          utilisateurId: Number(enseignant.utilisateurId),
          nom: enseignant.utilisateur?.nom || "",
          prenoms: enseignant.utilisateur?.prenoms || "",
          plusHautDiplome: enseignant.plusHautDiplome || "",
          nifFourni: Boolean(String(enseignant.nifOtr || "").trim()),
        })),
        niveauxProfesseur: Array.from(new Set(
          enseignants.map(enseignant => String(enseignant.plusHautDiplome || "").trim()).filter(Boolean)
        )).sort((a, b) => a.localeCompare(b, "fr")),
      });
    } catch (error) {
      console.error("Erreur de chargement des options de taux enseignants:", error);
      return res.status(500).json({ success: false, message: "Les options des taux enseignants n’ont pas pu être chargées." });
    }
  }

  static async save(req: Request, res: Response): Promise<Response> {
    const niveauEtudeId = Number(req.body.niveauEtudeId);
    const niveauProfesseur = typeof req.body.niveauProfesseur === "string" ? req.body.niveauProfesseur.trim() : "";
    const tauxHoraire = Number(req.body.tauxHoraire);
    if (
      !Number.isSafeInteger(niveauEtudeId) || niveauEtudeId <= 0
      || niveauProfesseur.length === 0 || niveauProfesseur.length > 150
      || !Number.isFinite(tauxHoraire) || tauxHoraire <= 0
    ) {
      return res.status(400).json({ success: false, message: "Le diplôme du professeur, le niveau de la classe et le taux horaire sont obligatoires et doivent être valides." });
    }
    try {
      const niveau = await NiveauEtude.findByPk(niveauEtudeId);
      if (!niveau) return res.status(400).json({ success: false, message: "Le niveau de la classe sélectionné n’existe pas." });
      const where = { niveauEtudeId, niveauProfesseur, enseignantId: null, coursId: null };
      const existing = await RhTauxHoraireEnseignant.findOne({ where });
      if (existing) {
        await existing.update({ tauxHoraire });
        return res.status(200).send(existing);
      }
      return res.status(201).send(await RhTauxHoraireEnseignant.create({ ...where, tauxHoraire }));
    } catch (error) {
      console.error("Erreur d’enregistrement du taux enseignant:", error);
      return res.status(500).json({ success: false, message: "Le taux horaire n’a pas pu être enregistré." });
    }
  }

  static async delete(req: Request, res: Response): Promise<Response> {
    try {
      const taux = await RhTauxHoraireEnseignant.findByPk(req.params.id);
      if (!taux) return res.status(404).json({ success: false, message: "Taux horaire non trouvé." });
      await taux.destroy();
      return res.status(200).json({ success: true });
    } catch (error) {
      console.error("Erreur de suppression du taux enseignant:", error);
      return res.status(500).json({ success: false, message: "Le taux horaire n’a pas pu être supprimé." });
    }
  }
}
