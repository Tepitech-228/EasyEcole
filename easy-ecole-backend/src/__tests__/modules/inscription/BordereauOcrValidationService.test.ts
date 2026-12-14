import { validerTexteBordereau } from "../../../modules/inscription/services/BordereauOcrValidationService";

describe("BordereauOcrValidationService", () => {
  it.each([
    [
      "IB Bank",
      "IB bank TOGO BORDEREAU DE VERSEMENT ESPECES N° 042623 Le 29 Septembre 2026 Montant 40 100 XOF Agence Caisse",
    ],
    [
      "Orabank",
      "Orabank Togo BORDEREAU DE VERSEMENT ESPECES N° 194226 Le 07/09/2026 Montant 2 100 XOF Montant net 2 000 XOF Agence Caisse",
    ],
  ])("accepte et extrait les données du reçu %s de la maquette", (_banque, texte) => {
    const resultat = validerTexteBordereau(texte);
    expect(resultat.valide).toBe(true);
    expect(resultat.motifs).toEqual([]);
    expect(resultat.extraction).toEqual({
      numeroBordereau: _banque === "IB Bank" ? "042623" : "194226",
      datePaiement: _banque === "IB Bank" ? "2026-09-29" : "2026-09-07",
      montant: _banque === "IB Bank" ? 40100 : 2100,
    });
  });

  it("rejette une photo hors sujet avec les motifs manquants", () => {
    const resultat = validerTexteBordereau("Portrait de l’étudiant devant un mur");

    expect(resultat.valide).toBe(false);
    expect(resultat.motifs).toHaveLength(4);
    expect(resultat.extraction).toEqual({
      numeroBordereau: null,
      datePaiement: null,
      montant: null,
    });
    expect(resultat.motifs).toEqual(expect.arrayContaining([
      expect.stringContaining("banque reconnue"),
      expect.stringContaining("bordereau de versement"),
      expect.stringContaining("CFA/XOF"),
      expect.stringContaining("détails de l’opération"),
    ]));
  });

  it("rejette un QR code seul qui ne contient pas les éléments visibles du reçu bancaire", () => {
    const resultat = validerTexteBordereau("QR CODE DE PAIEMENT 001101010100111010010101");

    expect(resultat.valide).toBe(false);
    expect(resultat.motifs).toEqual(expect.arrayContaining([
      expect.stringContaining("banque reconnue"),
      expect.stringContaining("bordereau de versement"),
    ]));
  });
});
