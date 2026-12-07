import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../InscriptionModule";

export class RecouvrementCampagne extends Model<InferAttributes<RecouvrementCampagne>, InferCreationAttributes<RecouvrementCampagne>> {
  declare id: CreationOptional<number>;
  declare dateEffet: string;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;
}

RecouvrementCampagne.init({
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  dateEffet: { type: DataTypes.DATEONLY, allowNull: false, unique: true },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: MODULE_MODEL_PREFIX + "RecouvrementCampagne",
  tableName: MODULE_TABLE_PREFIX + "recouvrement_campagnes",
  timestamps: true,
});
