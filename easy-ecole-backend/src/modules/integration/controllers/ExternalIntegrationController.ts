import crypto from "crypto";
import * as bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { Op } from "sequelize";
import { Request, Response } from "express";
import { JWT_SECRET } from "../../../core/config/jwt";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { Utilisateur } from "../../auth/models/Utilisateur";
import { ExternalApplication } from "../models/ExternalApplication";
import { ExternalWebhookDelivery } from "../models/ExternalWebhookDelivery";
import { ExternalAuditLog } from "../models/ExternalAuditLog";
import { ExternalRouteKey } from "../models/ExternalRouteKey";
import { ExternalPartnerAccount } from "../models/ExternalPartnerAccount";
import { ExternalSecretService } from "../services/ExternalSecretService";

export const EXTERNAL_SCOPES = [
  "etudiants:read",
  "etudiants:write",
  "dossiers:read",
  "dossiers:write",
  "paiements:read",
  "paiements:write",
  "notes:read",
  "notes:write",
  "presence:read",
  "presence:write",
  "effectifs:read",
  "factures:read",
] as const;

export const EXTERNAL_ROUTES = [
  { method: "GET", path: "/api/v1/external/v1/health", scope: "etudiants:read", description: "Vérifier la santé de l’API externe" },
  { method: "GET", path: "/api/v1/external/v1/etudiants", scope: "etudiants:read", description: "Lister les étudiants accessibles" },
] as const;

function jsonArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function numberArray(value: unknown): number[] {
  return jsonArray(value).map(Number).filter((id) => Number.isSafeInteger(id) && id > 0);
}

function parseStoredJson(value: unknown): any[] {
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function scopesForRoutes(routes: string[]): string[] {
  return Array.from(new Set(
    EXTERNAL_ROUTES.filter((route) => routes.includes(route.path)).map((route) => route.scope),
  ));
}

function getPartnerPhotoMimeType(buffer: Buffer): string | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

function requireAdmin(req: Request, res: Response): boolean {
  if ((req as any).utilisateurRole !== RolesUtilisateur.ADMIN &&
      (req as any).utilisateurRole !== RolesUtilisateur.INSTITUTION) {
    res.status(403).json({ success: false, message: "Réservé à l’administration." });
    return false;
  }
  return true;
}

export default class ExternalIntegrationController {
  static async listScopes(_req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ success: true, data: EXTERNAL_SCOPES });
  }

  static async listRoutes(_req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ success: true, data: EXTERNAL_ROUTES });
  }

  static async listApplications(req: Request, res: Response): Promise<Response> {
    if (!requireAdmin(req, res)) return res;
    const applications = await ExternalApplication.findAll({
      order: [["name", "ASC"]],
    });
    const accounts = await ExternalPartnerAccount.findAll();
    const usernameByApplicationId = new Map(
      accounts.map((account) => [account.applicationId, account.username]),
    );
    return res.status(200).json({
      success: true,
      data: applications.map((application) => ({
        ...application.toJSON(),
        clientSecretHash: undefined,
        webhookSecretEncrypted: undefined,
        partnerUsername: usernameByApplicationId.get(application.id) || null,
        allowedScopes: jsonArray(parseStoredJson(application.allowedScopes)),
        allowedRoutes: jsonArray(parseStoredJson(application.allowedRoutes)),
        allowedSiteIds: numberArray(parseStoredJson(application.allowedSiteIds)),
        allowedIpAddresses: jsonArray(parseStoredJson(application.allowedIpAddresses)),
      })),
    });
  }

  static async createApplication(req: Request, res: Response): Promise<Response> {
    if (!requireAdmin(req, res)) return res;

    const name = String(req.body?.name || "").trim();
    const code = String(req.body?.code || "").trim();
    const partnerUsername = String(req.body?.partnerUsername || "").trim().toLowerCase();
    if (!name || !code || !/^[a-z0-9._-]{3,100}$/.test(partnerUsername)) {
      return res.status(400).json({
        success: false,
        message: "Nom, code et identifiant partenaire valide (3 à 100 caractères) sont requis.",
      });
    }

    const existing = await ExternalApplication.findOne({ where: { code } });
    if (existing) {
      return res.status(409).json({ success: false, message: "Ce code partenaire existe déjà." });
    }

    const routes = jsonArray(req.body?.allowedRoutes)
      .filter((route) => (EXTERNAL_ROUTES as readonly { path: string }[]).some(item => item.path === route));
    const scopes = scopesForRoutes(routes);
    if (routes.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Sélectionnez au moins une route API à autoriser.",
      });
    }

    const existingAccount = await ExternalPartnerAccount.findOne({
      where: { username: partnerUsername },
    });
    if (existingAccount) {
      return res.status(409).json({ success: false, message: "Cet identifiant partenaire existe déjà." });
    }

    const siteIds = numberArray(req.body?.allowedSiteIds);
    const ipAddresses = jsonArray(req.body?.allowedIpAddresses);
    const photoFile = (req as any).file as { buffer: Buffer } | undefined;
    const photoMimeType = photoFile ? getPartnerPhotoMimeType(photoFile.buffer) : null;
    if (photoFile && !photoMimeType) {
      return res.status(400).json({
        success: false,
        message: "Format de photo non accepté. Utilisez JPEG, PNG ou WebP.",
      });
    }
    const clientId = `ext_${crypto.randomBytes(12).toString("hex")}`;
    const clientSecret = ExternalSecretService.generateSecret();
    const webhookSecret = ExternalSecretService.generateSecret();
    const temporaryPassword = ExternalSecretService.generateSecret(24);

    const application = await ExternalApplication.create({
      name,
      code,
      clientId,
      clientSecretHash: ExternalSecretService.sha256(clientSecret),
      environment: ["local", "recette", "production"].includes(req.body?.environment)
        ? req.body.environment
        : "recette",
      active: req.body?.active !== false,
      allowedScopes: JSON.stringify(scopes),
      allowedRoutes: JSON.stringify(routes),
      allowedSiteIds: JSON.stringify(siteIds),
      allowedIpAddresses: JSON.stringify(ipAddresses),
      webhookUrl: req.body?.webhookUrl ? String(req.body.webhookUrl).trim() : null,
      webhookSecretEncrypted: ExternalSecretService.encrypt(webhookSecret),
      rateLimitPerMinute: Math.min(10000, Math.max(1, Number(req.body?.rateLimitPerMinute) || 300)),
      expiresAt: req.body?.expiresAt ? new Date(req.body.expiresAt) : null,
    });

    await ExternalPartnerAccount.create({
      applicationId: application.id,
      username: partnerUsername,
      passwordHash: await bcrypt.hash(temporaryPassword, 12),
      photoMimeType,
      photoData: photoFile ? photoFile.buffer.toString("base64") : null,
    });

    const routeKeys: Array<{ route: string; routeKeyId: string; routeKey: string }> = [];
    for (const routePath of routes) {
      const routeKeyId = `key_${crypto.randomBytes(8).toString("hex")}`;
      const routeKey = ExternalSecretService.generateSecret();
      await ExternalRouteKey.create({
        applicationId: application.id,
        routeKeyId,
        routePath,
        keyHash: ExternalSecretService.sha256(routeKey),
        active: true,
        expiresAt: application.expiresAt,
      });
      routeKeys.push({ route: routePath, routeKeyId, routeKey });
    }

    return res.status(201).json({
      success: true,
      message: "Application partenaire créée. Conservez les secrets, ils ne seront plus affichés.",
      data: {
        application: {
          ...application.toJSON(),
          clientSecretHash: undefined,
          webhookSecretEncrypted: undefined,
          allowedScopes: scopes,
          allowedRoutes: routes,
          allowedSiteIds: siteIds,
          allowedIpAddresses: ipAddresses,
        },
        partner_username: partnerUsername,
        partner_temporary_password: temporaryPassword,
        portal_url: `${req.protocol}://${req.get("host")}/partner-portal`,
        route_keys: routeKeys,
      },
    });
  }

  static async updateApplication(req: Request, res: Response): Promise<Response> {
    if (!requireAdmin(req, res)) return res;
    const application = await ExternalApplication.findByPk(req.params.id);
    if (!application) return res.status(404).json({ success: false, message: "Application introuvable." });

    const allowedSiteIds = req.body?.allowedSiteIds === undefined
      ? numberArray(parseStoredJson(application.allowedSiteIds))
      : numberArray(req.body.allowedSiteIds);
    const allowedIpAddresses = req.body?.allowedIpAddresses === undefined
      ? parseStoredJson(application.allowedIpAddresses)
      : jsonArray(req.body.allowedIpAddresses);
    const allowedRoutes = req.body?.allowedRoutes === undefined
      ? parseStoredJson(application.allowedRoutes)
      : jsonArray(req.body.allowedRoutes).filter((route) =>
          (EXTERNAL_ROUTES as readonly { path: string }[]).some(item => item.path === route));
    const effectiveScopes = scopesForRoutes(allowedRoutes);

    await application.update({
      name: req.body?.name === undefined ? application.name : String(req.body.name).trim(),
      environment: req.body?.environment === undefined ? application.environment : req.body.environment,
      active: req.body?.active === undefined ? application.active : Boolean(req.body.active),
      allowedScopes: JSON.stringify(effectiveScopes),
      allowedSiteIds: JSON.stringify(allowedSiteIds),
      allowedRoutes: JSON.stringify(allowedRoutes),
      allowedIpAddresses: JSON.stringify(allowedIpAddresses),
      webhookUrl: req.body?.webhookUrl === undefined
        ? application.webhookUrl
        : (String(req.body.webhookUrl).trim() || null),
      rateLimitPerMinute: req.body?.rateLimitPerMinute === undefined
        ? application.rateLimitPerMinute
        : Math.min(10000, Math.max(1, Number(req.body.rateLimitPerMinute))),
      expiresAt: req.body?.expiresAt === undefined
        ? application.expiresAt
        : (req.body.expiresAt ? new Date(req.body.expiresAt) : null),
    });

    const existingKeys = await ExternalRouteKey.findAll({
      where: { applicationId: application.id },
    });
    for (const routeKey of existingKeys) {
      if (!allowedRoutes.includes(routeKey.routePath) && routeKey.active) {
        await routeKey.update({ active: false });
      }
    }
    const newRouteKeys: Array<{ route: string; routeKeyId: string; routeKey: string }> = [];
    for (const routePath of allowedRoutes) {
      const existing = existingKeys.find(routeKey => routeKey.routePath === routePath);
      if (existing?.active) continue;
      const routeKeyId = `key_${crypto.randomBytes(8).toString("hex")}`;
      const routeKey = ExternalSecretService.generateSecret();
      if (existing) {
        await existing.update({
          routeKeyId,
          keyHash: ExternalSecretService.sha256(routeKey),
          active: true,
          expiresAt: application.expiresAt,
        });
      } else {
        await ExternalRouteKey.create({
          applicationId: application.id,
          routeKeyId,
          routePath,
          keyHash: ExternalSecretService.sha256(routeKey),
          active: true,
          expiresAt: application.expiresAt,
        });
      }
      newRouteKeys.push({ route: routePath, routeKeyId, routeKey });
    }
    return res.status(200).json({
      success: true,
      data: {
        ...application.toJSON(),
        clientSecretHash: undefined,
        webhookSecretEncrypted: undefined,
        allowedScopes: effectiveScopes,
        allowedRoutes,
        allowedSiteIds,
        allowedIpAddresses,
      },
      route_keys: newRouteKeys,
    });
  }

  static async rotatePartnerPassword(req: Request, res: Response): Promise<Response> {
    if (!requireAdmin(req, res)) return res;
    const application = await ExternalApplication.findByPk(req.params.id);
    if (!application) return res.status(404).json({ success: false, message: "Application introuvable." });

    const account = await ExternalPartnerAccount.findOne({
      where: { applicationId: application.id },
    });
    if (!account) return res.status(404).json({ success: false, message: "Compte partenaire introuvable." });

    const temporaryPassword = ExternalSecretService.generateSecret(24);
    await account.update({
      passwordHash: await bcrypt.hash(temporaryPassword, 12),
      tokenVersion: account.tokenVersion + 1,
    });
    return res.status(200).json({
      success: true,
      message: "Mot de passe renouvelé. Les sessions partenaires précédentes sont invalidées.",
      data: {
        username: account.username,
        temporary_password: temporaryPassword,
        portal_url: `${req.protocol}://${req.get("host")}/partner-portal`,
      },
    });
  }

  static async rotateSecret(req: Request, res: Response): Promise<Response> {
    if (!requireAdmin(req, res)) return res;
    const application = await ExternalApplication.findByPk(req.params.id);
    if (!application) return res.status(404).json({ success: false, message: "Application introuvable." });

    const clientSecret = ExternalSecretService.generateSecret();
    await application.update({ clientSecretHash: ExternalSecretService.sha256(clientSecret) });
    return res.status(200).json({
      success: true,
      message: "Secret renouvelé. L’ancien secret est désormais invalide.",
      data: { client_secret: clientSecret },
    });
  }

  static async listRouteKeys(req: Request, res: Response): Promise<Response> {
    if (!requireAdmin(req, res)) return res;
    const routeKeys = await ExternalRouteKey.findAll({
      where: { applicationId: Number(req.params.id) },
      order: [["routePath", "ASC"]],
    });
    return res.status(200).json({
      success: true,
      data: routeKeys.map(routeKey => ({
        id: routeKey.id,
        routeKeyId: routeKey.routeKeyId,
        routePath: routeKey.routePath,
        active: routeKey.active,
        expiresAt: routeKey.expiresAt,
      })),
    });
  }

  static async rotateRouteKey(req: Request, res: Response): Promise<Response> {
    if (!requireAdmin(req, res)) return res;
    const routeKey = await ExternalRouteKey.findOne({
      where: {
        applicationId: Number(req.params.id),
        routeKeyId: req.params.routeKeyId,
      },
    });
    if (!routeKey) return res.status(404).json({ success: false, message: "Clé de route introuvable." });

    const newKey = ExternalSecretService.generateSecret();
    await routeKey.update({ keyHash: ExternalSecretService.sha256(newKey), active: true });
    return res.status(200).json({
      success: true,
      message: "Clé de route renouvelée.",
      data: { routeKeyId: routeKey.routeKeyId, routeKey: newKey },
    });
  }

  static async listDeliveries(req: Request, res: Response): Promise<Response> {
    if (!requireAdmin(req, res)) return res;
    const deliveries = await ExternalWebhookDelivery.findAll({
      where: req.params.applicationId
        ? { applicationId: Number(req.params.applicationId) }
        : undefined,
      order: [["createdAt", "DESC"]],
      limit: 100,
    });
    return res.status(200).json({ success: true, data: deliveries });
  }

  static async listAudit(req: Request, res: Response): Promise<Response> {
    if (!requireAdmin(req, res)) return res;
    const rows = await ExternalAuditLog.findAll({
      order: [["createdAt", "DESC"]],
      limit: 200,
      where: req.query.applicationId
        ? { applicationId: Number(req.query.applicationId) }
        : undefined,
    });
    return res.status(200).json({ success: true, data: rows });
  }

  static async loginPartner(req: Request, res: Response): Promise<Response> {
    const username = String(req.body?.username || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!username || !password) {
      return res.status(400).json({
        success: false,
        error: { code: "CREDENTIALS_REQUIRED", message: "Identifiant et mot de passe requis." },
      });
    }

    const account = await ExternalPartnerAccount.findOne({ where: { username } });
    if (!account || !(await bcrypt.compare(password, account.passwordHash))) {
      return res.status(401).json({
        success: false,
        error: { code: "INVALID_CREDENTIALS", message: "Identifiant ou mot de passe incorrect." },
      });
    }

    const application = await ExternalApplication.findByPk(account.applicationId);
    if (!application || !application.active ||
        (application.expiresAt && application.expiresAt.getTime() <= Date.now())) {
      return res.status(403).json({
        success: false,
        error: { code: "APPLICATION_DISABLED", message: "Compte partenaire désactivé ou expiré." },
      });
    }

    const allowedRoutes = jsonArray(parseStoredJson(application.allowedRoutes));
    const allowedScopes = scopesForRoutes(allowedRoutes);
    const routeKeys = await ExternalRouteKey.findAll({
      where: {
        applicationId: application.id,
        routePath: { [Op.in]: allowedRoutes },
        active: true,
        [Op.or]: [{ expiresAt: null }, { expiresAt: { [Op.gt]: new Date() } }],
      },
    });
    const routeKeyByPath = new Map(routeKeys.map((routeKey) => [routeKey.routePath, routeKey.routeKeyId]));
    const routes = EXTERNAL_ROUTES
      .filter((route) =>
        allowedRoutes.includes(route.path) &&
        allowedScopes.includes(route.scope) &&
        routeKeyByPath.has(route.path))
      .map((route) => ({
        ...route,
        routeKeyId: routeKeyByPath.get(route.path),
      }));

    if (routes.length === 0) {
      return res.status(403).json({
        success: false,
        error: { code: "NO_ROUTE_AUTHORIZED", message: "Aucune route API n’est actuellement autorisée pour ce compte." },
      });
    }

    const scopes = Array.from(new Set(routes.map((route) => route.scope)));
    const accessToken = jwt.sign(
      {
        kind: "external_application",
        applicationId: application.id,
        partnerAccountId: account.id,
        tokenVersion: account.tokenVersion,
        clientId: application.clientId,
        scopes,
        siteIds: numberArray(parseStoredJson(application.allowedSiteIds)),
      },
      JWT_SECRET,
      { expiresIn: "1h" },
    );

    await application.update({ lastUsedAt: new Date() });
    return res.status(200).json({
      success: true,
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: 3600,
      application: { name: application.name, code: application.code },
      photo_data_uri: account.photoData && account.photoMimeType
        ? `data:${account.photoMimeType};base64,${account.photoData}`
        : null,
      routes,
    });
  }

  static async externalHealth(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({
      success: true,
      data: {
        status: "healthy",
        timestamp: new Date().toISOString(),
        application: (req as any).externalApplication?.code,
      },
      request_id: (req as any).requestId,
    });
  }

  static async listStudents(req: Request, res: Response): Promise<Response> {
    const application = (req as any).externalApplication as ExternalApplication;
    const allowedSiteIds = ((req as any).externalSiteIds || []) as number[];
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const offset = (page - 1) * limit;

    const where: any = {
      role: RolesUtilisateur.APPRENANT,
      etablissementId: { [Op.in]: allowedSiteIds },
    };
    const search = String(req.query.search || "").trim();
    if (search) {
      where[Op.or] = [
        { nom: { [Op.like]: `%${search}%` } },
        { prenoms: { [Op.like]: `%${search}%` } },
        { identifiant: { [Op.like]: `%${search}%` } },
      ];
    }

    const { count, rows } = await Utilisateur.findAndCountAll({
      where,
      attributes: ["id", "nom", "prenoms", "identifiant", "email", "contact", "etablissementId"],
      limit,
      offset,
      order: [["id", "DESC"]],
      distinct: true,
    });
    return res.status(200).json({
      success: true,
      data: rows,
      pagination: {
        page,
        limit,
        total: count,
        total_pages: Math.ceil(count / limit),
      },
      request_id: (req as any).requestId,
    });
  }
}
