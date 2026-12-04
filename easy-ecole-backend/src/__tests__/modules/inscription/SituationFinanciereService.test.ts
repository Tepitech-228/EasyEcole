jest.mock("../../../modules/inscription/models/DossierEtudiant", () => ({}));
jest.mock("../../../modules/inscription/models/Echeance", () => ({}));
jest.mock("../../../modules/inscription/services/SnapshotService", () => ({
  SnapshotService: { deserialiser: jest.fn(() => null) }
}));

import SituationFinanciereService, {
  formaterMessagePointage
} from "../../../modules/inscription/services/SituationFinanciereService";

describe("SituationFinanciereService", () => {
  it("returns inscription and tuition schedules separately for pointage display", () => {
    const situation = SituationFinanciereService.calculer({
      fraisScolarite: 90000,
      fraisScolariteSnapshot: null,
      echeances: [
        {
          id: 1,
          type: "inscription",
          numeroEcheance: 1,
          montant: 10000,
          montantPaye: 4000,
          dateLimite: new Date("2026-09-01"),
          moisConcerne: null,
          devise: "XAF",
          statut: "partiel"
        },
        {
          id: 2,
          type: "scolarite",
          numeroEcheance: 1,
          montant: 45000,
          montantPaye: 0,
          dateLimite: new Date("2026-10-01"),
          moisConcerne: "2026-10",
          devise: "XAF",
          statut: "impaye"
        }
      ]
    } as any);

    expect(situation.echeancesInscription).toHaveLength(1);
    expect(situation.echeancesInscription[0]).toEqual(expect.objectContaining({
      type: "inscription",
      montant: 10000,
      montantPaye: 4000,
      resteAPayer: 6000
    }));
    expect(situation.echeances.map(echeance => echeance.type)).toEqual(["scolarite"]);
  });

  it("makes an installment due on the 4th and exposes it as the next échéance", () => {
    const dossier = {
      statut: "actif",
      dateCreation: "2026-09-26",
      demarrageParcours: "2026-09-26",
      fraisScolarite: 449999,
      fraisScolariteSnapshot: null,
      echeances: [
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
        {
          id: 2,
          type: "scolarite",
          numeroEcheance: 1,
          montant: 45000,
          montantPaye: 0,
          dateLimite: "2026-11-04",
          moisConcerne: "2026-10",
          devise: "XAF",
          statut: "impaye"
        }
      ]
    } as any;

    const beforeDeadline = SituationFinanciereService.calculer(dossier, new Date(2026, 10, 3, 23, 59));
    const atDeadline = SituationFinanciereService.calculer(dossier, new Date(2026, 10, 4, 0, 0));

    expect(beforeDeadline.statutPointage).toBe("vert");
    expect(beforeDeadline.prochaineEcheance).toEqual(expect.objectContaining({
      type: "scolarite",
      numeroEcheance: 1,
      montant: 45000
    }));
    expect(atDeadline.statutPointage).toBe("rouge");
    expect(atDeadline.montantRetard).toBe(45000);
    expect(formaterMessagePointage(atDeadline, "Ada Dupont", "1ère année", "00:00", true, 2))
      .toBe("Ada Dupont. Vous n'êtes pas à jour, veuillez passer à la banque pour régulariser votre situation.");
  });

  it("formats the blue sold status with the registered passage time", () => {
    const situation = SituationFinanciereService.calculer({
      statut: "actif",
      demarrageParcours: "2026-09-26",
      fraisScolarite: 45000,
      fraisScolariteSnapshot: null,
      echeances: [
        { type: "inscription", numeroEcheance: 1, montant: 40000, montantPaye: 40000, dateLimite: "2026-10-05", devise: "XAF", statut: "paye" },
        { type: "scolarite", numeroEcheance: 1, montant: 45000, montantPaye: 45000, dateLimite: "2026-10-05", devise: "XAF", statut: "paye" }
      ]
    } as any, new Date(2026, 10, 5, 17, 0));

    expect(situation.statutPointage).toBe("bleu");
    expect(formaterMessagePointage(situation, "Ada Dupont", "1ère année", "07:45", false, 1))
      .toBe("Ada Dupont, Passage N°1, il est 07 heures 45. Vous êtes soldé, merci, il ne vous reste plus rien à payer.");
  });

  it("uses the assigned schedule total and recognizes partial payments", () => {
    const situation = SituationFinanciereService.calculer({
      statut: "actif",
      demarrageParcours: "2026-09-01",
      fraisScolarite: 300000,
      fraisScolariteSnapshot: null,
      echeances: [
        {
          id: 11,
          type: "scolarite",
          numeroEcheance: 1,
          montant: 100000,
          montantPaye: 70000,
          dateLimite: "2026-09-30",
          moisConcerne: "2026-09",
          devise: "XAF",
          statut: "partiel",
          echeancierAffectationId: 7
        },
        {
          id: 12,
          type: "scolarite",
          numeroEcheance: 2,
          montant: 30000,
          montantPaye: 0,
          dateLimite: "2026-10-10",
          moisConcerne: "2026-10",
          devise: "XAF",
          statut: "impaye",
          echeancierAffectationId: 7
        }
      ]
    } as any, new Date(2026, 8, 20, 12));

    expect(situation.sommeGlobale).toBe(130000);
    expect(situation.montantProgramme).toBe(130000);
    expect(situation.montantNonProgramme).toBe(0);
    expect(situation.montantPaye).toBe(70000);
    expect(situation.montantRetard).toBe(0);
    expect(situation.estAJour).toBe(true);
    expect(situation.statutDetail).toBe("paiement_partiel");
  });

  it("does not mark a future scheduled installment as late", () => {
    const situation = SituationFinanciereService.calculer({
      statut: "actif",
      demarrageParcours: "2026-09-01",
      fraisScolarite: 300000,
      fraisScolariteSnapshot: null,
      echeances: [{
        id: 21,
        type: "scolarite",
        numeroEcheance: 1,
        montant: 30000,
        montantPaye: 0,
        dateLimite: "2026-10-10",
        moisConcerne: "2026-10",
        devise: "XAF",
        statut: "impaye",
        echeancierAffectationId: 7
      }]
    } as any, new Date(2026, 8, 20, 12));

    expect(situation.montantExigibleImpayé).toBe(0);
    expect(situation.montantRetard).toBe(0);
    expect(situation.estAJour).toBe(true);
    expect(situation.statutPointage).toBe("vert");
  });

  it("compares all payments with the total due, including payments allocated to future months", () => {
    const situation = SituationFinanciereService.calculer({
      statut: "actif",
      demarrageParcours: "2026-09-01",
      fraisScolarite: 90000,
      fraisScolariteSnapshot: null,
      echeances: [
        {
          type: "scolarite",
          numeroEcheance: 1,
          montant: 45000,
          montantPaye: 0,
          dateLimite: "2026-10-04",
          moisConcerne: "2026-09",
          devise: "XAF",
          statut: "impaye",
          echeancierAffectationId: 7,
        },
        {
          type: "scolarite",
          numeroEcheance: 2,
          montant: 45000,
          montantPaye: 45000,
          dateLimite: "2026-11-04",
          moisConcerne: "2026-10",
          devise: "XAF",
          statut: "paye",
          echeancierAffectationId: 7,
        },
      ],
    } as any, new Date(2026, 9, 4, 12));

    expect(situation.montantAttenduDate).toBe(45000);
    expect(situation.montantPaye).toBe(45000);
    expect(situation.montantExigibleImpayé).toBe(0);
    expect(situation.statutPointage).toBe("vert");
  });
});
