import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { Enseignant } from "../../../modules/auth/models/Enseignant";
import { RhBulletinPaie } from "../../../modules/rh/models/RhBulletinPaie";
import { RhEmploye } from "../../../modules/rh/models/RhEmploye";
import { RhLigneBulletin } from "../../../modules/rh/models/RhLigneBulletin";
import { RhPeriodePaie } from "../../../modules/rh/models/RhPeriodePaie";
import { RhRubriquePaie } from "../../../modules/rh/models/RhRubriquePaie";
import { RhPaieService } from "../../../modules/rh/services/RhPaieService";

const sequelize = DatabaseConnection.getInstance().sequelize as any;

describe("RhPaieService.genererBulletinsPourPeriode", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("génère les bulletins manquants, actualise les brouillons et conserve les bulletins finalisés", async () => {
    const transaction = {
      LOCK: { UPDATE: "UPDATE" },
      commit: jest.fn().mockResolvedValue(undefined),
      rollback: jest.fn().mockResolvedValue(undefined),
    };
    sequelize.transaction.mockResolvedValue(transaction);

    const employes = [
      { id: 1, utilisateurId: 101 },
      { id: 2, utilisateurId: 102 },
      { id: 3, utilisateurId: 103 },
    ] as unknown as RhEmploye[];
    jest.spyOn(RhEmploye, "findAll").mockResolvedValue(employes);
    jest.spyOn(Enseignant, "findAll").mockResolvedValue([]);
    jest.spyOn(RhRubriquePaie, "findAll").mockResolvedValue([]);
    jest.spyOn(RhPaieService, "trouverRubriqueSalaireBase").mockResolvedValue(null);

    const finalise = {
      id: 11,
      employeId: 1,
      statut: "validé",
      destroy: jest.fn(),
    } as unknown as RhBulletinPaie;
    const brouillon = {
      id: 12,
      employeId: 2,
      statut: "brouillon",
      destroy: jest.fn().mockResolvedValue(undefined),
    } as unknown as RhBulletinPaie;
    jest.spyOn(RhBulletinPaie, "findAll").mockResolvedValue([finalise, brouillon]);
    jest.spyOn(RhLigneBulletin, "destroy").mockResolvedValue(1);
    const genererBulletin = jest
      .spyOn(RhPaieService, "genererBulletinPourEmploye")
      .mockResolvedValue({} as RhBulletinPaie);

    const resultat = await RhPaieService.genererBulletinsPourPeriode(
      { id: 9 } as unknown as RhPeriodePaie,
      "personnel"
    );

    expect(resultat).toEqual({ generated: 2, bulletinsProteges: 1 });
    expect(finalise.destroy).not.toHaveBeenCalled();
    expect(brouillon.destroy).toHaveBeenCalledWith({ transaction });
    expect(RhLigneBulletin.destroy).toHaveBeenCalledWith({
      where: { bulletinId: 12 },
      transaction,
    });
    expect(genererBulletin.mock.calls.map(([_, employe]) => employe.id)).toEqual([2, 3]);
    expect(transaction.commit).toHaveBeenCalled();
    expect(transaction.rollback).not.toHaveBeenCalled();
  });
});
