jest.mock("../../../modules/inscription/services/RecouvrementPaiementService", () => ({
  RecouvrementPaiementService: { calculerDossier: jest.fn() },
}));

import { RecouvrementPaiementService } from "../../../modules/inscription/services/RecouvrementPaiementService";
import { VerificationPaiementService } from "../../../modules/inscription/services/VerificationPaiementService";
import SituationFinanciereService, {
  SituationFinanciere,
} from "../../../modules/inscription/services/SituationFinanciereService";

function creerSituationFinanciereLegacy(): SituationFinanciere {
  return {
    sommeGlobale: 449999,
    montantProgramme: 449999,
    montantNonProgramme: 0,
    montantPaye: 0,
    resteAPayer: 449999,
    montantAttenduDate: 130000,
    montantExigibleImpayé: 130000,
    montantRetard: 130000,
    statutDetail: "en_retard",
    statutPointage: "rouge",
    messagePointage: "Ancien échéancier",
    prochaineEcheance: null,
    fraisInscriptionSession: 0,
    fraisScolariteSession: 449999,
    montantInscriptionPaye: 0,
    montantScolaritePaye: 0,
    resteInscriptionSession: 0,
    resteScolariteSession: 449999,
    estAJour: false,
    echeancesEnRetard: 1,
    echeancesPayees: 0,
    echeancesTotales: 10,
    moisEnCours: null,
    echeancesInscription: [],
    echeances: [],
  };
}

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

  it("replaces legacy pointage amounts with the active recouvrement target", () => {
    const result = SituationFinanciereService.appliquerResultatVerification(
      creerSituationFinanciereLegacy(),
      {
        statut: "rouge",
        message: "Recouvrement demandé : 100 000 FCFA.",
        montantCible: 100000,
        montantRestant: 60000,
        dateRecouvrement: "2026-12-06",
      },
    );

    expect(result).toEqual(expect.objectContaining({
      modeCalcul: "recouvrement",
      dateRecouvrement: "2026-12-06",
      sommeGlobale: 100000,
      montantPaye: 40000,
      resteAPayer: 60000,
      fraisInscriptionSession: 0,
      fraisScolariteSession: 100000,
      echeancesTotales: 1,
      echeancesEnRetard: 1,
      messagePointage: "Recouvrement demandé : 100 000 FCFA.",
    }));
    expect(result.echeances).toEqual([
      expect.objectContaining({
        montant: 100000,
        montantPaye: 40000,
        resteAPayer: 60000,
        enRetard: true,
      }),
    ]);
  });

  it("preserves the legacy schedule when no active recouvrement is returned", () => {
    const result = SituationFinanciereService.appliquerResultatVerification(
      creerSituationFinanciereLegacy(),
      { statut: "vert", message: "À jour." },
    );

    expect(result).toEqual(expect.objectContaining({
      sommeGlobale: 449999,
      montantAttenduDate: 130000,
      statutPointage: "vert",
      messagePointage: "À jour.",
      estAJour: true,
    }));
  });
});
