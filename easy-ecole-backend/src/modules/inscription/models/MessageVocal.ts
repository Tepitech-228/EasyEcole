import { CreationOptional, DataTypes, ForeignKey, InferAttributes, InferCreationAttributes, Model } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../InscriptionModule";
import { NiveauEtude } from "./NiveauEtude";

export type CategorieMessageVocal = "normal" | "recouvrement";

export class MessageVocal extends Model<InferAttributes<MessageVocal>, InferCreationAttributes<MessageVocal>> {
  declare id: CreationOptional<number>;
  declare categorie: CategorieMessageVocal;
  declare situation: string;
  declare niveauEtudeId: CreationOptional<ForeignKey<NiveauEtude["id"]> | null>;
  declare contenu: string;
  declare version: CreationOptional<number>;
  declare actif: CreationOptional<boolean>;
  declare modifieParId: CreationOptional<number | null>;

  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;
}

MessageVocal.init({
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  categorie: { type: DataTypes.ENUM("normal", "recouvrement"), allowNull: false },
  situation: { type: DataTypes.STRING(40), allowNull: false },
  niveauEtudeId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  contenu: { type: DataTypes.TEXT, allowNull: false },
  version: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 1 },
  actif: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  modifieParId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: MODULE_MODEL_PREFIX + "MessageVocal",
  tableName: MODULE_TABLE_PREFIX + "messages_vocaux",
  timestamps: true,
});
