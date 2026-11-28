import { mockRequest, mockResponse, mockNext } from "../../helpers/express-mocks";
import jwt from "jsonwebtoken";
import { requireExternalScope } from "../../../modules/integration/middlewares/ExternalIntegrationMiddleware";

jest.mock("../../../core/config/jwt", () => ({ JWT_SECRET: "test-secret" }));
jest.mock("jsonwebtoken", () => ({ verify: jest.fn() }));
jest.mock("../../../modules/integration/controllers/ExternalIntegrationController", () => ({
  EXTERNAL_ROUTES: [
    {
      method: "GET",
      path: "/api/v1/external/v1/etudiants",
      scope: "etudiants:read",
      description: "Lister les étudiants",
    },
  ],
}));
jest.mock("../../../modules/integration/models/ExternalApplication", () => ({
  ExternalApplication: { findByPk: jest.fn() },
}));
jest.mock("../../../modules/integration/models/ExternalPartnerAccount", () => ({
  ExternalPartnerAccount: { findOne: jest.fn() },
}));
jest.mock("../../../modules/integration/models/ExternalRouteKey", () => ({
  ExternalRouteKey: { findOne: jest.fn() },
}));
jest.mock("../../../modules/integration/models/ExternalAuditLog", () => ({
  ExternalAuditLog: { create: jest.fn().mockResolvedValue(undefined) },
}));
jest.mock("../../../modules/integration/models/ExternalIdempotencyKey", () => ({
  ExternalIdempotencyKey: { findOne: jest.fn(), create: jest.fn() },
}));
jest.mock("../../../modules/integration/services/ExternalSecretService", () => ({
  ExternalSecretService: { sha256: jest.fn().mockReturnValue("hashed-route-key") },
}));

const { ExternalApplication } = require("../../../modules/integration/models/ExternalApplication");
const { ExternalPartnerAccount } = require("../../../modules/integration/models/ExternalPartnerAccount");
const { ExternalRouteKey } = require("../../../modules/integration/models/ExternalRouteKey");

describe("External partner route authorization", () => {
  const application = {
    id: 8,
    active: true,
    expiresAt: null,
    allowedIpAddresses: "[]",
    allowedScopes: '["etudiants:read"]',
    allowedRoutes: '["/api/v1/external/v1/etudiants"]',
    allowedSiteIds: "[3]",
    rateLimitPerMinute: 60,
    update: jest.fn().mockResolvedValue(undefined),
  };
  const payload = {
    kind: "external_application",
    applicationId: 8,
    partnerAccountId: 12,
    tokenVersion: 0,
    scopes: ["etudiants:read"],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (jwt.verify as jest.Mock).mockReturnValue(payload);
    ExternalApplication.findByPk.mockResolvedValue(application);
    ExternalPartnerAccount.findOne.mockResolvedValue({ tokenVersion: 0 });
  });

  function request(headers: Record<string, string> = {}) {
    return mockRequest({
      method: "GET",
      originalUrl: "/api/v1/external/v1/etudiants",
      path: "/external/v1/etudiants",
      ip: "127.0.0.1",
      headers: { authorization: "Bearer session-token", ...headers },
    });
  }

  it("denies an authorized route when its individual route key is missing", async () => {
    const req = request();
    const res = mockResponse();
    const next = mockNext();

    await requireExternalScope("etudiants:read")(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      error: expect.objectContaining({ code: "ROUTE_KEY_REQUIRED" }),
    }));
    expect(next).not.toHaveBeenCalled();
  });

  it("denies a scope that is absent from the partner session token", async () => {
    (jwt.verify as jest.Mock).mockReturnValue({ ...payload, scopes: [] });
    const req = request();
    const res = mockResponse();
    const next = mockNext();

    await requireExternalScope("etudiants:read")(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      error: expect.objectContaining({ code: "INSUFFICIENT_SCOPE" }),
    }));
    expect(ExternalRouteKey.findOne).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it("denies a route not explicitly assigned to the partner", async () => {
    application.allowedRoutes = '["/api/v1/external/v1/health"]';
    const req = request();
    const res = mockResponse();
    const next = mockNext();

    await requireExternalScope("etudiants:read")(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      error: expect.objectContaining({ code: "ROUTE_NOT_ALLOWED" }),
    }));
    expect(ExternalRouteKey.findOne).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
    application.allowedRoutes = '["/api/v1/external/v1/etudiants"]';
  });

  it("continues only when the active route-specific key matches", async () => {
    ExternalRouteKey.findOne.mockResolvedValue({
      keyHash: "hashed-route-key",
      expiresAt: null,
    });
    const req = request({
      "x-route-key-id": "key_1",
      "x-route-key": "the-route-secret",
    });
    const res = mockResponse();
    (res as any).on = jest.fn();
    const next = mockNext();

    await requireExternalScope("etudiants:read")(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect((req as any).externalApplicationId).toBe(8);
  });
});
