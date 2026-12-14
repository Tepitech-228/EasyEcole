import { Request, Response, NextFunction } from "express";
import { RolesUtilisateur } from "../enums/RolesUtilisateur";

export const RequireSecretaire = (req: Request, res: Response, next: NextFunction): Response | void => {
  if ((req as any).utilisateurRole !== RolesUtilisateur.SECRETAIRE) {
    return res.status(403).json({
      success: false,
      code: 'SECRETARIAT_FORBIDDEN',
      message: 'Accès réservé au secrétariat'
    });
  }
  return next();
};
