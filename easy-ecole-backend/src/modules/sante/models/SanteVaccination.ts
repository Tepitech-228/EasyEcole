import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model
} from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../SanteModule";

export class SanteVaccination extends Model<
  InferAttributes<SanteVaccination>,
  InferCreationAttributes<SanteVaccination>
> {
  declare id: CreationOptional<number>;
  declare dossierId: number;
  declare etablissementId: number;
  declare anneeAcademiqueId: number;
  declare vaccin: string;
  declare dose: CreationOptional<string | null>;
  declare dateAdministration: string;
  declare prochaineDate: CreationOptional<string | null>;
  declare observations: CreationOptional<string | null>;
  declare createdById: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

SanteVaccination.init({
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
  vaccin: { type: DataTypes.STRING(180), allowNull: false },
  dose: { type: DataTypes.STRING(80), allowNull: true },
  dateAdministration: { type: DataTypes.DATEONLY, allowNull: false },
  prochaineDate: { type: DataTypes.DATEONLY, allowNull: true },
  observations: { type: DataTypes.TEXT("long"), allowNull: true },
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
  modelName: MODULE_MODEL_PREFIX + "SanteVaccination",
  tableName: MODULE_TABLE_PREFIX + "vaccinations",
  timestamps: true,
  paranoid: true,
  indexes: [
    { fields: ["etablissementId", "anneeAcademiqueId", "dateAdministration"], name: "idx_san_vaccin_site_year_date" },
    { fields: ["dossierId", "anneeAcademiqueId"], name: "idx_san_vaccin_dossier_year" }
  ]
});
