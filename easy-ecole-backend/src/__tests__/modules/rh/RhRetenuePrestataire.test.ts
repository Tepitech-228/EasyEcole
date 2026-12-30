import { calculerRetenuePrestataire } from "../../../modules/rh/services/RhRetenuePrestataire";

describe("calculerRetenuePrestataire", () => {
  it("retient 5 % du brut quand le NIF est renseigné", () => {
    expect(calculerRetenuePrestataire(100000, "NIF-123")).toEqual({ taux: 0.05, montant: 5000 });
  });

  it("retient 20 % du brut quand le NIF est absent ou vide", () => {
    expect(calculerRetenuePrestataire(100000, null)).toEqual({ taux: 0.2, montant: 20000 });
    expect(calculerRetenuePrestataire(100000, "   ")).toEqual({ taux: 0.2, montant: 20000 });
  });

  it("arrondit la retenue au centime", () => {
    expect(calculerRetenuePrestataire(100.11, "NIF-123").montant).toBe(5.01);
  });
});
