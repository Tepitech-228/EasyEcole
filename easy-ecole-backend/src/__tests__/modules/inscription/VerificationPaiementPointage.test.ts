jest.mock("../../../modules/inscription/models/DossierEtudiant", () => ({}));
jest.mock("../../../modules/inscription/services/SnapshotService", () => ({
  SnapshotService: { deserialiser: jest.fn(() => null) }
}));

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

describe("statut financier au pointage", () => {
  it("refuses green status when only the 40,000 F inscription is paid during échéance 2", () => {
    const result = VerificationPaiementService.verifierDossier(
      dossierPointage(449999, 45000, 0),
      referenceDate
    );

    expect(result.statut).toBe("rouge");
    expect(result.message).toBe("Tu es en retard de 45000 F. Tu dois payer avant le 5 prochain.");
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
    expect(m2.message).toContain("80000 F");
    expect(settled).toEqual(expect.objectContaining({
      statut: "bleu",
      message: "Tu as tout soldé. Merci."
    }));
  });

  it("applies the inscription deadline before making tuition échéance 1 due", () => {
    const dossier = dossierPointage(449999, 45000, 0);

    expect(VerificationPaiementService.verifierDossier(dossier, new Date(2026, 9, 5)).statut).toBe("vert");
    expect(VerificationPaiementService.verifierDossier(dossier, new Date(2026, 10, 5)).statut).toBe("rouge");
  });
});
