import { Model, InferAttributes, InferCreationAttributes, CreationOptional, DataTypes } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";

export class ExternalIdempotencyKey extends Model<
  InferAttributes<ExternalIdempotencyKey>,
  InferCreationAttributes<ExternalIdempotencyKey>
> {
  declare id: CreationOptional<number>;
  declare applicationId: number;
  declare keyHash: string;
  declare requestHash: string;
  declare responseStatus: number;
  declare responseBodyJson: string;
  declare expiresAt: Date;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;
}

ExternalIdempotencyKey.init({
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  applicationId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  keyHash: { type: DataTypes.STRING(64), allowNull: false },
  requestHash: { type: DataTypes.STRING(64), allowNull: false },
  responseStatus: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  responseBodyJson: { type: DataTypes.TEXT("long"), allowNull: false },
  expiresAt: { type: DataTypes.DATE, allowNull: false },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: "ExtExternalIdempotencyKey",
  tableName: "ext_idempotency_keys",
  timestamps: true,
  indexes: [{ unique: true, fields: ["applicationId", "keyHash"] }],
});
