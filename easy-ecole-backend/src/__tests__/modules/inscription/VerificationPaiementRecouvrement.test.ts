import { VerificationPaiementService } from "../../../modules/inscription/services/VerificationPaiementService";
import SituationFinanciereService from "../../../modules/inscription/services/SituationFinanciereService";

function creerDossierAvecEcheancier(premiereEcheancePayee = false, toutesLesEcheancesPayees = false): any {
  const echeances = Array.from({ length: 10 }, (_, index) => {
    const mois = new Date(2026, 8 + index, 1);
    const montant = index === 9 ? 44999 : 45000;
    const estPaye = toutesLesEcheancesPayees || (index === 0 && premiereEcheancePayee);

    return {
      id: index + 1,
      type: "scolarite",
      numeroEcheance: index + 1,
      montant,
      montantPaye: estPaye ? montant : 0,
      devise: "XAF",
      dateLimite: new Date(mois.getFullYear(), mois.getMonth() + 1, 4),
      moisConcerne: `${mois.getFullYear()}-${String(mois.getMonth() + 1).padStart(2, "0")}`,
      statut: estPaye ? "paye" : "impaye",
    };
  });

  return {
    statut: "actif",
    fraisScolarite: 449999,
    fraisScolariteSnapshot: JSON.stringify({
      montantInscription: 0,
      montantScolarite: 449999,
    }),
    echeances,
  };
}

describe("VerificationPaiementService uses the real payment schedule", () => {
  it("marks an overdue monthly installment red and returns that actual installment", async () => {
    const dossier = creerDossierAvecEcheancier();
    const result = await VerificationPaiementService.verifierDossierAvecRecouvrement(
      dossier,
      new Date(2026, 9, 5),
    );

    expect(result.statut).toBe("rouge");
    expect(result.echeancesEnRetard).toBe(1);
    expect(result.echeancesRestantes).toEqual([
      expect.objectContaining({
        numeroEcheance: 1,
        montant: 45000,
        resteAPayer: 45000,
        dateLimite: new Date(2026, 9, 4),
      }),
    ]);
    expect(result).not.toHaveProperty("montantCible");
  });

  it("keeps all ten monthly installments visible when the student is up to date", async () => {
    const dossier = creerDossierAvecEcheancier(true);
    const verification = await VerificationPaiementService.verifierDossierAvecRecouvrement(
      dossier,
      new Date(2026, 9, 5),
    );
    const situation = SituationFinanciereService.appliquerResultatVerification(
      SituationFinanciereService.calculer(dossier, new Date(2026, 9, 5)),
      verification,
    );

    expect(situation.statutPointage).toBe("vert");
    expect(situation.sommeGlobale).toBe(449999);
    expect(situation.montantPaye).toBe(45000);
    expect(situation.resteAPayer).toBe(404999);
    expect(situation.echeances).toHaveLength(10);
    expect(situation.echeances[0]).toEqual(expect.objectContaining({
      montant: 45000,
      montantPaye: 45000,
      resteAPayer: 0,
      estPaye: true,
    }));
    expect(situation.echeances[9].montant).toBe(44999);
    expect(situation.modeCalcul).toBeUndefined();
  });

  it("marks the student blue only after the full scheduled amount is paid", async () => {
    const result = await VerificationPaiementService.verifierDossierAvecRecouvrement(
      creerDossierAvecEcheancier(false, true),
      new Date(2026, 9, 5),
    );

    expect(result.statut).toBe("bleu");
    expect(result.echeancesRestantes).toHaveLength(0);
  });
});
