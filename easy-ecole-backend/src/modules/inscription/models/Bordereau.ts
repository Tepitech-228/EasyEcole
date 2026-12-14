import { Model, InferAttributes, InferCreationAttributes, CreationOptional, DataTypes, ForeignKey, NonAttribute, Association } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../InscriptionModule";
import { Echeance } from "./Echeance";
import { Utilisateur } from "../../auth/models/Utilisateur";
import { Quitus } from "./Quitus";
import { TypeOperationBordereau } from "./TypeOperationBordereau";
import { Etablissement } from "../../etablissement/models/Etablissement";

export const BORDEREAU_BANK_REFERENCES = [
  "ORABANK-TG116",
  "IB BANK -TG024",
  "ECOBANK TG055",
] as const

export type BanqueBordereau = 'ib_bank' | 'ecobank' | 'orabank'

/** Chaque référence bancaire est rattachée à l'une des 3 banques. */
export const BORDEREAU_BANQUE_PAR_REFERENCE: Record<string, BanqueBordereau> = {
  'ORABANK-TG116': 'orabank',
  'IB BANK -TG024': 'ib_bank',
  'ECOBANK TG055': 'ecobank',
}

export function banqueDepuisReferenceBancaire(reference?: string | null): BanqueBordereau | null {
  if (!reference) return null
  return BORDEREAU_BANQUE_PAR_REFERENCE[reference.trim()] || null
}

export class Bordereau extends Model<InferAttributes<Bordereau>, InferCreationAttributes<Bordereau>> {
  declare id: CreationOptional<number>
  /**
   * Refonte du flux bordereaux (Phase 0) : l'étudiant ne fait plus que l'UPLOAD
   * du fichier. Le type et le montant sont saisis par l'Audit au
   * moment du traitement → colonnes NULLABLES (le dépôt crée un bordereau sans
   * type ni montant).
   */
  declare type?: 'inscription' | 'reinscription' | 'scolarite' | 'rattrapage' | 'mixte' | null
  /**
   * Type 'mixte' : répartition déclarée par ESA-COMPTA au moment de la saisie,
   * sérialisée en JSON (ex : [{"type":"inscription","montant":450000},{"type":"scolarite","montant":30000}]).
   * La somme des composantes doit être égale au montant constaté.
   */
  declare composition?: string | null
  declare echeanceId: ForeignKey<Echeance['id']> | null
  declare utilisateurId: ForeignKey<Utilisateur['id']>
  declare etablissementId: CreationOptional<ForeignKey<Etablissement['id'] | null>>
  declare fichier: string
  declare montant?: number | null
  declare modalite: '1x' | '3x' | '10x'
  declare referenceBancaire: CreationOptional<string>
  declare statut: 'en_attente' | 'valide' | 'rejete' | 'en_saisie_comptable' | 'traite'
  declare statutPaiement: 'pending' | 'saisi' | 'finalise'
  declare dateSoumission: CreationOptional<Date>
  declare dateValidation: CreationOptional<Date | null>
  declare datePaiement: CreationOptional<Date | null>
  declare valideParId: CreationOptional<ForeignKey<Utilisateur['id']> | null>
  declare saisiParId: CreationOptional<ForeignKey<Utilisateur['id']> | null>
  declare dateSaisieComptable: CreationOptional<Date | null>
  declare auditAssigneAId: CreationOptional<ForeignKey<Utilisateur['id']> | null>
  declare auditAssigneLe: CreationOptional<Date | null>
  declare auditPrisEnChargeLe: CreationOptional<Date | null>
  declare recouvrementAssigneAId: CreationOptional<ForeignKey<Utilisateur['id']> | null>
  declare recouvrementAssigneLe: CreationOptional<Date | null>
  declare recouvrementPrisEnChargeLe: CreationOptional<Date | null>
  declare commentaire: CreationOptional<string>
  declare quitusId: CreationOptional<ForeignKey<Quitus['id']>>
  declare typeOperationId: CreationOptional<ForeignKey<TypeOperationBordereau['id']> | null>
  declare numeroBordereau: CreationOptional<string | null>
  declare ocrNumeroBordereau: CreationOptional<string | null>
  declare ocrDatePaiement: CreationOptional<string | null>
  declare ocrMontant: CreationOptional<number | null>
  declare numeroSequence: CreationOptional<number>
  declare moyenPaiement: CreationOptional<'virement' | 'especes' | 'mobile_money' | 'cheque' | 'autre' | 'depot_banque' | null>
  declare banque: CreationOptional<'ib_bank' | 'ecobank' | 'orabank' | null>
  declare echeance?: NonAttribute<Echeance>
  declare utilisateur?: NonAttribute<Utilisateur>
  declare validePar?: NonAttribute<Utilisateur>
  declare saisiPar?: NonAttribute<Utilisateur>
  declare quitus?: NonAttribute<Quitus>
  declare typeOperation?: NonAttribute<TypeOperationBordereau>

  declare readonly createdAt: CreationOptional<Date>
  declare readonly updatedAt: CreationOptional<Date>

  declare static associations: {
    echeance: Association<Bordereau, Echeance>
    utilisateur: Association<Bordereau, Utilisateur>
    validePar: Association<Bordereau, Utilisateur>
    saisiPar: Association<Bordereau, Utilisateur>
    quitus: Association<Bordereau, Quitus>
    typeOperation: Association<Bordereau, TypeOperationBordereau>
  };
}

Bordereau.init({
  id: {
    type: DataTypes.INTEGER.UNSIGNED,
    autoIncrement: true,
    primaryKey: true
  },
  echeanceId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true
  },
  utilisateurId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false
  },
  etablissementId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
  },
  type: {
    type: DataTypes.ENUM('inscription', 'scolarite', 'rattrapage', 'mixte'),
    allowNull: true,
    defaultValue: null
  },
  composition: {
    type: DataTypes.TEXT,
    allowNull: true,
    defaultValue: null
  },
  fichier: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  montant: {
    type: DataTypes.FLOAT.UNSIGNED,
    allowNull: true,
    defaultValue: null
  },
  /**
   * Modalité de paiement choisie lors du chargement du bordereau d'inscription
   * (chantier 1x/3x/10x). N'a de sens que pour les bordereaux de type
   * 'inscription' (les bordereaux 'scolarite' conservent la valeur par défaut '1x').
   */
  modalite: {
    type: DataTypes.ENUM('1x', '3x', '10x'),
    defaultValue: '1x',
    allowNull: false
  },
  referenceBancaire: {
    type: new DataTypes.STRING,
    allowNull: true
  },
  statut: {
    type: DataTypes.ENUM('en_attente', 'valide', 'rejete', 'en_saisie_comptable', 'traite'),
    defaultValue: 'en_attente',
    allowNull: false
  },
  statutPaiement: {
    type: DataTypes.ENUM('pending', 'saisi', 'finalise'),
    defaultValue: 'pending',
    allowNull: false
  },
  dateSoumission: {
    type: DataTypes.DATEONLY,
    defaultValue: DataTypes.NOW,
    allowNull: false
  },
  dateValidation: {
    type: DataTypes.DATEONLY,
    allowNull: true,
    defaultValue: null
  },
  datePaiement: {
    type: DataTypes.DATEONLY,
    allowNull: true,
    defaultValue: null
  },
  valideParId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    defaultValue: null
  },
  saisiParId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    defaultValue: null
  },
  dateSaisieComptable: {
    type: DataTypes.DATE,
    allowNull: true,
    defaultValue: null
  },
  auditAssigneAId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    defaultValue: null,
  },
  auditAssigneLe: {
    type: DataTypes.DATE,
    allowNull: true,
    defaultValue: null,
  },
  auditPrisEnChargeLe: {
    type: DataTypes.DATE,
    allowNull: true,
    defaultValue: null,
  },
  recouvrementAssigneAId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    defaultValue: null,
  },
  recouvrementAssigneLe: {
    type: DataTypes.DATE,
    allowNull: true,
    defaultValue: null,
  },
  recouvrementPrisEnChargeLe: {
    type: DataTypes.DATE,
    allowNull: true,
    defaultValue: null,
  },
  commentaire: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  quitusId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    defaultValue: null
  },
  typeOperationId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    defaultValue: null
  },
  numeroBordereau: {
    type: new DataTypes.STRING(100),
    allowNull: true,
    defaultValue: null
  },
  ocrNumeroBordereau: {
    type: new DataTypes.STRING(100),
    allowNull: true,
    defaultValue: null
  },
  ocrDatePaiement: {
    type: DataTypes.DATEONLY,
    allowNull: true,
    defaultValue: null
  },
  ocrMontant: {
    type: DataTypes.FLOAT.UNSIGNED,
    allowNull: true,
    defaultValue: null
  },
  numeroSequence: {
    type: DataTypes.VIRTUAL(DataTypes.INTEGER),
  },
  moyenPaiement: {
    type: DataTypes.ENUM('virement', 'especes', 'mobile_money', 'cheque', 'autre', 'depot_banque'),
    allowNull: true,
    defaultValue: null
  },
  banque: {
    type: DataTypes.ENUM('ib_bank', 'ecobank', 'orabank'),
    allowNull: true,
    defaultValue: null
  },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  paranoid: true,
  modelName: MODULE_MODEL_PREFIX + 'Bordereau',
  tableName: MODULE_TABLE_PREFIX + 'bordereaux',
  timestamps: true
})
