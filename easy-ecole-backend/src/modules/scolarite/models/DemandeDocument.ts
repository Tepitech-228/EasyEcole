import { Model, InferAttributes, InferCreationAttributes, CreationOptional, DataTypes, ForeignKey, NonAttribute, Association } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { Utilisateur } from "../../auth/models/Utilisateur";
import { TypeDocument } from "./TypeDocument";
import { DocumentDelivre } from "./DocumentDelivre";
import { RecuCaisse } from "./RecuCaisse";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../ScolariteModule";

export class DemandeDocument extends Model<InferAttributes<DemandeDocument>, InferCreationAttributes<DemandeDocument>> {
  declare id: CreationOptional<number>
  declare etudiantId: ForeignKey<Utilisateur['id']>
  declare typeDocumentId: ForeignKey<TypeDocument['id']>
  declare statut: string
  declare etapeWizard: CreationOptional<number>
  declare tourComite: CreationOptional<number>
  declare date: CreationOptional<Date>
  declare fraisPayes: CreationOptional<boolean>
  declare source: CreationOptional<string>
  declare montant: CreationOptional<number | null>
  declare paiementId: CreationOptional<number | null>
  declare compteProduit: CreationOptional<string | null>
  declare parcoursId: CreationOptional<number | null>
  declare niveauEtudeId: CreationOptional<number | null>
  declare classeId: CreationOptional<number | null>
  declare anneeAcademiqueId: CreationOptional<number | null>
  declare semestre: CreationOptional<string | null>
  declare diplomeRecu: CreationOptional<'BAC' | 'LICENCE' | 'MASTER' | null>
  declare dateDiplomeRecu: CreationOptional<string | null>
  declare relevesSemestresRecus: CreationOptional<string[] | null>
  declare relevesSemestresDates: CreationOptional<Record<string, string> | null>
  declare semestresAutorises: CreationOptional<string[] | null>
  declare docgenDocumentId: CreationOptional<number | null>
  declare signatairesAutorisation: CreationOptional<Array<{ id: number; nomComplet: string }> | null>
  declare signaturesAutorisation: CreationOptional<Array<{ signataireId: number; signatureData: string; signedAt: string }> | null>
  declare numeroDemande: CreationOptional<string | null>
  declare datePaiement: CreationOptional<Date | null>
  declare modePaiement: CreationOptional<'especes' | 'mobile_money' | 'autre' | null>
  declare numeroRecu: CreationOptional<string | null>
  declare referencePaiement: CreationOptional<string | null>
  declare recuCaisseId: CreationOptional<number | null>
  declare caissierId: CreationOptional<number | null>
  declare datePreparation: CreationOptional<Date | null>
  declare dateGeneration: CreationOptional<Date | null>
  declare fichierPDF: CreationOptional<string | null>
  declare dateImpression: CreationOptional<Date | null>
  declare nbImpressions: CreationOptional<number>
  declare dateRemise: CreationOptional<Date | null>
  declare remisParId: CreationOptional<number | null>
  declare numeroSerie: CreationOptional<string | null>
  declare verificationHash: CreationOptional<string | null>
  declare approvedById: CreationOptional<number | null>
  declare approvedAt: CreationOptional<Date | null>
  declare pvReference: CreationOptional<string | null>
  declare retirantNom: CreationOptional<string | null>
  declare signatureRemisePath: CreationOptional<string | null>
  declare motifRejet: CreationOptional<string | null>
  declare etudiant?: NonAttribute<Utilisateur>
  declare typeDocument?: NonAttribute<TypeDocument>
  declare documentDelivre?: NonAttribute<DocumentDelivre>
  declare recuCaisse?: NonAttribute<RecuCaisse>
  declare caissier?: NonAttribute<Utilisateur>

  declare readonly createdAt: CreationOptional<Date>
  declare readonly updatedAt: CreationOptional<Date>

  declare static associations: {
    etudiant: Association<DemandeDocument, Utilisateur>
    typeDocument: Association<DemandeDocument, TypeDocument>
    documentDelivre: Association<DemandeDocument, DocumentDelivre>
    recuCaisse: Association<DemandeDocument, RecuCaisse>
    caissier: Association<DemandeDocument, Utilisateur>
  };
}

DemandeDocument.init({
  id: {
    type: DataTypes.INTEGER.UNSIGNED,
    autoIncrement: true,
    primaryKey: true
  },
  statut: {
    type: DataTypes.ENUM(
      'brouillon', 'soumise', 'en_attente_paiement', 'paye', 'en_preparation',
      'en_comite', 'document_pret', 'approuve', 'imprime', 'remis', 'remise',
      'rejetee', 'annulee', 'validee', 'delivree'
    ),
    defaultValue: 'soumise',
    allowNull: false
  },
  etapeWizard: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    defaultValue: 1
  },
  tourComite: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    defaultValue: 1
  },
  date: {
    type: DataTypes.DATE,
    defaultValue: new Date(),
    allowNull: false
  },
  fraisPayes: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
    allowNull: false
  },
  source: {
    type: DataTypes.ENUM('automatique', 'demande_etudiant'),
    defaultValue: 'demande_etudiant',
    allowNull: false
  },
  montant: {
    type: DataTypes.FLOAT,
    allowNull: true,
    defaultValue: 0
  },
  paiementId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    defaultValue: null
  },
  compteProduit: {
    type: new DataTypes.STRING,
    allowNull: true,
    defaultValue: '704'
  },
  parcoursId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true
  },
  niveauEtudeId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true
  },
  classeId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true
  },
  anneeAcademiqueId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true
  },
  semestre: {
    type: DataTypes.STRING(30),
    allowNull: true
  },
  diplomeRecu: {
    type: DataTypes.ENUM('BAC', 'LICENCE', 'MASTER'),
    allowNull: true,
    defaultValue: null,
  },
  dateDiplomeRecu: {
    type: DataTypes.DATEONLY,
    allowNull: true,
    defaultValue: null,
  },
  relevesSemestresRecus: {
    type: DataTypes.JSON,
    allowNull: true,
    defaultValue: null,
  },
  relevesSemestresDates: {
    type: DataTypes.JSON,
    allowNull: true,
    defaultValue: null,
  },
  semestresAutorises: {
    type: DataTypes.JSON,
    allowNull: true,
    defaultValue: null,
  },
  docgenDocumentId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    defaultValue: null,
  },
  signatairesAutorisation: {
    type: DataTypes.JSON,
    allowNull: true,
    defaultValue: null,
  },
  signaturesAutorisation: {
    type: DataTypes.JSON,
    allowNull: true,
    defaultValue: null,
  },
  numeroDemande: {
    type: new DataTypes.STRING(40),
    allowNull: true
  },
  datePaiement: { type: DataTypes.DATE, allowNull: true },
  modePaiement: {
    type: DataTypes.ENUM('especes', 'mobile_money', 'autre'),
    allowNull: true
  },
  numeroRecu: {
    type: new DataTypes.STRING(40),
    allowNull: true
  },
  referencePaiement: {
    type: new DataTypes.STRING(100),
    allowNull: true,
    comment: "N° chèque, référence mobile money, etc."
  },
  recuCaisseId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    references: { model: 'scol_recus_caisse', key: 'id' }
  },
  caissierId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    references: { model: 'aut_utilisateurs', key: 'id' }
  },
  datePreparation: { type: DataTypes.DATE, allowNull: true },
  dateGeneration: { type: DataTypes.DATE, allowNull: true },
  fichierPDF: {
    type: new DataTypes.STRING(255),
    allowNull: true
  },
  dateImpression: { type: DataTypes.DATE, allowNull: true },
  nbImpressions: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  dateRemise: { type: DataTypes.DATE, allowNull: true },
  remisParId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  numeroSerie: { type: new DataTypes.STRING(80), allowNull: true, unique: true },
  verificationHash: { type: new DataTypes.STRING(64), allowNull: true },
  approvedById: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  approvedAt: { type: DataTypes.DATE, allowNull: true },
  pvReference: { type: new DataTypes.STRING(100), allowNull: true },
  retirantNom: { type: new DataTypes.STRING(160), allowNull: true },
  signatureRemisePath: { type: new DataTypes.STRING(255), allowNull: true },
  motifRejet: {
    type: new DataTypes.STRING(255),
    allowNull: true
  },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  paranoid: true,
  modelName: MODULE_MODEL_PREFIX + 'DemandeDocument',
  tableName: MODULE_TABLE_PREFIX + 'demandes_document',
  timestamps: true
})
