import { Association, CreationOptional, DataTypes, ForeignKey, InferAttributes, InferCreationAttributes, Model, NonAttribute } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../InscriptionModule";
import { Echeancier } from "./Echeancier";
import { NiveauEtude } from "./NiveauEtude";

export class EcheancierLigne extends Model<InferAttributes<EcheancierLigne>, InferCreationAttributes<EcheancierLigne>> {
  declare id: CreationOptional<number>;
  declare echeancierId: ForeignKey<Echeancier["id"]>;
  declare version: number;
  declare niveauEtudeId: ForeignKey<NiveauEtude["id"]>;
  declare moisConcerne: string;
  declare montant: number;
  declare dateLimite: Date;
  declare dateRecouvrement: CreationOptional<Date | null>;
  declare echeancier?: NonAttribute<Echeancier>;
  declare niveauEtude?: NonAttribute<NiveauEtude>;

  declare readonly createdAt: CreationOptional<Date>;
  declare readonly updatedAt: CreationOptional<Date>;

  declare static associations: {
    echeancier: Association<EcheancierLigne, Echeancier>;
    niveauEtude: Association<EcheancierLigne, NiveauEtude>;
  };
}

EcheancierLigne.init({
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  echeancierId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  version: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  niveauEtudeId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  moisConcerne: { type: DataTypes.STRING(7), allowNull: false },
  montant: { type: DataTypes.DECIMAL(15, 0), allowNull: false },
  dateLimite: { type: DataTypes.DATEONLY, allowNull: false },
  dateRecouvrement: { type: DataTypes.DATEONLY, allowNull: true },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: MODULE_MODEL_PREFIX + "EcheancierLigne",
  tableName: MODULE_TABLE_PREFIX + "echeancier_lignes",
  timestamps: true,
  indexes: [{ unique: true, fields: ["echeancierId", "version", "niveauEtudeId", "moisConcerne"], name: "uq_ins_echeancier_ligne_version" }],
});
