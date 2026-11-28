import { Model, InferAttributes, InferCreationAttributes, CreationOptional, DataTypes } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";

export class ExternalApplication extends Model<
  InferAttributes<ExternalApplication>,
  InferCreationAttributes<ExternalApplication>
> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare code: string;
  declare clientId: string;
  declare clientSecretHash: string;
  declare environment: CreationOptional<"local" | "recette" | "production">;
  declare active: CreationOptional<boolean>;
  declare allowedScopes: CreationOptional<string>;
  declare allowedRoutes: CreationOptional<string>;
  declare allowedSiteIds: CreationOptional<string>;
  declare allowedIpAddresses: CreationOptional<string>;
  declare webhookUrl: CreationOptional<string | null>;
  declare webhookSecretEncrypted: CreationOptional<string | null>;
  declare rateLimitPerMinute: CreationOptional<number>;
  declare expiresAt: CreationOptional<Date | null>;
  declare lastUsedAt: CreationOptional<Date | null>;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;
  declare readonly deletedAt: CreationOptional<Date | null>;
}

ExternalApplication.init({
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  name: { type: DataTypes.STRING(150), allowNull: false },
  code: { type: DataTypes.STRING(100), allowNull: false, unique: true },
  clientId: { type: DataTypes.STRING(100), allowNull: false, unique: true },
  clientSecretHash: { type: DataTypes.STRING(64), allowNull: false },
  environment: { type: DataTypes.ENUM("local", "recette", "production"), allowNull: false, defaultValue: "recette" },
  active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  allowedScopes: { type: DataTypes.TEXT, allowNull: false, defaultValue: "[]" },
  allowedRoutes: { type: DataTypes.TEXT, allowNull: false, defaultValue: "[]" },
  allowedSiteIds: { type: DataTypes.TEXT, allowNull: false, defaultValue: "[]" },
  allowedIpAddresses: { type: DataTypes.TEXT, allowNull: false, defaultValue: "[]" },
  webhookUrl: { type: DataTypes.STRING(500), allowNull: true, defaultValue: null },
  webhookSecretEncrypted: { type: DataTypes.TEXT, allowNull: true, defaultValue: null },
  rateLimitPerMinute: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 300 },
  expiresAt: { type: DataTypes.DATE, allowNull: true, defaultValue: null },
  lastUsedAt: { type: DataTypes.DATE, allowNull: true, defaultValue: null },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
  deletedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: "ExtExternalApplication",
  tableName: "ext_applications",
  timestamps: true,
  paranoid: true,
});
