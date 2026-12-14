import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../InscriptionModule";

export class ApprobationEmploiDuTemps extends Model<
  InferAttributes<ApprobationEmploiDuTemps>,
  InferCreationAttributes<ApprobationEmploiDuTemps>
> {
  declare id: CreationOptional<number>;
  declare etablissementId: number;
  declare statut: string;
  declare empreintePlanning: string;
  declare soumisPar: number;
  declare soumisLe: CreationOptional<Date>;
  declare traitePar: CreationOptional<number | null>;
  declare traiteLe: CreationOptional<Date | null>;
  declare commentaire: CreationOptional<string | null>;
  declare publieLe: CreationOptional<Date | null>;
  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;
}

ApprobationEmploiDuTemps.init({
  id: {
    type: DataTypes.INTEGER.UNSIGNED,
    autoIncrement: true,
    primaryKey: true,
  },
  etablissementId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
  },
  statut: {
    type: DataTypes.STRING(32),
    allowNull: false,
  },
  empreintePlanning: {
    type: DataTypes.STRING(64),
    allowNull: false,
  },
  soumisPar: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
  },
  soumisLe: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
  },
  traitePar: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
  },
  traiteLe: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  commentaire: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  publieLe: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: MODULE_MODEL_PREFIX + "ApprobationEmploiDuTemps",
  tableName: MODULE_TABLE_PREFIX + "approbations_emploi_du_temps",
  timestamps: true,
});
