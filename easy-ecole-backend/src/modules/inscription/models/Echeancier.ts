import { Association, CreationOptional, DataTypes, ForeignKey, InferAttributes, InferCreationAttributes, Model, NonAttribute } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../InscriptionModule";
import { AnneeAcademique } from "./AnneeAcademique";
import { EcheancierLigne } from "./EcheancierLigne";
import { EcheancierVersion } from "./EcheancierVersion";

export type StatutEcheancier = "actif" | "inactif" | "archive";

export class Echeancier extends Model<InferAttributes<Echeancier>, InferCreationAttributes<Echeancier>> {
  declare id: CreationOptional<number>;
  declare nom: string;
  declare anneeAcademiqueId: ForeignKey<AnneeAcademique["id"]>;
  declare montantInscription: number;
  declare dateDebut: Date;
  declare seuilTresEnRetardJours: number;
  declare version: CreationOptional<number>;
  declare statut: CreationOptional<StatutEcheancier>;
  declare creeParId: CreationOptional<number | null>;
  declare anneeAcademique?: NonAttribute<AnneeAcademique>;
  declare lignes?: NonAttribute<EcheancierLigne[]>;
  declare versions?: NonAttribute<EcheancierVersion[]>;

  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  declare static associations: {
    anneeAcademique: Association<Echeancier, AnneeAcademique>;
    lignes: Association<Echeancier, EcheancierLigne>;
    versions: Association<Echeancier, EcheancierVersion>;
  };
}

Echeancier.init({
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  nom: { type: DataTypes.STRING(160), allowNull: false },
  anneeAcademiqueId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  montantInscription: { type: DataTypes.DECIMAL(15, 0), allowNull: false, defaultValue: 0 },
  dateDebut: { type: DataTypes.DATEONLY, allowNull: false },
  seuilTresEnRetardJours: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 30 },
  version: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 1 },
  statut: { type: DataTypes.ENUM("actif", "inactif", "archive"), allowNull: false, defaultValue: "inactif" },
  creeParId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: MODULE_MODEL_PREFIX + "Echeancier",
  tableName: MODULE_TABLE_PREFIX + "echeanciers",
  timestamps: true,
});
