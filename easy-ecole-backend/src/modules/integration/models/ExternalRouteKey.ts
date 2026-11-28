import { Model, InferAttributes, InferCreationAttributes, CreationOptional, DataTypes } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";

export class ExternalRouteKey extends Model<
  InferAttributes<ExternalRouteKey>,
  InferCreationAttributes<ExternalRouteKey>
> {
  declare id: CreationOptional<number>;
  declare applicationId: number;
  declare routeKeyId: string;
  declare routePath: string;
  declare keyHash: string;
  declare active: CreationOptional<boolean>;
  declare expiresAt: CreationOptional<Date | null>;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;
  declare readonly deletedAt: CreationOptional<Date | null>;
}

ExternalRouteKey.init({
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  applicationId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  routeKeyId: { type: DataTypes.STRING(100), allowNull: false, unique: true },
  routePath: { type: DataTypes.STRING(500), allowNull: false },
  keyHash: { type: DataTypes.STRING(64), allowNull: false },
  active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  expiresAt: { type: DataTypes.DATE, allowNull: true, defaultValue: null },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
  deletedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: "ExtExternalRouteKey",
  tableName: "ext_route_keys",
  timestamps: true,
  paranoid: true,
  indexes: [{ unique: true, fields: ["applicationId", "routePath"] }],
});
