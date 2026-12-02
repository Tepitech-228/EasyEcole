import { Association, CreationOptional, DataTypes, ForeignKey, InferAttributes, InferCreationAttributes, Model, NonAttribute } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../InscriptionModule";
import { DossierEtudiant } from "./DossierEtudiant";
import { MessageVocal } from "./MessageVocal";

export type SourceDiffusionVocale = "qr" | "hikvision";
export type StatutDiffusionVocale = "selectionne" | "diffuse" | "echec";

export class DiffusionVocale extends Model<InferAttributes<DiffusionVocale>, InferCreationAttributes<DiffusionVocale>> {
  declare id: CreationOptional<number>;
  declare dossierEtudiantId: ForeignKey<DossierEtudiant["id"]>;
  declare messageVocalId: CreationOptional<ForeignKey<MessageVocal["id"]> | null>;
  declare messageVersion: CreationOptional<number | null>;
  declare source: SourceDiffusionVocale;
  declare referenceSource: string;
  declare categorie: "normal" | "recouvrement";
  declare situation: string;
  declare contenu: string;
  declare statut: CreationOptional<StatutDiffusionVocale>;
  declare erreur: CreationOptional<string | null>;
  declare dossierEtudiant?: NonAttribute<DossierEtudiant>;

  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  declare static associations: {
    dossierEtudiant: Association<DiffusionVocale, DossierEtudiant>;
  };
}

DiffusionVocale.init({
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  dossierEtudiantId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  messageVocalId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  messageVersion: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  source: { type: DataTypes.ENUM("qr", "hikvision"), allowNull: false },
  referenceSource: { type: DataTypes.STRING(100), allowNull: false },
  categorie: { type: DataTypes.ENUM("normal", "recouvrement"), allowNull: false },
  situation: { type: DataTypes.STRING(40), allowNull: false },
  contenu: { type: DataTypes.TEXT, allowNull: false },
  statut: { type: DataTypes.ENUM("selectionne", "diffuse", "echec"), allowNull: false, defaultValue: "selectionne" },
  erreur: { type: DataTypes.TEXT, allowNull: true },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: MODULE_MODEL_PREFIX + "DiffusionVocale",
  tableName: MODULE_TABLE_PREFIX + "diffusions_vocales",
  timestamps: true,
  indexes: [{ unique: true, fields: ["source", "referenceSource"], name: "uq_ins_diffusion_source" }],
});
