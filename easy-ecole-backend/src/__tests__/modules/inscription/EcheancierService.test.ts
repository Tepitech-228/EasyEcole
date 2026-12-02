const mockTransaction = {
  LOCK: { UPDATE: "UPDATE" },
  commit: jest.fn().mockResolvedValue(undefined),
  rollback: jest.fn().mockResolvedValue(undefined),
};

jest.mock("../../../core/helpers/DatabaseConnection", () => ({
  DatabaseConnection: {
    getInstance: jest.fn(() => ({ sequelize: { transaction: jest.fn(async () => mockTransaction) } })),
  },
}));
jest.mock("../../../modules/inscription/models/AnneeAcademique", () => ({ AnneeAcademique: {} }));
jest.mock("../../../modules/inscription/models/CursusApprenant", () => ({ CursusApprenant: { findAll: jest.fn() } }));
jest.mock("../../../modules/inscription/models/DossierEtudiant", () => ({ DossierEtudiant: { findOne: jest.fn() } }));
jest.mock("../../../modules/inscription/models/Echeance", () => ({ Echeance: { findAll: jest.fn(), create: jest.fn() } }));
jest.mock("../../../modules/inscription/models/Echeancier", () => ({ Echeancier: { findByPk: jest.fn() } }));
jest.mock("../../../modules/inscription/models/EcheancierAffectation", () => ({
  EcheancierAffectation: { findAll: jest.fn(), create: jest.fn() },
}));
jest.mock("../../../modules/inscription/models/EcheancierLigne", () => ({ EcheancierLigne: { findAll: jest.fn() } }));
jest.mock("../../../modules/inscription/models/EcheancierVersion", () => ({ EcheancierVersion: {} }));
jest.mock("../../../modules/inscription/models/NiveauEtude", () => ({ NiveauEtude: {} }));

import { CursusApprenant } from "../../../modules/inscription/models/CursusApprenant";
import { DossierEtudiant } from "../../../modules/inscription/models/DossierEtudiant";
import { Echeance } from "../../../modules/inscription/models/Echeance";
import { Echeancier } from "../../../modules/inscription/models/Echeancier";
import { EcheancierAffectation } from "../../../modules/inscription/models/EcheancierAffectation";
import { EcheancierLigne } from "../../../modules/inscription/models/EcheancierLigne";
import { EcheancierService } from "../../../modules/inscription/services/EcheancierService";

describe("EcheancierService.affecter", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockTransaction.commit.mockResolvedValue(undefined);
    mockTransaction.rollback.mockResolvedValue(undefined);
  });

  it("updates only future unpaid rows, preserves paid rows, and retires removed future months", async () => {
    (Echeancier.findByPk as jest.Mock).mockResolvedValue({
      id: 8,
      version: 2,
      statut: "actif",
      anneeAcademiqueId: 3,
      montantInscription: 0,
      dateDebut: "2099-08-01",
      seuilTresEnRetardJours: 30,
    });
    (EcheancierLigne.findAll as jest.Mock).mockResolvedValue([
      { niveauEtudeId: 2, moisConcerne: "2099-09", montant: 15000, dateLimite: "2099-09-10", dateRecouvrement: null },
      { niveauEtudeId: 2, moisConcerne: "2099-11", montant: 12000, dateLimite: "2099-11-10", dateRecouvrement: null },
    ]);
    (CursusApprenant.findAll as jest.Mock).mockResolvedValue([
      { utilisateurId: 42, etablissementId: 5, niveauEtudeId: 2 },
    ]);
    (DossierEtudiant.findOne as jest.Mock).mockResolvedValue({ id: 17 });
    (EcheancierAffectation.findAll as jest.Mock).mockResolvedValue([
      { id: 21, version: 1 },
    ]);
    (EcheancierAffectation.create as jest.Mock).mockResolvedValue({ id: 22 });
    const keptPaidRow = {
      type: "scolarite", moisConcerne: "2099-08", montantPaye: 5000, dateLimite: "2099-08-10",
      update: jest.fn().mockResolvedValue(undefined), destroy: jest.fn().mockResolvedValue(undefined),
    };
    const changedFutureRow = {
      type: "scolarite", moisConcerne: "2099-09", montantPaye: 0, montantOriginal: null, dateLimite: "2099-09-10",
      dateRecouvrement: null, update: jest.fn().mockResolvedValue(undefined), destroy: jest.fn().mockResolvedValue(undefined),
    };
    const removedFutureRow = {
      type: "scolarite", moisConcerne: "2099-10", montantPaye: 0, montantOriginal: null, dateLimite: "2099-10-10",
      dateRecouvrement: null, update: jest.fn().mockResolvedValue(undefined), destroy: jest.fn().mockResolvedValue(undefined),
    };
    (Echeance.findAll as jest.Mock).mockResolvedValue([keptPaidRow, changedFutureRow, removedFutureRow]);
    (Echeance.create as jest.Mock).mockResolvedValue({ id: 30 });

    const result = await EcheancierService.affecter(8, 6);

    expect(changedFutureRow.update).toHaveBeenCalledWith(expect.objectContaining({
      echeancierAffectationId: 22,
      montant: 15000,
    }), { transaction: mockTransaction });
    expect(keptPaidRow.update).not.toHaveBeenCalled();
    expect(removedFutureRow.destroy).toHaveBeenCalledWith({ transaction: mockTransaction });
    expect(Echeance.create).toHaveBeenCalledWith(expect.objectContaining({
      echeancierAffectationId: 22,
      moisConcerne: "2099-11",
      montant: 12000,
    }), { transaction: mockTransaction });
    expect(result).toEqual({
      affectationsCreees: 1,
      echeancesActualisees: 1,
      echeancesAjoutees: 1,
      echeancesRetirees: 1,
      dossiersSansConfiguration: 0,
    });
    expect(mockTransaction.commit).toHaveBeenCalledTimes(1);
  });
});
