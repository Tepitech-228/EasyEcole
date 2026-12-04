import express from "express";
import Authenticate from "../../core/middlewares/Authenticate";
import SanteController from "./controllers/SanteController";

const router = express.Router();

router
  .use(Authenticate)
  .get("/annees-academiques", SanteController.getAcademicYears)
  .get("/dossiers", SanteController.listStudents)
  .post("/dossiers", SanteController.createDossier)
  .get("/dossiers/:id", SanteController.getDossier)
  .put("/dossiers/:id", SanteController.updateDossier)
  .post("/dossiers/:id/consultations", SanteController.addConsultation)
  .post("/dossiers/:id/vaccinations", SanteController.addVaccination)
  .get("/rapports/annuel", SanteController.getAnnualReport)
  .get("/mes-suivis", SanteController.getMySummaries);

export default router;
