import crypto from "crypto";
import http from "http";
import https from "https";
import { Op } from "sequelize";
import { ExternalApplication } from "../models/ExternalApplication";
import { ExternalWebhookDelivery } from "../models/ExternalWebhookDelivery";
import { ExternalSecretService } from "./ExternalSecretService";

export class ExternalWebhookService {
  static async enqueue(
    applicationId: number,
    eventType: string,
    data: Record<string, unknown>,
  ): Promise<ExternalWebhookDelivery | null> {
    const application = await ExternalApplication.findByPk(applicationId);
    if (!application?.active || !application.webhookUrl) return null;

    return ExternalWebhookDelivery.create({
      applicationId,
      deliveryId: `evt_${crypto.randomBytes(12).toString("hex")}`,
      eventType,
      payloadJson: JSON.stringify({
        id: `evt_${crypto.randomBytes(12).toString("hex")}`,
        type: eventType,
        occurred_at: new Date().toISOString(),
        data,
      }),
      status: "pending",
      attemptCount: 0,
      nextAttemptAt: new Date(),
    });
  }

  static async processPending(limit: number = 20): Promise<number> {
    const deliveries = await ExternalWebhookDelivery.findAll({
      where: {
        status: { [Op.in]: ["pending", "failed"] },
        nextAttemptAt: { [Op.lte]: new Date() },
        attemptCount: { [Op.lt]: 6 },
      },
      order: [["nextAttemptAt", "ASC"]],
      limit,
    });

    let delivered = 0;
    for (const delivery of deliveries) {
      if (await this.deliver(delivery)) delivered += 1;
    }
    return delivered;
  }

  private static async deliver(delivery: ExternalWebhookDelivery): Promise<boolean> {
    const application = await ExternalApplication.findByPk(delivery.applicationId);
    if (!application?.active || !application.webhookUrl || !application.webhookSecretEncrypted) {
      await delivery.update({ status: "failed", lastError: "Application ou webhook non configuré." });
      return false;
    }

    let secret: string;
    try {
      secret = ExternalSecretService.decrypt(application.webhookSecretEncrypted);
    } catch (error) {
      await delivery.update({
        status: "failed",
        lastError: error instanceof Error ? error.message : "Secret webhook illisible.",
      });
      return false;
    }

    const timestamp = Math.floor(Date.now() / 1000);
    let payload = JSON.parse(delivery.payloadJson);
    payload = { ...payload, id: delivery.deliveryId };
    const rawBody = JSON.stringify(payload);
    const signature = ExternalSecretService.webhookSignature(secret, timestamp, rawBody);

    const status = await postJson(application.webhookUrl, rawBody, {
      "Content-Type": "application/json",
      "X-EasyEcole-Event": delivery.eventType,
      "X-EasyEcole-Delivery": delivery.deliveryId,
      "X-EasyEcole-Timestamp": String(timestamp),
      "X-EasyEcole-Signature": `sha256=${signature}`,
    });

    const attemptCount = delivery.attemptCount + 1;
    if (status >= 200 && status < 300) {
      await delivery.update({
        status: "sent",
        attemptCount,
        lastHttpStatus: status,
        lastError: null,
        deliveredAt: new Date(),
        nextAttemptAt: null,
      });
      return true;
    }

    const delayMinutes = [0, 1, 5, 30, 120, 720];
    const delayIndex = Math.min(attemptCount, delayMinutes.length - 1);
    const nextAttemptAt = attemptCount >= 6
      ? null
      : new Date(Date.now() + delayMinutes[delayIndex] * 60_000);
    await delivery.update({
      status: attemptCount >= 6 ? "failed" : "failed",
      attemptCount,
      lastHttpStatus: status,
      lastError: `HTTP ${status}`,
      nextAttemptAt,
    });
    return false;
  }
}

function postJson(urlValue: string, body: string, headers: Record<string, string>): Promise<number> {
  return new Promise((resolve) => {
    try {
      const url = new URL(urlValue);
      const requestModule = url.protocol === "https:" ? https : http;
      const req = requestModule.request(url, {
        method: "POST",
        headers: { ...headers, "Content-Length": Buffer.byteLength(body) },
        timeout: 15000,
      }, (response) => {
        response.resume();
        resolve(response.statusCode || 500);
      });
      req.on("timeout", () => req.destroy(new Error("Webhook timeout")));
      req.on("error", () => resolve(0));
      req.write(body);
      req.end();
    } catch {
      resolve(0);
    }
  });
}
