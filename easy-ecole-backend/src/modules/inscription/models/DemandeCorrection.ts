import { CreationOptional, DataTypes, ForeignKey, InferAttributes, InferCreationAttributes, Model } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../InscriptionModule";
import { ListeNoteEvaluation } from "./ListeNoteEvaluation";
import { NoteEvaluation } from "./NoteEvaluation";

export class DemandeCorrection extends Model<
  InferAttributes<DemandeCorrection>,
  InferCreationAttributes<DemandeCorrection>
> {
  declare id: CreationOptional<number>;
  declare pvId: ForeignKey<ListeNoteEvaluation["id"]>;
  declare noteId: ForeignKey<NoteEvaluation["id"]>;
  declare ancienneValeur: string;
  declare nouvelleValeur: string;
  declare motif: string;
  declare justificatif: CreationOptional<string | null>;
  declare statut: CreationOptional<"EN_ATTENTE" | "APPROUVEE" | "REFUSEE" | "EXECUTEE">;
  declare demandeurId: number;
  declare approbateurId: CreationOptional<number | null>;
  declare executeurId: CreationOptional<number | null>;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;
  declare readonly deletedAt: CreationOptional<Date | null>;
}

DemandeCorrection.init({
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  pvId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  noteId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  ancienneValeur: { type: DataTypes.STRING(100), allowNull: false },
  nouvelleValeur: { type: DataTypes.STRING(100), allowNull: false },
  motif: { type: DataTypes.TEXT, allowNull: false },
  justificatif: { type: DataTypes.STRING(255), allowNull: true },
  statut: { type: DataTypes.ENUM("EN_ATTENTE", "APPROUVEE", "REFUSEE", "EXECUTEE"), allowNull: false, defaultValue: "EN_ATTENTE" },
  demandeurId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  approbateurId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  executeurId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
  deletedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  paranoid: true,
  modelName: MODULE_MODEL_PREFIX + "DemandeCorrection",
  tableName: MODULE_TABLE_PREFIX + "demandes_correction",
  timestamps: true
});
