import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model
} from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../SanteModule";

export type SanteAuditAction =
  | "liste_dossiers_consultee"
  | "resume_consulte"
  | "dossier_consulte"
  | "profil_modifie"
  | "consultation_ajoutee"
  | "vaccination_ajoutee";

export class SanteAuditLog extends Model<
  InferAttributes<SanteAuditLog>,
  InferCreationAttributes<SanteAuditLog>
> {
  declare id: CreationOptional<number>;
  declare utilisateurId: number;
  declare etablissementId: number | null;
  declare dossierId: number | null;
  declare action: SanteAuditAction;
  declare cibleId: number | null;
  declare createdAt: CreationOptional<Date>;
}

SanteAuditLog.init({
  id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
  utilisateurId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: "aut_utilisateurs", key: "id" },
    onDelete: "RESTRICT"
  },
  etablissementId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    references: { model: "eta_etablissements", key: "id" },
    onDelete: "SET NULL"
  },
  dossierId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    references: { model: "san_dossiers", key: "id" },
    onDelete: "SET NULL"
  },
  action: {
    type: DataTypes.ENUM(
      "liste_dossiers_consultee",
      "resume_consulte",
      "dossier_consulte",
      "profil_modifie",
      "consultation_ajoutee",
      "vaccination_ajoutee"
    ),
    allowNull: false
  },
  cibleId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: MODULE_MODEL_PREFIX + "SanteAuditLog",
  tableName: MODULE_TABLE_PREFIX + "audit_logs",
  timestamps: false,
  indexes: [
    { fields: ["utilisateurId", "createdAt"], name: "idx_san_audit_actor_time" },
    { fields: ["etablissementId", "createdAt"], name: "idx_san_audit_site_time" }
  ]
});
