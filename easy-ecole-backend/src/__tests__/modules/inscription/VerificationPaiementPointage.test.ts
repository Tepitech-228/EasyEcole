jest.mock("../../../modules/inscription/models/DossierEtudiant", () => ({}));
jest.mock("../../../modules/inscription/services/SnapshotService", () => ({
  SnapshotService: { deserialiser: jest.fn(() => null) }
}));

import SituationFinanciereService, {
  formaterMessagePointage
} from "../../../modules/inscription/services/SituationFinanciereService";
import { VerificationPaiementService } from "../../../modules/inscription/services/VerificationPaiementService";

const referenceDate = new Date(2026, 10, 29);

function dossierPointage(montantScolarite: number, montantEcheance: number, montantPayeScolarite: number) {
  const echeances = [
    {
      id: 1,
      type: "inscription",
      numeroEcheance: 1,
      montant: 40000,
      montantPaye: 40000,
      dateLimite: "2026-10-05",
      devise: "XAF",
      statut: "paye"
    },
    ...Array.from({ length: 10 }, (_, index) => {
      const montant = index === 9 ? montantScolarite - montantEcheance * 9 : montantEcheance;
      const montantPaye = Math.min(
        montant,
        Math.max(0, montantPayeScolarite - montantEcheance * index)
      );
      return {
        id: index + 2,
        type: "scolarite",
        numeroEcheance: index + 1,
        montant,
        montantPaye,
        dateLimite: `2026-${String(10 + index > 12 ? 10 + index - 12 : 10 + index).padStart(2, "0")}-05`,
        devise: "XAF",
        statut: montantPaye >= montant ? "paye" : montantPaye > 0 ? "partiel" : "impaye"
      };
    })
  ];

  return {
    statut: "actif",
    demarrageParcours: "2026-09-26",
    fraisScolarite: montantScolarite,
    fraisScolariteSnapshot: null,
    echeances
  } as any;
}

function dossierAvecEcheancesPayees(
  montantScolarite: number,
  montantEcheance: number,
  paiementsParEcheance: number[]
) {
  const dossier = dossierPointage(montantScolarite, montantEcheance, 0);
  dossier.echeances = dossier.echeances.map((echeance: any, index: number) => {
    if (echeance.type === "inscription") return echeance;
    const paiement = paiementsParEcheance[echeance.numeroEcheance - 1] || 0;
    const montantPaye = Math.min(echeance.montant, paiement);
    return {
      ...echeance,
      montantPaye,
      statut: montantPaye >= echeance.montant ? "paye" : montantPaye > 0 ? "partiel" : "impaye"
    };
  });
  return dossier;
}

describe("statut financier au pointage", () => {
  it("refuses green status when only the 40,000 F inscription is paid during échéance 2", () => {
    const result = VerificationPaiementService.verifierDossier(
      dossierPointage(449999, 45000, 0),
      referenceDate
    );

    expect(result.statut).toBe("rouge");
    expect(result.message).toBe("Tu n'es pas à jour.");
    expect(result.echeancesEnRetard).toBe(1);
  });

  it("marks the student up to date after échéance 1 is paid, including early payments", () => {
    const paidThroughFirst = VerificationPaiementService.verifierDossier(
      dossierPointage(449999, 45000, 45000),
      referenceDate
    );
    const paidThroughSecond = VerificationPaiementService.verifierDossier(
      dossierPointage(449999, 45000, 90000),
      referenceDate
    );

    expect(paidThroughFirst).toEqual(expect.objectContaining({
      statut: "vert",
      message: "Tu es à jour.",
      echeancesEnRetard: 0
    }));
    expect(paidThroughSecond.statut).toBe("vert");
  });

  it("uses the M2 échéance amount and marks a fully paid session blue", () => {
    const m2 = VerificationPaiementService.verifierDossier(
      dossierPointage(799999, 80000, 0),
      referenceDate
    );
    const settled = VerificationPaiementService.verifierDossier(
      dossierPointage(449999, 45000, 449999),
      new Date(2027, 7, 5)
    );

    expect(m2.statut).toBe("rouge");
    expect(m2.message).toBe("Tu n'es pas à jour.");
    expect(settled).toEqual(expect.objectContaining({
      statut: "bleu",
      message: "Tu as tout soldé. Merci."
    }));
  });

  it("applies the 17:00 deadline before making tuition échéance 1 due", () => {
    const dossier = dossierPointage(449999, 45000, 0);

    expect(VerificationPaiementService.verifierDossier(dossier, new Date(2026, 9, 5, 16, 59)).statut).toBe("vert");
    expect(VerificationPaiementService.verifierDossier(dossier, new Date(2026, 10, 5, 16, 59)).statut).toBe("vert");
    expect(VerificationPaiementService.verifierDossier(dossier, new Date(2026, 10, 5, 17, 0)).statut).toBe("rouge");
  });

  it("TEST 1: marks Kossi blue when every installment is paid", () => {
    const situation = SituationFinanciereService.calculer(
      dossierAvecEcheancesPayees(449999, 45000, Array(10).fill(45000)),
      new Date(2026, 10, 29)
    );

    expect(situation.statutPointage).toBe("bleu");
    const message = formaterMessagePointage(situation, "Kossi AGBEKO", "2ème année", "08:15");
    expect(message).toBe(
      "🔵 Félicitations Kossi AGBEKO - 2ème année, vous avez tout soldé. Merci. Pour info, passer à la comptabilité pour récupérer votre quitus.\nPassage : 08h15"
    );
  });

  it("TEST 2: keeps Ama green and reports the 25,000 F balance due on December 5", () => {
    const situation = SituationFinanciereService.calculer(
      dossierAvecEcheancesPayees(449999, 45000, [45000, 20000]),
      new Date(2026, 10, 20)
    );

    expect(situation.statutPointage).toBe("vert");
    expect(situation.prochaineEcheance).toEqual(expect.objectContaining({
      numeroEcheance: 2,
      montant: 25000,
      dateLimite: new Date(2026, 11, 5, 17)
    }));
    expect(formaterMessagePointage(situation, "Ama MENSAH", "1ère année", "08:15"))
      .toBe("🟢 Bravo Ama MENSAH - 1ère année, vous êtes à jour.\nProchaine échéance : Échéance 2 - 25 000 F avant le 5 Décembre à 17h.\nPassage : 08h15");
  });

  it("TEST 3: marks Yao red on December 10 when installment 1 and later installments are unpaid", () => {
    const situation = SituationFinanciereService.calculer(
      dossierAvecEcheancesPayees(549999, 55000, []),
      new Date(2026, 11, 10)
    );

    expect(situation.statutPointage).toBe("rouge");
    expect(situation.montantRetard).toBe(110000);
    expect(situation.messagePointage)
      .toBe("Tu n'es pas à jour.");
    expect(formaterMessagePointage(situation, "Yao KOFFI", "3ème année"))
      .toBe("🔴 Yao KOFFI - 3ème année, vous n'êtes pas à jour, veuillez passer à la banque régularisez votre situation financière.\nPour info, passer à la surveillance.");
  });

  it("TEST 4: keeps Aïcha green on November 30 with installment 2 due December 5", () => {
    const situation = SituationFinanciereService.calculer(
      dossierAvecEcheancesPayees(449999, 45000, [45000]),
      new Date(2026, 10, 30)
    );

    expect(situation.statutPointage).toBe("vert");
    expect(situation.prochaineEcheance?.numeroEcheance).toBe(2);
    expect(situation.prochaineEcheance?.dateLimite).toEqual(new Date(2026, 11, 5, 17));
    expect(formaterMessagePointage(situation, "Aïcha DIALLO", "1ère année"))
      .toContain("Prochaine échéance : Échéance 2 - 45 000 F avant le 5 Décembre à 17h.");
  });

  it("TEST 5: still keeps Aïcha green on December 4 before the 17:00 deadline", () => {
    const situation = SituationFinanciereService.calculer(
      dossierAvecEcheancesPayees(449999, 45000, [45000]),
      new Date(2026, 11, 4)
    );

    expect(situation.statutPointage).toBe("vert");
    expect(situation.prochaineEcheance?.numeroEcheance).toBe(2);
    expect(formaterMessagePointage(situation, "Aïcha DIALLO", "1ère année"))
      .toContain("Prochaine échéance : Échéance 2 - 45 000 F avant le 5 Décembre à 17h.");
  });

  it("TEST 6: keeps Jean green at 09:00 on December 5 when only installment 2 is due", () => {
    const situation = SituationFinanciereService.calculer(
      dossierAvecEcheancesPayees(449999, 45000, [45000]),
      new Date(2026, 11, 5, 9)
    );

    expect(situation.statutPointage).toBe("vert");
    expect(situation.prochaineEcheance?.numeroEcheance).toBe(2);
    expect(formaterMessagePointage(situation, "Jean KOUASSI", "2ème année", "09:00"))
      .toContain("Passage : 09h00");
  });

  it("TEST 7: marks Jean red at 18:00 on December 5 when installment 2 is unpaid", () => {
    const situation = SituationFinanciereService.calculer(
      dossierAvecEcheancesPayees(449999, 45000, [45000]),
      new Date(2026, 11, 5, 18)
    );

    expect(situation.statutPointage).toBe("rouge");
    expect(situation.montantRetard).toBe(45000);
    expect(formaterMessagePointage(situation, "Jean KOUASSI", "2ème année", "18:00"))
      .toContain("Passage : 18h00");
  });

  it("TEST 8: marks Marie red on December 8 when installment 2 remains unpaid", () => {
    const situation = SituationFinanciereService.calculer(
      dossierAvecEcheancesPayees(449999, 45000, [45000]),
      new Date(2026, 11, 8)
    );

    expect(situation.statutPointage).toBe("rouge");
    expect(situation.prochaineEcheance?.numeroEcheance).toBe(2);
    expect(situation.montantRetard).toBe(45000);
    expect(formaterMessagePointage(situation, "Marie ADJO", "1ère année"))
      .toContain("🔴 Marie ADJO - 1ère année, vous n'êtes pas à jour");
  });

  it("TEST 9: returns Jean to green after installment 2 is paid at 14:32 on December 5", () => {
    const situation = SituationFinanciereService.calculer(
      dossierAvecEcheancesPayees(449999, 45000, [45000, 45000]),
      new Date(2026, 11, 5, 14, 32)
    );

    expect(situation.statutPointage).toBe("vert");
    expect(situation.prochaineEcheance?.numeroEcheance).toBe(3);
    expect(situation.prochaineEcheance?.dateLimite).toEqual(new Date(2027, 0, 5, 17));
    expect(formaterMessagePointage(situation, "Jean KOUASSI", "2ème année", "14:32"))
      .toContain("Prochaine échéance : Échéance 3 - 45 000 F avant le 5 Janvier à 17h.");
    expect(formaterMessagePointage(situation, "Jean KOUASSI", "2ème année", "14:32"))
      .toContain("Passage : 14h32");
  });

  it("TEST 10: reports installment 3 in January for Paul on December 20", () => {
    const situation = SituationFinanciereService.calculer(
      dossierAvecEcheancesPayees(449999, 45000, [45000, 45000]),
      new Date(2026, 11, 20)
    );

    expect(situation.statutPointage).toBe("vert");
    expect(situation.prochaineEcheance).toEqual(expect.objectContaining({
      numeroEcheance: 3,
      montant: 45000,
      dateLimite: new Date(2027, 0, 5, 17)
    }));
    expect(formaterMessagePointage(situation, "Paul AYITE", "1ère année"))
      .toContain("Prochaine échéance : Échéance 3 - 45 000 F avant le 5 Janvier à 17h.");
  });
});
