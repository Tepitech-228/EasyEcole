jest.mock("../../../modules/inscription/models/DossierEtudiant", () => ({}));
jest.mock("../../../modules/inscription/services/SnapshotService", () => ({
  SnapshotService: { deserialiser: jest.fn(() => null) }
}));

import SituationFinanciereService, {
  formaterMessagePointage
} from "../../../modules/inscription/services/SituationFinanciereService";
import { VerificationPaiementService } from "../../../modules/inscription/services/VerificationPaiementService";

const referenceDate = new Date(2026, 9, 29);
const formatMontant = (montant: number) => `${new Intl.NumberFormat("fr-FR").format(montant)} FCFA`;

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
        dateLimite: (() => {
          const date = new Date(2026, 9 + index, 4);
          return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
        })(),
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
  it("refuses green status when only the 40,000 F inscription is paid during échéance 1", () => {
    const result = VerificationPaiementService.verifierDossier(
      dossierPointage(449999, 45000, 0),
      referenceDate
    );

    expect(result.statut).toBe("rouge");
    expect(result.message).toBe("Échéance(s) en retard : 45 000 FCFA restent dus.");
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
    expect(m2.message).toBe("Échéance(s) en retard : 80 000 FCFA restent dus.");
    expect(settled).toEqual(expect.objectContaining({
      statut: "bleu",
      message: "Tu as tout soldé. Merci."
    }));
  });

  it("makes tuition échéance 1 due on the 4th", () => {
    const dossier = dossierPointage(449999, 45000, 0);

    expect(VerificationPaiementService.verifierDossier(dossier, new Date(2026, 9, 3, 23, 59)).statut).toBe("vert");
    expect(VerificationPaiementService.verifierDossier(dossier, new Date(2026, 9, 4, 0, 0)).statut).toBe("rouge");
  });

  it("TEST 1: marks Kossi blue when every installment is paid", () => {
    const situation = SituationFinanciereService.calculer(
      dossierAvecEcheancesPayees(449999, 45000, Array(10).fill(45000)),
      new Date(2026, 10, 29)
    );

    expect(situation.statutPointage).toBe("bleu");
    const message = formaterMessagePointage(situation, "Kossi AGBEKO", "2ème année", "08:15", false, 1);
    expect(message).toBe(
      `Kossi AGBEKO, Passage N°1, il est 08 heures 15. Vous avez payé au total ${formatMontant(489999)}, vous êtes soldé, merci, il ne vous reste plus rien à payer.`
    );
  });

  it("TEST 2: keeps Ama green before the 4th and reports the 25,000 F balance", () => {
    const situation = SituationFinanciereService.calculer(
      dossierAvecEcheancesPayees(449999, 45000, [45000, 20000]),
      new Date(2026, 10, 3)
    );

    expect(situation.statutPointage).toBe("vert");
    expect(situation.prochaineEcheance).toEqual(expect.objectContaining({
      numeroEcheance: 2,
      montant: 25000,
      dateLimite: new Date(2026, 10, 4)
    }));
    expect(formaterMessagePointage(situation, "Ama MENSAH", "1ère année", "08:15", false, 1))
      .toBe(`Ama MENSAH, Passage N°1, il est 08 heures 15. Vous avez payé au total ${formatMontant(105000)}, vous êtes à jour, merci pour votre paiement.`);
  });

  it("TEST 3: marks Yao red on December 10 when the first three installments remain unpaid", () => {
    const situation = SituationFinanciereService.calculer(
      dossierAvecEcheancesPayees(549999, 55000, []),
      new Date(2026, 11, 10)
    );

    expect(situation.statutPointage).toBe("rouge");
    expect(situation.montantRetard).toBe(165000);
    expect(situation.messagePointage)
      .toBe("Très en retard : 165 000 FCFA restent dus.");
    expect(formaterMessagePointage(situation, "Yao KOFFI", "3ème année"))
      .toBe(`Yao KOFFI. Vous devez avoir payé au total ${formatMontant(205000)} pour être à jour. Vous n'êtes pas à jour, veuillez passer à la banque pour régulariser votre situation.`);
  });

  it("TEST 4: keeps Aïcha green before installment 2 is due on November 4", () => {
    const situation = SituationFinanciereService.calculer(
      dossierAvecEcheancesPayees(449999, 45000, [45000]),
      new Date(2026, 10, 3)
    );

    expect(situation.statutPointage).toBe("vert");
    expect(situation.prochaineEcheance?.numeroEcheance).toBe(2);
    expect(situation.prochaineEcheance?.dateLimite).toEqual(new Date(2026, 10, 4));
    expect(formaterMessagePointage(situation, "Aïcha DIALLO", "1ère année"))
      .toBe(`Aïcha DIALLO. Vous avez payé au total ${formatMontant(85000)}, vous êtes à jour, merci pour votre paiement.`);
  });

  it("TEST 5: makes Aïcha red on installment 2's deadline", () => {
    const situation = SituationFinanciereService.calculer(
      dossierAvecEcheancesPayees(449999, 45000, [45000]),
      new Date(2026, 10, 4)
    );

    expect(situation.statutPointage).toBe("rouge");
    expect(situation.prochaineEcheance?.numeroEcheance).toBe(2);
    expect(formaterMessagePointage(situation, "Aïcha DIALLO", "1ère année"))
      .toBe(`Aïcha DIALLO. Vous devez avoir payé au total ${formatMontant(130000)} pour être à jour. Vous n'êtes pas à jour, veuillez passer à la banque pour régulariser votre situation.`);
  });

  it("TEST 6: keeps Jean green at 09:00 before installment 2's deadline", () => {
    const situation = SituationFinanciereService.calculer(
      dossierAvecEcheancesPayees(449999, 45000, [45000]),
      new Date(2026, 10, 3, 9)
    );

    expect(situation.statutPointage).toBe("vert");
    expect(situation.prochaineEcheance?.numeroEcheance).toBe(2);
    expect(formaterMessagePointage(situation, "Jean KOUASSI", "2ème année", "09:00", false, 1))
      .toBe(`Jean KOUASSI, Passage N°1, il est 09 heures 00. Vous avez payé au total ${formatMontant(85000)}, vous êtes à jour, merci pour votre paiement.`);
  });

  it("TEST 7: marks Jean red at 18:00 on installment 2's deadline", () => {
    const situation = SituationFinanciereService.calculer(
      dossierAvecEcheancesPayees(449999, 45000, [45000]),
      new Date(2026, 10, 4, 18)
    );

    expect(situation.statutPointage).toBe("rouge");
    expect(situation.montantRetard).toBe(45000);
    expect(formaterMessagePointage(situation, "Jean KOUASSI", "2ème année", "18:00", false, 2))
      .toBe(`Jean KOUASSI, Passage N°2, il est 18 heures 00. Vous devez avoir payé au total ${formatMontant(130000)} pour être à jour. Vous n'êtes pas à jour, veuillez passer à la banque pour régulariser votre situation.`);
  });

  it("TEST 8: marks Marie red on December 8 when installment 2 remains unpaid", () => {
    const situation = SituationFinanciereService.calculer(
      dossierAvecEcheancesPayees(449999, 45000, [45000]),
      new Date(2026, 10, 8)
    );

    expect(situation.statutPointage).toBe("rouge");
    expect(situation.prochaineEcheance?.numeroEcheance).toBe(2);
    expect(situation.montantRetard).toBe(45000);
    expect(formaterMessagePointage(situation, "Marie ADJO", "1ère année"))
      .toContain(`Marie ADJO. Vous devez avoir payé au total ${formatMontant(130000)} pour être à jour.`);
  });

  it("TEST 9: returns Jean to green after installment 2 is paid at 14:32 on December 5", () => {
    const situation = SituationFinanciereService.calculer(
      dossierAvecEcheancesPayees(449999, 45000, [45000, 45000]),
      new Date(2026, 10, 4, 14, 32)
    );

    expect(situation.statutPointage).toBe("vert");
    expect(situation.prochaineEcheance?.numeroEcheance).toBe(3);
    expect(situation.prochaineEcheance?.dateLimite).toEqual(new Date(2026, 11, 4));
    expect(formaterMessagePointage(situation, "Jean KOUASSI", "2ème année", "14:32", false, 2))
      .toBe(`Jean KOUASSI, Passage N°2, il est 14 heures 32. Vous avez payé au total ${formatMontant(130000)}, vous êtes à jour, merci pour votre paiement.`);
  });

  it("TEST 10: reports installment 3 due in December for Paul on November 20", () => {
    const situation = SituationFinanciereService.calculer(
      dossierAvecEcheancesPayees(449999, 45000, [45000, 45000]),
      new Date(2026, 10, 20)
    );

    expect(situation.statutPointage).toBe("vert");
    expect(situation.prochaineEcheance).toEqual(expect.objectContaining({
      numeroEcheance: 3,
      montant: 45000,
      dateLimite: new Date(2026, 11, 4)
    }));
    expect(formaterMessagePointage(situation, "Paul AYITE", "1ère année"))
      .toBe(`Paul AYITE. Vous avez payé au total ${formatMontant(130000)}, vous êtes à jour, merci pour votre paiement.`);
  });
});
