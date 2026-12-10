import { createHmac, randomUUID } from "crypto";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
  WebAuthnCredential,
} from "@simplewebauthn/server";
import { Op } from "sequelize";
import { JWT_SECRET } from "../../../core/config/jwt";
import { PasskeyChallenge, PasskeyChallengePurpose } from "../models/PasskeyChallenge";
import { PasskeyCredential } from "../models/PasskeyCredential";
import { Utilisateur } from "../models/Utilisateur";

const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const configuredOrigins = process.env.WEBAUTHN_ORIGIN
  || process.env.CORS_ORIGINS
  || process.env.CORS_ORIGIN
  || "http://localhost:4200";
const EXPECTED_ORIGINS = configuredOrigins.split(",").map(origin => origin.trim()).filter(Boolean);
const configuredRpId = process.env.WEBAUTHN_RP_ID;
const RP_ID = configuredRpId || new URL(EXPECTED_ORIGINS[0]).hostname;

interface ChallengeResult {
  id: string;
  challenge: string;
}

function assertCredentialResponse(response: unknown): asserts response is RegistrationResponseJSON {
  if (!response || typeof response !== "object" || typeof (response as RegistrationResponseJSON).id !== "string") {
    throw new Error("Réponse de passkey invalide.");
  }
}

export class PasskeyService {
  static async optionsRegistration(utilisateur: Utilisateur): Promise<{
    challengeId: string;
    options: Awaited<ReturnType<typeof generateRegistrationOptions>>;
  }> {
    const credentials = await PasskeyCredential.findAll({
      where: { utilisateurId: utilisateur.id },
      attributes: ["credentialId", "transports"],
    });
    const options = await generateRegistrationOptions({
      rpName: "Easy Ecole",
      rpID: RP_ID,
      userID: createHmac("sha256", JWT_SECRET).update(`passkey-user:${utilisateur.id}`).digest(),
      userName: utilisateur.identifiant || utilisateur.email,
      userDisplayName: `${utilisateur.prenoms} ${utilisateur.nom}`.trim(),
      attestationType: "none",
      excludeCredentials: credentials.map(credential => ({
        id: credential.credentialId,
        transports: credential.transports ? JSON.parse(credential.transports) : undefined,
      })),
      authenticatorSelection: {
        residentKey: "required",
        userVerification: "required",
      },
    });
    const challenge = await this.creerChallenge(options.challenge, "registration", Number(utilisateur.id));
    return { challengeId: challenge.id, options };
  }

  static async verifierEnregistrement(
    challengeId: string,
    utilisateurId: number,
    response: unknown,
  ): Promise<void> {
    assertCredentialResponse(response);
    const challenge = await this.consommeChallenge(challengeId, "registration", utilisateurId);
    if (!challenge) throw new Error("La demande de création de passkey a expiré. Réessayez.");

    const verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: EXPECTED_ORIGINS,
      expectedRPID: RP_ID,
      requireUserVerification: true,
    });
    if (!verification.verified || !verification.registrationInfo) {
      throw new Error("La vérification de la passkey a échoué.");
    }

    const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
    const existing = await PasskeyCredential.findOne({ where: { credentialId: credential.id } });
    if (existing) throw new Error("Cette passkey est déjà enregistrée.");

    await PasskeyCredential.create({
      utilisateurId,
      credentialId: credential.id,
      publicKey: Buffer.from(credential.publicKey),
      counter: credential.counter,
      transports: JSON.stringify(response.response.transports || []),
      deviceType: credentialDeviceType,
      backedUp: credentialBackedUp,
      createdAt: new Date(),
    });
  }

  static async optionsAuthentification(): Promise<{
    challengeId: string;
    options: Awaited<ReturnType<typeof generateAuthenticationOptions>>;
  }> {
    const options = await generateAuthenticationOptions({
      rpID: RP_ID,
      userVerification: "required",
    });
    const challenge = await this.creerChallenge(options.challenge, "authentication", null);
    return { challengeId: challenge.id, options };
  }

  static async verifierAuthentification(
    challengeId: string,
    response: AuthenticationResponseJSON,
  ): Promise<{ utilisateur: Utilisateur; credential: PasskeyCredential }> {
    if (!response || typeof response.id !== "string") {
      throw new Error("Réponse de passkey invalide.");
    }
    const challenge = await this.consommeChallenge(challengeId, "authentication", null);
    if (!challenge) throw new Error("La demande de connexion a expiré. Réessayez.");

    const credential = await PasskeyCredential.findOne({
      where: { credentialId: response.id },
    });
    if (!credential) throw new Error("Passkey inconnue.");

    const authenticator: WebAuthnCredential = {
      id: credential.credentialId,
      publicKey: new Uint8Array(credential.publicKey),
      counter: Number(credential.counter),
      transports: credential.transports ? JSON.parse(credential.transports) : [],
    };
    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: EXPECTED_ORIGINS,
      expectedRPID: RP_ID,
      credential: authenticator,
      requireUserVerification: true,
    });
    if (!verification.verified) throw new Error("La vérification de la passkey a échoué.");

    credential.counter = verification.authenticationInfo.newCounter;
    credential.backedUp = verification.authenticationInfo.credentialBackedUp;
    await credential.save();

    const utilisateur = await Utilisateur.findByPk(credential.utilisateurId);
    if (!utilisateur) throw new Error("Compte utilisateur introuvable.");
    return { utilisateur, credential };
  }

  static async lister(utilisateurId: number): Promise<Array<{
    id: number;
    deviceType: string;
    backedUp: boolean;
    createdAt: Date;
  }>> {
    const credentials = await PasskeyCredential.findAll({
      where: { utilisateurId },
      attributes: ["id", "deviceType", "backedUp", "createdAt"],
      order: [["createdAt", "DESC"]],
    });
    return credentials.map(credential => ({
      id: Number(credential.id),
      deviceType: credential.deviceType,
      backedUp: credential.backedUp,
      createdAt: credential.createdAt,
    }));
  }

  static async supprimer(utilisateurId: number, credentialId: number): Promise<boolean> {
    const credential = await PasskeyCredential.findOne({
      where: { id: credentialId, utilisateurId },
    });
    if (!credential) return false;
    await credential.destroy();
    return true;
  }

  private static async creerChallenge(
    challenge: string,
    purpose: PasskeyChallengePurpose,
    utilisateurId: number | null,
  ): Promise<ChallengeResult> {
    await PasskeyChallenge.destroy({
      where: { expiresAt: { [Op.lt]: new Date() } },
    });
    const row = await PasskeyChallenge.create({
      id: randomUUID(),
      utilisateurId,
      challenge,
      purpose,
      expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS),
      createdAt: new Date(),
    });
    return { id: row.id, challenge: row.challenge };
  }

  private static async consommeChallenge(
    id: string,
    purpose: PasskeyChallengePurpose,
    utilisateurId: number | null,
  ): Promise<ChallengeResult | null> {
    const transaction = await PasskeyChallenge.sequelize!.transaction();
    try {
      const row = await PasskeyChallenge.findOne({
        where: {
          id,
          purpose,
          utilisateurId,
          expiresAt: { [Op.gt]: new Date() },
        },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!row) {
        await transaction.rollback();
        return null;
      }
      const result = { id: row.id, challenge: row.challenge };
      await row.destroy({ transaction });
      await transaction.commit();
      return result;
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }
}
