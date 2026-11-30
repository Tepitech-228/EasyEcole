import express from "express"
import multer from "multer"
import * as path from "path"
import * as fs from "fs"
import { customAlphabet } from "nanoid"
import Authenticate from "../../../core/middlewares/Authenticate"
import CheckPermission from "../../../core/middlewares/CheckPermission"

import ExcelController from "../controllers/ExcelController"

const router = express.Router()

// Protéger TOUTES les routes Excel
router.use([Authenticate, CheckPermission('excel.import.export')]);

// Configuration Multer pour les fichiers Excel
const storage = multer.diskStorage({
    destination: (req, file, callback) => {
        const dir = "public/excel/"
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true })
        }
        callback(null, dir)
    },
    filename: (req, file, callback) => {
        const uniqueSuffix = Date.now() + path.extname(file.originalname)
        const nanoid = customAlphabet("1234567890abcdef", 30)
        callback(null, nanoid() + "_" + uniqueSuffix)
    },
})

const upload = multer({
    storage,
    fileFilter: (req, file, callback) => {
        const allowed = [".xlsx", ".xls", ".docx"]
        const ext = path.extname(file.originalname).toLowerCase()
        if (allowed.includes(ext)) {
            callback(null, true)
        } else {
            callback(new Error("Seuls les fichiers Excel (.xlsx, .xls) ou Word (.docx) sont acceptés"))
        }
    },
})

// ========================================================================
//  UE (COURS)
// ========================================================================

/**
 * @openapi
 * /inscription/excel/ue/template:
 *   get:
 *     tags: [Excel Import/Export]
 *     summary: Télécharger le template Excel pour l'import des UE
 */
router.get("/ue/template", ExcelController.downloadUeTemplate)
router.get("/ue/template-word", ExcelController.exportUeWord)

/**
 * @openapi
 * /inscription/excel/ue/import:
 *   post:
 *     tags: [Excel Import/Export]
 *     summary: Importer des UE depuis un fichier Excel
 */
router.post("/ue/import", upload.single("fichier"), ExcelController.importUe)
router.post("/ue/import-async", upload.single("fichier"), ExcelController.importUeAsync)

/**
 * @openapi
 * /inscription/excel/ue/export:
 *   get:
 *     tags: [Excel Import/Export]
 *     summary: Exporter toutes les UE au format Excel
 */
router.get("/ue/export", ExcelController.exportUe)
router.get("/ue/export-word", ExcelController.exportUeWord)

// ========================================================================
//  ENSEIGNANTS
// ========================================================================

/**
 * @openapi
 * /inscription/excel/enseignants/template:
 *   get:
 *     tags: [Excel Import/Export]
 *     summary: Télécharger le template Excel pour l'import des enseignants
 */
router.get("/enseignants/template", ExcelController.downloadEnseignantTemplate)

/**
 * @openapi
 * /inscription/excel/enseignants/template-word:
 *   get:
 *     tags: [Excel Import/Export]
 *     summary: Télécharger le template Word pour l'import des enseignants
 */
router.get("/enseignants/template-word", ExcelController.downloadEnseignantWordTemplate)

/**
 * @openapi
 * /inscription/excel/enseignants/import:
 *   post:
 *     tags: [Excel Import/Export]
 *     summary: Importer des enseignants depuis un fichier Excel
 */
router.post("/enseignants/import", upload.single("fichier"), ExcelController.importEnseignants)
router.post("/enseignants/import-async", upload.single("fichier"), ExcelController.importEnseignantsAsync)

/**
 * @openapi
 * /inscription/excel/enseignants/export:
 *   get:
 *     tags: [Excel Import/Export]
 *     summary: Exporter tous les enseignants au format Excel
 */
router.get("/enseignants/export", ExcelController.exportEnseignants)

// ========================================================================
//  APPRENANTS
// ========================================================================

/**
 * @openapi
 * /inscription/excel/apprenants/template:
 *   get:
 *     tags: [Excel Import/Export]
 *     summary: Télécharger le template Excel pour l'import des apprenants
 */
router.get("/apprenants/template", ExcelController.downloadApprenantTemplate)

/**
 * @openapi
 * /inscription/excel/apprenants/template/migration:
 *   get:
 *     tags: [Excel Import/Export]
 *     summary: Télécharger un modèle vierge de migration complet avec les cinq onglets
 */
router.get("/apprenants/template/migration", ExcelController.downloadApprenantsMigrationTemplate)

/**
 * @openapi
 * /inscription/excel/apprenants/template-word:
 *   get:
 *     tags: [Excel Import/Export]
 *     summary: Télécharger le template Word pour l'import des apprenants
 */
router.get("/apprenants/template-word", ExcelController.downloadApprenantWordTemplate)

/**
 * @openapi
 * /inscription/excel/apprenants/import:
 *   post:
 *     tags: [Excel Import/Export]
 *     summary: Importer des apprenants (avec création automatique de demande d'inscription)
 */
router.post("/apprenants/import", upload.single("fichier"), ExcelController.importApprenants)

/**
 * @openapi
 * /inscription/excel/apprenants/import/migration:
 *   post:
 *     tags: [Excel Import/Export]
 *     summary: "Importer une migration complète depuis les feuilles Identité, Cursus, Finance, Notes et Enseignants_Cours"
 */
router.post("/apprenants/import/migration", upload.single("fichier"), ExcelController.importApprenantsMigration)

/**
 * @openapi
 * /inscription/excel/apprenants/export:
 *   get:
 *     tags: [Excel Import/Export]
 *     summary: Exporter tous les apprenants au format Excel
 */
router.get("/apprenants/export", ExcelController.exportApprenants)

/**
 * @openapi
 * /inscription/excel/apprenants/export/filtres:
 *   get:
 *     tags: [Excel Import/Export]
 *     summary: Exporter les apprenants filtrés (parcoursId, filiereId, anneeAcademiqueId, salleId, niveauId, classeId)
 */
router.get("/apprenants/export/filtres", ExcelController.exportApprenantsFiltres)

/**
 * @openapi
 * /inscription/excel/apprenants/export/migration:
 *   get:
 *     tags: [Excel Import/Export]
 *     summary: Exporter tous les apprenants pour migration (feuilles Identité, Cursus, Finance)
 */
router.get("/apprenants/export/migration", ExcelController.exportApprenantsComplet)

// ========================================================================
//  ENSEIGNANTS — Export filtré
// ========================================================================

/**
 * @openapi
 * /inscription/excel/enseignants/export/filtres:
 *   get:
 *     tags: [Excel Import/Export]
 *     summary: Exporter les enseignants filtrés (filiereId, coursId, anneeAcademiqueId)
 */
router.get("/enseignants/export/filtres", ExcelController.exportEnseignantsFiltres)

// ========================================================================
//  UTILISATEURS PAR RÔLE — Template / Import / Export
// ========================================================================

/**
 * @openapi
 * /inscription/excel/utilisateurs/template:
 *   get:
 *     tags: [Excel Import/Export]
 *     summary: Télécharger le template Excel pour l'import d'utilisateurs par rôle
 *     parameters:
 *       - in: query
 *         name: role
 *         schema: { type: string }
 *         description: Rôle ciblé (institution, caissier_banque, ressources_humaines, cabinet_comptable, admin, parent, enseignant, apprenant...)
 */
router.get("/utilisateurs/template", ExcelController.downloadUtilisateurTemplate)

/**
 * @openapi
 * /inscription/excel/utilisateurs/template-word:
 *   get:
 *     tags: [Excel Import/Export]
 *     summary: Télécharger le template Word pour l'import d'utilisateurs par rôle
 *     parameters:
 *       - in: query
 *         name: role
 *         schema: { type: string }
 *         description: Rôle ciblé (institution, caissier_banque, ressources_humaines, cabinet_comptable, admin, parent, enseignant, apprenant...)
 */
router.get("/utilisateurs/template-word", ExcelController.downloadUtilisateurWordTemplate)

/**
 * @openapi
 * /inscription/excel/utilisateurs/import:
 *   post:
 *     tags: [Excel Import/Export]
 *     summary: Importer des utilisateurs par rôle (création automatique des comptes)
 */
router.post("/utilisateurs/import", upload.single("fichier"), ExcelController.importUtilisateursParRole)

/**
 * @openapi
 * /inscription/excel/utilisateurs/export:
 *   get:
 *     tags: [Excel Import/Export]
 *     summary: Exporter les utilisateurs en Excel ou Word, filtrés par rôle/site
 */
router.get("/utilisateurs/export", ExcelController.exportUtilisateursParRole)

export default router
