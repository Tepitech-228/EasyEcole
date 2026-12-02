import { Association, CreationOptional, DataTypes, ForeignKey, InferAttributes, InferCreationAttributes, Model, NonAttribute } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../InscriptionModule";
import { DossierEtudiant } from "./DossierEtudiant";
import { Echeancier } from "./Echeancier";

export class EcheancierAffectation extends Model<InferAttributes<EcheancierAffectation>, InferCreationAttributes<EcheancierAffectation>> {
  declare id: CreationOptional<number>;
  declare echeancierId: ForeignKey<Echeancier["id"]>;
  declare dossierEtudiantId: ForeignKey<DossierEtudiant["id"]>;
  declare version: number;
  declare seuilTresEnRetardJours: number;
  declare affecteParId: CreationOptional<number | null>;
  declare echeancier?: NonAttribute<Echeancier>;
  declare dossierEtudiant?: NonAttribute<DossierEtudiant>;

  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  declare static associations: {
    echeancier: Association<EcheancierAffectation, Echeancier>;
    dossierEtudiant: Association<EcheancierAffectation, DossierEtudiant>;
  };
}

EcheancierAffectation.init({
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  echeancierId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  dossierEtudiantId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  version: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  seuilTresEnRetardJours: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 30 },
  affecteParId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: MODULE_MODEL_PREFIX + "EcheancierAffectation",
  tableName: MODULE_TABLE_PREFIX + "echeancier_affectations",
  timestamps: true,
  indexes: [{ unique: true, fields: ["echeancierId", "dossierEtudiantId", "version"], name: "uq_ins_echeancier_affectation_version" }],
});
