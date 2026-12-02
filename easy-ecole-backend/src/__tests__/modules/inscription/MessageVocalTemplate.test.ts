import { rendreMessageVocal } from "../../../modules/inscription/services/MessageVocalTemplate";

describe("rendreMessageVocal", () => {
  it("replaces configured dynamic variables", () => {
    expect(rendreMessageVocal(
      "Bonjour {prenom_etudiant}, reste dû : {montant_restant}.",
      { prenom_etudiant: "Awa", montant_restant: "30 000 FCFA" },
    )).toBe("Bonjour Awa, reste dû : 30 000 FCFA.");
  });

  it("rejects a message when a referenced value is unavailable", () => {
    expect(() => rendreMessageVocal(
      "Bonjour {prenom_etudiant}, échéance {date_limite}.",
      { prenom_etudiant: "Awa", date_limite: "" },
    )).toThrow("La variable {date_limite} est vide ou inconnue.");
  });
});
