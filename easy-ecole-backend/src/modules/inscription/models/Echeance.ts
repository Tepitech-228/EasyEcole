import { Model, InferAttributes, InferCreationAttributes, CreationOptional, DataTypes, ForeignKey, NonAttribute, Association } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../InscriptionModule";
import { Bordereau } from "./Bordereau";
import { DossierEtudiant } from "./DossierEtudiant";
import { EcheancierAffectation } from "./EcheancierAffectation";

export class Echeance extends Model<InferAttributes<Echeance>, InferCreationAttributes<Echeance>> {
  declare id: CreationOptional<number>
  declare dossierEtudiantId: CreationOptional<ForeignKey<DossierEtudiant['id']>>
  declare type: 'inscription' | 'scolarite'
  declare numeroEcheance: number
  declare montant: number
  /**
   * Montant déjà imputé sur cette échéance (paiements partiels FIFO).
   * `resteAPayer` (= montant - montantPaye) est calculé côté service, jamais persisté.
   */
  declare montantPaye: CreationOptional<number>
  declare devise: CreationOptional<string>
  declare dateLimite: Date
  declare dateRecouvrement: CreationOptional<Date | null>
  declare datePaiement: CreationOptional<Date | null>
  declare statut: 'impaye' | 'paye' | 'en_retard' | 'partiel'
  declare moisConcerne: CreationOptional<string>
  /**
   * Montant initial de l'échéance avant toute réduction de bourse.
   * Null si aucune bourse n'a été appliquée sur cette échéance.
   * Permet de restaurer le montant original en cas de suspension/réactivation de bourse.
   */
  declare montantOriginal: CreationOptional<number | null>
  declare echeancierAffectationId: CreationOptional<ForeignKey<EcheancierAffectation['id']> | null>
  declare dossierEtudiant?: NonAttribute<DossierEtudiant>
  declare echeancierAffectation?: NonAttribute<EcheancierAffectation>

  declare readonly createdAt: CreationOptional<Date>
  declare readonly updatedAt: CreationOptional<Date>

  declare static associations: {
    dossierEtudiant: Association<Echeance, DossierEtudiant>
    bordereaux: Association<Echeance, Bordereau>
    echeancierAffectation: Association<Echeance, EcheancierAffectation>
  };
}

Echeance.init({
  id: {
    type: DataTypes.INTEGER.UNSIGNED,
    autoIncrement: true,
    primaryKey: true
  },
  dossierEtudiantId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    defaultValue: null
  },
  type: {
    type: DataTypes.ENUM('inscription', 'scolarite'),
    allowNull: false
  },
  numeroEcheance: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  montant: {
    type: DataTypes.FLOAT.UNSIGNED,
    allowNull: false
  },
  montantPaye: {
    type: DataTypes.FLOAT.UNSIGNED,
    defaultValue: 0,
    allowNull: false
  },
  devise: {
    type: new DataTypes.STRING,
    defaultValue: 'XAF',
    allowNull: false
  },
  dateLimite: {
    type: DataTypes.DATEONLY,
    allowNull: false
  },
  datePaiement: {
    type: DataTypes.DATEONLY,
    allowNull: true,
    defaultValue: null
  },
  dateRecouvrement: {
    type: DataTypes.DATEONLY,
    allowNull: true,
    defaultValue: null,
  },
  statut: {
    type: DataTypes.ENUM('impaye', 'paye', 'en_retard', 'partiel'),
    defaultValue: 'impaye',
    allowNull: false
  },
  moisConcerne: {
    type: new DataTypes.STRING,
    allowNull: true,
  },
  montantOriginal: {
    type: DataTypes.FLOAT.UNSIGNED,
    allowNull: true,
    defaultValue: null,
  },
  echeancierAffectationId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
  },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  paranoid: true,
  modelName: MODULE_MODEL_PREFIX + 'Echeance',
  tableName: MODULE_TABLE_PREFIX + 'echeances',
  timestamps: true
})
