import { load } from "cheerio";
import fs from "fs";
import path from "path";

export interface QuitusOfficielData {
    nomComplet: string;
    emetteurNomComplet: string;
    matricule: string;
    niveauFiliere: string;
    anneeAcademique: string;
    dateDelivrance: Date;
}

export default class QuitusOfficielTemplateService {
    static render(data: QuitusOfficielData): string {
        const sourcePath = path.resolve(
            __dirname,
            "../../docgen/seed/templates/formulaires-academiques-officiels-source.html",
        );
        const source = fs.readFileSync(sourcePath, "utf8");
        const $ = load(source);
        const styles = $("head style").map((_index, element) => $(element).html() || "").get().join("\n");
        const page = $("body > .doc-page.quitus-page").first();

        if (!page.length) {
            throw new Error("Le modèle officiel ESA du quitus est absent.");
        }

        const dateDelivrance = new Intl.DateTimeFormat("fr-FR", {
            day: "numeric",
            month: "long",
            year: "numeric",
        }).format(data.dateDelivrance);
        const infoBox = page.find(".info-box").first();
        infoBox.empty();

        const ajouterChamp = (libelle: string, valeur: string): void => {
            infoBox
                .append($("<strong>").text(libelle))
                .append(" ")
                .append($("<span>").text(valeur))
                .append("<br>");
        };

        ajouterChamp("Type de document :", "Quitus");
        ajouterChamp("Établissement :", "École Supérieure des Affaires (ESA)");
        ajouterChamp("Nom & Prénom de l’étudiant :", data.nomComplet);
        ajouterChamp("Matricule :", data.matricule);
        ajouterChamp("Niveau / Filière :", data.niveauFiliere);
        ajouterChamp("Année académique :", data.anneeAcademique);
        ajouterChamp("Objet :", "Attestation de paiement intégral des frais d’inscription et de scolarité");
        ajouterChamp("Date de délivrance :", dateDelivrance);

        const declaration = page.find(".content-body > p").first();
        declaration.empty()
            .append("Je soussigné, ")
            .append($("<strong>").text(data.emetteurNomComplet))
            .append(", certifie que la situation financière de ")
            .append($("<strong>").text(data.nomComplet))
            .append(" (matricule ")
            .append($("<strong>").text(data.matricule))
            .append("), inscrit(e) en ")
            .append($("<strong>").text(data.niveauFiliere))
            .append(" au titre de l’année académique ")
            .append($("<strong>").text(data.anneeAcademique))
            .append(", est régulière : les frais d’inscription et de scolarité exigibles pour cette année ont été intégralement réglés. ")
            .append("Le présent quitus atteste de la régularité financière de l’étudiant envers l’ESA pour ladite année, à la date de sa délivrance. ")
            .append("Il est établi pour servir et valoir ce que de droit.");

        page.find(".content-body > p").eq(1).text(`Fait à Lomé, le ${dateDelivrance}.`);
        page.find(".sign-cell p").first().text(data.emetteurNomComplet);

        return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>${styles}</style>
</head>
<body>
${$.html(page)}
</body>
</html>`;
    }
}
