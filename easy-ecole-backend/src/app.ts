import 'dotenv/config'
import './core/types/express'
import express from 'express'
import cors from 'cors'
import morgan from 'morgan'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import http from "http"
import https from "https"
import fs from "fs"
import path from "path"
import { Server as SocketIOServer } from "socket.io"
import swaggerUi from 'swagger-ui-express'
import multer from 'multer'
import router from "./routes"
import { swaggerSpec } from './core/swagger'
import { DatabaseConnection } from './core/helpers/DatabaseConnection'
import { IDGenerator } from './core/helpers/IDGenerator'
import { EmailSender } from './core/helpers/EmailSender'
import { MobileMoneyCinetpay } from './core/helpers/MobileMoneyCinetpay'
import { setupChatSocket } from './modules/elearning/socket/chatSocket'
import { PermissionSeed } from './modules/auth/seed/PermissionSeed'
import { RoleSeed } from './modules/auth/seed/RoleSeed'
import { RappelSalleCron } from './core/services/RappelSalleCron'
import { RappelEcheanceCron } from './core/services/RappelEcheanceCron'
import { RappelNotesExamenCron } from './core/services/RappelNotesExamenCron'
import { RappelSeanceSaisieCron } from './core/services/RappelSeanceSaisieCron'
import { NotificationGedService } from './modules/ged/services/NotificationGedService'
import { seedComptabilite } from './modules/comptabilite/seed'
import { seedParametresFrais } from './modules/comptabilite/seed-parametres-frais'
import { errorHandler } from './core/middlewares/ErrorHandler'
import { RedisClient } from './core/cache/RedisClient'
import Authenticate from './core/middlewares/Authenticate'
import PointageTerminalAdmsRouter from './modules/inscription/routers/PointageTerminalAdmsRouter'
import HikvisionPushController from './modules/inscription/controllers/HikvisionPushController'
import PointageRealtimeService from './modules/inscription/services/PointageRealtimeService'
import HikvisionEnrollmentService from './modules/inscription/services/HikvisionEnrollmentService'
import HikvisionAlertStreamService from './modules/inscription/services/HikvisionAlertStreamService'
import { getDocumentsRoot, logStorageMountStatus } from './core/services/DocumentStorageService'
import { ExternalWebhookService } from './modules/integration/services/ExternalWebhookService'
import {
    createHttpMetricsMiddleware,
    isMetricsEnabled,
    startMetricsServer,
} from './core/services/PrometheusMetrics'

// ── Dernière barrière de diagnostic (cf. audit erreurs silencieuses §28) ──
// Ces handlers ne remplacent PAS la gestion locale des erreurs : ils garantissent
// qu'aucune erreur échappée reste invisible. Journalisation systématique + contexte.
process.on('unhandledRejection', (reason: any) => {
    console.error('[UNHANDLED_REJECTION]', new Date().toISOString(), 'raison:', reason instanceof Error ? `${reason.message}\n${reason.stack}` : reason);
});
process.on('uncaughtException', (err: Error) => {
    console.error('[UNCAUGHT_EXCEPTION]', new Date().toISOString(), `${err.message}\n${err.stack}`);
  process.exit(1);
});

// Tests

// Email sender
// const emailSender = EmailSender.getInstance()
// emailSender.test();

// ID Generator
// const iDGenerator = IDGenerator.getInstance()
// console.log(iDGenerator.generateMotDePasseUtilisateur())

// Cinetpay
const mobileMoneyCinetpay = MobileMoneyCinetpay.getInstance()
mobileMoneyCinetpay.init()

const app = express()
const port: number = Number(process.env.PORT) || 3000
const hostname: string = process.env.HOST || process.argv[2] || 'localhost'
const SSL_KEY = process.env.SSL_KEY
const SSL_CERT = process.env.SSL_CERT

if (isMetricsEnabled()) {
    app.use(createHttpMetricsMiddleware())
}

/** CORS Configuration */
const corsOrigin = process.env.CORS_ORIGIN
const corsOrigins = String(process.env.CORS_ORIGINS || corsOrigin || '')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean)
if (corsOrigins.length === 0) {
    throw new Error('CORS_ORIGIN or CORS_ORIGINS is required. Set it in your .env file.')
}
var corsOptions = {
    origin: corsOrigins.length === 1 ? corsOrigins[0] : corsOrigins,
    credentials: true,
    allowedHeaders: [
        'Content-Type',
        'Authorization',
        'X-Requested-With',
        'X-API-Key',
        'X-Application-Id',
        'X-Route-Key-ID',
        'X-Route-Key',
        'Idempotency-Key',
        'X-Request-ID',
    ],
    exposedHeaders: ['Content-Disposition', 'Content-Type']
}

/** Security */
const helmetCspDirectives = helmet.contentSecurityPolicy.getDefaultDirectives();
delete helmetCspDirectives['frame-ancestors'];
const frameOrigins = ["'self'", "http://localhost:4200"]
for (const origin of corsOrigins) {
  if (!frameOrigins.includes(origin)) frameOrigins.push(origin)
}
helmetCspDirectives['frame-ancestors'] = frameOrigins;
helmetCspDirectives['style-src'] = ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://fonts.gstatic.com"];
helmetCspDirectives['font-src'] = ["'self'", "https://fonts.gstatic.com"];
helmetCspDirectives['img-src'] = ["'self'", "data:", "blob:"];
app.use(helmet({
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: false,
    contentSecurityPolicy: {
        directives: helmetCspDirectives,
    }
}))
app.use(cors(corsOptions))

// Derrière un reverse proxy (nginx…), indispensable pour que express-rate-limit
// identifie les clients réels via X-Forwarded-For (sinon ERR_ERL_UNEXPECTED_X_FORWARDED_FOR :
// tout le trafic apparaîtrait comme venant de l'IP du proxy).
// NB: valeur 1 = on fait confiance à UN seul saut de proxy ; ajuster si chaîne de proxies.
app.set('trust proxy', 1)

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 100000 : 10000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Trop de requêtes, réessayez plus tard' },
  skip: (req) => req.path === '/api/v1/health' || req.path === '/health',
})
app.use(limiter)

morgan.token('url', (req) =>
    String(req.url || '').replace(/([?&]token=)[^&]*/gi, '$1[REDACTED]')
)
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'))
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: false, limit: '10mb' }))

// Restricted static serving — only media subdirectories, NOT qr-codes or cartes
app.use('/media/photos/apprenants', express.static(path.resolve('public', 'auth', 'apprenants', 'photos')))
app.use('/media/photos/apprenants', express.static(path.join(getDocumentsRoot(), 'uploads', 'legacy', 'auth', 'etudiants')))
app.use('/media/photos/legacy-apprenants', express.static(path.join(getDocumentsRoot(), 'uploads', 'legacy', 'auth', 'etudiants')))
app.use('/media/photos/enseignants', express.static(path.resolve('public', 'auth', 'enseignants', 'photos')))
app.use('/media/profiles', express.static(path.resolve('public', 'auth', 'profiles')))
app.use('/media/scolarite/documents', Authenticate, express.static(path.resolve('public', 'scolarite', 'documents')))
app.use('/media/elearning/cours', express.static(path.resolve('public', 'elearning', 'cours')))
app.use('/partner-portal', express.static(path.resolve(__dirname, '..', 'partner-portal'), {
    index: 'index.html',
    setHeaders: (res) => res.setHeader('Cache-Control', 'no-store'),
}))

app.get('/logo-esa.png', (req, res) => {
  const filePath = path.resolve('public', 'logo-esa.png')
  res.sendFile(filePath)
})

/** Swagger Documentation (désactivé en production) */
const env = process.env.NODE_ENV
const enableSwagger = process.env.ENABLE_SWAGGER === 'true' || (env !== 'production')
if (enableSwagger) {
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
    customCss: `
    .swagger-ui .topbar {
      background: #002147 !important;
      border-bottom: 3px solid #FFD100 !important;
    }
    .swagger-ui .topbar .link {
      content: url('/logo-esa.png') !important;
      width: 140px !important;
      height: auto !important;
      display: block !important;
      margin: 8px auto !important;
    }
    .swagger-ui .info .title {
      color: #002147 !important;
      font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif !important;
      font-weight: 700 !important;
      font-size: 24px !important;
      text-align: center !important;
      margin-bottom: 8px !important;
    }
    .swagger-ui .info {
      background: linear-gradient(135deg, rgba(0,33,71,0.03) 0%, rgba(255,209,0,0.03) 50%, rgba(0,150,64,0.03) 100%) !important;
      border-left: 4px solid #002147 !important;
      border-radius: 0 6px 6px 0 !important;
    }
    .swagger-ui .info .description {
      color: #333 !important;
      font-size: 13px !important;
    }
    .swagger-ui .info .base-url {
      color: #002147 !important;
      font-weight: 600 !important;
    }
    .swagger-ui .opblock-tag {
      color: #002147 !important;
      border-bottom: 2px solid #FFD100 !important;
      font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif !important;
      font-weight: 600 !important;
      font-size: 16px !important;
    }
    .swagger-ui .opblock {
      border-radius: 4px !important;
      box-shadow: 0 2px 8px rgba(0,0,0,0.06) !important;
      border: 1px solid #e6e6e6 !important;
    }
    .swagger-ui .opblock.opblock-get {
      border-top: 3px solid #009640 !important;
    }
    .swagger-ui .opblock.opblock-post {
      border-top: 3px solid #FFD100 !important;
    }
    .swagger-ui .opblock.opblock-put {
      border-top: 3px solid #ff9800 !important;
    }
    .swagger-ui .opblock.opblock-delete {
      border-top: 3px solid #e53935 !important;
    }
    .swagger-ui .opblock.opblock-patch {
      border-top: 3px solid #9c27b0 !important;
    }
    .swagger-ui .btn.authorize {
      background-color: #002147 !important;
      border-color: #002147 !important;
      color: #fff !important;
      font-weight: 600 !important;
      border-radius: 4px !important;
      padding: 6px 16px !important;
    }
    .swagger-ui .btn.authorize:hover {
      background-color: #003366 !important;
    }
    .swagger-ui .scheme-container {
      background: #f8f9fa !important;
      border-bottom: 1px solid #e6e6e6 !important;
      padding: 12px 0 !important;
    }
    .swagger-ui .scheme-container .schemes {
      display: flex !important;
      gap: 10px !important;
    }
    .swagger-ui .model-title {
      color: #002147 !important;
      font-weight: 600 !important;
    }
    .swagger-ui .model {
      background: #fafafa !important;
      border: 1px solid #e6e6e6 !important;
      border-radius: 4px !important;
    }
    .swagger-ui .model-box {
      background: #ffffff !important;
    }
    .swagger-ui table thead tr {
      background-color: #002147 !important;
      color: #ffffff !important;
    }
    .swagger-ui table thead tr th {
      color: #ffffff !important;
      font-weight: 600 !important;
    }
    .swagger-ui .response-col_status {
      color: #002147 !important;
      font-weight: 700 !important;
    }
    .swagger-ui .response-col_description .description {
      color: #333 !important;
    }
    .swagger-ui .tab li {
      color: #002147 !important;
      font-weight: 600 !important;
    }
    .swagger-ui .tab li.active {
      border-bottom: 2px solid #FFD100 !important;
      color: #002147 !important;
    }
    .swagger-ui .opblock-summary {
      color: #002147 !important;
      font-weight: 600 !important;
    }
    .swagger-ui .opblock-summary-description {
      color: #333 !important;
      font-size: 12px !important;
    }
    .swagger-ui .parameter__type {
      color: #009640 !important;
      font-weight: 600 !important;
    }
    .swagger-ui .parameter__name {
      color: #002147 !important;
      font-weight: 600 !important;
    }
    .swagger-ui .example {
      background: #f8f9fa !important;
      border: 1px solid #e6e6e6 !important;
      border-radius: 4px !important;
    }
    .swagger-ui .microlight {
      background: #f8f9fa !important;
      border-radius: 4px !important;
    }
    .swagger-ui .microlight code {
      color: #1a1a1a !important;
    }
    .swagger-ui .btn {
      border-radius: 4px !important;
      font-weight: 600 !important;
    }
    .swagger-ui .btn.try-out__btn {
      background: #002147 !important;
      color: #fff !important;
      border-color: #002147 !important;
    }
    .swagger-ui .btn.execute {
      background-color: #009640 !important;
      border-color: #009640 !important;
      color: #fff !important;
    }
    .swagger-ui .btn.execute:hover {
      background-color: #007a33 !important;
    }
    .swagger-ui .loading-container .loading {
      border-color: #FFD100 transparent transparent !important;
    }
    .swagger-ui a {
      color: #002147 !important;
    }
    .swagger-ui a:hover {
      color: #003366 !important;
    }
    .swagger-ui .opblock .opblock-summary {
      background: #fafafa !important;
      border-bottom: 1px solid #e6e6e6 !important;
    }
    .swagger-ui .opblock .opblock-summary:hover {
      background: #f0f4f8 !important;
    }
  `,
  customSiteTitle: 'ESA-TOGO API Documentation',
  customfavIcon: '/logo-esa.png'
}))
} else {
  app.use('/api-docs', (req, res) => res.status(404).json({ success: false, message: 'Not found' }))
}

// ── Cache Redis (fail-safe) : démarrage NON bloquant ─────────────────────
// Si REDIS_URL est renseigné, le cache s'active ; sinon (ou en cas de panne),
// RedisClient reste sur `enabled=false` et toutes les requêtes retombent sur
// la base de données. Le boot de l'API ne dépend jamais de Redis.
RedisClient.getInstance().init().catch(err => {
    console.warn('[CACHE] init() a échoué, cache désactivé:', err instanceof Error ? err.message : err)
})

const API_BASE_URL = "/api/v1"
const hikvisionEventUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024, fields: 20, files: 2 }
}).any()
app.use('/iclock', PointageTerminalAdmsRouter)
app.post('/api/hikvision/event', hikvisionEventUpload, HikvisionPushController.receive)
// Variante acceptée par les firmwares qui ne savent pas ajouter de query string :
// le jeton du terminal voyage alors dans le chemin.
app.post('/api/hikvision/event/:deviceToken', hikvisionEventUpload, HikvisionPushController.receive)
app.use(API_BASE_URL, router)

app.use(errorHandler)

/** HTTPS setup (fallback HTTP if no SSL) */
let server: http.Server | https.Server
if (SSL_KEY && SSL_CERT && fs.existsSync(SSL_KEY) && fs.existsSync(SSL_CERT)) {
  server = https.createServer({
    key: fs.readFileSync(SSL_KEY),
    cert: fs.readFileSync(SSL_CERT)
  }, app)
} else {
  server = http.createServer(app)
}
const metricsServer = startMetricsServer()

/** Socket.io setup */
const io = new SocketIOServer(server, {
    cors: { origin: corsOrigins }
})
app.set('io', io)
PointageRealtimeService.initialize(io)
setupChatSocket(io)

const hikvisionCallbackHost = process.env.HIKVISION_CALLBACK_HOST?.trim()
let hikvisionCallbackServer: http.Server | null = null
if (hikvisionCallbackHost && hikvisionCallbackHost !== hostname) {
  const callbackApp = express()
  callbackApp.use(express.json({ limit: '10mb' }))
  callbackApp.post('/api/hikvision/event', hikvisionEventUpload, HikvisionPushController.receive)
  callbackApp.post('/api/hikvision/event/:deviceToken', hikvisionEventUpload, HikvisionPushController.receive)
  hikvisionCallbackServer = http.createServer(callbackApp)
  // Un hôte de callback invalide (IP absente de la machine, DHCP changé…)
  // ne doit JAMAIS faire tomber l'API principale : on journalise et on continue.
  hikvisionCallbackServer.on('error', (error: NodeJS.ErrnoException) => {
    console.error(`[Hikvision] Callback indisponible sur ${hikvisionCallbackHost}:${port} (${error.code || 'ERROR'}) : ${error.message}`)
  })
  hikvisionCallbackServer.listen(port, hikvisionCallbackHost)
  hikvisionCallbackServer.on('listening', () => {
    console.log(`Hikvision callback listening on http://${hikvisionCallbackHost}:${port}/api/hikvision/event`)
  })
}

logStorageMountStatus()
server.listen(port, hostname)
server.on("listening", async () => {
    const protocol = server instanceof https.Server ? 'https' : 'http'
    console.log(`Listening on ${protocol}://${hostname}:${port}`)

    // Database Connection initialisation
    const databaseConnection = DatabaseConnection.getInstance();
    await databaseConnection.init();
    setInterval(() => {
        void ExternalWebhookService.processPending().catch(error => {
            console.error("[ExternalAPI] Traitement des webhooks impossible", error);
        });
    }, 30_000);
    HikvisionAlertStreamService.start();
    let hikvisionRecoveryInProgress = false;
    const resumeHikvisionEvents = async (): Promise<void> => {
        if (hikvisionRecoveryInProgress) return;
        hikvisionRecoveryInProgress = true;
        try {
            await HikvisionPushController.resumePendingEvents();
        } catch (error) {
            console.error('[Hikvision] Reprise des événements en attente impossible:', error);
        } finally {
            hikvisionRecoveryInProgress = false;
        }
    };
    void resumeHikvisionEvents();
    setInterval(() => void resumeHikvisionEvents(), 60_000);
    const runHikvisionEnrollments = (): void => {
        void HikvisionEnrollmentService.processPending().catch(error => {
            console.error('[Hikvision] Traitement de la file des enrôlements impossible:', error);
        });
    };
    void Promise.all([
        HikvisionEnrollmentService.enqueueAdministratorsForActiveTerminals(),
        HikvisionEnrollmentService.enqueueStudentsForActiveTerminals(true)
    ])
        .then(runHikvisionEnrollments)
        .catch(error => {
            console.error('[Hikvision] Synchronisation initiale des comptes sur les pointeuses impossible:', error);
            runHikvisionEnrollments();
        });
    const reconcileStudentEnrollments = (): void => {
        void HikvisionEnrollmentService.enqueueStudentsForActiveTerminals(true)
            .then(runHikvisionEnrollments)
            .catch(error => {
                console.error('[Hikvision] Vérification périodique des enrôlements étudiants impossible:', error);
            });
    };
    setInterval(reconcileStudentEnrollments, 60_000);
    setInterval(runHikvisionEnrollments, 60_000);
    // Seed permissions
    await PermissionSeed.init();

    // Seed roles
    await RoleSeed.init();

    // Start cron for room reminders
    RappelSalleCron.start();

    // Start cron for overdue échéance reminders
    RappelEcheanceCron.start();

    // Start cron for notes d'examen en retard (SG/DG, 08h00, 14j)
    RappelNotesExamenCron.start();

    // Start reminders for attendance and course reports after each scheduled lesson
    RappelSeanceSaisieCron.start();

    // Check DUA expirations on startup
    try {
        await NotificationGedService.verifierDUA();
    } catch (e) {
        console.error('DUA check error:', e);
    }

    // Seed comptabilite (comptes, journaux, frais parcours)
    try {
        await seedComptabilite();
    } catch (e) {
        console.error('Comptabilite seed error:', e);
    }

    // Seed paramètres de frais (frais rattrapage, demande de document, comptes produits)
    try {
        await seedParametresFrais();
    } catch (e) {
        console.error('Parametres frais seed error:', e);
    }

    // Mail notification
    // await EmailSender.getInstance().sendServerStartingMessage();
})

const stopServer = (): void => {
  HikvisionAlertStreamService.stop()
  server.close()
  metricsServer?.close()
  hikvisionCallbackServer?.close()
}
process.once("SIGINT", stopServer)
process.once("SIGTERM", stopServer)
