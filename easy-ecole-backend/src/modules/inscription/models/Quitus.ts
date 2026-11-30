import { Model, InferAttributes, InferCreationAttributes, CreationOptional, DataTypes, ForeignKey, NonAttribute, Association } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { PaiementInscription } from "./PaiementInscription";
import { Bordereau } from "./Bordereau";
import { DossierEtudiant } from "./DossierEtudiant";
import { Utilisateur } from "../../auth/models/Utilisateur";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../InscriptionModule";

export class Quitus extends Model<InferAttributes<Quitus>, InferCreationAttributes<Quitus>> {
  declare id: CreationOptional<number>
  declare paiementInscriptionId: CreationOptional<ForeignKey<PaiementInscription['id']>>
  declare bordereauId: CreationOptional<ForeignKey<Bordereau['id']>>
  declare dossierEtudiantId: CreationOptional<ForeignKey<DossierEtudiant['id'] | null>>
  declare emisParUtilisateurId: CreationOptional<ForeignKey<Utilisateur['id'] | null>>
  declare code: string
  declare dateEmission: CreationOptional<Date>
  declare fichierPDF: CreationOptional<string>
  declare contenuDocument: CreationOptional<string | null>
  declare statut: string
  declare paiementInscription?: NonAttribute<PaiementInscription>
  declare bordereau?: NonAttribute<Bordereau>
  declare dossierEtudiant?: NonAttribute<DossierEtudiant>
  declare emisPar?: NonAttribute<Utilisateur>

  declare readonly createdAt: CreationOptional<Date>
  declare readonly updatedAt: CreationOptional<Date>

  declare static associations: {
    paiementInscription: Association<Quitus, PaiementInscription>
    bordereau: Association<Quitus, Bordereau>
    dossierEtudiant: Association<Quitus, DossierEtudiant>
    emisPar: Association<Quitus, Utilisateur>
  };
}

Quitus.init({
  id: {
    type: DataTypes.INTEGER.UNSIGNED,
    autoIncrement: true,
    primaryKey: true
  },
  code: {
    type: new DataTypes.STRING,
    allowNull: false
  },
  paiementInscriptionId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    defaultValue: null
  },
  bordereauId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    defaultValue: null
  },
  dossierEtudiantId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    defaultValue: null,
    unique: 'uq_ins_quitus_dossier_etudiant'
  },
  emisParUtilisateurId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    defaultValue: null
  },
  dateEmission: {
    type: DataTypes.DATE,
    defaultValue: new Date(),
    allowNull: false
  },
  fichierPDF: {
    type: new DataTypes.STRING,
    allowNull: true
  },
  contenuDocument: {
    type: DataTypes.TEXT('long'),
    allowNull: true,
    defaultValue: null
  },
  statut: {
    type: DataTypes.ENUM('genere', 'valide', 'annule'),
    defaultValue: 'genere',
    allowNull: false
  },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  paranoid: true,
  modelName: MODULE_MODEL_PREFIX + 'Quitus',
  tableName: MODULE_TABLE_PREFIX + 'quitus',
  timestamps: true
})
