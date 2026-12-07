import { Request, Response } from "express";
import {
  ErreurRecouvrementConfiguration,
  RecouvrementConfigurationService,
} from "../services/RecouvrementConfigurationService";

function repondreErreur(res: Response, error: unknown): Response {
  if (error instanceof ErreurRecouvrementConfiguration) {
    return res.status(error.statusCode).json({ success: false, message: error.message });
  }
  console.error("[RecouvrementConfiguration] Erreur de traitement:", error);
  return res.status(500).json({ success: false, message: "La configuration du recouvrement a échoué." });
}

export default class RecouvrementConfigurationController {
  static async lire(_req: Request, res: Response): Promise<Response> {
    try {
      return res.status(200).json(await RecouvrementConfigurationService.lire());
    } catch (error) {
      return repondreErreur(res, error);
    }
  }

  static async enregistrer(req: Request, res: Response): Promise<Response> {
    try {
      return res.status(200).json(await RecouvrementConfigurationService.enregistrer(req.body));
    } catch (error) {
      return repondreErreur(res, error);
    }
  }
}
