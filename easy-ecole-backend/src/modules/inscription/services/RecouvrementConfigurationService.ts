import { Op, Transaction } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { NiveauEtude } from "../models/NiveauEtude";
import { RecouvrementCampagne } from "../models/RecouvrementCampagne";
import { RecouvrementNiveau } from "../models/RecouvrementNiveau";

export interface MontantRecouvrementNiveauInput {
  niveauEtudeId: number;
  montant: number;
}

export interface RecouvrementConfigurationInput {
  dateRecouvrement: string;
  montants: MontantRecouvrementNiveauInput[];
}

export interface RecouvrementConfiguration {
  dateRecouvrement: string | null;
  montants: MontantRecouvrementNiveauInput[];
}

export interface CibleRecouvrementActive extends MontantRecouvrementNiveauInput {
  dateRecouvrement: string;
}

export class ErreurRecouvrementConfiguration extends Error {
  constructor(message: string, public readonly statusCode = 400) {
    super(message);
    this.name = "ErreurRecouvrementConfiguration";
  }
}

function dateValide(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export class RecouvrementConfigurationService {
  static async lire(): Promise<RecouvrementConfiguration> {
    const campagne = await RecouvrementCampagne.findOne({
      order: [["dateEffet", "DESC"], ["id", "DESC"]],
    });
    if (!campagne) return { dateRecouvrement: null, montants: [] };

    const lignes = await RecouvrementNiveau.findAll({
      where: { campagneId: campagne.id },
      order: [["niveauEtudeId", "ASC"]],
    });
    return {
      dateRecouvrement: String(campagne.dateEffet).slice(0, 10),
      montants: lignes.map(ligne => ({
        niveauEtudeId: Number(ligne.niveauEtudeId),
        montant: Number(ligne.montant),
      })),
    };
  }

  static async cibleActivePourNiveau(
    niveauEtudeId: number,
    referenceDate: string,
  ): Promise<CibleRecouvrementActive | null> {
    const campagne = await RecouvrementCampagne.findOne({
      where: { dateEffet: { [Op.lte]: referenceDate } },
      order: [["dateEffet", "DESC"], ["id", "DESC"]],
    });
    if (!campagne) return null;

    const ligne = await RecouvrementNiveau.findOne({
      where: { campagneId: campagne.id, niveauEtudeId },
    });
    if (!ligne || Number(ligne.montant) <= 0) return null;
    return {
      niveauEtudeId,
      montant: Number(ligne.montant),
      dateRecouvrement: String(campagne.dateEffet).slice(0, 10),
    };
  }

  static async enregistrer(
    input: RecouvrementConfigurationInput,
  ): Promise<RecouvrementConfiguration> {
    if (!input || !dateValide(input.dateRecouvrement)) {
      throw new ErreurRecouvrementConfiguration("La date commune de recouvrement est invalide.");
    }
    if (!Array.isArray(input.montants)) {
      throw new ErreurRecouvrementConfiguration("Les montants par niveau sont invalides.");
    }

    const montants = input.montants.map(ligne => ({
      niveauEtudeId: Number(ligne?.niveauEtudeId),
      montant: Number(ligne?.montant),
    }));
    if (montants.some(ligne =>
      !Number.isSafeInteger(ligne.niveauEtudeId)
      || ligne.niveauEtudeId <= 0
      || !Number.isSafeInteger(ligne.montant)
      || ligne.montant < 0
    )) {
      throw new ErreurRecouvrementConfiguration("Chaque niveau doit avoir un montant entier positif ou nul.");
    }

    const ids = montants.map(ligne => ligne.niveauEtudeId);
    if (new Set(ids).size !== ids.length) {
      throw new ErreurRecouvrementConfiguration("Un niveau ne peut apparaître qu’une seule fois.");
    }

    const niveaux = await NiveauEtude.findAll({ attributes: ["id"], raw: true });
    const idsNiveaux = niveaux.map(niveau => Number(niveau.id)).sort((a, b) => a - b);
    const idsMontants = ids.sort((a, b) => a - b);
    if (idsNiveaux.length === 0 || idsNiveaux.length !== ids.length
      || idsNiveaux.some((id, index) => id !== idsMontants[index])) {
      throw new ErreurRecouvrementConfiguration("Saisissez un montant pour chaque niveau académique.");
    }

    const sequelize = DatabaseConnection.getInstance().sequelize;
    const transaction: Transaction = await sequelize.transaction();
    try {
      const derniereCampagne = await RecouvrementCampagne.findOne({
        order: [["dateEffet", "DESC"], ["id", "DESC"]],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      const campagneExistante = derniereCampagne
        && String(derniereCampagne.dateEffet).slice(0, 10) === input.dateRecouvrement
        ? derniereCampagne
        : null;
      if (derniereCampagne && !campagneExistante
        && String(derniereCampagne.dateEffet).slice(0, 10) > input.dateRecouvrement) {
        throw new ErreurRecouvrementConfiguration("Une nouvelle configuration ne peut pas prendre effet avant la dernière campagne.");
      }

      const campagne = campagneExistante || await RecouvrementCampagne.create({
        dateEffet: input.dateRecouvrement,
      }, { transaction });
      await RecouvrementNiveau.destroy({
        where: { campagneId: campagne.id },
        transaction,
      });
      await RecouvrementNiveau.bulkCreate(montants.map(ligne => ({
        ...ligne,
        campagneId: Number(campagne.id),
      })), { transaction });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }

    return {
      dateRecouvrement: input.dateRecouvrement,
      montants: montants.sort((a, b) => a.niveauEtudeId - b.niveauEtudeId),
    };
  }
}
