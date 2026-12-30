import { Request, Response } from "express";
import { RhPeriodePaie } from "../models/RhPeriodePaie";
import { RhBulletinPaie } from "../models/RhBulletinPaie";
import { RhPaieService } from "../services/RhPaieService";

export default class RhPeriodePaieController {

  static async getAll(req: Request, res: Response): Promise<Response> {
    try {
      const data = await RhPeriodePaie.findAll({ order: [['annee', 'DESC'], ['mois', 'DESC']] });
      return res.status(200).send(data);
    } catch (error) {
      return res.status(500).json({ success: false, error });
    }
  }

  static async get(req: Request, res: Response): Promise<Response> {
    try {
      const data = await RhPeriodePaie.findOne({ where: { id: req.params.id }, include: [{ association: RhPeriodePaie.associations.bulletinsPaie, include: [RhBulletinPaie.associations.employe] }] });
      if (!data) return res.status(404).json({ success: false, message: "Période de paie non trouvée" });
      return res.status(200).send(data);
    } catch (error) {
      return res.status(500).json({ success: false, error });
    }
  }

  static async create(req: Request, res: Response): Promise<Response> {
    try {
      const existing = await RhPeriodePaie.findOne({ where: { mois: req.body.mois, annee: req.body.annee } });
      if (existing) return res.status(400).json({ success: false, message: "Cette période existe déjà" });
      const data = await RhPeriodePaie.create(req.body);
      return res.status(201).send(data);
    } catch (error) {
      return res.status(400).json({ success: false, error });
    }
  }

  static async update(req: Request, res: Response): Promise<Response> {
    try {
      const data = await RhPeriodePaie.findByPk(req.params.id);
      if (!data) return res.status(404).json({ success: false, message: "Période de paie non trouvée" });
      await data.update(req.body);
      return res.status(200).send(data);
    } catch (error) {
      return res.status(400).json({ success: false, error });
    }
  }

  static async delete(req: Request, res: Response): Promise<Response> {
    try {
      const data = await RhPeriodePaie.findByPk(req.params.id);
      if (!data) return res.status(404).json({ success: false, message: "Période de paie non trouvée" });
      await data.destroy();
      return res.status(200).json({ success: true, message: "Période de paie supprimée" });
    } catch (error) {
      return res.status(500).json({ success: false, error });
    }
  }

  static async genererBulletins(req: Request, res: Response): Promise<Response> {
    try {
      const periode = await RhPeriodePaie.findByPk(req.params.id);
      if (!periode) return res.status(404).json({ success: false, message: "Période non trouvée" });
      if (periode.statut === 'verrouillée') return res.status(400).json({ success: false, message: "Période verrouillée" });

      // Génération idempotente et transactionnelle via RhPaieService.
      const population = req.query.population;
      if (population !== undefined && population !== "personnel" && population !== "enseignants") {
        return res.status(400).json({ success: false, message: "La population doit être 'personnel' ou 'enseignants'." });
      }
      const resultat = await RhPaieService.genererBulletinsPourPeriode(
        periode,
        population as "personnel" | "enseignants" | undefined
      );
      const message = resultat.generated === 0
        ? resultat.bulletinsProteges > 0
          ? `Aucun nouveau bulletin généré : ${resultat.bulletinsProteges} bulletin(s) validé(s) ou versé(s) conservé(s).`
          : "Aucun bulletin à générer."
        : resultat.bulletinsProteges > 0
          ? `${resultat.generated} bulletin(s) généré(s) ; ${resultat.bulletinsProteges} bulletin(s) validé(s) ou versé(s) conservé(s).`
          : `${resultat.generated} bulletin(s) généré(s).`;

      return res.status(200).json({
        success: true,
        message,
        count: resultat.generated,
        bulletinsProteges: resultat.bulletinsProteges,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Erreur inattendue pendant la génération des bulletins.";
      if (message.startsWith("Aucun taux") || message.startsWith("Le taux") || message.startsWith("L’employé") || message.startsWith("Le pointage")) {
        return res.status(400).json({ success: false, message });
      }
      console.error("Erreur de génération des bulletins:", error);
      return res.status(500).json({ success: false, message });
    }
  }
}
