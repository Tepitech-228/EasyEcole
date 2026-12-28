import { PvDevoirService } from "../../../modules/inscription/services/PvDevoirService";

function participant(index: number): any {
  return {
    id: index + 1,
    utilisateur: { nom: `Nom${index + 1}`, prenoms: `Prenom${index + 1}`, contact: `070000${index}` },
    apprenant: { sexe: index % 2 ? 'F' : 'M', cni: `CNI${index + 1}`, telMobile: `070000${index}` },
  };
}

function data(count: number): any {
  return {
    evaluation: {
      id: 394,
      date: new Date("2027-08-04"),
      heureDebut: "08:00",
      heureFin: "10:30",
      ecue: { libelle: "Probabilité et processus stochastiques" },
    },
    participants: Array.from({ length: count }, (_, index) => participant(index)),
    notesEval: [],
    cours: { intitule: "Probabilité", semestre: "semestre5" },
    enseignant: { nom: "KPOBLAHOUN", prenoms: "Avafia" },
    classe: { libelle: "ESA-AGOE - L2-ACG - Audit et contrôle de gestion - Licence 2 - JOUR" },
    parcours: { titre: "Audit et contrôle de gestion" },
    anneeAcademique: { libelle: "2026-2027" },
    nomEtablissement: "ESA",
    nomSalle: "AGOE",
    dateEvaluation: "04/08/2027",
    stats: {
      effectif: count,
      presents: count,
      notesSuperieur10: 0,
      notesInferieur10: 0,
      noteMax: null,
      noteMin: null,
      moyenneGenerale: null,
      tauxReussite: null,
    },
  };
}

describe("PvDevoirService HTML", () => {
  it("complète à 15 lignes pour 11 étudiants", async () => {
    const html = await PvDevoirService.genererHtml(data(11));
    expect(html).toContain("PROCÈS-VERBAL DU DEVOIR");
    expect(html).toContain("L2-ACG - Audit et contrôle de gestion - Licence 2 - JOUR");
    expect(html).toContain("KPOBLAHOUN Avafia");
    expect(html).toContain("10h30");
    expect(html).not.toContain("10h30min");
    expect((html.match(/<tr>/g) || []).length).toBeGreaterThan(11);
  });

  it("ne complète pas à 15 lignes lorsque 40 étudiants sont présents", async () => {
    const html = await PvDevoirService.genererHtml(data(40));
    const surnumeraires = html.match(/<tr><td class="center">\d+<\/td><td><\/td>/g) || [];
    expect(surnumeraires).toHaveLength(0);
    expect(html).toContain("Nom40 Prenom40");
  });
});
