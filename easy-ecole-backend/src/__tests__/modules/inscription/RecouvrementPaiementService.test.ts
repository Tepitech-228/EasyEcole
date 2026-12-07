jest.mock("../../../modules/comptabilite/models/BordereauEcheance", () => ({
  BordereauEcheance: { findAll: jest.fn() },
}));

jest.mock("../../../modules/inscription/models/Bordereau", () => ({
  Bordereau: { findAll: jest.fn() },
}));

jest.mock("../../../modules/inscription/models/CursusApprenant", () => ({
  CursusApprenant: { findOne: jest.fn() },
}));

jest.mock("../../../modules/inscription/services/RecouvrementConfigurationService", () => ({
  RecouvrementConfigurationService: { cibleActivePourNiveau: jest.fn() },
}));

import { BordereauEcheance } from "../../../modules/comptabilite/models/BordereauEcheance";
import { Bordereau } from "../../../modules/inscription/models/Bordereau";
import { CursusApprenant } from "../../../modules/inscription/models/CursusApprenant";
import { RecouvrementConfigurationService } from "../../../modules/inscription/services/RecouvrementConfigurationService";
import { RecouvrementPaiementService } from "../../../modules/inscription/services/RecouvrementPaiementService";

describe("RecouvrementPaiementService", () => {
  const dossier = {
    utilisateurId: 7,
    echeances: [{ id: 21 }, { id: 22 }],
  } as any;

  beforeEach(() => {
    jest.clearAllMocks();
    (CursusApprenant.findOne as jest.Mock).mockResolvedValue({ niveauEtudeId: 2 });
    (RecouvrementConfigurationService.cibleActivePourNiveau as jest.Mock).mockResolvedValue({
      niveauEtudeId: 2,
      montant: 130000,
      dateRecouvrement: "2026-12-06",
    });
    (BordereauEcheance.findAll as jest.Mock).mockResolvedValue([
      { bordereauId: 101, montantImpute: 60000 },
      { bordereauId: 102, montantImpute: 10000 },
      { bordereauId: 103, montantImpute: 60000 },
    ]);
  });

  it("keeps the target unpaid until valid payments since its effective date cover the full amount", async () => {
    (Bordereau.findAll as jest.Mock).mockResolvedValue([
      { id: 101, datePaiement: "2026-12-06" },
      { id: 102, datePaiement: "2026-12-07" },
    ]);

    const result = await RecouvrementPaiementService.calculerDossier(
      dossier,
      new Date(2026, 11, 7),
    );

    expect(RecouvrementConfigurationService.cibleActivePourNiveau).toHaveBeenCalledWith(2, "2026-12-07");
    expect(Bordereau.findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        statut: "traite",
        datePaiement: expect.any(Object),
      }),
    }));
    expect(result).toEqual(expect.objectContaining({
      montantCible: 130000,
      montantPaye: 70000,
      montantPayeJour: 10000,
      montantRestant: 60000,
      statut: "rouge",
    }));
  });

  it("marks the target paid once processed allocations reach its amount", async () => {
    (Bordereau.findAll as jest.Mock).mockResolvedValue([
      { id: 101, datePaiement: "2026-12-06" },
      { id: 102, datePaiement: "2026-12-07" },
      { id: 103, datePaiement: "2026-12-07" },
    ]);

    const result = await RecouvrementPaiementService.calculerDossier(
      dossier,
      new Date(2026, 11, 7),
    );

    expect(result).toEqual(expect.objectContaining({
      montantCible: 130000,
      montantPaye: 130000,
      montantRestant: 0,
      statut: "bleu",
    }));
  });
});
