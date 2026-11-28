import express from "express";
import rateLimit from "express-rate-limit";
import ExternalIntegrationController from "../controllers/ExternalIntegrationController";
import { requireExternalScope } from "../middlewares/ExternalIntegrationMiddleware";

const router = express.Router();
const partnerLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: "LOGIN_RATE_LIMITED", message: "Trop de tentatives de connexion. Réessayez plus tard." },
  },
});

router
  .post("/partner/login", partnerLoginLimiter, ExternalIntegrationController.loginPartner)
  .get("/external/v1/health", requireExternalScope("etudiants:read"), ExternalIntegrationController.externalHealth)
  .get("/external/v1/etudiants", requireExternalScope("etudiants:read"), ExternalIntegrationController.listStudents);

export default router;
