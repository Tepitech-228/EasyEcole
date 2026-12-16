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
    expect(resultat.motifs).toHaveLength(1);
    expect(resultat.extraction).toEqual({
      numeroBordereau: null,
      datePaiement: null,
      montant: null,
    });
    expect(resultat.motifs[0]).toContain("mots-clés");
  });

  it("accepts a readable payment receipt with the required phrase", () => {
    const resultat = validerTexteBordereau(
      "ORABANK BORDEREAU DE VERSEMENT ESPECES N 2048 DU 16/12/2026 MONTANT 75 000 FCFA",
    );

    expect(resultat.valide).toBe(true);
    expect(resultat.extraction.numeroBordereau).toBe("2048");
    expect(resultat.extraction.montant).toBe(75000);
    expect(resultat.extraction.datePaiement).toBe("2026-12-16");
  });

  it("accepts the Orabank receipt photographed at an angle", () => {
    const resultat = validerTexteBordereau(
      "ORABANK BORDEREAU DE VERSEMENT ESPECES N 367008 Operation Agence 01003 AGALEPEDO Devise FRANC CFA 07 Octobre 2026 Montant 40 100 XOF",
    );

    expect(resultat.valide).toBe(true);
    expect(resultat.extraction.numeroBordereau).toBe("367008");
    expect(resultat.extraction.montant).toBe(40100);
    expect(resultat.extraction.datePaiement).toBe("2026-10-07");
  });

  it("accepts OCR text where the required keywords are separated by lines", () => {
    const resultat = validerTexteBordereau(
      "ORABANK BORDEREAU DE VERSEMENT ESPECES N 367008 OPERATION Montant 40 100 XOF 07 Octobre 2026",
    );

    expect(resultat.valide).toBe(true);
    expect(resultat.extraction.numeroBordereau).toBe("367008");
    expect(resultat.extraction.montant).toBe(40100);
  });

  it("accepts a receipt when the bank name is missing", () => {
    const resultat = validerTexteBordereau(
      "BORDEREAU DE VERSEMENT ESPECES N 2048 DATE 16/12/2026 MONTANT 75 000 XOF AGENCE CAISSE",
    );

    expect(resultat.valide).toBe(true);
  });

  it("rejects a payment receipt without the required phrase", () => {
    const resultat = validerTexteBordereau(
      "RECU DE DEPOT ESPECES NUMERO 8831 DATE 16 12 2026 SOMME 75 000 FCFA CAISSE",
    );

    expect(resultat.valide).toBe(false);
  });

  it("rejette un QR code seul qui ne contient pas les éléments visibles du reçu bancaire", () => {
    const resultat = validerTexteBordereau("QR CODE DE PAIEMENT 001101010100111010010101");

    expect(resultat.valide).toBe(false);
    expect(resultat.motifs[0]).toContain("mots-clés");
  });
});
