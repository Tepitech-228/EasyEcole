import { execFile } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { promisify } from "util";
import { OcrService } from "../../../core/services/OcrService";
import sharp from "sharp";

const execFileAsync = promisify(execFile);

export interface ValidationBordereauOcr {
  valide: boolean;
  motifs: string[];
  extraction: {
    numeroBordereau: string | null;
    datePaiement: string | null;
    montant: number | null;
  };
}

export class OcrBordereauIndisponibleError extends Error {
  constructor(dependance: string) {
    super(`Le contrôle OCR est indisponible : ${dependance} est introuvable ou inaccessible sur le serveur. Contactez l’administrateur.`);
    this.name = "OcrBordereauIndisponibleError";
  }
}

function normaliserTexte(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\bESPECES\b/g, "ESPECES")
    .replace(/\bESPACES\b/g, "ESPECES")
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

export function validerTexteBordereau(texte: string): ValidationBordereauOcr {
  const normalise = normaliserTexte(texte);
  const motsCles = ["BORDEREAU", "VERSEMENT", "ESPECES"];
  const motsClesDetectes = motsCles.filter(mot => new RegExp(`\\b${mot}\\b`).test(normalise));
  const extraction = extraireDonneesBordereau(texte, normalise);
  const motifs: string[] = [];

  const valide = motsClesDetectes.length > 0;

  if (!normalise) {
    motifs.push("Aucun texte lisible n’a été extrait du fichier. Envoyez une photo nette et bien éclairée du reçu complet, ou un PDF lisible.");
  } else if (!valide) {
    motifs.push("Aucun des mots-clés « BORDEREAU », « VERSEMENT » ou « ESPECES » n’a été reconnu. Un seul de ces mots suffit ; vérifiez qu’au moins l’un d’eux est visible et lisible sur le document.");
  }

  return {
    valide,
    motifs,
    extraction,
  };
}

const MOIS: Record<string, number> = {
  JANVIER: 1,
  JANV: 1,
  JAN: 1,
  FEVRIER: 2,
  FEVR: 2,
  FEV: 2,
  MARS: 3,
  AVRIL: 4,
  AVR: 4,
  MAI: 5,
  JUIN: 6,
  JUILLET: 7,
  JUIL: 7,
  AOUT: 8,
  AOU: 8,
  SEPTEMBRE: 9,
  SEPT: 9,
  OCTOBRE: 10,
  OCT: 10,
  NOVEMBRE: 11,
  NOV: 11,
  DECEMBRE: 12,
  DEC: 12,
};

function corrigerChiffresOcr(valeur: string): string {
  return valeur.toUpperCase().replace(/[OQ]/g, "0").replace(/[IL]/g, "1");
}

function formaterDateIso(annee: number, mois: number, jour: number): string | null {
  const date = new Date(Date.UTC(annee, mois - 1, jour));
  if (
    date.getUTCFullYear() !== annee
    || date.getUTCMonth() !== mois - 1
    || date.getUTCDate() !== jour
  ) return null;
  return `${annee}-${String(mois).padStart(2, "0")}-${String(jour).padStart(2, "0")}`;
}

function extraireDatePaiement(texte: string, normalise: string): string | null {
  const moisPattern = Object.keys(MOIS).sort((a, b) => b.length - a.length).join("|");
  const dateAvecMois = normalise.match(
    new RegExp(`\\b(\\d{1,2})\\s+(${moisPattern})\\s+([0-9OQIL]{4})\\b`),
  );
  if (dateAvecMois) {
    return formaterDateIso(
      Number(corrigerChiffresOcr(dateAvecMois[3])),
      MOIS[dateAvecMois[2]],
      Number(dateAvecMois[1]),
    );
  }

  const isoDate = texte.match(/\b([0-9OQIL]{4})[-/]\s*([0-9OQIL]{1,2})[-/]\s*([0-9OQIL]{1,2})\b/i);
  if (isoDate) {
    return formaterDateIso(
      Number(corrigerChiffresOcr(isoDate[1])),
      Number(corrigerChiffresOcr(isoDate[2])),
      Number(corrigerChiffresOcr(isoDate[3])),
    );
  }

  const numericDate = texte.match(/\b([0-9OQIL]{1,2})\s*[/. -]\s*([0-9OQIL]{1,2})\s*[/. -]\s*([0-9OQIL]{4})\b/i)
    || normalise.match(/\b([0-9OQIL]{1,2})\s+([0-9OQIL]{1,2})\s+([0-9OQIL]{4})\b/);
  if (numericDate) {
    return formaterDateIso(
      Number(corrigerChiffresOcr(numericDate[3])),
      Number(corrigerChiffresOcr(numericDate[2])),
      Number(corrigerChiffresOcr(numericDate[1])),
    );
  }
  return null;
}

function extraireDonneesBordereau(
  texte: string,
  normalise = normaliserTexte(texte),
): ValidationBordereauOcr["extraction"] {
  const debutsBordereau = Array.from(normalise.matchAll(/\bBORDEREAU\b/g), match => match.index ?? 0);
  const debuts = debutsBordereau.length > 0 ? debutsBordereau : [0];
  const numero = debuts
    .map(debut => {
      const finZoneNumero = normalise.indexOf("OPERATION", debut);
      const zoneNumero = normalise.slice(
        debut,
        finZoneNumero > debut ? finZoneNumero : debut + 180,
      );
      return zoneNumero.match(
        /\b(?:N|NO|NUMERO)(?:\s+DE)?\s*([A-Z0-9][A-Z0-9/-]{2,})\b/,
      )?.[1] || null;
    })
    .find(Boolean) || null;

  let montant: number | null = null;
  const montantMatches = normalise.matchAll(
    /\b(?:MONTANT|SOMME|TOTAL)(?:\s+(?:DU|DE|DEPOT|VERSEMENT|VERSE|PAYE|PAYER|TOTAL|EN|CHIFFRES|A)){0,5}\s+(?:(?:XOF|CFA|FCFA)\s+)?((?:[0-9OQIL]{1,3}(?:\s+[0-9OQIL]{3})+)|[0-9OQIL]{1,15})\b(?:\s+(?:XOF|CFA|FCFA))?\b/g,
  );
  for (const match of montantMatches) {
    const valeur = Number(corrigerChiffresOcr(match[1]).replace(/\D/g, ""));
    if (Number.isSafeInteger(valeur) && valeur > 0) {
      montant = valeur;
      break;
    }
  }

  return {
    numeroBordereau: numero,
    datePaiement: extraireDatePaiement(texte, normalise),
    montant,
  };
}

async function executerOcr(imagePath: string): Promise<string> {
  try {
    const result = await execFileAsync(
      "tesseract",
      [imagePath, "stdout", "-l", "fra+eng", "--psm", "6"],
      { timeout: 30_000, maxBuffer: 1024 * 1024 },
    );
    return result.stdout;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new OcrBordereauIndisponibleError("Tesseract");
    }
    throw error;
  }
}

function scoreTexteBordereau(texte: string): number {
  const normalise = normaliserTexte(texte);
  const extraction = extraireDonneesBordereau(texte, normalise);
  return [
    /\b(ORABANK|ECOBANK|IB BANK|IBBANK|BANK OF AFRICA|BOA)\b/.test(normalise),
    /\b(BORDEREAU|RECU|JUSTIFICATIF|FICHE)\b/.test(normalise),
    /\b(VERSEMENT|DEPOT|PAIEMENT|REMISE|ESPECES|VIREMENT)\b/.test(normalise),
    extraction.montant != null,
    extraction.datePaiement != null,
    extraction.numeroBordereau != null,
  ].reduce((score, present) => score + (present ? 1 : 0), 0);
}

async function executerOcrAvecRotations(imagePath: string): Promise<string> {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "bordereau-rotation-"));
  try {
    const candidats: Array<{ rotation: number; texte: string }> = [];
    for (const rotation of [0, 90, 180, 270]) {
      const candidatePath = path.join(tempDir, `candidate-${rotation}.png`);
      await sharp(imagePath, { failOn: "none" })
        .rotate(rotation)
        .grayscale()
        .normalize()
        .sharpen()
        .png({ compressionLevel: 9 })
        .toFile(candidatePath);
      candidats.push({ rotation, texte: await executerOcr(candidatePath) });
    }

    const assemblerTextes = (): string => {
      const meilleurTexte = candidats
        .map(candidat => candidat.texte)
        .sort((a, b) => scoreTexteBordereau(b) - scoreTexteBordereau(a))[0];

      return [meilleurTexte, ...candidats.map(candidat => candidat.texte)]
      .filter((texte): texte is string => Boolean(texte))
      .filter((texte, index, liste) => liste.indexOf(texte) === index)
      .join("\n");
    };

    let texteComplet = assemblerTextes();
    let extraction = extraireDonneesBordereau(texteComplet);
    if (extraction.datePaiement == null || extraction.montant == null) {
      const dimensions = await sharp(imagePath, { failOn: "none" }).metadata();
      const largeurRenforcee = Math.min((dimensions.width || 1200) * 2, 4800);
      const rotationsATraiter = candidats
        .slice()
        .sort((a, b) => scoreTexteBordereau(b.texte) - scoreTexteBordereau(a.texte));

      for (const candidat of rotationsATraiter) {
        const candidatePath = path.join(tempDir, `enhanced-${candidat.rotation}.png`);
        await sharp(imagePath, { failOn: "none" })
          .rotate(candidat.rotation)
          .resize({ width: largeurRenforcee })
          .grayscale()
          .normalize()
          .threshold(175)
          .png({ compressionLevel: 9 })
          .toFile(candidatePath);
        candidats.push({
          rotation: candidat.rotation,
          texte: await executerOcr(candidatePath),
        });
        texteComplet = assemblerTextes();
        extraction = extraireDonneesBordereau(texteComplet);
        if (extraction.datePaiement != null && extraction.montant != null) break;
      }
    }

    return texteComplet;
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

async function ocrPdf(filePath: string): Promise<string> {
  const pdfText = (await OcrService.extraireMetadonnees(filePath)).contenuTexte?.trim();
  if (pdfText) return pdfText;

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "bordereau-ocr-"));
  const imagePrefix = path.join(tempDir, "page");
  try {
    try {
      await execFileAsync(
        "pdftoppm",
        ["-f", "1", "-l", "1", "-r", "200", "-png", "-singlefile", filePath, imagePrefix],
        { timeout: 30_000, maxBuffer: 1024 * 1024 },
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        throw new OcrBordereauIndisponibleError("Poppler (pdftoppm)");
      }
      throw error;
    }
    return await executerOcrAvecRotations(`${imagePrefix}.png`);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

export async function analyserFichierBordereau(filePath: string): Promise<ValidationBordereauOcr> {
  const texte = path.extname(filePath).toLowerCase() === ".pdf"
    ? await ocrPdf(filePath)
    : await executerOcrAvecRotations(filePath);
  return validerTexteBordereau(texte);
}
