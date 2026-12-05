import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model
} from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../SanteModule";

export type SanteConsultationType =
  | "consultation"
  | "incident"
  | "visite"
  | "traitement_preventif"
  | "traitement_curatif";

export class SanteConsultation extends Model<
  InferAttributes<SanteConsultation>,
  InferCreationAttributes<SanteConsultation>
> {
  declare id: CreationOptional<number>;
  declare dossierId: number;
  declare etablissementId: number;
  declare anneeAcademiqueId: number;
  declare dateConsultation: string;
  declare type: SanteConsultationType;
  declare motif: string;
  declare symptomes: CreationOptional<string | null>;
  declare diagnostic: CreationOptional<string | null>;
  declare soinsEffectues: CreationOptional<string | null>;
  declare medicamentAdministre: CreationOptional<string | null>;
  declare consignesSuivi: CreationOptional<string | null>;
  declare prochaineDate: CreationOptional<string | null>;
  declare createdById: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

SanteConsultation.init({
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  dossierId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: "san_dossiers", key: "id" },
    onDelete: "RESTRICT"
  },
  etablissementId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: "eta_etablissements", key: "id" },
    onDelete: "RESTRICT"
  },
  anneeAcademiqueId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: "ins_annees_academiques", key: "id" },
    onDelete: "RESTRICT"
  },
  dateConsultation: { type: DataTypes.DATEONLY, allowNull: false },
  type: {
    type: DataTypes.ENUM("consultation", "incident", "visite", "traitement_preventif", "traitement_curatif"),
    allowNull: false,
    defaultValue: "consultation"
  },
  motif: { type: DataTypes.STRING(500), allowNull: false },
  symptomes: { type: DataTypes.TEXT("long"), allowNull: true },
  diagnostic: { type: DataTypes.TEXT("long"), allowNull: true },
  soinsEffectues: { type: DataTypes.TEXT("long"), allowNull: true },
  medicamentAdministre: { type: DataTypes.TEXT("long"), allowNull: true },
  consignesSuivi: { type: DataTypes.TEXT("long"), allowNull: true },
  prochaineDate: { type: DataTypes.DATEONLY, allowNull: true },
  createdById: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: "aut_utilisateurs", key: "id" },
    onDelete: "RESTRICT"
  },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
  deletedAt: DataTypes.DATE
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: MODULE_MODEL_PREFIX + "SanteConsultation",
  tableName: MODULE_TABLE_PREFIX + "consultations",
  timestamps: true,
  paranoid: true,
  indexes: [
    { fields: ["etablissementId", "anneeAcademiqueId", "dateConsultation"], name: "idx_san_consult_site_year_date" },
    { fields: ["dossierId", "anneeAcademiqueId"], name: "idx_san_consult_dossier_year" }
  ]
});
