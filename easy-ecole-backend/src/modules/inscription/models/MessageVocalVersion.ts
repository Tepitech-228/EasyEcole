import { CreationOptional, DataTypes, ForeignKey, InferAttributes, InferCreationAttributes, Model } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../InscriptionModule";
import { MessageVocal } from "./MessageVocal";

export class MessageVocalVersion extends Model<InferAttributes<MessageVocalVersion>, InferCreationAttributes<MessageVocalVersion>> {
  declare id: CreationOptional<number>;
  declare messageVocalId: ForeignKey<MessageVocal["id"]>;
  declare version: number;
  declare categorie: "normal" | "recouvrement";
  declare situation: string;
  declare niveauEtudeId: CreationOptional<number | null>;
  declare contenu: string;
  declare actif: boolean;
  declare modifieParId: CreationOptional<number | null>;

  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;
}

MessageVocalVersion.init({
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  messageVocalId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  version: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  categorie: { type: DataTypes.ENUM("normal", "recouvrement"), allowNull: false },
  situation: { type: DataTypes.STRING(40), allowNull: false },
  niveauEtudeId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  contenu: { type: DataTypes.TEXT, allowNull: false },
  actif: { type: DataTypes.BOOLEAN, allowNull: false },
  modifieParId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: MODULE_MODEL_PREFIX + "MessageVocalVersion",
  tableName: MODULE_TABLE_PREFIX + "message_vocal_versions",
  timestamps: true,
  indexes: [{ unique: true, fields: ["messageVocalId", "version"], name: "uq_ins_message_vocal_version" }],
});
