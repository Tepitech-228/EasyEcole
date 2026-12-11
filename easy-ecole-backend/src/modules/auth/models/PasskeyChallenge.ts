import { CreationOptional, DataTypes, ForeignKey, InferAttributes, InferCreationAttributes, Model } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../AuthModule";
import { Utilisateur } from "./Utilisateur";

export type PasskeyChallengePurpose = "registration" | "authentication";

export class PasskeyChallenge extends Model<
  InferAttributes<PasskeyChallenge>,
  InferCreationAttributes<PasskeyChallenge>
> {
  declare id: string;
  declare utilisateurId: ForeignKey<Utilisateur["id"]> | null;
  declare challenge: string;
  declare origin: string | null;
  declare rpId: string | null;
  declare purpose: PasskeyChallengePurpose;
  declare expiresAt: Date;
  declare createdAt: CreationOptional<Date>;
}

PasskeyChallenge.init({
  id: {
    type: DataTypes.CHAR(36),
    primaryKey: true,
  },
  utilisateurId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
  },
  challenge: {
    type: DataTypes.STRING(255),
    allowNull: false,
  },
  origin: {
    type: DataTypes.STRING(512),
    allowNull: true,
  },
  rpId: {
    type: DataTypes.STRING(255),
    allowNull: true,
  },
  purpose: {
    type: DataTypes.ENUM("registration", "authentication"),
    allowNull: false,
  },
  expiresAt: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  createdAt: {
    type: DataTypes.DATE,
    allowNull: false,
  },
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: MODULE_MODEL_PREFIX + "PasskeyChallenge",
  tableName: MODULE_TABLE_PREFIX + "passkey_challenges",
  timestamps: false,
  indexes: [{ fields: ["expiresAt"] }],
});
