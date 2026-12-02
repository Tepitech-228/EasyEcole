import { Request, Response } from "express";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { DiffusionVocale } from "../models/DiffusionVocale";
import { MessageVocalService, ErreurMessageVocal } from "../services/MessageVocalService";

const ROLES_POINTAGE_SCAN = [
  RolesUtilisateur.ENSEIGNANT,
  RolesUtilisateur.INSTITUTION,
  RolesUtilisateur.ADMIN,
  RolesUtilisateur.RESSOURCES_HUMAINES,
  RolesUtilisateur.PERSONNEL_ADMINISTRATIF,
  RolesUtilisateur.SECRETAIRE,
  RolesUtilisateur.CAISSIER_BANQUE,
  RolesUtilisateur.SURVEILLANT,
  RolesUtilisateur.COMITE_ORIENTATION,
  RolesUtilisateur.CABINET_COMPTABLE,
  RolesUtilisateur.ESA_COMPTA,
];

function idParam(value: string): number | null {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function respondError(req: Request, res: Response, error: unknown): Response {
  if (error instanceof ErreurMessageVocal) {
    return res.status(error.statusCode).json({ success: false, message: error.message });
  }
  console.error("[MessageVocal] Erreur de traitement:", error);
  return res.status(500).json({ success: false, message: "L’opération sur le message vocal a échoué." });
}

export default class MessageVocalController {
  static async getAll(req: Request, res: Response): Promise<Response> {
    if (req.utilisateurRole !== RolesUtilisateur.ADMIN && req.utilisateurRole !== RolesUtilisateur.INSTITUTION) {
      return res.status(403).json({ success: false, message: "Accès réservé à l’administration." });
    }
    try {
      return res.status(200).json(await MessageVocalService.lister());
    } catch (error) {
      return respondError(req, res, error);
    }
  }

  static async create(req: Request, res: Response): Promise<Response> {
    try {
      const message = await MessageVocalService.enregistrer(
        req.body,
        Number(req.utilisateurId) || null,
      );
      return res.status(201).json(message);
    } catch (error) {
      return respondError(req, res, error);
    }
  }

  static async update(req: Request, res: Response): Promise<Response> {
    const id = idParam(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: "Identifiant de message invalide." });
    try {
      return res.status(200).json(await MessageVocalService.enregistrer(
        req.body,
        Number(req.utilisateurId) || null,
        id,
      ));
    } catch (error) {
      return respondError(req, res, error);
    }
  }

  static async reportResult(req: Request, res: Response): Promise<Response> {
    if (!ROLES_POINTAGE_SCAN.includes(req.utilisateurRole as RolesUtilisateur)) {
      return res.status(403).json({ success: false, message: "Rôle non autorisé à transmettre le résultat d’un pointage." });
    }
    const id = idParam(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: "Identifiant de diffusion invalide." });
    const statut = req.body?.statut;
    const erreur = typeof req.body?.erreur === "string" ? req.body.erreur.trim().slice(0, 1000) : null;
    if (statut !== "diffuse" && statut !== "echec") {
      return res.status(400).json({ success: false, message: "Résultat de diffusion invalide." });
    }
    if (statut === "echec" && !erreur) {
      return res.status(400).json({ success: false, message: "Le motif de l’échec est obligatoire." });
    }
    try {
      const diffusion = await DiffusionVocale.findByPk(id, {
        include: [{ association: DiffusionVocale.associations.dossierEtudiant, attributes: ["etablissementId"] }],
      });
      if (!diffusion) return res.status(404).json({ success: false, message: "Diffusion vocale introuvable." });
      if (![RolesUtilisateur.ADMIN, RolesUtilisateur.INSTITUTION].includes(req.utilisateurRole as RolesUtilisateur)
        && Number(diffusion.dossierEtudiant?.etablissementId) !== Number(req.etablissementId)) {
        return res.status(403).json({ success: false, message: "Cette diffusion ne relève pas de votre site." });
      }
      const updated = await MessageVocalService.enregistrerResultat(id, statut, statut === "echec" ? erreur : null);
      return res.status(200).json({ success: true, statut: updated.statut });
    } catch (error) {
      return respondError(req, res, error);
    }
  }
}
