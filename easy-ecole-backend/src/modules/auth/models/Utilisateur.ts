import { Model, InferAttributes, InferCreationAttributes, CreationOptional, DataTypes, ForeignKey, NonAttribute, Association } from "sequelize";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { Institution } from "./Institution";
import { Apprenant } from "./Apprenant";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../AuthModule";
import { CaissierBanque } from "./CaissierBanque";
import { Enseignant } from "./Enseignant";
import { ComiteOrientation } from "./ComiteOrientation";
import { Etablissement } from "../../etablissement/models/Etablissement";
import { PersonnelAdministratif } from "./PersonnelAdministratif";
import { SiteUtilisateur } from "./SiteUtilisateur";

export class Utilisateur extends Model<InferAttributes<Utilisateur>, InferCreationAttributes<Utilisateur>> {
  declare id: CreationOptional<number>
  declare nom: string
  declare prenoms: string
  declare identifiant: string
  declare email: string
  declare motDePasse: string
  declare role: RolesUtilisateur
  declare contact: string
  declare tokenVersion: CreationOptional<number>
  declare photoDeProfil: CreationOptional<string>
  declare etablissementId: ForeignKey<Etablissement['id'] | null>
  declare etablissement?: NonAttribute<Etablissement>
  declare dateVerificationEmail: CreationOptional<Date>
  declare compteActif: CreationOptional<boolean>
  declare deletedAt: CreationOptional<Date | null>
  declare readonly createdAt: CreationOptional<Date>
  declare readonly updatedAt: CreationOptional<Date>

  declare apprenant?: NonAttribute<Apprenant>
  declare institution?: NonAttribute<Institution>
  declare enseignant?: NonAttribute<Enseignant>
  declare caissierBanque?: NonAttribute<CaissierBanque>
  declare comiteOrientation?: NonAttribute<ComiteOrientation>
  declare personnelAdministratif?: NonAttribute<PersonnelAdministratif>
  declare affectationsSites?: NonAttribute<SiteUtilisateur[]>

  declare static associations: {
    apprenant: Association<Utilisateur, Apprenant>
    institution: Association<Utilisateur, Institution>
    enseignant: Association<Utilisateur, Enseignant>
    caissierBanque: Association<Utilisateur, CaissierBanque>
    comiteOrientation: Association<Utilisateur, ComiteOrientation>
    personnelAdministratif: Association<Utilisateur, PersonnelAdministratif>
    affectationsSites: Association<Utilisateur, SiteUtilisateur>
    etablissement: Association<Utilisateur, Etablissement>
  }
}

Utilisateur.init({
  id: {
    type: DataTypes.INTEGER.UNSIGNED,
    autoIncrement: true,
    primaryKey: true
  },
  nom: {
    type: new DataTypes.STRING,
    allowNull: false
  },
  prenoms: {
    type: new DataTypes.STRING,
    allowNull: false
  },
  identifiant: {
    type: new DataTypes.STRING,
    allowNull: false
  },
  email: {
    type: new DataTypes.STRING,
    allowNull: false
  },
  motDePasse: {
    type: new DataTypes.STRING,
    allowNull: false
  },
  role: {
    type: DataTypes.ENUM,
    values: [RolesUtilisateur.APPRENANT, RolesUtilisateur.INSTITUTION, RolesUtilisateur.ENSEIGNANT, RolesUtilisateur.CAISSIER_BANQUE, RolesUtilisateur.RESSOURCES_HUMAINES, RolesUtilisateur.CABINET_COMPTABLE, RolesUtilisateur.COMITE_ORIENTATION, RolesUtilisateur.ADMIN, RolesUtilisateur.PARENT, RolesUtilisateur.PERSONNEL_ADMINISTRATIF, RolesUtilisateur.ESA_COMPTA, RolesUtilisateur.SECRETAIRE, RolesUtilisateur.SURVEILLANT, RolesUtilisateur.SUPERVISEUR_GENERAL],
    defaultValue: RolesUtilisateur.APPRENANT
  },
  contact: {
    type: new DataTypes.STRING,
    allowNull: true
  },
  tokenVersion: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  photoDeProfil: {
    type: new DataTypes.STRING,
    allowNull: true
  },
  etablissementId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  dateVerificationEmail: { type: DataTypes.DATE, allowNull: true },
  compteActif: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  deletedAt: { type: DataTypes.DATE, allowNull: true },
  createdAt: { type: DataTypes.DATE, allowNull: true },
  updatedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  paranoid: true,
  modelName:  MODULE_MODEL_PREFIX + 'Utilisateur',
  tableName:  MODULE_TABLE_PREFIX + 'utilisateurs',
  timestamps: true
})