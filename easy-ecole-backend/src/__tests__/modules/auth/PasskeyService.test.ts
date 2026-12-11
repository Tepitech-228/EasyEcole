jest.mock("@simplewebauthn/server", () => ({
  generateAuthenticationOptions: jest.fn(),
  generateRegistrationOptions: jest.fn(),
  verifyAuthenticationResponse: jest.fn(),
  verifyRegistrationResponse: jest.fn(),
}));

jest.mock("../../../core/config/jwt", () => ({ JWT_SECRET: "test-secret" }));
jest.mock("../../../modules/auth/models/PasskeyChallenge", () => ({
  PasskeyChallenge: {
    sequelize: { transaction: jest.fn() },
    destroy: jest.fn(),
    create: jest.fn(),
    findOne: jest.fn(),
  },
}));
jest.mock("../../../modules/auth/models/PasskeyCredential", () => ({
  PasskeyCredential: {
    findAll: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
  },
}));
jest.mock("../../../modules/auth/models/Utilisateur", () => ({
  Utilisateur: { findByPk: jest.fn() },
}));

import { generateAuthenticationOptions, verifyRegistrationResponse } from "@simplewebauthn/server";
import { PasskeyChallenge } from "../../../modules/auth/models/PasskeyChallenge";
import { PasskeyCredential } from "../../../modules/auth/models/PasskeyCredential";
import { PasskeyService } from "../../../modules/auth/services/PasskeyService";

describe("PasskeyService", () => {
  const previousWebAuthnOrigin = process.env.WEBAUTHN_ORIGIN;
  const previousWebAuthnRpId = process.env.WEBAUTHN_RP_ID;

  beforeAll(() => {
    process.env.WEBAUTHN_ORIGIN = "https://easyecole.esaecole.com,https://142.44.185.210";
    process.env.WEBAUTHN_RP_ID = "easyecole.esaecole.com";
  });

  afterAll(() => {
    if (previousWebAuthnOrigin === undefined) delete process.env.WEBAUTHN_ORIGIN;
    else process.env.WEBAUTHN_ORIGIN = previousWebAuthnOrigin;
    if (previousWebAuthnRpId === undefined) delete process.env.WEBAUTHN_RP_ID;
    else process.env.WEBAUTHN_RP_ID = previousWebAuthnRpId;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("refuse un challenge d’enregistrement expiré avant la vérification WebAuthn", async () => {
    const transaction = {
      LOCK: { UPDATE: "UPDATE" },
      rollback: jest.fn().mockResolvedValue(undefined),
      commit: jest.fn().mockResolvedValue(undefined),
    };
    (PasskeyChallenge.sequelize!.transaction as jest.Mock).mockResolvedValue(transaction);
    (PasskeyChallenge.findOne as jest.Mock).mockResolvedValue(null);

    await expect(
      PasskeyService.verifierEnregistrement(
        "challenge-expire",
        42,
        { id: "credential-id" },
        "https://easyecole.esaecole.com",
      ),
    ).rejects.toThrow("La demande de création de passkey a expiré.");

    expect(transaction.rollback).toHaveBeenCalledTimes(1);
    expect(verifyRegistrationResponse).not.toHaveBeenCalled();
    expect(PasskeyCredential.create).not.toHaveBeenCalled();
  });

  it("choisit un RP ID distinct selon que la demande vient du domaine ou du serveur de test", async () => {
    (generateAuthenticationOptions as jest.Mock).mockResolvedValue({ challenge: "challenge" });
    (PasskeyChallenge.create as jest.Mock).mockImplementation(async values => values);

    await PasskeyService.optionsAuthentification("https://easyecole.esaecole.com");
    await PasskeyService.optionsAuthentification("https://142.44.185.210");

    expect(generateAuthenticationOptions).toHaveBeenNthCalledWith(1, {
      rpID: "easyecole.esaecole.com",
      userVerification: "required",
    });
    expect(generateAuthenticationOptions).toHaveBeenNthCalledWith(2, {
      rpID: "142.44.185.210",
      userVerification: "required",
    });
    expect(PasskeyChallenge.create).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        origin: "https://142.44.185.210",
        rpId: "142.44.185.210",
      }),
    );
  });

  it("vérifie et enregistre une passkey avec le RP ID du serveur de test", async () => {
    const transaction = {
      LOCK: { UPDATE: "UPDATE" },
      rollback: jest.fn().mockResolvedValue(undefined),
      commit: jest.fn().mockResolvedValue(undefined),
    };
    const challenge = {
      id: "challenge-id",
      challenge: "challenge-value",
      origin: "https://142.44.185.210",
      rpId: "142.44.185.210",
      destroy: jest.fn().mockResolvedValue(undefined),
    };
    (PasskeyChallenge.sequelize!.transaction as jest.Mock).mockResolvedValue(transaction);
    (PasskeyChallenge.findOne as jest.Mock).mockResolvedValue(challenge);
    (verifyRegistrationResponse as jest.Mock).mockResolvedValue({
      verified: true,
      registrationInfo: {
        credential: { id: "test-credential", publicKey: new Uint8Array([1, 2]), counter: 0 },
        credentialDeviceType: "singleDevice",
        credentialBackedUp: false,
      },
    });
    (PasskeyCredential.findOne as jest.Mock).mockResolvedValue(null);

    await PasskeyService.verifierEnregistrement(
      "challenge-id",
      42,
      { id: "test-credential", response: { transports: [] } },
      "https://142.44.185.210",
    );

    expect(verifyRegistrationResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedOrigin: "https://142.44.185.210",
        expectedRPID: "142.44.185.210",
      }),
    );
    expect(PasskeyCredential.create).toHaveBeenCalledWith(
      expect.objectContaining({ rpId: "142.44.185.210" }),
    );
    expect(transaction.commit).toHaveBeenCalledTimes(1);
  });

  it("limite la révocation d’une passkey au compte propriétaire", async () => {
    (PasskeyCredential.findOne as jest.Mock).mockResolvedValue(null);

    await expect(PasskeyService.supprimer(42, 7)).resolves.toBe(false);

    expect(PasskeyCredential.findOne).toHaveBeenCalledWith({
      where: { id: 7, utilisateurId: 42 },
    });
  });
});
