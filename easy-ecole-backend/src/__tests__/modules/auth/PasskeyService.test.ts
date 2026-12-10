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

import { verifyRegistrationResponse } from "@simplewebauthn/server";
import { PasskeyChallenge } from "../../../modules/auth/models/PasskeyChallenge";
import { PasskeyCredential } from "../../../modules/auth/models/PasskeyCredential";
import { PasskeyService } from "../../../modules/auth/services/PasskeyService";

describe("PasskeyService", () => {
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
      PasskeyService.verifierEnregistrement("challenge-expire", 42, { id: "credential-id" }),
    ).rejects.toThrow("La demande de création de passkey a expiré.");

    expect(transaction.rollback).toHaveBeenCalledTimes(1);
    expect(verifyRegistrationResponse).not.toHaveBeenCalled();
    expect(PasskeyCredential.create).not.toHaveBeenCalled();
  });

  it("limite la révocation d’une passkey au compte propriétaire", async () => {
    (PasskeyCredential.findOne as jest.Mock).mockResolvedValue(null);

    await expect(PasskeyService.supprimer(42, 7)).resolves.toBe(false);

    expect(PasskeyCredential.findOne).toHaveBeenCalledWith({
      where: { id: 7, utilisateurId: 42 },
    });
  });
});
