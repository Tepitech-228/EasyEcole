import express from "express";
import multer from "multer";
import Authenticate from "../../../core/middlewares/Authenticate";
import ExternalIntegrationController from "../controllers/ExternalIntegrationController";

const router = express.Router();
const receivePartnerPhoto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
}).single("partnerPhoto");

const parsePartnerPhoto: express.RequestHandler = (req, res, next) => {
  receivePartnerPhoto(req, res, (error) => {
    if (!error) {
      next();
      return;
    }
    if (error instanceof multer.MulterError) {
      res.status(400).json({
        success: false,
        message: error.code === "LIMIT_FILE_SIZE"
          ? "La photo ne doit pas dépasser 2 Mo."
          : "Le fichier photo est invalide.",
      });
      return;
    }
    next(error);
  });
};

router
  .get("/scopes", [Authenticate], ExternalIntegrationController.listScopes)
  .get("/routes", [Authenticate], ExternalIntegrationController.listRoutes)
  .get("/applications", [Authenticate], ExternalIntegrationController.listApplications)
  .post("/applications", [Authenticate, parsePartnerPhoto], ExternalIntegrationController.createApplication)
  .put("/applications/:id", [Authenticate], ExternalIntegrationController.updateApplication)
  .post("/applications/:id/rotate-password", [Authenticate], ExternalIntegrationController.rotatePartnerPassword)
  .post("/applications/:id/rotate-secret", [Authenticate], ExternalIntegrationController.rotateSecret)
  .get("/applications/:id/route-keys", [Authenticate], ExternalIntegrationController.listRouteKeys)
  .post("/applications/:id/route-keys/:routeKeyId/rotate", [Authenticate], ExternalIntegrationController.rotateRouteKey)
  .get("/deliveries", [Authenticate], ExternalIntegrationController.listDeliveries)
  .get("/deliveries/:applicationId", [Authenticate], ExternalIntegrationController.listDeliveries)
  .get("/audit", [Authenticate], ExternalIntegrationController.listAudit);

export default router;
