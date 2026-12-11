import { CreationOptional, DataTypes, ForeignKey, InferAttributes, InferCreationAttributes, Model } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { MODULE_MODEL_PREFIX, MODULE_TABLE_PREFIX } from "../AuthModule";
import { Utilisateur } from "./Utilisateur";

export class PasskeyCredential extends Model<
  InferAttributes<PasskeyCredential>,
  InferCreationAttributes<PasskeyCredential>
> {
  declare id: CreationOptional<number>;
  declare utilisateurId: ForeignKey<Utilisateur["id"]>;
  declare credentialId: string;
  declare rpId: string | null;
  declare publicKey: Buffer;
  declare counter: number;
  declare transports: string | null;
  declare deviceType: string;
  declare backedUp: boolean;
  declare createdAt: CreationOptional<Date>;
}

PasskeyCredential.init({
  id: {
    type: DataTypes.BIGINT.UNSIGNED,
    autoIncrement: true,
    primaryKey: true,
  },
  utilisateurId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
  },
  credentialId: {
    type: DataTypes.STRING(1024),
    allowNull: false,
    unique: true,
  },
  rpId: {
    type: DataTypes.STRING(255),
    allowNull: true,
  },
  publicKey: {
    type: DataTypes.BLOB("long"),
    allowNull: false,
  },
  counter: {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: false,
    defaultValue: 0,
  },
  transports: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  deviceType: {
    type: DataTypes.STRING(32),
    allowNull: false,
  },
  backedUp: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },
  createdAt: {
    type: DataTypes.DATE,
    allowNull: false,
  },
}, {
  sequelize: DatabaseConnection.getInstance().sequelize,
  modelName: MODULE_MODEL_PREFIX + "PasskeyCredential",
  tableName: MODULE_TABLE_PREFIX + "passkey_credentials",
  timestamps: false,
  indexes: [{ fields: ["utilisateurId"] }],
});
