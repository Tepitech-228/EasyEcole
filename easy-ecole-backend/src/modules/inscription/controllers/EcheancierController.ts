import { Request, Response } from "express";
import { Echeancier } from "../models/Echeancier";
import { EcheancierService, ErreurEcheancier } from "../services/EcheancierService";

function idParam(value: string): number | null {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function erreur(req: Request, res: Response, error: unknown): Response {
  if (error instanceof ErreurEcheancier) {
    return res.status(error.statusCode).json({ success: false, message: error.message });
  }
  console.error("[Echeancier] Erreur de traitement:", error);
  return res.status(500).json({ success: false, message: "L’opération sur l’échéancier a échoué." });
}

export default class EcheancierController {
  static async getAll(_req: Request, res: Response): Promise<Response> {
    try {
      return res.status(200).json(await EcheancierService.lister());
    } catch (error) {
      return erreur(_req, res, error);
    }
  }

  static async create(req: Request, res: Response): Promise<Response> {
    try {
      const echeancier = await EcheancierService.creer(req.body, Number((req as any).utilisateurId) || null);
      return res.status(201).json(echeancier);
    } catch (error) {
      return erreur(req, res, error);
    }
  }

  static async update(req: Request, res: Response): Promise<Response> {
    const id = idParam(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: "Identifiant d’échéancier invalide." });
    try {
      return res.status(200).json(await EcheancierService.modifier(id, req.body, Number((req as any).utilisateurId) || null));
    } catch (error) {
      return erreur(req, res, error);
    }
  }

  static async duplicate(req: Request, res: Response): Promise<Response> {
    const id = idParam(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: "Identifiant d’échéancier invalide." });
    try {
      return res.status(201).json(await EcheancierService.dupliquer(id, Number((req as any).utilisateurId) || null));
    } catch (error) {
      return erreur(req, res, error);
    }
  }

  static async archive(req: Request, res: Response): Promise<Response> {
    const id = idParam(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: "Identifiant d’échéancier invalide." });
    try {
      const echeancier = await Echeancier.findByPk(id);
      if (!echeancier) return res.status(404).json({ success: false, message: "Échéancier introuvable." });
      if (echeancier.statut !== "archive") await echeancier.update({ statut: "archive" });
      return res.status(200).json(echeancier);
    } catch (error) {
      return erreur(req, res, error);
    }
  }

  static async affecter(req: Request, res: Response): Promise<Response> {
    const id = idParam(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: "Identifiant d’échéancier invalide." });
    try {
      return res.status(200).json(await EcheancierService.affecter(id, Number((req as any).utilisateurId) || null));
    } catch (error) {
      return erreur(req, res, error);
    }
  }
}
