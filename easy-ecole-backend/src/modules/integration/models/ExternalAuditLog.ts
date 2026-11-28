import { Model, InferAttributes, InferCreationAttributes, CreationOptional, DataTypes } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";

export class ExternalAuditLog extends Model<
  InferAttributes<ExternalAuditLog>,
  InferCreationAttributes<ExternalAuditLog>
> {
  declare id: CreationOptional<number>;
  declare applicationId: number | null;
  declare requestId: string;
  declare method: string;
  declare path: string;
  declare httpStatus: number;
  declare ipAddress: string | null;
  declare siteId: number | null;
  declare durationMs: number;
  declare readonly createdAt: CreationOptional<Date>;
}

ExternalAuditLog.init({
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  applicationId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, defaultValue: null },
  requestId: { type: DataTypes.STRING(100), allowNull: false },
  method: { type: DataTypes.STRING(10), allowNull: false },
  path: { type: DataTypes.STRING(500), allowNull: false },
  httpStatus: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  ipAddress: { type: DataTypes.STRING(100), allowNull: true, defaultValue: null },
  siteId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, defaultValue: null },
  durationMs: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  createdAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: "ExtExternalAuditLog",
  tableName: "ext_audit_logs",
  timestamps: true,
  updatedAt: false,
});
