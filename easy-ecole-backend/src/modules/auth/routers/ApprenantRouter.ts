import express from "express"
import multer from "multer";
import * as fs from "fs"
import * as path from "path"
import { customAlphabet } from 'nanoid'

import ApprenantController from "../controllers/ApprenantController"
import { AuthInstitution } from "../../../core/middlewares/AuthInstitution";
import Authenticate from "../../../core/middlewares/Authenticate";
import CheckPermission from "../../../core/middlewares/CheckPermission";
import { normaliserImages } from "../../../core/helpers/NormaliserImage";

const router = express.Router()
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.heic', '.heif'])
const ALLOWED_MIME_TYPES = new Set([
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    'image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence',
    'application/octet-stream', '',
])
const storage = multer.diskStorage({
    destination: (req, file, callback) => {
        const dir: string = "public/auth/apprenants/photos/"
        if(!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true })
        }

        callback(null, dir)
    },
    filename: (req, file, callback) => {
        const nanoid = customAlphabet('1234567890abcdef', 50)
        const ext = file.mimetype === 'image/jpeg' ? '.jpg' : `.${file.mimetype.split('/')[1]}`
        callback(null, nanoid() + ext)
    },
})
const upload = multer({
    storage,
    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase()
        const mime = (file.mimetype || '').toLowerCase()
        cb(null, ALLOWED_EXTENSIONS.has(ext) && ALLOWED_MIME_TYPES.has(mime))
    },
    // 20 Mo pour accepter les photos HEIC d'iPhone ; la photo est ensuite
    // redimensionnée côté serveur (1200 px, JPEG) avant stockage.
    limits: { fileSize: 20 * 1024 * 1024 },
})

/**
 * @openapi
 * /auth/apprenants:
 *   get:
 *     tags: [Apprenants]
 *     summary: Liste tous les apprenants
 *     responses:
 *       200:
 *         description: Liste des apprenants
 */
router
    .get('/', [Authenticate], ApprenantController.getAllApprenants)
    .post('/', [AuthInstitution], ApprenantController.createApprenant)
    /**
     * @openapi
     * /auth/apprenants/{id}:
     *   get:
     *     tags: [Apprenants]
     *     summary: Obtenir un apprenant par ID
     *     parameters:
     *       - in: path
     *         name: id
     *         required: true
     *         schema:
     *           type: string
     *     responses:
     *       200:
     *         description: Apprenant trouvé
     *       404:
     *         description: Apprenant non trouvé
     */
    .get('/:id', [Authenticate], ApprenantController.getApprenant)
    /**
     * @openapi
     * /auth/apprenants:
     *   put:
     *     tags: [Apprenants]
     *     summary: Mettre à jour un apprenant
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             properties:
     *               id:
     *                 type: string
     *               nom:
     *                 type: string
     *               prenom:
     *                 type: string
     *     responses:
     *       200:
     *         description: Apprenant mis à jour
     */
    .put('/', [Authenticate], ApprenantController.updateApprenant)
    /**
     * @openapi
     * /auth/apprenants/photo:
     *   put:
     *     tags: [Apprenants]
     *     summary: Mettre à jour la photo de l'apprenant connecté
     *     security:
     *       - bearerAuth: []
     *     requestBody:
     *       required: true
     *       content:
     *         multipart/form-data:
     *           schema:
     *             type: object
     *             properties:
     *               photo:
     *                 type: string
     *                 format: binary
     *     responses:
     *       200:
     *         description: Photo mise à jour
     *       401:
     *         description: Non autorisé
     */
    .put('/photo', [
        Authenticate,
        upload.fields([{name: 'photo', maxCount: 1}]),
        normaliserImages({ dimensionMax: 1200, qualite: 86, tailleMaxOctets: 5 * 1024 * 1024 }),
    ], ApprenantController.updatePhoto)
    /**
     * @openapi
     * /auth/apprenants/photo/{apprenantId}:
     *   put:
     *     tags: [Apprenants]
     *     summary: Mettre à jour la photo d'un apprenant par ID
     *     security:
     *       - bearerAuth: []
     *     parameters:
     *       - in: path
     *         name: apprenantId
     *         required: true
     *         schema:
     *           type: string
     *     requestBody:
     *       required: true
     *       content:
     *         multipart/form-data:
     *           schema:
     *             type: object
     *             properties:
     *               photo:
     *                 type: string
     *                 format: binary
     *     responses:
     *       200:
     *         description: Photo mise à jour
     *       401:
     *         description: Non autorisé
     */
    .put('/photo/:apprenantId', [
        Authenticate,
        upload.fields([{name: 'photo', maxCount: 1}]),
        normaliserImages({ dimensionMax: 1200, qualite: 86, tailleMaxOctets: 5 * 1024 * 1024 }),
    ], ApprenantController.updatePhoto)
    /**
     * @openapi
     * /auth/apprenants/qr-codes/generate:
     *   post:
     *     tags: [Apprenants]
     *     summary: Générer les QR codes des apprenants
     *     security:
     *       - bearerAuth: []
     *     responses:
     *       200:
     *         description: QR codes générés
     *       401:
     *         description: Non autorisé
     */
    .post('/qr-codes/generate', [AuthInstitution, CheckPermission('action.inscription.apprenant.generer-qr')], ApprenantController.generateQrCodes)
    /**
     * @openapi
     * /auth/apprenants:
     *   delete:
     *     tags: [Apprenants]
     *     summary: Supprimer des apprenants
     *     security:
     *       - bearerAuth: []
     *     responses:
     *       200:
     *         description: Apprenants supprimés
     *       401:
     *         description: Non autorisé
     */
    .delete('/', [AuthInstitution, CheckPermission('action.inscription.apprenant.supprimer')], ApprenantController.deleteApprenant)
    /**
     * @openapi
     * /auth/apprenants/statistics/count:
     *   get:
     *     tags: [Apprenants]
     *     summary: Nombre total d'apprenants
     *     security:
     *       - bearerAuth: []
     *     responses:
     *       200:
     *         description: Statistiques
     *       401:
     *         description: Non autorisé
     */
    .get('/statistics/count', [AuthInstitution], ApprenantController.getCount)
    /**
     * @openapi
     * /auth/apprenants/qr-codes/mon-qr:
     *   get:
     *     tags: [Apprenants]
     *     summary: Télécharger le QR code de l'étudiant connecté
     *     security:
     *       - bearerAuth: []
     *     responses:
     *       200:
     *         description: Image PNG du QR code étudiant
     *       401:
     *         description: Non authentifié
     *       403:
     *         description: Accès réservé à l'étudiant
     *       404:
     *         description: Profil étudiant non trouvé
     */
    .get('/qr-codes/mon-qr', [Authenticate], ApprenantController.getMonQrCode)
    /**
     * @openapi
     * /auth/apprenants/qr-codes/{fileName}:
     *   get:
     *     tags: [Apprenants]
     *     summary: Télécharger un QR code d'apprenant
     *     security:
     *       - bearerAuth: []
     *     parameters:
     *       - in: path
     *         name: fileName
     *         required: true
     *         schema:
     *           type: string
     *     responses:
     *       200:
     *         description: Fichier QR code
     *       401:
     *         description: Non autorisé
     *       404:
     *         description: QR code non trouvé
     */
    .get('/qr-codes/:fileName', [Authenticate], ApprenantController.getQrCode)

export default router