import { Model, InferAttributes, InferCreationAttributes, CreationOptional, DataTypes } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";

export class ExternalWebhookDelivery extends Model<
  InferAttributes<ExternalWebhookDelivery>,
  InferCreationAttributes<ExternalWebhookDelivery>
> {
  declare id: CreationOptional<number>;
  declare applicationId: number;
  declare deliveryId: string;
  declare eventType: string;
  declare payloadJson: string;
  declare status: CreationOptional<"pending" | "sent" | "failed">;
  declare attemptCount: CreationOptional<number>;
  declare lastHttpStatus: CreationOptional<number | null>;
  declare lastError: CreationOptional<string | null>;
  declare nextAttemptAt: CreationOptional<Date | null>;
  declare deliveredAt: CreationOptional<Date | null>;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;
}

ExternalWebhookDelivery.init({
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  applicationId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  deliveryId: { type: DataTypes.STRING(100), allowNull: false, unique: true },
  eventType: { type: DataTypes.STRING(150), allowNull: false },
  payloadJson: { type: DataTypes.TEXT("long"), allowNull: false },
  status: { type: DataTypes.ENUM("pending", "sent", "failed"), allowNull: false, defaultValue: "pending" },
  attemptCount: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  lastHttpStatus: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, defaultValue: null },
  lastError: { type: DataTypes.STRING(1000), allowNull: true, defaultValue: null },
  nextAttemptAt: { type: DataTypes.DATE, allowNull: true, defaultValue: null },
  deliveredAt: { type: DataTypes.DATE, allowNull: true, defaultValue: null },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: "ExtExternalWebhookDelivery",
  tableName: "ext_webhook_deliveries",
  timestamps: true,
});
