import express from "express"
import multer from "multer";
import * as path from "path"
import * as fs from "fs"
import { customAlphabet } from 'nanoid'
import rateLimit, { ipKeyGenerator } from 'express-rate-limit'

import AuthController from "../controllers/AuthController"
import Authenticate from "../../../core/middlewares/Authenticate";
import { AuthInstitution } from "../../../core/middlewares/AuthInstitution";
import CheckPermission from "../../../core/middlewares/CheckPermission";

const ALLOWED_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp']);
const BANNED_EXTENSIONS = new Set(['.svg', '.html', '.htm', '.xml', '.xhtml']);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 Mo

const MIME_TO_EXT: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/gif': '.gif',
    'image/webp': '.webp',
};

function getNormalizedExtension(mimetype: string): string {
    return MIME_TO_EXT[mimetype] || '.jpg';
}

const normaliserCompteRateLimit = (valeur: unknown): string =>
  typeof valeur === 'string' ? valeur.trim().toLowerCase() : ''

const cleRateLimitIp = (req: express.Request): string =>
  `ip:${ipKeyGenerator(req.ip || '127.0.0.1')}`

const cleRateLimitCompte = (req: express.Request, valeur: unknown): string => {
  const compte = normaliserCompteRateLimit(valeur)
  return compte ? `compte:${compte}` : cleRateLimitIp(req)
}

const resendOtpLimiter = rateLimit({
  windowMs: 30000,
  max: 1,
  keyGenerator: (req) => cleRateLimitCompte(req, req.body?.email),
  handler: (req, res) => {
    res.status(429).json({ error: 'rate_limited', message: 'Attendez 30s avant de renvoyer' })
  }
})

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  // Le quota est propre au compte : les utilisateurs partageant une IP
  // (réseau d'établissement, NAT) ne consomment pas les tentatives des autres.
  keyGenerator: (req) => cleRateLimitCompte(req, req.body?.email || req.body?.identifiant),
  message: { success: false, message: 'Trop de tentatives, réessayez dans 15 minutes' }
})

const verifyOtpLimiter = rateLimit({
  windowMs: 60000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => cleRateLimitCompte(req, req.body?.email),
  message: { success: false, message: 'Trop de tentatives de vérification, réessayez dans 1 minute' }
})

const passkeyLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Trop de tentatives passkey, réessayez dans 15 minutes' },
})

const identifiantSuggestionsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  // Une promotion entière peut s'inscrire derrière la même IP/NAT. Le quota
  // doit tolérer leurs saisies simultanées sans supprimer la protection anti-abus.
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Trop de demandes de propositions, réessayez plus tard' }
})

const router = express.Router()
const storage = multer.diskStorage({
    destination: (req, file, callback) => {
        const dir: string = "public/auth/profiles/"
        if(!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true })
        }
        callback(null, dir)
    },
    filename: (req, file, callback) => {
        const nanoid = customAlphabet('1234567890abcdef', 50)
        const ext = getNormalizedExtension(file.mimetype)
        callback(null, nanoid() + ext)
    },
})
const upload = multer({
    storage: storage,
    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase()
        if (BANNED_EXTENSIONS.has(ext)) {
            return cb(null, false)
        }
        if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
            return cb(null, false)
        }
        if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
            return cb(null, false)
        }
        cb(null, true)
    },
    limits: { fileSize: MAX_FILE_SIZE },
})

/**
 * @openapi
 * /auth/login:
 *   post:
 *     tags: [Authentification]
 *     summary: Connexion utilisateur
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: string
 *               motDePasse:
 *                 type: string
 *     responses:
 *       200:
 *         description: Connexion réussie
 *       401:
 *         description: Identifiants invalides
 */
router
    .post('/login', [loginLimiter], AuthController.login)
    .post('/passkeys/authentication/options', [passkeyLoginLimiter], AuthController.optionsAuthentificationPasskey)
    .post('/passkeys/authentication/verify', [passkeyLoginLimiter], AuthController.verifierAuthentificationPasskey)
    .get('/passkeys', [Authenticate], AuthController.listerPasskeys)
    .post('/passkeys/registration/options', [Authenticate], AuthController.optionsEnregistrementPasskey)
    .post('/passkeys/registration/verify', [Authenticate], AuthController.verifierEnregistrementPasskey)
    .delete('/passkeys/:id', [Authenticate], AuthController.supprimerPasskey)
    .post('/register/identifiant-suggestions', [identifiantSuggestionsLimiter], AuthController.getIdentifiantSuggestions)
    /**
     * @openapi
     * /auth/register:
     *   post:
     *     tags: [Authentification]
     *     summary: Inscription utilisateur
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             properties:
     *               email:
     *                 type: string
     *               motDePasse:
     *                 type: string
     *               nom:
     *                 type: string
     *               prenom:
     *                 type: string
     *     responses:
     *       201:
     *         description: Inscription réussie
     *       400:
     *         description: Données invalides
     */
    .post('/register', AuthController.register)
    /**
     * @openapi
     * /auth/register/enseignant:
     *   post:
     *     tags: [Authentification]
     *     summary: Inscription d'un enseignant par l'institution
     *     security:
     *       - bearerAuth: []
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             properties:
     *               email:
     *                 type: string
     *               nom:
     *                 type: string
     *               prenom:
     *                 type: string
     *     responses:
     *       201:
     *         description: Enseignant inscrit
     *       401:
     *         description: Non autorisé
     */
    .post('/register/enseignant', [Authenticate, AuthInstitution, CheckPermission('action.administration.enseignant.inscrire')], AuthController.registerEnseignant)
    /**
     * @openapi
     * /auth/update-profile:
     *   post:
     *     tags: [Authentification]
     *     summary: Mise à jour du profil avec photo
     *     security:
     *       - bearerAuth: []
     *     requestBody:
     *       required: true
     *       content:
     *         multipart/form-data:
     *           schema:
     *             type: object
     *             properties:
     *               profile:
     *                 type: string
     *                 format: binary
     *     responses:
     *       200:
     *         description: Profil mis à jour
     *       401:
     *         description: Non autorisé
     */
    .post('/update-profile', [Authenticate, upload.single('profile')], AuthController.updateProfile)
    /**
     * @openapi
     * /auth/send-email-confirm-link:
     *   get:
     *     tags: [Authentification]
     *     summary: Envoyer le lien de confirmation email
     *     security:
     *       - bearerAuth: []
     *     responses:
     *       200:
     *         description: Lien envoyé
     *       401:
     *         description: Non autorisé
     */
    .get('/send-email-confirm-link', [Authenticate], AuthController.sendEmailConfirmLink)
    /**
     * @openapi
     * /auth/confirm:
     *   post:
     *     tags: [Authentification]
     *     summary: Confirmation de l'adresse email
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             properties:
     *               token:
     *                 type: string
     *     responses:
     *       200:
     *         description: Email confirmé
     *       400:
     *         description: Token invalide
     */
    .post('/confirm', AuthController.emailConfirm)
    /**
     * @openapi
     * /auth/send-password-reset-link:
     *   get:
     *     tags: [Authentification]
     *     summary: Envoyer le lien de réinitialisation du mot de passe
     *     parameters:
     *       - in: query
     *         name: email
     *         schema:
     *           type: string
     *         required: true
     *         description: Adresse email
     *     responses:
     *       200:
     *         description: Lien envoyé
     *       404:
     *         description: Email non trouvé
     */
    .get('/send-password-reset-link', AuthController.sendPasswordResetLink)
    /**
     * @openapi
     * /auth/reset:
     *   put:
     *     tags: [Authentification]
     *     summary: Réinitialisation du mot de passe
     *     security:
     *       - bearerAuth: []
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             properties:
     *               motDePasse:
     *                 type: string
     *               token:
     *                 type: string
     *     responses:
     *       200:
     *         description: Mot de passe réinitialisé
     *       401:
     *         description: Non autorisé
     */
    .put('/reset', [Authenticate], AuthController.passwordReset)
    .post('/reset-password', AuthController.passwordResetWithToken)
    .post('/logout', [Authenticate], AuthController.logout)
    .post('/verify-otp', [verifyOtpLimiter], AuthController.verifyOtp)
    .post('/resend-otp', [resendOtpLimiter], AuthController.resendOtp)

export default router