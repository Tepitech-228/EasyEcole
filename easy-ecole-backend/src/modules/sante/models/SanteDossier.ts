import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model
} from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../SanteModule";

export class SanteDossier extends Model<InferAttributes<SanteDossier>, InferCreationAttributes<SanteDossier>> {
  declare id: CreationOptional<number>;
  declare utilisateurId: number;
  declare etablissementId: number;
  declare groupeSanguin: CreationOptional<string | null>;
  declare antecedentsMedicaux: CreationOptional<string | null>;
  declare allergies: CreationOptional<string | null>;
  declare maladiesChroniques: CreationOptional<string | null>;
  declare medecinReferent: CreationOptional<string | null>;
  declare contactMedecin: CreationOptional<string | null>;
  declare contactUrgenceNom: CreationOptional<string | null>;
  declare contactUrgenceLien: CreationOptional<string | null>;
  declare contactUrgenceTelephone: CreationOptional<string | null>;
  declare consignesUrgence: CreationOptional<string | null>;
  declare createdById: number;
  declare updatedById: CreationOptional<number | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

SanteDossier.init({
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  utilisateurId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: "aut_utilisateurs", key: "id" },
    onDelete: "RESTRICT"
  },
  etablissementId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: "eta_etablissements", key: "id" },
    onDelete: "RESTRICT"
  },
  groupeSanguin: { type: DataTypes.STRING(8), allowNull: true },
  antecedentsMedicaux: { type: DataTypes.TEXT("long"), allowNull: true },
  allergies: { type: DataTypes.TEXT("long"), allowNull: true },
  maladiesChroniques: { type: DataTypes.TEXT("long"), allowNull: true },
  medecinReferent: { type: DataTypes.STRING(160), allowNull: true },
  contactMedecin: { type: DataTypes.STRING(80), allowNull: true },
  contactUrgenceNom: { type: DataTypes.STRING(160), allowNull: true },
  contactUrgenceLien: { type: DataTypes.STRING(80), allowNull: true },
  contactUrgenceTelephone: { type: DataTypes.STRING(80), allowNull: true },
  consignesUrgence: { type: DataTypes.TEXT("long"), allowNull: true },
  createdById: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: "aut_utilisateurs", key: "id" },
    onDelete: "RESTRICT"
  },
  updatedById: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    references: { model: "aut_utilisateurs", key: "id" },
    onDelete: "SET NULL"
  },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
  deletedAt: DataTypes.DATE
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: MODULE_MODEL_PREFIX + "SanteDossier",
  tableName: MODULE_TABLE_PREFIX + "dossiers",
  timestamps: true,
  paranoid: true,
  indexes: [
    { unique: true, fields: ["utilisateurId", "etablissementId"], name: "uq_san_dossier_student_site" },
    { fields: ["etablissementId", "updatedAt"], name: "idx_san_dossier_site_updated" }
  ]
});
