import { Dialect, QueryTypes, Sequelize } from "sequelize";
import { ensureUniqueIndexes, ensurePerformanceIndexes } from "./ensureUniqueIndexes";
import { ensurePersonnelMatriculeRegistry } from "./ensurePersonnelMatriculeRegistry";
import { ensureBordereauFinance } from "./ensureBordereauFinance";
import { ensureSanteConsultationTypes } from "./ensureSanteConsultationTypes";
import { ensureCahierClasseOption } from "./ensureCahierClasseOption";
import { ensureReferenceData } from "./ensureReferenceData";
import {
    recordDatabaseQueryDuration,
    setDatabasePoolStatsProvider,
} from "../services/PrometheusMetrics";
const env = process.env.NODE_ENV || 'development';

function getDbConfig() {
    if (process.env.DB_HOST && process.env.DB_NAME) {
        const username = process.env.DB_USER || 'root';
        const password = process.env.DB_PASS || null;
        if (env === 'production' && username === 'root' && process.env.ALLOW_DB_ROOT !== 'true') {
            throw new Error('Production database must use a dedicated DB_USER; set ALLOW_DB_ROOT=true only as an emergency exception.')
        }
        if (env === 'production' && !password) {
            throw new Error('DB_PASS is required in production.')
        }
        return {
            database: process.env.DB_NAME,
            username,
            password,
            options: {
                dialect: process.env.DB_DIALECT || 'mysql',
                host: process.env.DB_HOST,
                port: parseInt(process.env.DB_PORT || '3306', 10),
                logging: process.env.DB_LOGGING === 'true'
            }
        }
    }
    try {
        const config = require('../config/sequelize.json')[env];
        if (env !== 'production' && config.database) {
            return config
        }
    } catch (err: any) {
        // Fichier absent = cas nominal (config par variables d'environnement).
        // Toute autre anomalie doit être visible pour le diagnostic.
        if (err?.code !== 'MODULE_NOT_FOUND') {
            console.warn('[DB] lecture de config/sequelize.json impossible:', err?.message || err)
        }
    }
    throw new Error('Database configuration not found. Set DB_HOST/DB_NAME env vars or configure sequelize.json')
}

export class DatabaseConnection {

    private static instance: DatabaseConnection;
    private _sequelize: Sequelize;
    // "Single-flight" : de nombreux seeds appellent db.init() à l'import, en plus
    // du boot. Sans ce garde, plusieurs init() concurrents lancent authenticate() +
    // sync + ensure* + seeds en parallèle, ce qui provoque des deadlocks MySQL et
    // des "Prepared statement needs to be re-prepared". On ne garde donc qu'une
    // seule exécution réelle par process, les appels suivants attendent la même promesse.
    private _initPromise: Promise<void> | null = null;

    constructor() {
        const config = getDbConfig()
        const metricsEnabled = process.env.PROMETHEUS_METRICS_ENABLED === 'true'
        this._sequelize = new Sequelize(config.database, config.username, config.password, {
            dialect: config.options.dialect,
            host: config.options.host,
            port: config.options.port,
            benchmark: metricsEnabled,
            logging: metricsEnabled
                ? (sql, durationMs) => {
                    recordDatabaseQueryDuration(durationMs)
                    if (config.options.logging) console.log(sql)
                }
                : config.options.logging,
            // NOTE DÉPLOIEMENT : en production, SSL était forcé (require + rejectUnauthorized).
            // Or le MySQL du conteneur docker-compose (mysql:8.0) utilise un certificat
            // auto-signé : la connexion échouerait. La variable DB_SSL permet de désactiver
            // le TLS pour ce cas ("off"), tout en conservant le comportement historique
            // par défaut (TLS activé) si DB_SSL n'est pas défini.
            dialectOptions: (() => {
                const dbSsl = process.env.DB_SSL || (env === 'production' ? 'require' : 'off')
                if (dbSsl === 'off') {
                    return { ssl: false }
                }
                if (dbSsl === 'require') {
                    return { ssl: { require: true, rejectUnauthorized: true } }
                }
                return undefined
            })(),
            define: {
                underscored: false,
                // NOTE : collation utf8mb3 héritée (obsolète, limitée à 3 octets/char).
                // NE PAS basculer dynamiquement en utf8mb4 ici (risqué, volatile avec sync).
                // L'upgrade vers utf8mb4 devra être réalisée par migration manuelle.
                collate: 'utf8mb3_general_ci',
            },
            pool: {
                max: parseInt(process.env.DB_POOL_MAX || '50', 10),
                min: parseInt(process.env.DB_POOL_MIN || '5', 10),
                acquire: parseInt(process.env.DB_POOL_ACQUIRE_MS || '20000', 10),
                idle: parseInt(process.env.DB_POOL_IDLE_MS || '10000', 10)
            }
        });
        setDatabasePoolStatsProvider(() => {
            const manager = this._sequelize.connectionManager;
            if (!('pool' in manager)) return null;
            const pool: unknown = Reflect.get(manager, 'pool');
            if (!pool || typeof pool !== 'object') return null;

            const readValue = (key: 'size' | 'using' | 'available' | 'waiting'): number | null => {
                const value: unknown = Reflect.get(pool, key);
                return typeof value === 'number' && Number.isFinite(value) ? value : null;
            };
            const total = readValue('size');
            const active = readValue('using');
            const idle = readValue('available');
            const waiting = readValue('waiting');
            if (total === null || active === null || idle === null || waiting === null) return null;

            return {
                total,
                active,
                idle,
                waiting,
            };
        });
    }

    public get sequelize() {
        return this._sequelize;
    }

    public static getInstance(): DatabaseConnection {
        if (!DatabaseConnection.instance) {
            DatabaseConnection.instance = new DatabaseConnection();
        }

        return DatabaseConnection.instance;
    }

    async init(): Promise<void> {
        if (!this._initPromise) {
            this._initPromise = this._runInit();
        }
        return this._initPromise;
    }

    private async _runInit(): Promise<void> {
        try {
            await this._sequelize.authenticate();
            console.log('Database connected successfully');

            // Nettoyer les rattachements de site AVANT le sync, qui ajoute leurs FK
            // lors de la création de la table. Les anciennes lignes orphelines font
            // échouer l'ALTER TABLE même quand FOREIGN_KEY_CHECKS est désactivé.
            // Le réglage DISABLE_BOOT_ORPHAN_PURGE=true désactive ce nettoyage.
            if (process.env.DISABLE_BOOT_ORPHAN_PURGE !== 'true') {
                try {
                    const removedAssignments = await this._sequelize.query(`
                        DELETE site
                        FROM aut_utilisateur_etablissements AS site
                        LEFT JOIN aut_utilisateurs AS utilisateur
                            ON utilisateur.id = site.utilisateurId
                        WHERE utilisateur.id IS NULL
                    `, { type: QueryTypes.BULKDELETE });
                    if (removedAssignments > 0) {
                        console.warn(`[DB] ${removedAssignments} rattachement(s) de site orphelin(s) supprimé(s) avant synchronisation.`);
                    }
                } catch (cleanupError: any) {
                    if (cleanupError?.parent?.code === 'ER_NO_SUCH_TABLE') {
                        console.log('[DB] Nettoyage des rattachements de site ignoré : table absente avant sa création.');
                    } else {
                        console.error('[DB] Impossible de nettoyer les rattachements de site orphelins :', cleanupError);
                        throw cleanupError;
                    }
                }
            }

            // Nettoyer les orphelins AVANT de syncer les tables rattrapage.
            // La purge ne supprime QUE les enregistrements dont la clé étrangère
            // pointe vers une ligne inexistante (véritables orphelins) : elle est
            // donc sûre et idempotente. Elle reste ACTIVE par défaut, mais peut
            // être désactivée en production (grosse base) via
            // DISABLE_BOOT_ORPHAN_PURGE=true pour éviter le scan DELETE à chaque boot.
            if (process.env.DISABLE_BOOT_ORPHAN_PURGE !== 'true') {
                try {
                    await this._sequelize.query('SET FOREIGN_KEY_CHECKS = 0');

                    // Supprimer les RattrapageInscription avec coursParticipantId orpheline
                    await this._sequelize.query(`
                        DELETE FROM ins_rattrapages_inscriptions 
                        WHERE coursParticipantId IS NOT NULL 
                        AND coursParticipantId NOT IN (SELECT id FROM ins_cours_participants)
                    `);

                    // Supprimer les RattrapageDocumentDepose avec rattrapageInscriptionId orpheline
                    await this._sequelize.query(`
                        DELETE FROM ins_rattrapage_documents_deposes 
                        WHERE rattrapageInscriptionId NOT IN (SELECT id FROM ins_rattrapages_inscriptions)
                    `);

                    await this._sequelize.query('SET FOREIGN_KEY_CHECKS = 1');
                } catch (cleanupError: any) {
                    console.warn('Warning (rattrapage cleanup):', cleanupError?.message || cleanupError);
                }
            }

            // ============================================================================
            // SCHÉMA — synchronisation automatique DÉSACTIVÉE par défaut
            // Incident du 02/10/2026 : `sequelize.sync({ alter: true })` était relancé
            // à CHAQUE démarrage. MariaDB recréait à chaque passage un nouvel index
            // auto-suffixé sur la même colonne (`code`, `code_2`, `code_3`...) :
            // 63 index identiques sur 10 lignes, plafond MariaDB atteint (64/table),
            // puis ER_TOO_MANY_KEYS et arrêt du sync — les index UNIQUE prevus par
            // ensureUniqueIndexes() ne pouvaient alors plus être crees (Warning au boot).
            //
            // Le comportement diffère selon l'environnement :
            //  - production : filet de sécurité — CREATE TABLE IF NOT EXISTS
            //    uniquement (voir bloc « else if production » plus bas) ;
            //  - développement : AUCUNE resynchronisation automatique, sauf choix
            //    explicite et ponctuel (ex. apres une evolution de modele) :
            //     $env:DB_SYNC_ON_BOOT='true'; npm run start:dev
            // Un sync ne modifie que la STRUCTURE des tables, jamais les donnees.
            // ============================================================================
            const syncOnBoot = process.env.DB_SYNC_ON_BOOT === 'true';

            // Sync ciblé frais/rattrapage : réservé au développement (en production,
            // les schémas sont gérés par migrations/scripts — cf. bloc sync global plus bas).
            // Exécution SEQUENTIELLE : le Promise.all lançait des ALTER TABLE en parallèle
            // sur des tables liées (FK), provoquant des courses et des warnings
            // ("Cannot add foreign key constraint" / "Constraint ibfk_* does not exist").
            if (env === 'development' && syncOnBoot) {
                try {
                    const { FraisScolarite } = require('../../modules/inscription/models/FraisScolarite');
                    const { RattrapageInscription } = require('../../modules/inscription/models/RattrapageInscription');
                    const { RattrapageSession } = require('../../modules/inscription/models/RattrapageSession');
                    const { RattrapageDocumentDepose } = require('../../modules/inscription/models/RattrapageDocumentDepose');
                    const { RattrapageDocumentRequis } = require('../../modules/inscription/models/RattrapageDocumentRequis');
                    const { RattrapageSessionClasse } = require('../../modules/inscription/models/RattrapageSessionClasse');
                    const { DocumentRequisNiveau } = require('../../modules/inscription/models/DocumentRequisNiveau');

                    for (const model of [
                        FraisScolarite, RattrapageInscription, RattrapageSession,
                        RattrapageDocumentDepose, RattrapageDocumentRequis, RattrapageSessionClasse,
                        DocumentRequisNiveau
                    ]) {
                        try {
                            await model.sync({ alter: true });
                        } catch (modelSyncError: any) {
                            console.warn('Warning (rattrapage/frais schema sync ignored):', modelSyncError?.message || modelSyncError);
                        }
                    }
                } catch (schemaError: any) {
                    console.warn('Warning (rattrapage/frais schema sync ignored):', schemaError?.message || schemaError);
                }
            }

            if (env === 'development' && syncOnBoot) {
                await this._sequelize.query('SET FOREIGN_KEY_CHECKS = 0');
                try {
                    await this._sequelize.sync({ alter: true });
                    console.log("Database: all data synchronized");
                } catch (syncError: any) {
                    if (
                        syncError.name === 'SequelizeUnknownConstraintError' ||
                        syncError?.parent?.code === 'ER_FK_INCORRECT_OPTION' ||
                        syncError?.parent?.code === 'ER_CANT_CREATE_TABLE' ||
                        syncError?.parent?.code === 'ER_TOO_MANY_KEYS' ||
                        syncError?.parent?.code === 'ER_DUP_KEYNAME'
                    ) {
                        console.warn('Warning (FK constraint ignored):', syncError.message);
                    } else {
                        console.error('CRITIQUE: le sync automatique de la base a échoué — le schéma en base peut être désynchronisé du code (risque d\'erreurs 500). Cause :', syncError.message);
                        console.error(syncError);
                    }
                }

                try {
                    await this._sequelize.query("ALTER TABLE `ins_bulletins` ADD COLUMN `salleId` INT UNSIGNED NULL");
                } catch (alterError: any) {
                    if (alterError?.parent?.code !== 'ER_DUP_FIELDNAME') {
                        console.warn('Warning (salleId alter ignored):', alterError.message);
                    }
                }

                await this._sequelize.query('SET FOREIGN_KEY_CHECKS = 1');
            } else if (syncOnBoot) {
                // Déploiement (Dokploy/Docker) : ce projet n'a PAS de migrations
                // Sequelize ; le schéma est historiquement créé par le sync alter
                // du développement.
                //
                // COMPORTEMENT PAR DÉFAUT en production : AUCUNE synchronisation
                // automatique. Elle ne se déclenche que si DB_SYNC_ON_BOOT=true est
                // positionné explicitement (déploiement ponctuel, ex. création de la
                // table ins_seances manquante qui faisait planter le cron
                // RappelSalleCron). Motif du changement : voir le bloc
                // « SCHÉMA — synchronisation automatique DÉSACTIVÉE » plus haut.
                console.log('[DB] Synchronisation du schéma activée pour ce démarrage (DB_SYNC_ON_BOOT=true)…')
                await this._sequelize.query('SET FOREIGN_KEY_CHECKS = 0')
                try {
                    await this._sequelize.sync({ alter: true })
                    console.log('[DB] Schéma synchronisé (production).')
                } catch (syncError: any) {
                    console.error('CRITIQUE [DB]: échec du sync de démarrage en production :', syncError?.message || syncError)
                } finally {
                    await this._sequelize.query('SET FOREIGN_KEY_CHECKS = 1').catch(() => undefined)
                }
            } else if (env === 'production') {
                // FILET DE SÉCURITÉ PRODUCTION — création des tables MANQUANTES uniquement.
                // `sequelize.sync()` SANS `alter` émet uniquement des
                // CREATE TABLE IF NOT EXISTS : les tables existantes (et leurs
                // données) ne sont JAMAIS touchées — aucun ALTER, aucun index
                // ajouté (l'incident ER_TOO_MANY_KEYS du 02/10/2026 venait du
                // mode `alter`, pas utilisé ici). Conséquence : si un modèle
                // (nouvelle table) est déployé sans sa migration SQL, la table
                // est quand même créée au démarrage au lieu de produire des
                // 500 « Unknown table/column ». Les évolutions de tables
                // EXISTANTES (nouvelles colonnes) restent du ressort des
                // migrations SQL, appliquées automatiquement par l'entrypoint
                // (MIGRATIONS_ON_BOOT=true par défaut).
                // Désactivation ponctuelle : DB_SYNC_ON_BOOT=true (sync alter
                // complet, réservé dev) — il n'y a pas de mode « rien du tout ».
                console.log('[DB] Vérification des tables manquantes (sync sans ALTER)…')
                await this._sequelize.query('SET FOREIGN_KEY_CHECKS = 0')
                try {
                    await this._sequelize.sync()
                    console.log('[DB] Tables vérifiées/créées (aucune table existante modifiée).')
                } catch (syncError: any) {
                    console.error('CRITIQUE [DB]: échec de la création des tables manquantes :', syncError?.message || syncError)
                    throw syncError
                } finally {
                    await this._sequelize.query('SET FOREIGN_KEY_CHECKS = 1').catch(() => undefined)
                }
            } else {
                console.log('[DB] Synchronisation automatique du schéma désactivée (DB_SYNC_ON_BOOT non défini)');
            }

            // --- Contraintes UNIQUE nominatives (après les syncs) ---
            // Les `unique: true` ont été retirés des modèles (voir ensureUniqueIndexes) :
            // le sync alter n'émet plus d'ALTER ... UNIQUE (cause racine des index
            // en double auto-suffixés col_2, col_3...). Ce module recrée / pérennise
            // les index UNIQUE nominatifs à chaque boot, en dev comme en prod.
            // Séquençage obligatoire : DOIT s'exécuter APRÈS les syncs (dev) pour
            // couvrir aussi les installations fraîches (tables créées sans unique,
            // puis index créés ici), et DOIT rester actif en production.
            try {
                await ensureUniqueIndexes(this._sequelize);
            } catch (uniqueError: any) {
                console.warn('Warning (ensureUniqueIndexes):', uniqueError?.message || uniqueError);
            }
            await ensurePersonnelMatriculeRegistry(this._sequelize);

            // --- Index NON-UNIQUE recommandés (filtres fréquents / agrégations) ---
            // Idempotents, hors modèles (aucun ALTER déclenché par le sync).
            try {
                await ensurePerformanceIndexes(this._sequelize);
            } catch (perfError: any) {
                console.warn('Warning (ensurePerformanceIndexes):', perfError?.message || perfError);
            }

            // --- Migrations légères bordereau MIXTE (ENUM, colonne, type opération) ---
            try {
                await ensureBordereauFinance(this._sequelize);
            } catch (mixteError: any) {
                console.warn('Warning (ensureBordereauFinance):', mixteError?.message || mixteError);
            }

            try {
                await ensureSanteConsultationTypes(this._sequelize);
            } catch (santeSchemaError: any) {
                console.error('Erreur (ensureSanteConsultationTypes):', santeSchemaError?.message || santeSchemaError);
            }

            try {
                await ensureCahierClasseOption(this._sequelize);
            } catch (cahierSchemaError: any) {
                console.error('Erreur (ensureCahierClasseOption):', cahierSchemaError?.message || cahierSchemaError);
            }

            // --- Seed automatique du socle autorisations (rôles, permissions,
            // liaisons rôle↔permission). Garantit menus et accès en prod
            // (Dokploy) où la base est créée par sync sans données. ---
            try {
                await ensureReferenceData(this._sequelize);
            } catch (refError: any) {
                console.warn('Warning (ensureReferenceData):', refError?.message || refError);
            }

            // --- Seed automatique des comptes administratifs (système) ---
            // Idempotent (upsert) : recrée/met à jour les comptes au boot,
            // y compris sur Dokploy après un déploiement frais. Ne bloque pas
            // le démarrage en cas d'erreur.
            try {
                const { seedComptesParRole } = require('../scripts/seed-comptes-par-role');
                await seedComptesParRole(this._sequelize);
            } catch (seedErr: any) {
                console.warn('Warning (seedComptesParRole):', seedErr);
            }

            // --- Expiration automatique des bourses dépassées ---
            // Restaure les montants originaux des échéances concernées.
            try {
                const { BourseService } = require('../../modules/bourse/services/BourseService');
                await BourseService.expirerBourses();
            } catch (bourseError: any) {
                console.warn('Warning (expirerBourses):', bourseError?.message || bourseError);
            }
        } catch (error: any) {
            if (
                error.name === 'SequelizeUnknownConstraintError' ||
                error?.parent?.code === 'ER_FK_INCORRECT_OPTION' ||
                error?.parent?.code === 'ER_CANT_CREATE_TABLE' ||
                error?.parent?.code === 'ER_TOO_MANY_KEYS' ||
                error?.parent?.code === 'ER_DUP_KEYNAME'
            ) {
                console.warn('Warning (FK constraint ignored):', error.message);
            } else {
                console.error('Database not connected:', error);
            }
        }
    }
}