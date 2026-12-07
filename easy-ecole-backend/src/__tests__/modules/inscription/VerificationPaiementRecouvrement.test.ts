jest.mock("../../../modules/inscription/services/RecouvrementPaiementService", () => ({
  RecouvrementPaiementService: { calculerDossier: jest.fn() },
}));

import { RecouvrementPaiementService } from "../../../modules/inscription/services/RecouvrementPaiementService";
import { VerificationPaiementService } from "../../../modules/inscription/services/VerificationPaiementService";

describe("VerificationPaiementService with recouvrement configuration", () => {
  const dossier = {
    statut: "actif",
    fraisScolarite: 100000,
    echeances: [],
  } as any;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("uses the configured level target as the source of the payment status", async () => {
    (RecouvrementPaiementService.calculerDossier as jest.Mock).mockResolvedValue({
      dateRecouvrement: "2026-12-06",
      montantCible: 130000,
      montantPaye: 70000,
      montantPayeJour: 10000,
      montantRestant: 60000,
      statut: "rouge",
      message: "Recouvrement demandé : 130 000 FCFA. Payé : 70 000 FCFA. Reste dû : 60 000 FCFA.",
    });

    const result = await VerificationPaiementService.verifierDossierAvecRecouvrement(
      dossier,
      new Date(2026, 11, 7),
    );

    expect(result).toEqual(expect.objectContaining({
      statut: "rouge",
      montantCible: 130000,
      montantRestant: 60000,
      dateRecouvrement: "2026-12-06",
      message: expect.stringContaining("Reste dû : 60 000 FCFA"),
    }));
    expect(result.echeancesRestantes).toHaveLength(1);
  });

  it("returns to the paid status only when the configured amount is fully covered", async () => {
    (RecouvrementPaiementService.calculerDossier as jest.Mock).mockResolvedValue({
      dateRecouvrement: "2026-12-06",
      montantCible: 130000,
      montantPaye: 130000,
      montantPayeJour: 0,
      montantRestant: 0,
      statut: "bleu",
      message: "Le montant de recouvrement de 130 000 FCFA est entièrement payé.",
    });

    const result = await VerificationPaiementService.verifierDossierAvecRecouvrement(dossier);

    expect(result).toEqual(expect.objectContaining({
      statut: "bleu",
      montantCible: 130000,
      montantRestant: 0,
    }));
    expect(result.echeancesRestantes).toEqual([]);
  });
});
