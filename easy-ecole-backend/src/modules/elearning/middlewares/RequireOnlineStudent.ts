import { NextFunction, Request, Response } from "express";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import ElearningAccessService from "../services/ElearningAccessService";

export default async function RequireOnlineStudent(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void | Response> {
  if (req.utilisateurRole !== RolesUtilisateur.APPRENANT) return next();

  try {
    if (await ElearningAccessService.estEtudiantEnLigne(Number(req.utilisateurId))) {
      return next();
    }
    return res.status(403).json({
      success: false,
      message: "Le pôle E-learning est réservé aux étudiants inscrits en ligne.",
    });
  } catch (error) {
    console.error("[E-learning] Vérification du mode de formation impossible:", error);
    return res.status(500).json({
      success: false,
      message: "Impossible de vérifier l'accès au pôle E-learning.",
    });
  }
}
