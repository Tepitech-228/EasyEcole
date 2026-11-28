import { Model, InferAttributes, InferCreationAttributes, CreationOptional, DataTypes } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";

export class ExternalPartnerAccount extends Model<
  InferAttributes<ExternalPartnerAccount>,
  InferCreationAttributes<ExternalPartnerAccount>
> {
  declare id: CreationOptional<number>;
  declare applicationId: number;
  declare username: string;
  declare passwordHash: string;
  declare photoMimeType: CreationOptional<string | null>;
  declare photoData: CreationOptional<string | null>;
  declare tokenVersion: CreationOptional<number>;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;
}

ExternalPartnerAccount.init({
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  applicationId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, unique: true },
  username: { type: DataTypes.STRING(100), allowNull: false, unique: true },
  passwordHash: { type: DataTypes.STRING(255), allowNull: false },
  photoMimeType: { type: DataTypes.STRING(50), allowNull: true, defaultValue: null },
  photoData: { type: DataTypes.TEXT("long"), allowNull: true, defaultValue: null },
  tokenVersion: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: "ExtExternalPartnerAccount",
  tableName: "ext_partner_accounts",
  timestamps: true,
});
