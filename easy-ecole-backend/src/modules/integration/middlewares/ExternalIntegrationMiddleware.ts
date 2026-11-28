import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { Op } from "sequelize";
import { JWT_SECRET } from "../../../core/config/jwt";
import { ExternalApplication } from "../models/ExternalApplication";
import { ExternalAuditLog } from "../models/ExternalAuditLog";
import { ExternalIdempotencyKey } from "../models/ExternalIdempotencyKey";
import { ExternalRouteKey } from "../models/ExternalRouteKey";
import { ExternalPartnerAccount } from "../models/ExternalPartnerAccount";
import { ExternalSecretService } from "../services/ExternalSecretService";
import { EXTERNAL_ROUTES } from "../controllers/ExternalIntegrationController";
import crypto from "crypto";

const requestWindows = new Map<string, { startedAt: number; count: number }>();

function parseJsonArray(value: unknown): string[] {
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function parseJsonNumberArray(value: unknown): number[] {
  return parseJsonArray(value)
    .map(Number)
    .filter((id) => Number.isSafeInteger(id) && id > 0);
}

export function requireExternalScope(scope: string) {
  return async (req: Request, res: Response, next: NextFunction): Promise<Response | void> => {
    const startedAt = Date.now();
    const requestId = String(req.headers["x-request-id"] || crypto.randomUUID());
    res.setHeader("X-Request-ID", requestId);

    const authorization = req.headers.authorization;
    if (!authorization?.startsWith("Bearer ")) {
      await recordAudit(req, null, 401, startedAt, requestId);
      return res.status(401).json({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Jeton partenaire absent." },
        request_id: requestId,
      });
    }

    let payload: any;
    try {
      payload = jwt.verify(authorization.slice(7), JWT_SECRET) as any;
    } catch {
      await recordAudit(req, null, 401, startedAt, requestId);
      return res.status(401).json({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Jeton partenaire invalide ou expiré." },
        request_id: requestId,
      });
    }

    if (payload.kind !== "external_application" || !payload.applicationId) {
      await recordAudit(req, null, 401, startedAt, requestId);
      return res.status(401).json({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Jeton partenaire invalide." },
        request_id: requestId,
      });
    }

    try {
      const application = await ExternalApplication.findByPk(payload.applicationId);
      if (
        !application ||
        !application.active ||
        (application.expiresAt && application.expiresAt.getTime() <= Date.now())
      ) {
        await recordAudit(req, null, 401, startedAt, requestId);
        return res.status(401).json({
          success: false,
          error: { code: "UNAUTHORIZED", message: "Application partenaire inactive ou expirée." },
          request_id: requestId,
        });
      }

      const partnerAccountId = Number(payload.partnerAccountId);
      const partnerAccount = Number.isSafeInteger(partnerAccountId)
        ? await ExternalPartnerAccount.findOne({
            where: { id: partnerAccountId, applicationId: application.id },
          })
        : null;
      if (!partnerAccount || partnerAccount.tokenVersion !== payload.tokenVersion) {
        await recordAudit(req, application.id, 401, startedAt, requestId);
        return res.status(401).json({
          success: false,
          error: { code: "UNAUTHORIZED", message: "Session partenaire invalide ou révoquée." },
          request_id: requestId,
        });
      }

      const ipAddress = String(req.ip || "");
      const allowedIps = parseJsonArray(application.allowedIpAddresses);
      if (allowedIps.length > 0 && !allowedIps.includes(ipAddress)) {
        await recordAudit(req, application.id, 403, startedAt, requestId);
        return res.status(403).json({
          success: false,
          error: { code: "IP_NOT_ALLOWED", message: "Adresse IP non autorisée." },
          request_id: requestId,
        });
      }

      const applicationScopes = parseJsonArray(application.allowedScopes);
      const tokenScopes = Array.isArray(payload.scopes) ? payload.scopes.map(String) : [];
      if (!applicationScopes.includes(scope) || !tokenScopes.includes(scope)) {
        await recordAudit(req, application.id, 403, startedAt, requestId);
        return res.status(403).json({
          success: false,
          error: { code: "INSUFFICIENT_SCOPE", message: `Scope requis: ${scope}` },
          request_id: requestId,
        });
      }

      const allowedRoutes = parseJsonArray(application.allowedRoutes);
      const requestPath = (req.originalUrl || req.path).split("?", 1)[0];
      const route = EXTERNAL_ROUTES.find((item) =>
        item.method === req.method &&
        item.path === requestPath &&
        allowedRoutes.includes(item.path));
      if (!route) {
        await recordAudit(req, application.id, 403, startedAt, requestId);
        return res.status(403).json({
          success: false,
          error: { code: "ROUTE_NOT_ALLOWED", message: "Cette route n’est pas autorisée pour cette application." },
          request_id: requestId,
        });
      }

      const routeKeyId = String(req.headers["x-route-key-id"] || "").trim();
      const routeKey = String(req.headers["x-route-key"] || "").trim();
      if (!routeKeyId || !routeKey) {
        await recordAudit(req, application.id, 401, startedAt, requestId);
        return res.status(401).json({
          success: false,
          error: { code: "ROUTE_KEY_REQUIRED", message: "La clé propre à cette route est requise." },
          request_id: requestId,
        });
      }

      const routeCredential = await ExternalRouteKey.findOne({
        where: {
          applicationId: application.id,
          routeKeyId,
          routePath: route.path,
          active: true,
        },
      });
      if (
        !routeCredential ||
        (routeCredential.expiresAt && routeCredential.expiresAt.getTime() <= Date.now())
      ) {
        await recordAudit(req, application.id, 401, startedAt, requestId);
        return res.status(401).json({
          success: false,
          error: { code: "INVALID_ROUTE_KEY", message: "Clé de route invalide, inactive ou expirée." },
          request_id: requestId,
        });
      }

      const receivedHash = ExternalSecretService.sha256(routeKey);
      const receivedBuffer = Buffer.from(receivedHash, "utf8");
      const expectedBuffer = Buffer.from(routeCredential.keyHash, "utf8");
      if (
        receivedBuffer.length !== expectedBuffer.length ||
        !crypto.timingSafeEqual(receivedBuffer, expectedBuffer)
      ) {
        await recordAudit(req, application.id, 401, startedAt, requestId);
        return res.status(401).json({
          success: false,
          error: { code: "INVALID_ROUTE_KEY", message: "Clé de route invalide." },
          request_id: requestId,
        });
      }

      const windowKey = `application:${application.id}:minute`;
      const now = Date.now();
      let window = requestWindows.get(windowKey);
      if (!window || now - window.startedAt >= 60_000) {
        window = { startedAt: now, count: 0 };
        requestWindows.set(windowKey, window);
      }
      window.count += 1;
      if (window.count > application.rateLimitPerMinute) {
        res.setHeader("Retry-After", "60");
        await recordAudit(req, application.id, 429, startedAt, requestId);
        return res.status(429).json({
          success: false,
          error: { code: "RATE_LIMITED", message: "Limite de débit dépassée." },
          request_id: requestId,
        });
      }

      (req as any).externalApplication = application;
      (req as any).externalApplicationId = application.id;
      (req as any).externalSiteIds = parseJsonNumberArray(application.allowedSiteIds);
      (req as any).requestId = requestId;
      await application.update({ lastUsedAt: new Date() });

      res.on("finish", () => {
        void recordAudit(
          req,
          application.id,
          res.statusCode,
          startedAt,
          requestId,
        );
      });
      return next();
    } catch (error) {
      await recordAudit(req, Number(payload.applicationId) || null, 500, startedAt, requestId);
      return next(error);
    }
  };
}

export function requireIdempotencyKey(req: Request, res: Response, next: NextFunction): void {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    next();
    return;
  }

  const applicationId = Number((req as any).externalApplicationId);
  const rawKey = String(req.headers["idempotency-key"] || "").trim();
  if (!applicationId || !rawKey) {
    res.status(400).json({
      success: false,
      error: {
        code: "IDEMPOTENCY_KEY_REQUIRED",
        message: "L’en-tête Idempotency-Key est requis pour cette opération.",
      },
      request_id: (req as any).requestId,
    });
    return;
  }

  const keyHash = crypto.createHash("sha256").update(`${applicationId}:${rawKey}`).digest("hex");
  const requestHash = crypto
    .createHash("sha256")
    .update(JSON.stringify(req.body || {}))
    .digest("hex");

  void ExternalIdempotencyKey.findOne({
    where: { applicationId, keyHash, expiresAt: { [Op.gt]: new Date() } },
  }).then(existing => {
    if (existing) {
      if (existing.requestHash !== requestHash) {
        res.status(409).json({
          success: false,
          error: {
            code: "IDEMPOTENCY_KEY_CONFLICT",
            message: "Cette clé a déjà été utilisée avec une autre requête.",
          },
          request_id: (req as any).requestId,
        });
        return;
      }
      res.status(existing.responseStatus).json(JSON.parse(existing.responseBodyJson));
      return;
    }

    const originalJson = res.json.bind(res);
    res.json = ((body: any) => {
      const responseStatus = res.statusCode;
      if (responseStatus >= 200 && responseStatus < 300) {
        void ExternalIdempotencyKey.create({
          applicationId,
          keyHash,
          requestHash,
          responseStatus,
          responseBodyJson: JSON.stringify(body || {}),
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        }).catch(error => {
          console.error("[ExternalAPI] Impossible d’enregistrer la réponse idempotente", error);
        });
      }
      return originalJson(body);
    }) as any;
    next();
  }).catch(error => {
    console.error("[ExternalAPI] Erreur idempotence", error);
    res.status(500).json({
      success: false,
      error: { code: "INTERNAL_ERROR", message: "Erreur de gestion de l’idempotence." },
      request_id: (req as any).requestId,
    });
  });
}

async function recordAudit(
  req: Request,
  applicationId: number | null,
  httpStatus: number,
  startedAt: number,
  requestId: string,
): Promise<void> {
  try {
    const siteHeader = req.headers["x-site-id"];
    await ExternalAuditLog.create({
      applicationId,
      requestId,
      method: req.method,
      path: req.originalUrl || req.path,
      httpStatus,
      ipAddress: String(req.ip || ""),
      siteId: siteHeader ? Number(siteHeader) : null,
      durationMs: Date.now() - startedAt,
    });
  } catch (error) {
    console.error("[ExternalAPI] Impossible d’enregistrer l’audit", error);
  }
}
