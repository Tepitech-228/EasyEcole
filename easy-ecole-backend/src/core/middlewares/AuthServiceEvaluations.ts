import { Request, Response } from "express";
import { RolesUtilisateur } from "../enums/RolesUtilisateur";

export const AuthServiceEvaluations = (req: Request, res: Response, next: Function) => {
  if (
    req.utilisateurRole === RolesUtilisateur.SERVICE_EVALUATIONS
    || req.utilisateurRole === RolesUtilisateur.ADMIN
  ) {
    return next();
  }
  return res.status(403).json({
    success: false,
    message: "Action réservée au Service Évaluations"
  });
};
