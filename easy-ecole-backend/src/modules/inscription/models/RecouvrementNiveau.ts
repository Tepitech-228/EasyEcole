import { CreationOptional, DataTypes, ForeignKey, InferAttributes, InferCreationAttributes, Model } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../InscriptionModule";
import { NiveauEtude } from "./NiveauEtude";
import { RecouvrementCampagne } from "./RecouvrementCampagne";

export class RecouvrementNiveau extends Model<InferAttributes<RecouvrementNiveau>, InferCreationAttributes<RecouvrementNiveau>> {
  declare id: CreationOptional<number>;
  declare campagneId: ForeignKey<RecouvrementCampagne["id"]>;
  declare niveauEtudeId: ForeignKey<NiveauEtude["id"]>;
  declare montant: number;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;
}

RecouvrementNiveau.init({
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  campagneId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  niveauEtudeId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  montant: { type: DataTypes.DECIMAL(15, 0), allowNull: false },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: MODULE_MODEL_PREFIX + "RecouvrementNiveau",
  tableName: MODULE_TABLE_PREFIX + "recouvrement_niveaux",
  timestamps: true,
  indexes: [{ unique: true, fields: ["campagneId", "niveauEtudeId"] }],
});
