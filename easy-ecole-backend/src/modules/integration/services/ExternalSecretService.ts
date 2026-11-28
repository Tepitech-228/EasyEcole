import crypto from "crypto";

function masterKey(): Buffer {
  const env = process.env.ENCRYPTION_MASTER_KEY?.trim();
  if (env && /^[a-fA-F0-9]{64}$/.test(env)) return Buffer.from(env, "hex");

  const fs = require("fs");
  const path = require("path");
  const keyPath = path.resolve(process.cwd(), ".keys", "master.key");
  if (fs.existsSync(keyPath)) {
    const persisted = fs.readFileSync(keyPath, "utf8").trim();
    if (/^[a-fA-F0-9]{64}$/.test(persisted)) return Buffer.from(persisted, "hex");
  }
  throw new Error("Configurez ENCRYPTION_MASTER_KEY (64 caracteres hex) pour les secrets externes.");
}

export class ExternalSecretService {
  static sha256(value: string): string {
    return crypto.createHash("sha256").update(value).digest("hex");
  }

  static generateSecret(bytes: number = 32): string {
    return crypto.randomBytes(bytes).toString("hex");
  }

  static encrypt(value: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", masterKey(), iv);
    const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
    return [
      iv.toString("base64"),
      cipher.getAuthTag().toString("base64"),
      encrypted.toString("base64"),
    ].join(".");
  }

  static decrypt(payload: string): string {
    const [ivValue, tagValue, encryptedValue] = payload.split(".");
    if (!ivValue || !tagValue || !encryptedValue) throw new Error("Secret externe malforme.");
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      masterKey(),
      Buffer.from(ivValue, "base64"),
    );
    decipher.setAuthTag(Buffer.from(tagValue, "base64"));
    return Buffer.concat([
      decipher.update(Buffer.from(encryptedValue, "base64")),
      decipher.final(),
    ]).toString("utf8");
  }

  static webhookSignature(secret: string, timestamp: number, rawBody: string): string {
    return crypto
      .createHmac("sha256", secret)
      .update(`${timestamp}.${rawBody}`)
      .digest("hex");
  }
}
