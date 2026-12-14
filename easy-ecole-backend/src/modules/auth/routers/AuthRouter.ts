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

// --- OTP DÉSACTIVÉ TEMPORAIREMENT ---
// const resendOtpLimiter = rateLimit({...})
// const verifyOtpLimiter = rateLimit({...})

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => cleRateLimitCompte(req, req.body?.email || req.body?.identifiant),
  message: { success: false, message: 'Trop de tentatives, réessayez dans 15 minutes' }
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

router
    .post('/login', [loginLimiter], AuthController.login)
    .post('/passkeys/authentication/options', [passkeyLoginLimiter], AuthController.optionsAuthentificationPasskey)
    .post('/passkeys/authentication/verify', [passkeyLoginLimiter], AuthController.verifierAuthentificationPasskey)
    .get('/passkeys', [Authenticate], AuthController.listerPasskeys)
    .post('/passkeys/registration/options', [Authenticate], AuthController.optionsEnregistrementPasskey)
    .post('/passkeys/registration/verify', [Authenticate], AuthController.verifierEnregistrementPasskey)
    .delete('/passkeys/:id', [Authenticate], AuthController.supprimerPasskey)
    .post('/register/identifiant-suggestions', [identifiantSuggestionsLimiter], AuthController.getIdentifiantSuggestions)
    .post('/register', AuthController.register)
    .post('/register/enseignant', [Authenticate, AuthInstitution, CheckPermission('action.administration.enseignant.inscrire')], AuthController.registerEnseignant)
    .post('/update-profile', [Authenticate, upload.single('profile')], AuthController.updateProfile)
    .get('/send-email-confirm-link', [Authenticate], AuthController.sendEmailConfirmLink)
    .post('/confirm', AuthController.emailConfirm)
    .get('/send-password-reset-link', AuthController.sendPasswordResetLink)
    .put('/reset', [Authenticate], AuthController.passwordReset)
    .post('/reset-password', AuthController.passwordResetWithToken)
    .post('/logout', [Authenticate], AuthController.logout)
    // --- OTP DÉSACTIVÉ TEMPORAIREMENT ---
    // .post('/verify-otp', [verifyOtpLimiter], AuthController.verifyOtp)
    // .post('/resend-otp', [resendOtpLimiter], AuthController.resendOtp)

export default router