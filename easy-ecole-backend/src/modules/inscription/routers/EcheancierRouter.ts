import express from "express";
import { AuthInstitution } from "../../../core/middlewares/AuthInstitution";
import EcheancierController from "../controllers/EcheancierController";
import MessageVocalController from "../controllers/MessageVocalController";
import RecouvrementConfigurationController from "../controllers/RecouvrementConfigurationController";

const router = express.Router();
const adminOnly = [AuthInstitution];

router
  .get("/recouvrement-config", adminOnly, RecouvrementConfigurationController.lire)
  .put("/recouvrement-config", adminOnly, RecouvrementConfigurationController.enregistrer)
  .get("/", adminOnly, EcheancierController.getAll)
  .post("/", adminOnly, EcheancierController.create)
  .put("/:id", adminOnly, EcheancierController.update)
  .post("/:id/dupliquer", adminOnly, EcheancierController.duplicate)
  .post("/:id/archiver", adminOnly, EcheancierController.archive)
  .post("/:id/affecter", adminOnly, EcheancierController.affecter)
  .get("/messages-vocaux", adminOnly, MessageVocalController.getAll)
  .post("/messages-vocaux", adminOnly, MessageVocalController.create)
  .put("/messages-vocaux/:id", adminOnly, MessageVocalController.update)
  .put("/diffusions/:id/resultat", MessageVocalController.reportResult);

export default router;
