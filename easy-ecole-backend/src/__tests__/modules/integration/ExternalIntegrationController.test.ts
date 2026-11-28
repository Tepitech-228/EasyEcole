import { mockRequest, mockResponse } from "../../helpers/express-mocks";
import * as bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import ExternalIntegrationController from "../../../modules/integration/controllers/ExternalIntegrationController";

jest.mock("../../../core/config/jwt", () => ({ JWT_SECRET: "test-secret" }));
jest.mock("bcrypt", () => ({ compare: jest.fn(), hash: jest.fn() }));
jest.mock("jsonwebtoken", () => ({ sign: jest.fn() }));
jest.mock("../../../modules/auth/models/Utilisateur", () => ({
  Utilisateur: { findAndCountAll: jest.fn() },
}));
jest.mock("../../../modules/integration/models/ExternalApplication", () => ({
  ExternalApplication: { findByPk: jest.fn(), findOne: jest.fn(), findAll: jest.fn(), create: jest.fn() },
}));
jest.mock("../../../modules/integration/models/ExternalPartnerAccount", () => ({
  ExternalPartnerAccount: { findOne: jest.fn(), findAll: jest.fn(), create: jest.fn() },
}));
jest.mock("../../../modules/integration/models/ExternalRouteKey", () => ({
  ExternalRouteKey: { findOne: jest.fn(), findAll: jest.fn(), create: jest.fn() },
}));
jest.mock("../../../modules/integration/models/ExternalWebhookDelivery", () => ({
  ExternalWebhookDelivery: { findAll: jest.fn() },
}));
jest.mock("../../../modules/integration/models/ExternalAuditLog", () => ({
  ExternalAuditLog: { findAll: jest.fn(), create: jest.fn() },
}));
jest.mock("../../../modules/integration/services/ExternalSecretService", () => ({
  ExternalSecretService: {
    generateSecret: jest.fn(),
    sha256: jest.fn(),
    encrypt: jest.fn(),
  },
}));

const { ExternalApplication } = require("../../../modules/integration/models/ExternalApplication");
const { ExternalPartnerAccount } = require("../../../modules/integration/models/ExternalPartnerAccount");
const { ExternalRouteKey } = require("../../../modules/integration/models/ExternalRouteKey");

describe("External partner login", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("rejects an unknown partner username", async () => {
    ExternalPartnerAccount.findOne.mockResolvedValue(null);
    const req = mockRequest({ body: { username: "unknown", password: "wrong" } });
    const res = mockResponse();

    await ExternalIntegrationController.loginPartner(req, res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      error: expect.objectContaining({ code: "INVALID_CREDENTIALS" }),
    }));
    expect(bcrypt.compare).not.toHaveBeenCalled();
  });

  it("returns only active pre-authorized routes after password verification", async () => {
    const account = {
      id: 12,
      applicationId: 8,
      username: "partner_one",
      passwordHash: "bcrypt-hash",
      tokenVersion: 4,
      photoMimeType: "image/png",
      photoData: "cGhvdG8=",
    };
    const update = jest.fn().mockResolvedValue(undefined);
    const application = {
      id: 8,
      name: "Partenaire ERP",
      code: "erp",
      clientId: "ext_123",
      active: true,
      expiresAt: null,
      allowedRoutes: '["/api/v1/external/v1/etudiants"]',
      allowedScopes: '["etudiants:read"]',
      allowedSiteIds: "[3]",
      update,
    };
    ExternalPartnerAccount.findOne.mockResolvedValue(account);
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    ExternalApplication.findByPk.mockResolvedValue(application);
    ExternalRouteKey.findAll.mockResolvedValue([{
      routePath: "/api/v1/external/v1/etudiants",
      routeKeyId: "key_students",
    }]);
    (jwt.sign as jest.Mock).mockReturnValue("short-lived-token");
    const req = mockRequest({ body: { username: "PARTNER_ONE", password: "correct" } });
    const res = mockResponse();

    await ExternalIntegrationController.loginPartner(req, res);

    expect(bcrypt.compare).toHaveBeenCalledWith("correct", "bcrypt-hash");
    expect(jwt.sign).toHaveBeenCalledWith(expect.objectContaining({
      kind: "external_application",
      partnerAccountId: 12,
      tokenVersion: 4,
      scopes: ["etudiants:read"],
    }), "test-secret", { expiresIn: "1h" });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      access_token: "short-lived-token",
      photo_data_uri: "data:image/png;base64,cGhvdG8=",
      routes: [expect.objectContaining({
        path: "/api/v1/external/v1/etudiants",
        routeKeyId: "key_students",
      })],
    }));
    expect(update).toHaveBeenCalled();
  });
});
