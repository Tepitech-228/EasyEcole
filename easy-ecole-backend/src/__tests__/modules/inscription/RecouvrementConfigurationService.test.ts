jest.mock("../../../core/helpers/DatabaseConnection", () => {
  const sequelize = { transaction: jest.fn() };
  return {
    DatabaseConnection: {
      getInstance: () => ({ sequelize }),
    },
  };
});

jest.mock("../../../modules/inscription/models/NiveauEtude", () => ({
  NiveauEtude: { findAll: jest.fn() },
}));

jest.mock("../../../modules/inscription/models/RecouvrementNiveau", () => ({
  RecouvrementNiveau: {
    findAll: jest.fn(),
    findOne: jest.fn(),
    destroy: jest.fn(),
    bulkCreate: jest.fn(),
  },
}));

jest.mock("../../../modules/inscription/models/RecouvrementCampagne", () => ({
  RecouvrementCampagne: {
    findOne: jest.fn(),
    create: jest.fn(),
  },
}));

import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { NiveauEtude } from "../../../modules/inscription/models/NiveauEtude";
import { RecouvrementCampagne } from "../../../modules/inscription/models/RecouvrementCampagne";
import { RecouvrementNiveau } from "../../../modules/inscription/models/RecouvrementNiveau";
import {
  ErreurRecouvrementConfiguration,
  RecouvrementConfigurationService,
} from "../../../modules/inscription/services/RecouvrementConfigurationService";

describe("RecouvrementConfigurationService", () => {
  const transaction = {
    LOCK: { UPDATE: "UPDATE" },
    commit: jest.fn(),
    rollback: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (DatabaseConnection.getInstance().sequelize.transaction as jest.Mock).mockResolvedValue(transaction);
    (NiveauEtude.findAll as jest.Mock).mockResolvedValue([{ id: 1 }, { id: 2 }]);
    (RecouvrementCampagne.findOne as jest.Mock).mockResolvedValue(null);
    (RecouvrementCampagne.create as jest.Mock).mockResolvedValue({ id: 5, dateEffet: "2026-12-06" });
  });

  it("saves one shared date and one amount for every level atomically", async () => {
    const result = await RecouvrementConfigurationService.enregistrer({
      dateRecouvrement: "2026-12-06",
      montants: [
        { niveauEtudeId: 2, montant: 90000 },
        { niveauEtudeId: 1, montant: 130000 },
      ],
    });

    expect(RecouvrementCampagne.create).toHaveBeenCalledWith(
      { dateEffet: "2026-12-06" },
      { transaction },
    );
    expect(RecouvrementNiveau.destroy).toHaveBeenCalledWith({ where: { campagneId: 5 }, transaction });
    expect(RecouvrementNiveau.bulkCreate).toHaveBeenCalledWith([
      { niveauEtudeId: 2, montant: 90000, campagneId: 5 },
      { niveauEtudeId: 1, montant: 130000, campagneId: 5 },
    ], { transaction });
    expect(transaction.commit).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      dateRecouvrement: "2026-12-06",
      montants: [
        { niveauEtudeId: 1, montant: 130000 },
        { niveauEtudeId: 2, montant: 90000 },
      ],
    });
  });

  it("rejects a missing level amount before changing the saved configuration", async () => {
    await expect(RecouvrementConfigurationService.enregistrer({
      dateRecouvrement: "2026-12-06",
      montants: [{ niveauEtudeId: 1, montant: 130000 }],
    })).rejects.toBeInstanceOf(ErreurRecouvrementConfiguration);

    expect(DatabaseConnection.getInstance().sequelize.transaction).not.toHaveBeenCalled();
    expect(RecouvrementNiveau.destroy).not.toHaveBeenCalled();
  });

  it("rejects impossible dates and decimal amounts", async () => {
    await expect(RecouvrementConfigurationService.enregistrer({
      dateRecouvrement: "2026-02-31",
      montants: [
        { niveauEtudeId: 1, montant: 130000 },
        { niveauEtudeId: 2, montant: 90000 },
      ],
    })).rejects.toBeInstanceOf(ErreurRecouvrementConfiguration);

    await expect(RecouvrementConfigurationService.enregistrer({
      dateRecouvrement: "2026-12-06",
      montants: [
        { niveauEtudeId: 1, montant: 130000.5 },
        { niveauEtudeId: 2, montant: 90000 },
      ],
    })).rejects.toBeInstanceOf(ErreurRecouvrementConfiguration);
  });
});
