import { execFile } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { promisify } from "util";
import { OcrService } from "../../../core/services/OcrService";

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
  constructor() {
    super("Le contrôle automatique des justificatifs est momentanément indisponible.");
    this.name = "OcrBordereauIndisponibleError";
  }
}

function normaliserTexte(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

export function validerTexteBordereau(texte: string): ValidationBordereauOcr {
  const normalise = normaliserTexte(texte);
  const banqueReconnue = /\b(ORABANK|ECOBANK|IB BANK)\b/.test(normalise);
  const titreBordereau = /\bBORDEREAU\b/.test(normalise) && /\bVERSEMENT\b/.test(normalise);
  const deviseReconnue = /\b(XOF|CFA)\b/.test(normalise) || /\bFRANC BCEAO\b/.test(normalise);
  const detailsOperation = /\b(MONTANT|AGENCE|CAISSE|BILLETAGE|REMISE)\b/.test(normalise);
  const motifs: string[] = [];

  if (!banqueReconnue) {
    motifs.push("Aucune banque reconnue (IB Bank, Orabank ou Ecobank) n’a été détectée.");
  }
  if (!titreBordereau) {
    motifs.push("Le titre « bordereau de versement » n’a pas été détecté.");
  }
  if (!deviseReconnue) {
    motifs.push("La devise CFA/XOF n’a pas été détectée.");
  }
  if (!detailsOperation) {
    motifs.push("Les détails de l’opération (montant, agence, caisse ou billetage) n’ont pas été détectés.");
  }

  return {
    valide: motifs.length === 0,
    motifs,
    extraction: extraireDonneesBordereau(texte, normalise),
  };
}

const MOIS: Record<string, number> = {
  JANVIER: 1,
  FEVRIER: 2,
  MARS: 3,
  AVRIL: 4,
  MAI: 5,
  JUIN: 6,
  JUILLET: 7,
  AOUT: 8,
  SEPTEMBRE: 9,
  OCTOBRE: 10,
  NOVEMBRE: 11,
  DECEMBRE: 12,
};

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
  const dateAvecMois = normalise.match(
    /\b(\d{1,2})\s+(JANVIER|FEVRIER|MARS|AVRIL|MAI|JUIN|JUILLET|AOUT|SEPTEMBRE|OCTOBRE|NOVEMBRE|DECEMBRE)\s+(20\d{2})\b/,
  );
  if (dateAvecMois) {
    return formaterDateIso(Number(dateAvecMois[3]), MOIS[dateAvecMois[2]], Number(dateAvecMois[1]));
  }

  const isoDate = texte.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (isoDate) {
    return formaterDateIso(Number(isoDate[1]), Number(isoDate[2]), Number(isoDate[3]));
  }

  const numericDate = texte.match(/\b(\d{1,2})[/. -](\d{1,2})[/. -](20\d{2})\b/)
    || normalise.match(/\b(\d{1,2})\s+(\d{1,2})\s+(20\d{2})\b/);
  if (numericDate) {
    return formaterDateIso(Number(numericDate[3]), Number(numericDate[2]), Number(numericDate[1]));
  }
  return null;
}

function extraireDonneesBordereau(
  texte: string,
  normalise = normaliserTexte(texte),
): ValidationBordereauOcr["extraction"] {
  const numero = normalise.match(
    /\bBORDEREAU\s+DE\s+VERSEMENT(?:\s+ESPECES)?\s+N\s+([A-Z0-9][A-Z0-9/-]{2,})\b/,
  )?.[1] || null;

  let montant: number | null = null;
  const montantMatches = normalise.matchAll(/\bMONTANT\s+((?:\d[\d ]{0,14})\s*)(?:XOF|CFA)\b/g);
  for (const match of montantMatches) {
    const apresLibelle = normalise.slice((match.index || 0) + "MONTANT".length).trimStart();
    if (/^(NET|RECU)\b/.test(apresLibelle)) continue;
    const valeur = Number(match[1].replace(/\D/g, ""));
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
      throw new OcrBordereauIndisponibleError();
    }
    throw error;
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
        throw new OcrBordereauIndisponibleError();
      }
      throw error;
    }
    return await executerOcr(`${imagePrefix}.png`);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

export async function analyserFichierBordereau(filePath: string): Promise<ValidationBordereauOcr> {
  const texte = path.extname(filePath).toLowerCase() === ".pdf"
    ? await ocrPdf(filePath)
    : await executerOcr(filePath);
  return validerTexteBordereau(texte);
}
