import { Association, CreationOptional, DataTypes, ForeignKey, InferAttributes, InferCreationAttributes, Model, NonAttribute } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../InscriptionModule";
import { Echeancier } from "./Echeancier";

export class EcheancierVersion extends Model<InferAttributes<EcheancierVersion>, InferCreationAttributes<EcheancierVersion>> {
  declare id: CreationOptional<number>;
  declare echeancierId: ForeignKey<Echeancier["id"]>;
  declare version: number;
  declare montantInscription: number;
  declare dateDebut: Date;
  declare seuilTresEnRetardJours: number;
  declare modifieParId: CreationOptional<number | null>;
  declare echeancier?: NonAttribute<Echeancier>;

  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  declare static associations: {
    echeancier: Association<EcheancierVersion, Echeancier>;
  };
}

EcheancierVersion.init({
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  echeancierId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  version: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  montantInscription: { type: DataTypes.DECIMAL(15, 0), allowNull: false, defaultValue: 0 },
  dateDebut: { type: DataTypes.DATEONLY, allowNull: false },
  seuilTresEnRetardJours: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 30 },
  modifieParId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: MODULE_MODEL_PREFIX + "EcheancierVersion",
  tableName: MODULE_TABLE_PREFIX + "echeancier_versions",
  timestamps: true,
  indexes: [{ unique: true, fields: ["echeancierId", "version"], name: "uq_ins_echeancier_version" }],
});
