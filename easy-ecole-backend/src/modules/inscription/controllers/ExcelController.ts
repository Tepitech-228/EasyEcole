import { Request, Response } from "express";
import ExcelJS from "exceljs";
import mammoth from "mammoth";
import * as cheerio from "cheerio";
import * as path from "path";
import * as fs from "fs";
import * as bcrypt from "bcrypt";
import { Op } from "sequelize";
import { Cours } from "../models/Cours";
import { Ecue } from "../models/Ecue";
import { Parcours } from "../models/Parcours";
import { Classe } from "../models/Classe";
import { NiveauEtude } from "../models/NiveauEtude";
import { Enseignant } from "../../auth/models/Enseignant";
import { Utilisateur } from "../../auth/models/Utilisateur";
import { Apprenant } from "../../auth/models/Apprenant";
import { AdresseApprenant } from "../../auth/models/AdresseApprenant";
import { IdentiteApprenant } from "../../auth/models/IdentiteApprenant";
import { InformationsParentsApprenant } from "../../auth/models/InformationsParentsApprenant";
import { InformationsSalarieApprenant } from "../../auth/models/InformationsSalarieApprenant";
import { PersonnePrevenirApprenant } from "../../auth/models/PersonnePrevenirApprenant";
import { Session } from "../models/Session";
import { DemandeInscription } from "../models/DemandeInscription";
import { DossierEtudiant } from "../models/DossierEtudiant";
import { CursusApprenant } from "../models/CursusApprenant";
import { SalleDeClasse } from "../models/SalleDeClasse";
import { SemestreAcademique } from "../models/SemestreAcademique";
import { ParentEnfant } from "../../parent/models/ParentEnfant";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { QUEUE_NAMES, QueueService } from "../../../core/queue/QueueService";
import { Document, Paragraph, Table, TableRow, TableCell, TableBorders, TextRun, AlignmentType, VerticalAlign, WidthType, VerticalMerge, GridSpan, Packer, TableLayoutType, PageOrientation } from "docx";
import { CoursParticipant } from "../models/CoursParticipant";
import { NoteEvaluation } from "../models/NoteEvaluation";
import { ListeNoteEvaluation } from "../models/ListeNoteEvaluation";
import { TypeNoteEvaluation } from "../models/TypeNoteEvaluation";
import { AnneeAcademique } from "../models/AnneeAcademique";
import { Bordereau } from "../models/Bordereau";
import { Echeance } from "../models/Echeance";
import { TypeOperationBordereau } from "../models/TypeOperationBordereau";
import { AuditNote } from "../../bulletins/models/AuditNote";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { RedisClient } from "../../../core/cache/RedisClient";
import { validateNoteValue } from "../../../core/validators/noteValidators";
import { EnseignantBadgeService } from "../../auth/services/EnseignantBadgeService";
import { SiteUtilisateur } from "../../auth/models/SiteUtilisateur";
import { Etablissement } from "../../etablissement/models/Etablissement";

// ---------------------------------------------------------------------------
//  UTILITIES
// ---------------------------------------------------------------------------

const TEMP_DIR = "public/excel/";
if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });

const WORD_TEMPLATE_PATHS: Record<string, string> = {
  "master-gc": "master-pro-gc-esa-2025.docx",
  "licence-act": "licence-pro-act-esa-2025.docx",
};

/** Genère un mot de passe temporaire aléatoire */
function generateTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let pwd = "";
  for (let i = 0; i < 10; i++) pwd += chars.charAt(Math.floor(Math.random() * chars.length));
  return pwd + "@A1";
}

/** Crée ou récupère un parcours par son titre (fallback) */
async function resolveParcours(titre: string): Promise<Parcours | null> {
  return await Parcours.findOne({ where: { titre: { [Op.like]: titre } } });
}

/** Crée ou récupère un enseignant par email */
async function resolveEnseignant(email: string): Promise<Enseignant | null> {
  const user = await Utilisateur.findOne({
    where: { email, role: RolesUtilisateur.ENSEIGNANT },
    include: [{ association: Utilisateur.associations.enseignant }],
  });
  return user?.enseignant ?? null;
}

/** Formate une date Excel (nombre sériel ou string) en Date */
function parseExcelDate(value: any): Date | null {
  if (!value) return null;
  // Excel date serial number
  if (typeof value === "number") {
    const utcDays = Math.floor(value - 25569);
    return new Date(utcDays * 86400 * 1000);
  }
  if (typeof value === "string") {
    const normalizedValue = value.trim();
    const serialDate = normalizedValue.match(/^\d{5}(?:\.\d+)?$/);
    if (serialDate) {
      const utcDays = Math.floor(Number(normalizedValue) - 25569);
      return new Date(utcDays * 86400 * 1000);
    }
    const frenchDate = normalizedValue.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (frenchDate) {
      const [, day, month, year] = frenchDate;
      const parsed = new Date(Number(year), Number(month) - 1, Number(day));
      return parsed.getFullYear() === Number(year) &&
        parsed.getMonth() === Number(month) - 1 &&
        parsed.getDate() === Number(day)
        ? parsed
        : null;
    }
  }
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

function parseExcelTime(value: string): string | null {
  const normalized = value.trim();
  const serial = Number(normalized);
  if (normalized && Number.isFinite(serial) && serial >= 0 && serial < 1) {
    const seconds = Math.round(serial * 86400);
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;
    return [hours, minutes, remainingSeconds].map(part => String(part).padStart(2, "0")).join(":");
  }

  const match = normalized.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3] || 0);
  if (hours > 23 || minutes > 59 || seconds > 59) return null;
  return [hours, minutes, seconds].map(part => String(part).padStart(2, "0")).join(":");
}

function normalizeMigrationLabel(value: unknown): string {
  return String(value || "")
    .trim()
    .toLocaleLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

async function resolveMigrationClass(
  libelle: string,
  parcoursId: number,
  niveauEtudeId?: number,
): Promise<Classe> {
  const candidates = await Classe.findAll({ where: { libelle } });
  const compatible = candidates
    .filter(classe =>
      (!classe.parcoursId || Number(classe.parcoursId) === parcoursId) &&
      (!niveauEtudeId || !classe.niveauEtudeId || Number(classe.niveauEtudeId) === niveauEtudeId),
    )
    .sort((left, right) => {
      const score = (classe: Classe) =>
        (Number(classe.parcoursId) === parcoursId ? 1 : 0) +
        (niveauEtudeId && Number(classe.niveauEtudeId) === niveauEtudeId ? 1 : 0);
      return score(right) - score(left);
    });

  if (compatible.length > 0) return compatible[0];
  if (candidates.length > 0) {
    throw new Error(`La classe "${libelle}" existe déjà, mais elle est liée à un autre parcours ou niveau.`);
  }

  if (!niveauEtudeId) {
    throw new Error(`La classe "${libelle}" n'existe pas et son niveau ne peut pas être déduit.`);
  }

  return Classe.create({
    libelle,
    parcoursId,
    niveauEtudeId,
  } as any);
}

function inferMigrationNiveauLabel(classeLabel: string): string | null {
  const match = classeLabel.match(/(?:^|-)(BTS|MBA|L|M|D)(\d+)(?=-|$)/i);
  if (!match) return null;
  const cycle = match[1].toUpperCase();
  const cycleLabel: Record<string, string> = {
    L: "Licence",
    M: "Master",
    D: "Doctorat",
    BTS: "BTS",
    MBA: "MBA",
  };
  return `${cycleLabel[cycle]} ${match[2]}`;
}

/** Nettoie un nom de feuille Excel (max 31 car., sans caractères interdits) */
function sanitizeSheetName(name: string): string {
  return name.replace(/[\\\/\?\*\[\]:]/g, "").substring(0, 31);
}

/** Convertit une valeur de query param en entier (ou undefined si absente/invalide) */
function parseIntParam(value: any): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const n = Number(value);
  return Number.isNaN(n) ? undefined : Math.trunc(n);
}

/**
 * Normalise un libellé de rôle vers la valeur de l'enum RolesUtilisateur.
 * Accepte les valeurs exactes de l'enum (ex: "ressources_humaines") ainsi que
 * des alias usuels (ex: "RH", "COMPTABLE", "CAISSIER_BANQUE", "ETUDIANT").
 */
function normalizeRole(raw: string): RolesUtilisateur | null {
  const v = raw.trim().toLowerCase();
  const alias: Record<string, string> = {
    rh: RolesUtilisateur.RESSOURCES_HUMAINES,
    ressource_humaine: RolesUtilisateur.RESSOURCES_HUMAINES,
    ressources_humaines: RolesUtilisateur.RESSOURCES_HUMAINES,
    comptable: RolesUtilisateur.CABINET_COMPTABLE,
    comptables: RolesUtilisateur.CABINET_COMPTABLE,
    cabinet_comptable: RolesUtilisateur.CABINET_COMPTABLE,
    caissier: RolesUtilisateur.CAISSIER_BANQUE,
    caissier_banque: RolesUtilisateur.CAISSIER_BANQUE,
    institution: RolesUtilisateur.INSTITUTION,
    admin: RolesUtilisateur.ADMIN,
    parent: RolesUtilisateur.PARENT,
    enseignant: RolesUtilisateur.ENSEIGNANT,
    apprenant: RolesUtilisateur.APPRENANT,
    etudiant: RolesUtilisateur.APPRENANT,
    comite: RolesUtilisateur.COMITE_ORIENTATION,
    comite_orientation: RolesUtilisateur.COMITE_ORIENTATION,
  };
  const normalized = alias[v] ?? v;
  return (Object.values(RolesUtilisateur) as string[]).includes(normalized)
    ? (normalized as RolesUtilisateur)
    : null;
}

/** Interprète la colonne "Statut" d'un template (actif/oui/1/true) */
function isActifStatut(value: string | null): boolean {
  if (!value) return false;
  return ["actif", "oui", "yes", "1", "true"].includes(value.trim().toLowerCase());
}

/** Nom de feuille Excel utilisé pour chaque rôle (template / import) */
const ROLE_SHEET_NAMES: Record<string, string> = {
  [RolesUtilisateur.INSTITUTION]: "Institution",
  [RolesUtilisateur.CAISSIER_BANQUE]: "Caissiers",
  [RolesUtilisateur.RESSOURCES_HUMAINES]: "RH",
  [RolesUtilisateur.CABINET_COMPTABLE]: "Comptables",
  [RolesUtilisateur.COMITE_ORIENTATION]: "Comite",
  [RolesUtilisateur.ADMIN]: "Admins",
  [RolesUtilisateur.PARENT]: "Parents",
  [RolesUtilisateur.ENSEIGNANT]: "Enseignants",
  [RolesUtilisateur.APPRENANT]: "Apprenants",
};

/** Libellé lisible d'un rôle (instructions / messages) */
const ROLE_LABELS: Record<string, string> = {
  [RolesUtilisateur.INSTITUTION]: "Institution",
  [RolesUtilisateur.CAISSIER_BANQUE]: "Caissier banque",
  [RolesUtilisateur.RESSOURCES_HUMAINES]: "Ressources humaines",
  [RolesUtilisateur.CABINET_COMPTABLE]: "Cabinet comptable",
  [RolesUtilisateur.COMITE_ORIENTATION]: "Comité d'orientation",
  [RolesUtilisateur.ADMIN]: "Administrateur",
  [RolesUtilisateur.PARENT]: "Parent",
  [RolesUtilisateur.ENSEIGNANT]: "Enseignant",
  [RolesUtilisateur.APPRENANT]: "Apprenant",
};

// ---------------------------------------------------------------------------
//  STYLES COMMUNS
// ---------------------------------------------------------------------------
const HEADER_FILL = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FF1E40AF" } };
const HEADER_FONT = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
const BORDER_THIN = { style: "thin" as const, color: { argb: "FFCCCCCC" } };

function applyHeaderStyle(row: ExcelJS.Row): void {
  row.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = { top: BORDER_THIN, bottom: BORDER_THIN, left: BORDER_THIN, right: BORDER_THIN };
  });
}

function applyDataStyle(row: ExcelJS.Row): void {
  row.eachCell((cell) => {
    cell.border = { top: BORDER_THIN, bottom: BORDER_THIN, left: BORDER_THIN, right: BORDER_THIN };
    cell.alignment = { vertical: "middle", wrapText: true };
  });
}

// ---------------------------------------------------------------------------
//  FONCTIONS UTILITAIRES DE PARSING
// ---------------------------------------------------------------------------

function normalizeText(text: string): string {
  return text.replace(/\u00A0/g, ' ').replace(/\u2013/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').trim();
}

function parseCellRef(ref: string): { row: number; col: number } | null {
  const match = ref.match(/^([A-Z]+)(\d+)$/);
  if (!match) return null;
  return { row: parseInt(match[2], 10), col: 0 };
}

function columnLetterToIndex(letter: string): number {
  let col = 0;
  for (let i = 0; i < letter.length; i++) col = col * 26 + (letter.charCodeAt(i) - 64);
  return col;
}

function isPartOfMerge(ws: ExcelJS.Worksheet, row: number, col: number, masterCells: Set<string>): boolean {
  if (!ws.model.merges) return false;
  for (const mergeStr of ws.model.merges as string[]) {
    const parts = mergeStr.split(':');
    if (parts.length !== 2) continue;
    const from = parseCellRef(parts[0]);
    const to = parseCellRef(parts[1]);
    if (!from || !to) continue;
    const fromCol = columnLetterToIndex(parts[0].replace(/\d+/, ''));
    const toCol = columnLetterToIndex(parts[1].replace(/\d+/, ''));
    if (row >= from.row && row <= to.row && col >= fromCol && col <= toCol) {
      if (row !== from.row || col !== fromCol) return true;
    }
  }
  return false;
}

function detectFormat(matrix: string[][]): 'A' | 'B' {
  const row0 = matrix[0] || [];
  const row1 = matrix[1] || [];

  const hasCodeDeL = row0.some(h => h.toUpperCase().includes('CODE DE L'));
  const hasContenus = row0.some(h => h.toUpperCase().includes('CONTENUS DES ENSEIGNEMENTS'));
  const hasIntituleDes = row0.some(h => h.toUpperCase().includes('INTITULE DES ENSEIGNEMENTS'));
  const hasMatiere = row0.some(h => h.toUpperCase().includes('MATIERE'));
  const hasUnite = row0.some(h => h.toUpperCase().includes('UNITE D\'ENSEIGNEMENT'));

  // Maquettes ESA à 2 lignes d'en-tête : ligne 2 peut nommer l'ECUE « Matière ».
  const norm = (s: string) => s.toUpperCase().replace(/\s+/g, '').trim();
  const hasUeComponentSplit = (() => {
    for (let r = 1; r < Math.min(4, matrix.length); r++) {
      const row = matrix[r] || [];
      const hasUe = row.some(h => norm(h) === 'UE');
      const hasEcue = row.some(h => ['ECUE', 'MATIERE'].includes(norm(h)));
      if (hasUe && hasEcue) return true;
    }
    return false;
  })();

  // Ligne 1 contient TYPE ou TYPES + TOTAL PRESENTIEL -> Format B (robuste à TOTALPRESENTIEL collé par mammoth)
  const hasTypeVariant = row0.some(h => norm(h).includes('TYPE'));
  const hasTotalPresentiel = row0.some(h => norm(h).includes('TOTALPRESENTIEL'));

  if (hasUeComponentSplit || (hasTypeVariant && hasTotalPresentiel)) return 'B';

  // Tests existants pour Format A (template simple Code/Intitulé)
  if (hasCodeDeL && hasContenus) return 'A';
  if (hasCodeDeL && (hasIntituleDes || hasMatiere || hasUnite)) return 'B';
  if (hasCodeDeL) return 'B';

  // Fallback pour template simple
  return 'A';
}

type ParsedMatiere = { ecueCode: string; ecueLibelle: string; codeGenerated: boolean };

export function parseMatiereCell(cellValue: string, fallbackCode = ''): ParsedMatiere | null {
  const text = normalizeText(cellValue);
  if (!text) return null;

  const codePattern = '([A-Z]{1,8}\\s*\\d{2,5}[A-Z]?)';
  const explicitPatterns = [
    new RegExp(`^\\d+\\s*[.-]\\s*${codePattern}\\s*:\\s*(.+)$`, 'i'),
    new RegExp(`^${codePattern}\\s*:\\s*(.+)$`, 'i'),
    new RegExp(`^\\d+\\s*[.-]\\s*${codePattern}\\s+(.+)$`, 'i'),
    new RegExp(`^${codePattern}\\s+(.+)$`, 'i'),
  ];

  for (const pattern of explicitPatterns) {
    const match = text.match(pattern);
    if (match) {
      return {
        ecueCode: match[1].replace(/\s+/g, ''),
        ecueLibelle: match[2].trim(),
        codeGenerated: false,
      };
    }
  }

  if (fallbackCode && /[A-Za-zÀ-ÖØ-öø-ÿ]{2}/.test(text)) {
    return { ecueCode: fallbackCode, ecueLibelle: text, codeGenerated: true };
  }
  return null;
}

export function findFormatBRowColumnOffset(row: string[], ecueColumn: number): number {
  const explicitEcueColumn = row.findIndex((cell, index) =>
    index >= ecueColumn && parseMatiereCell(cell) !== null,
  );
  return explicitEcueColumn > ecueColumn ? explicitEcueColumn - ecueColumn : 0;
}

export type FormatBColumns = {
  code: number;
  intitule: number;
  ecue: number;
  type: number;
  cm: number;
  tdTp: number;
  tpe: number;
  vh: number;
  total: number;
  credit: number;
};

export function findFormatBColumns(matrix: string[][]): FormatBColumns {
  const normalizeHeader = (value: string): string => normalizeText(value)
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]/g, '');
  const headerRows = matrix.slice(0, 10).map(row => row.map(normalizeHeader));
  const semanticHeaderIndex = headerRows.findIndex(labels =>
    labels.includes('UE') && (labels.includes('ECUE') || labels.includes('MATIERE')),
  );
  const orderedHeaders = semanticHeaderIndex >= 0
    ? [headerRows[semanticHeaderIndex], ...headerRows.filter((_row, index) => index !== semanticHeaderIndex)]
    : headerRows;
  const findColumn = (predicate: (label: string) => boolean, fallback: number): number => {
    for (const labels of orderedHeaders) {
      const index = labels.findIndex(predicate);
      if (index >= 0) return index;
    }
    return fallback;
  };
  const isCodeHeader = (label: string): boolean =>
    label.includes('CODEDEL') || label.includes('CODEDESUE') || label === 'CODEUE';
  const code = findColumn(isCodeHeader, 0);
  const detectedIntitule = findColumn(
    label => label === 'UE' || label.startsWith('UNITEDENSEIGNEMENT') || label.startsWith('INTITULE'),
    code + 1,
  );

  return {
    code,
    intitule: detectedIntitule > code ? detectedIntitule : code + 1,
    ecue: findColumn(label => label === 'ECUE' || label === 'MATIERE' || label.includes('CONTENUSDESENSEIGNEMENTS'), 2),
    type: findColumn(label => label.startsWith('TYPE'), -1),
    cm: findColumn(label => label === 'CM', -1),
    tdTp: findColumn(label => label === 'TDTP', -1),
    tpe: findColumn(label => label === 'TPE', -1),
    vh: findColumn(label => label === 'VH' || label.startsWith('VH') || label === 'VOLUMEHORAIRE', -1),
    total: findColumn(label => label === 'TOTAL' || (label.startsWith('TOTAL') && !label.startsWith('TOTALPRESENTIEL')), -1),
    credit: findColumn(label => label.startsWith('CREDIT'), 9),
  };
}

function createFallbackEcueCode(ueCode: string, existingEcueCodes: string[]): string {
  const code = ueCode.replace(/\s+/g, '');
  let ordinal = existingEcueCodes.length + 1;
  let candidate: string;
  do {
    const suffix = `-${ordinal++}`;
    candidate = `${code.slice(0, Math.max(0, 50 - suffix.length))}${suffix}`;
  } while (existingEcueCodes.includes(candidate));
  return candidate;
}

function isFormatBHeaderRow(row: string[]): boolean {
  const labels = row.map(value => normalizeText(value)
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]/g, ''));
  const hasCode = labels.some(label => label.includes('CODEDEL') || label.includes('CODEDESUE') || label === 'CODEUE');
  const hasUeEcue = labels.includes('UE') && (labels.includes('ECUE') || labels.includes('MATIERE'));
  const hasContents = labels.some(label => label.includes('CONTENUSDESENSEIGNEMENTS'));
  const hasColumnLabels = labels.filter(label =>
    label.startsWith('TYPE') || ['CM', 'TDTP', 'TPE', 'TOTAL', 'CREDIT', 'ENSEIGNANT'].includes(label),
  ).length >= 3;
  return hasCode || hasUeEcue || hasContents || hasColumnLabels;
}

export function detectUeCategory(row: string[]): 'MINEURE' | 'MAJEURE' | 'LIBRE' | null {
  const text = row.join(' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/ENSEISEIGNEMENT/g, 'ENSEIGNEMENT');
  const match = text.match(/UNITES?\s+D['’]ENSEIGNEMENTS?\s+(MINEURES|MAJEURES|LIBRES)/);
  if (!match) return null;
  return match[1] === 'MINEURES' ? 'MINEURE' : match[1] === 'MAJEURES' ? 'MAJEURE' : 'LIBRE';
}

export function isStructuralUeRow(row: string[]): boolean {
  const text = normalizeText(row.join(' '))
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  return /\bUNITED?['’]?\s*ENSEIGNEMENT\b/.test(text)
    || /UNIT(?:ES?|ED)\s*(?:D['’])?ENSEIGNEMENT/.test(text)
    || /\bUE\s*DE\s*CONNAISSANCES?\s*FONDAMENTALES?\b/.test(text)
    || /\bUEDECONNAISSANCESFONDAMENTALES?\b/.test(text);
}

export type ParcoursCycle = 'LICENCE' | 'MASTER' | 'DOCTORAT' | 'BTS' | 'MBA';

export function inferParcoursCycleFromFileName(fileName: string): ParcoursCycle | null {
  const normalizedName = path.basename(fileName).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  const cycle = normalizedName.match(/(?:^|[^A-Z])(DOCTORAT|MASTER|LICENCE|BTS|MBA)(?:[^A-Z]|$)/);
  return (cycle?.[1] as ParcoursCycle | undefined) ?? null;
}

export function getParcoursCycleMismatch(fileName: string, parcoursType: unknown): string | null {
  const expectedCycle = inferParcoursCycleFromFileName(fileName);
  if (!expectedCycle) return null;

  const actualCycle = String(parcoursType || '').toUpperCase();
  return actualCycle === expectedCycle
    ? null
    : `Cette maquette indique le cycle ${expectedCycle}, mais le parcours sélectionné est de type ${actualCycle || 'non renseigné'}.`;
}

export function isFormatBUeTitleContinuation(row: string[], columns: FormatBColumns): boolean {
  const code = normalizeText(row[columns.code] || '');
  const intitule = normalizeText(row[columns.intitule] || '');
  const ecue = normalizeText(row[columns.ecue] || '');
  if (code || !intitule || ecue) return false;

  return row.every((cell, index) =>
    index === columns.intitule || normalizeText(cell) === '',
  );
}

export async function lireTableauxWord(filePath: string): Promise<string[][][]> {
  let result: { value: string };
  try {
    result = await mammoth.convertToHtml({ path: filePath });
  } catch (e: any) {
    throw new Error("Fichier Word invalide ou corrompu: " + (e?.message || String(e)));
  }
  const $ = cheerio.load(result.value);
  if ($('table').length === 0) throw new Error("Impossible de trouver un tableau dans le document Word");

  const tables: string[][][] = [];
  $('table').each((_tableIndex, table) => {
    let semesterHeading = '';
    $(table).prevAll('p').each((_paragraphIndex, paragraph) => {
      if (semesterHeading) return;
      const text = normalizeText($(paragraph).text());
      if (/^(?:TOTAL\s+)?SEMESTRE\s*:?\s*[1-6]\b/i.test(text)) {
        semesterHeading = text;
      }
    });
    const rawRows: { cells: { texts: string[]; rowspan: number; colspan: number }[] }[] = [];
    $(table).find('tr').each((_i, el) => {
      const cells: { texts: string[]; rowspan: number; colspan: number }[] = [];
      $(el).find('td, th').each((_j, cell) => {
        const cellEl = $(cell);
        const paragraphs = cellEl.find('p').map((_paragraphIndex, paragraph) =>
          normalizeText($(paragraph).text()),
        ).get().filter(Boolean);
        const texts = paragraphs.length > 0 ? paragraphs : [normalizeText(cellEl.text())];
        cells.push({ texts, rowspan: parseInt(cellEl.attr('rowspan') || '1', 10), colspan: parseInt(cellEl.attr('colspan') || '1', 10) });
      });
      if (cells.length > 0) rawRows.push({ cells });
    });
    if (rawRows.length < 2) return;

    const matrix: string[][] = [];
    // The two-level header has 10 visible cells, while data rows have 11.
    // Keeping the maximum width prevents the teacher column from shifting data.
    const headerCols = Math.max(11, ...rawRows.map(row => row.cells.reduce((sum, cell) => sum + cell.colspan, 0)));
    const activeRowspans: Array<{ texts: string[]; remaining: number } | undefined> = [];
    for (const rawRow of rawRows) {
      const row: string[] = new Array(headerCols).fill('');
      const occupiedColumns = new Set<number>();
      for (let index = 0; index < headerCols; index++) {
        const span = activeRowspans[index];
        if (!span) continue;
        if (span.remaining > 0) {
          row[index] = span.texts.shift() || '';
          occupiedColumns.add(index);
          span.remaining--;
        }
        if (span.remaining <= 0) activeRowspans[index] = undefined;
      }

      let col = 0;
      for (const cell of rawRow.cells) {
        while (col < headerCols && occupiedColumns.has(col)) col++;
        if (col >= headerCols) break;
        const colspan = Math.max(1, cell.colspan || 1);
        const rowspan = Math.max(1, cell.rowspan || 1);
        const cellText = cell.texts.join(' ');
        const rowTexts = cell.rowspan > 1 && cell.texts.length === rowspan
          ? cell.texts
          : new Array(rowspan).fill(cellText);
        row[col] = rowTexts[0] || '';
        for (let offset = 0; offset < colspan && col + offset < headerCols; offset++) {
          occupiedColumns.add(col + offset);
          if (rowspan > 1) {
            activeRowspans[col + offset] = { texts: rowTexts.slice(1), remaining: rowspan - 1 };
          }
        }
        col += colspan;
      }
      matrix.push(row);
    }
    if (matrix.length > 0) {
      if (semesterHeading) matrix.unshift([semesterHeading]);
      tables.push(matrix);
    }
  });
  if (tables.length < 1) throw new Error("Le document Word doit contenir au moins un tableau");
  return tables;
}

export async function lireTableauWord(filePath: string): Promise<string[][]> {
  return (await lireTableauxWord(filePath)).flat();
}

/**
 * Lit un tableau Word simple (1 ligne d'en-tête + données) sans logique de fusions complexes.
 * Retourne une matrice string[][] où chaque ligne est un tableau de cellules textuelles.
 * Utilisée pour les imports Enseignants, Apprenants, Utilisateurs qui ont des tableaux simples.
 */
export async function lireTableauWordSimple(filePath: string): Promise<string[][]> {
  let result: { value: string };
  try {
    result = await mammoth.convertToHtml({ path: filePath });
  } catch (e: any) {
    throw new Error("Fichier Word invalide ou corrompu: " + (e?.message || String(e)));
  }
  const $ = cheerio.load(result.value);
  if ($('table').length === 0) throw new Error("Impossible de trouver un tableau dans le document Word");

  const matrix: string[][] = [];
  $('table').first().find('tr').each((_i, el) => {
    const cells: string[] = [];
    $(el).find('td, th').each((_j, cell) => {
      cells.push(normalizeText($(cell).text()));
    });
    if (cells.some(c => c !== '')) matrix.push(cells);
  });
  if (matrix.length < 1) throw new Error("Le document Word doit contenir au moins un tableau");
  return matrix;
}

async function lireTableauExcel(filePath: string): Promise<string[][]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  const ws = wb.getWorksheet("UE");
  if (!ws) throw new Error("Feuille 'UE' introuvable dans le fichier Excel");

  const matrix: string[][] = [];
  const rowCount = ws.rowCount;
  const colCount = ws.columnCount || 11;

  const masterCells: Set<string> = new Set();
  if (ws.model.merges) {
    for (const mergeStr of ws.model.merges as string[]) {
      const parts = mergeStr.split(':');
      if (parts.length !== 2) continue;
      const from = parseCellRef(parts[0]);
      if (!from) continue;
      masterCells.add(`${from.row}-${columnLetterToIndex(parts[0].replace(/\d+/, ''))}`);
    }
  }

  for (let i = 1; i <= rowCount; i++) {
    const row = ws.getRow(i);
    const cells: string[] = [];
    for (let j = 1; j <= colCount; j++) {
      const cell = row.getCell(j);
      const key = `${i}-${j}`;
      let val: any = cell.value;
      if (!masterCells.has(key) && val !== undefined && val !== null && val !== '') {
        if (isPartOfMerge(ws, i, j, masterCells)) val = undefined;
      }
      cells.push(val ? String(val).replace(/\s+/g, ' ').trim() : '');
    }
    if (cells.some(c => c !== '')) matrix.push(cells);
  }
  if (matrix.length < 2) throw new Error("Le fichier Excel doit contenir un tableau avec au moins une ligne d'en-têtes et une ligne de données");
  return matrix;
}

/**
 * Crée un document Word (.docx) simple avec un tableau ayant les colonnes indiquées.
 * Utilisé pour les templates Word d'import.
 */
async function createWordTemplate(headers: string[], title: string): Promise<Buffer> {
  const headerCells = headers.map(h => new TableCell({
    children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, size: 9, font: "Calibri" })] }), ],
    borders: { top: { style: "single", size: 4, color: "999999" }, bottom: { style: "single", size: 4, color: "999999" }, left: { style: "single", size: 4, color: "999999" }, right: { style: "single", size: 4, color: "999999" } },
    shading: { fill: "1E40AF" },
  }));

  const table = new Table({
    rows: [new TableRow({ children: headerCells })],
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: { top: { style: "single", size: 4, color: "999999" }, bottom: { style: "single", size: 4, color: "999999" }, left: { style: "single", size: 4, color: "999999" }, right: { style: "single", size: 4, color: "999999" } },
  });

  const doc = new Document({
    sections: [{
      properties: {},
      children: [
        new Paragraph({ children: [new TextRun({ text: title, bold: true, size: 16, font: "Calibri" })], alignment: AlignmentType.CENTER }),
        new Paragraph({ children: [new TextRun({ text: "" })], spacing: { after: 200 } }),
        table,
      ],
    }],
  });

  return Packer.toBuffer(doc);
}

async function createUsersWordExport(
  columns: Array<{ header: string; key: string; width: number }>,
  rows: Array<Record<string, any>>,
  title: string,
  subtitle: string
): Promise<Buffer> {
  const border = { style: "single" as const, size: 4, color: "D1D5DB" };
  const totalWidth = columns.reduce((total, column) => total + column.width, 0);
  const columnWidths = columns.map(column => Math.max(1, Math.round(column.width / totalWidth * 100)));
  columnWidths[columnWidths.length - 1] += 100 - columnWidths.reduce((total, width) => total + width, 0);

  const createCell = (text: string, width: number, header: boolean, striped: boolean): TableCell =>
    new TableCell({
      width: { size: width, type: WidthType.PERCENTAGE },
      verticalAlign: VerticalAlign.CENTER,
      margins: { top: 50, bottom: 50, left: 60, right: 60 },
      borders: { top: border, bottom: border, left: border, right: border },
      ...(header ? { shading: { fill: "1E40AF" } } : striped ? { shading: { fill: "F3F4F6" } } : {}),
      children: [new Paragraph({
        children: [new TextRun({
          text,
          bold: header,
          size: header ? 16 : 14,
          font: "Calibri",
          ...(header ? { color: "FFFFFF" } : {}),
        })],
      })],
    });

  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: columns.map((column, index) => createCell(column.header, columnWidths[index], true, false)),
  });
  const dataRows = rows.map((row, rowIndex) => new TableRow({
    cantSplit: true,
    children: columns.map((column, columnIndex) =>
      createCell(String(row[column.key] ?? ""), columnWidths[columnIndex], false, rowIndex % 2 === 1)
    ),
  }));
  const document = new Document({
    creator: "EasyEcole",
    title,
    sections: [{
      properties: {
        page: {
          size: { width: 16838, height: 11906, orientation: PageOrientation.LANDSCAPE },
          margin: { top: 600, right: 600, bottom: 600, left: 600 },
        },
      },
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 100 },
          children: [new TextRun({ text: title, bold: true, size: 28, font: "Calibri", color: "1E40AF" })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 240 },
          children: [new TextRun({ text: subtitle, size: 16, font: "Calibri", color: "64748B" })],
        }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          layout: TableLayoutType.FIXED,
          rows: [headerRow, ...dataRows],
        }),
        new Paragraph({
          spacing: { before: 200 },
          children: [new TextRun({
            text: `Document généré le ${new Date().toLocaleString("fr-FR")} — EasyEcole`,
            italics: true,
            size: 14,
            font: "Calibri",
            color: "94A3B8",
          })],
        }),
      ],
    }],
  });

  return Packer.toBuffer(document);
}

// ===========================================================================
//  CONTROLLER
// ===========================================================================

export default class ExcelController {

  // ========================================================================
  //  UE (COURS) — Import / Export / Template
  // ========================================================================

  /**
   * GET /excel/ue/template
   * Télécharge un fichier Excel vierge avec les colonnes attendues pour les UE.
   */
  static async downloadUeTemplate(req: Request, res: Response): Promise<Response> {
    try {
      const wb = new ExcelJS.Workbook();
      wb.creator = "EasyEcole";
      const ws = wb.addWorksheet("UE");

      ws.columns = [
        { header: "Code", key: "code", width: 15 },
        { header: "Intitulé", key: "intitule", width: 40 },
        { header: "Crédit", key: "credit", width: 10 },
        { header: "Crédit ECTS", key: "creditEcts", width: 12 },
        { header: "Semestre", key: "semestre", width: 14 },
        { header: "Coefficient", key: "coefficient", width: 12 },
        { header: "Volume horaire", key: "volumeHoraire", width: 16 },
        { header: "Obligatoire (O/N)", key: "estObligatoire", width: 18 },
        { header: "Objectifs", key: "objectifs", width: 30 },
        { header: "Parcours (titre)", key: "parcours", width: 25 },
        { header: "Enseignant (email)", key: "enseignantEmail", width: 28 },
      ];

      const headerRow = ws.getRow(1);
      applyHeaderStyle(headerRow);

      // Ligne d'exemple (optionnelle)
      ws.addRow({
        code: "INF101",
        intitule: "Introduction à la programmation",
        credit: 4,
        creditEcts: 6,
        semestre: "semestre1",
        coefficient: 3,
        volumeHoraire: 40,
        estObligatoire: "O",
        objectifs: "Acquérir les bases de la programmation",
        parcours: "Licence Informatique",
        enseignantEmail: "prof@example.com",
      });

      // Ajouter une feuille d'instructions
      const instr = wb.addWorksheet("Instructions");
      instr.addRow(["Import des Unités d'Enseignement (UE)"]);
      instr.addRow([]);
      instr.addRow(["Colonnes obligatoires : Code, Intitulé, Parcours"]);
      instr.addRow(["Semestre : semestre1 à semestre6"]);
      instr.addRow(["Obligatoire : O (oui) ou N (non), laisser vide = non"]);
      instr.addRow(["Enseignant : utiliser l'adresse email de l'enseignant"]);
      instr.addRow(["Parcours : le titre exact du parcours existant"]);
      instr.addRow([]);
      instr.addRow(["La première ligne d'exemple peut être supprimée."]);

      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", "attachment; filename=\"template-ue.xlsx\"");
      await wb.xlsx.write(res);
      return res.status(200).end();
    } catch (error) {
      console.error("Erreur téléchargement template UE:", error);
      return res.status(500).json({ success: false, message: "Erreur lors de la génération du template" });
    }
  }

  /**
   * POST /excel/ue/import
   * Importe des UE depuis un fichier Excel.
   */
  static async importUeAsync(req: Request, res: Response): Promise<Response> {
    if (!req.file) return res.status(400).json({ success: false, message: "Aucun fichier fourni" });

    try {
      const job = await QueueService.getInstance().add(
        QUEUE_NAMES.EXCEL_IMPORT,
        { filePath: req.file.path, importType: 'ue', utilisateurId: (req as any).utilisateurId },
      );
      return res.status(202).json({ success: true, status: 'queued', jobId: job.id });
    } catch (error: any) {
      fs.unlink(req.file.path, () => {});
      return res.status(503).json({ success: false, message: 'File Excel indisponible' });
    }
  }

  static async importEnseignantsAsync(req: Request, res: Response): Promise<Response> {
    if (!req.file) return res.status(400).json({ success: false, message: "Aucun fichier fourni" });
    try {
      const job = await QueueService.getInstance().add(
        QUEUE_NAMES.EXCEL_IMPORT,
        { filePath: req.file.path, importType: 'enseignants', utilisateurId: (req as any).utilisateurId },
      );
      return res.status(202).json({ success: true, status: 'queued', jobId: job.id });
    } catch (error: any) {
      fs.unlink(req.file.path, () => {});
      return res.status(503).json({ success: false, message: 'File Excel indisponible' });
    }
  }

    static async importUe(req: Request, res: Response): Promise<Response> {
    if (!req.file) return res.status(400).json({ success: false, message: "Aucun fichier fourni" });

    const results: { code?: string; intitule?: string; ecueCode?: string; ligne?: number; semestre?: string; categorie?: string | null; statut: string; message: string; coursId?: number; etablissementId?: number; ecueLibelle?: string; type?: string | null; cmHoraire?: number; tdTpHoraire?: number; tpeHoraire?: number; vhHoraire?: number | null; creditEcts?: number; enseignant?: string | null; enseignantId?: number }[] = [];
    const filePath = req.file.path;
    const isWord = /\.docx$/i.test(req.file.originalname);
    const parcoursCycleMismatch = (parcoursType: unknown): string | null =>
      getParcoursCycleMismatch(req.file!.originalname, parcoursType);
    const enseignantIds = new Set<number>();
    let coursModified = false;
    let dernierNumeroSemestreImport = 0;
    try {
      const matrices = isWord ? await lireTableauxWord(filePath) : [await lireTableauExcel(filePath)];
      if (matrices.length < 1) return res.status(400).json({ success: false, message: "Le fichier ne contient aucun tableau exploitable" });

      const semestreDemande = (req.body.semestre as string) || '';
      const parcoursTitre = (req.body.parcoursTitre as string) || '';
      const parcoursIdDemande = String(req.body.parcoursId || '').trim();
      let parcoursSelectionne: Parcours | null = null;
      if (parcoursIdDemande) {
        const parcoursId = Number(parcoursIdDemande);
        if (!Number.isSafeInteger(parcoursId) || parcoursId <= 0) {
          return res.status(400).json({ success: false, message: "Identifiant de parcours invalide" });
        }
        parcoursSelectionne = await Parcours.findByPk(parcoursId);
        if (!parcoursSelectionne) {
          return res.status(404).json({ success: false, message: "Parcours sélectionné introuvable" });
        }
      }
      let imported = 0, errors = 0, ignored = 0;
      const ignoredRows: { ligne: number; raison: string }[] = [];
      const hasImportableData = matrices.some(matrix => matrix.slice(1).some(row => {
        const text = row.map(cell => normalizeText(cell)).join(' ').toUpperCase();
        return text.length > 0
          && !text.includes('CODE DE L')
          && !text.includes('CONTENUS DES ENSEIGNEMENTS')
          && text !== 'UE ECUE'
          && !detectUeCategory(row)
          && !text.includes('TOTAL SEMESTRE');
      }));
      if (!hasImportableData) {
        const ignoredRowsCount = matrices.reduce((count, matrix) => count + Math.max(0, matrix.length - 1), 0);
        return res.status(200).json({ success: true, importedCount: 0, errorCount: 0, ignoredCount: ignoredRowsCount, details: [], message: "Maquette vide importée" });
      }

      const sitesActifs = await Etablissement.findAll({ where: { actif: true }, attributes: ['id'] });
      const etablissementIds = sitesActifs
        .map(site => Number(site.id))
        .filter(id => Number.isSafeInteger(id) && id > 0);
      if (etablissementIds.length === 0) {
        return res.status(400).json({ success: false, message: "Aucun établissement actif n'est disponible pour importer les UE." });
      }

      let lineOffset = 0;
      for (const matrix of matrices) {
        const format = detectFormat(matrix);
        if (format === 'A') {
        const headerRow = matrix[0].map(c => c.toUpperCase());
        const col = (label: string, fallback: number): number => {
          const idx = headerRow.findIndex(v => v.includes(label));
          return idx >= 0 ? idx + 1 : fallback;
        };
        for (let i = 0; i < matrix.length; i++) {
          const row = matrix[i];
          const code = row[col('CODE DE L', 1) - 1] || '';
          const intitule = row[col('INTITULE DE L', 2) - 1] || '';
          const parcours = parcoursTitre || row[col('INTITULE DE L', 2)];
          if (!code || !intitule || !parcours) {
            errors++;
            results.push({ code, intitule, ligne: lineOffset + i + 1, semestre: semestreDemande || 'semestre1', categorie: null, statut: "erreur", message: "Code, intitulé et parcours sont obligatoires" });
            continue;
          }
          try {
            const p = parcoursSelectionne || await resolveParcours(parcours);
            if (!p) { errors++; results.push({ code, intitule, ligne: lineOffset + i + 1, semestre: semestreDemande || 'semestre1', categorie: null, statut: "erreur", message: `Parcours "${parcours}" introuvable` }); continue; }
            const cycleMismatch = parcoursCycleMismatch(p.type);
            if (cycleMismatch) return res.status(400).json({ success: false, message: cycleMismatch });
            const credit = parseInt(row[col('CREDIT', 10) - 1] || '0') || 0;
            const creditEcts = credit || parseFloat(row[col('CREDIT', 10) - 1] || '0') || 0;
            const cmHoraire = parseInt(row[col('CM', 5) - 1] || '0') || 0;
            const tdTpHoraire = parseInt(row[col('TD/TP', 6) - 1] || '0') || 0;
            const tpeHoraire = parseInt(row[col('TPE', 7) - 1] || '0') || 0;
            const ecueType = (row[col('TYPE', 4) - 1] || '').toUpperCase() || null;
            const ecueCode = row[col('CONTENUS DES ENSEIGNEMENTS', 3) - 1] || `${code}-${i}`;
            const ecueLibelle = row[col('CONTENUS DES ENSEIGNEMENTS', 3) - 1] || intitule;
            if (ecueCode) {
              const transaction = await Cours.sequelize!.transaction();
              try {
                const rowResults: typeof results = [];
                for (const etablissementId of etablissementIds) {
                  const [cours, created] = await Cours.findOrCreate({
                    where: { code, parcoursId: p.id, etablissementId },
                    defaults: { code, intitule, parcoursId: p.id, etablissementId, credit, creditEcts, semestre: semestreDemande || 'semestre1', coefficient: credit, volumeHoraire: cmHoraire + tdTpHoraire, estObligatoire: true, objectifs: null, enseignantId: null, categorieUe: null },
                    transaction,
                  } as any);
                  if (!created) await cours.update({ intitule, credit, creditEcts, semestre: semestreDemande || 'semestre1', coefficient: credit, volumeHoraire: cmHoraire + tdTpHoraire, estObligatoire: true, objectifs: null } as any, { transaction } as any);
                  const [ecue, ecueCreated] = await Ecue.findOrCreate({ where: { code: ecueCode, coursId: cours.id }, defaults: { code: ecueCode, libelle: ecueLibelle, coursId: cours.id, creditEcts, cmHoraire, tdTpHoraire, tpeHoraire, vhHoraire: null, type: ['F', 'T', 'S', 'C', 'L', 'M'].includes(ecueType || '') ? ecueType : null, enseignantId: null } as any, transaction });
                  if (!ecueCreated) await ecue.update({ libelle: ecueLibelle, creditEcts, cmHoraire, tdTpHoraire, tpeHoraire, type: ecueType } as any, { transaction } as any);
                  const enseignantId = (ecue.enseignantId as unknown as number) || null;
                  rowResults.push({ code, intitule, ecueCode, ligne: lineOffset + i + 1, semestre: semestreDemande || 'semestre1', categorie: null, statut: "succès", message: created ? "Créé" : "Mis à jour", coursId: cours.id, etablissementId, ecueLibelle, type: ecueType, cmHoraire, tdTpHoraire, tpeHoraire, vhHoraire: null, creditEcts, enseignantId: enseignantId as number | undefined });
                }
                await transaction.commit();
                coursModified = true;
                imported += rowResults.length;
                rowResults.forEach(result => {
                  if (result.enseignantId) enseignantIds.add(result.enseignantId);
                  results.push(result);
                });
              } catch (error) {
                await transaction.rollback();
                throw error;
              }
            }
          } catch (err: any) { errors++; results.push({ code, intitule, ligne: lineOffset + i + 1, semestre: semestreDemande || 'semestre1', categorie: null, statut: "erreur", message: err.message }); }
        }
      } else {
        // FORMAT B
        let currentCategorieUe: 'MINEURE' | 'MAJEURE' | 'LIBRE' | null = null;
        let blockUeCode = '';
        let blockUeIntitule = '';
        let blockSemestre = '';
        let currentSemestre = '';
        let dernierNumeroSemestre = 0;
        let blockEcueData: Array<{ ecueCode: string; ecueLibelle: string; codeGenerated: boolean; cmHoraire: number; tdTpHoraire: number; tpeHoraire: number; vhHoraire: number | null; creditEcts: number; type: string | null; ligne: number }> = [];

        if (!parcoursSelectionne && !parcoursTitre) return res.status(400).json({ success: false, message: "Le parcours (parcoursId ou parcoursTitre) est obligatoire pour le Format B" });
        const parcours = parcoursSelectionne || await resolveParcours(parcoursTitre);
        if (!parcours) return res.status(400).json({ success: false, message: `Parcours "${parcoursTitre}" introuvable` });
        const cycleMismatch = parcoursCycleMismatch(parcours.type);
        if (cycleMismatch) return res.status(400).json({ success: false, message: cycleMismatch });
        const parcoursId = parcours.id;
        const columns = findFormatBColumns(matrix);
        const parseNumericCell = (value: string): number => {
          const parsed = Number.parseFloat(normalizeText(value).replace(',', '.'));
          return Number.isFinite(parsed) ? parsed : 0;
        };
        const detectSemestre = (text: string): string | null => {
          const match = normalizeText(text).match(/(?:TOTAL\s+)?SEMESTRE\s*:?\s*([1-6])\b/i);
          return match ? `semestre${match[1]}` : null;
        };
        const detectSemestreFromUeCode = (code: string): string | null => {
          const compact = normalizeText(code).toUpperCase().replace(/[^A-Z0-9]/g, '');
          const digitsMatch = compact.match(/[A-Z]+(\d+)$/);
          if (!digitsMatch) return null;
          const digits = digitsMatch[1];
          const semesterDigit = digits.length >= 3
            ? digits[digits.length - 2]
            : digits[digits.length - 1];
          const semester = Number(semesterDigit);
          return semester >= 1 && semester <= 6 ? `semestre${semester}` : null;
        };

        const detectNextSemestre = (rowIndex: number): string => {
          for (let index = rowIndex; index < matrix.length; index++) {
            const detected = detectSemestre(matrix[index].join(' '));
            if (detected) return detected;
          }
          return semestreDemande || 'semestre1';
        };

        const flushBlock = async (): Promise<void> => {
          if (!blockUeCode) return;
          try {
            if (blockEcueData.length === 0) {
              throw new Error("Aucun ECUE reconnu pour cette UE");
            }
            const transaction = await Cours.sequelize!.transaction();
            try {
              const creditSum = blockEcueData.reduce((s, e) => s + e.creditEcts, 0);
              const volumeSum = blockEcueData.reduce((s, e) => s + (e.vhHoraire ?? e.cmHoraire + e.tdTpHoraire + e.tpeHoraire), 0);
              const blockResults: typeof results = [];
              let coursClassesCrees = 0;
              for (const etablissementId of etablissementIds) {
                const semestreCours = blockSemestre || semestreDemande || 'semestre1';
                const coursValues = { code: blockUeCode, intitule: blockUeIntitule, parcoursId, etablissementId, credit: creditSum || null, creditEcts: creditSum || null, semestre: semestreCours, coefficient: creditSum || null, volumeHoraire: volumeSum || null, estObligatoire: true, objectifs: null, enseignantId: null, categorieUe: currentCategorieUe };

                const enregistrerEcues = async (coursCible: Cours): Promise<void> => {
                  for (const ed of blockEcueData) {
                    const [ecue, ecueCreated] = await Ecue.findOrCreate({
                      where: { code: ed.ecueCode, coursId: coursCible.id },
                      defaults: { code: ed.ecueCode, libelle: ed.ecueLibelle, coursId: coursCible.id, creditEcts: ed.creditEcts, cmHoraire: ed.cmHoraire, tdTpHoraire: ed.tdTpHoraire, tpeHoraire: ed.tpeHoraire, vhHoraire: ed.vhHoraire, type: ed.type, enseignantId: null } as any,
                      transaction,
                    } as any);
                    if (!ecueCreated) await ecue.update({ libelle: ed.ecueLibelle, creditEcts: ed.creditEcts, cmHoraire: ed.cmHoraire, tdTpHoraire: ed.tdTpHoraire, tpeHoraire: ed.tpeHoraire, vhHoraire: ed.vhHoraire, type: ed.type } as any, { transaction } as any);
                    const enseignantId = (ecue.enseignantId as unknown as number) || null;
                    const action = ecueCreated ? 'Créé' : 'Mis à jour';
                    blockResults.push({ code: blockUeCode, intitule: blockUeIntitule, ecueCode: ed.ecueCode, ligne: ed.ligne, semestre: semestreCours, categorie: currentCategorieUe, statut: "succès", message: ed.codeGenerated ? `${action} — code généré` : action, coursId: coursCible.id, etablissementId, ecueLibelle: ed.ecueLibelle, type: ed.type, cmHoraire: ed.cmHoraire, tdTpHoraire: ed.tdTpHoraire, tpeHoraire: ed.tpeHoraire, vhHoraire: ed.vhHoraire, creditEcts: ed.creditEcts, enseignantId: enseignantId as number | undefined });
                  }
                };

                const normalizeName = (value: unknown): string => normalizeText(String(value || ''))
                  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                  .toUpperCase().replace(/\bMASTER\b|\bPROFESSIONNEL\b/g, '')
                  .replace(/[^A-Z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
                const parcoursName = normalizeName(parcours.titre);
                const semestreNumero = Number(String(semestreCours).replace(/\D/g, '')) || 1;
                const isMaster = String(parcours.type || '').toUpperCase() === 'MASTER';
                let niveauClasse: string | null = null;
                if (isMaster) niveauClasse = semestreNumero <= 2 ? 'M1' : semestreNumero <= 4 ? 'M2' : null;
                else niveauClasse = semestreNumero <= 2 ? 'L1' : semestreNumero <= 4 ? 'L2' : semestreNumero <= 6 ? 'L3' : null;

                if (niveauClasse) {
                  const classes = await Classe.findAll({ where: { etablissementId }, transaction } as any);
                  for (const classe of classes as any[]) {
                    const libelleClasse = normalizeName(classe.libelle);
                    const optionClasse = String((classe as any).option || '').toUpperCase();
                    if (!['JOUR', 'SOIR'].includes(optionClasse)) continue;
                    if (!libelleClasse.includes(niveauClasse)) continue;
                    if (parcoursName && !libelleClasse.includes(parcoursName)) continue;

                    let coursClasse = await Cours.findOne({ where: { code: blockUeCode, parcoursId, etablissementId, classeId: classe.id }, transaction } as any) as Cours | null;
                    if (!coursClasse) coursClasse = await Cours.create({ ...coursValues, classeId: classe.id } as any, { transaction } as any) as Cours;
                    else await coursClasse.update({ ...coursValues, classeId: classe.id } as any, { transaction } as any);
                    await enregistrerEcues(coursClasse);
                    coursClassesCrees++;
                  }
                }
              }
              if (coursClassesCrees === 0) {
                throw new Error(`Aucune classe compatible trouvée pour l’UE ${blockUeCode} (${blockSemestre || semestreDemande || 'semestre1'}). Aucun cours sans classe n’a été créé.`);
              }
              await transaction.commit();
              coursModified = true;
              imported += blockResults.length;
              for (const result of blockResults) {
                 if (result.enseignantId) enseignantIds.add(result.enseignantId);
                 results.push(result);
              }
            } catch (error) {
              await transaction.rollback();
              throw error;
            }
          } catch (err: unknown) {
             const message = err instanceof Error ? err.message : String(err);
             console.error(`Erreur flush block UE ${blockUeCode}:`, message);
            errors++;
            results.push({
              code: blockUeCode,
              intitule: blockUeIntitule,
              ligne: blockEcueData[0]?.ligne,
              semestre: blockSemestre || semestreDemande || 'semestre1',
              categorie: currentCategorieUe,
              statut: "erreur",
              message: `UE/ECUE non enregistré(e) : ${message}`,
            });
          }
          blockEcueData = [];
          blockUeCode = '';
          blockUeIntitule = '';
          blockSemestre = '';
        };

        for (let i = 0; i < matrix.length; i++) {
          const row = matrix[i];
          const lineNumber = lineOffset + i + 1;
          const sectionCategory = detectUeCategory(row);
          if (sectionCategory) {
            await flushBlock();
            currentCategorieUe = sectionCategory;
            continue;
          }
           if (isStructuralUeRow(row)) {
             continue;
           }
           const rowSemestre = detectSemestre(row.join(' '));
           if (rowSemestre) {
             const rowText = row.map(c => normalizeText(c).toUpperCase()).join(' ');
             if (rowText.includes('TOTAL')) {
               await flushBlock();
               continue;
             }
             const numeroSemestre = Number(rowSemestre.replace(/\D/g, ''));
             if (dernierNumeroSemestre > 0 && numeroSemestre > dernierNumeroSemestre + 1) {
               ignored++;
               ignoredRows.push({
                 ligne: lineNumber,
                 raison: `Semestre ${numeroSemestre} trouvé après le semestre ${dernierNumeroSemestre} : des semestres semblent avoir été sautés.`,
               });
             } else if (dernierNumeroSemestre > 0 && numeroSemestre <= dernierNumeroSemestre) {
               ignored++;
               ignoredRows.push({
                 ligne: lineNumber,
                 raison: `Semestre ${numeroSemestre} trouvé après le semestre ${dernierNumeroSemestre} : ordre des semestres inattendu.`,
               });
             }
             dernierNumeroSemestre = numeroSemestre;
             if (dernierNumeroSemestreImport > 0 && numeroSemestre > dernierNumeroSemestreImport + 1) {
               ignored++;
               ignoredRows.push({
                 ligne: lineNumber,
                 raison: `Semestre ${numeroSemestre} trouvé après le semestre ${dernierNumeroSemestreImport} : des semestres semblent avoir été sautés.`,
               });
             }
             if (numeroSemestre > dernierNumeroSemestreImport) {
               dernierNumeroSemestreImport = numeroSemestre;
             }
             currentSemestre = rowSemestre;
             await flushBlock();
             continue;
           }
          if (isFormatBHeaderRow(row)) {
            continue;
          }

          const normalizedRow = row.map(cell => normalizeText(cell || ''));
          const columnOffset = findFormatBRowColumnOffset(normalizedRow, columns.ecue);
          const dataCell = (column: number): string =>
            column >= 0 ? normalizedRow[column + columnOffset] || '' : '';
          const codeCell = normalizedRow[columns.code] || '';
          const isContinuationCode = /^\d+\s*[.-]\s*[A-Z]{1,8}\s*\d{2,5}[A-Z]?(?:\s*:|\s+[A-ZÀ-ÖØ-öø-ÿ])/i.test(codeCell);
          const cellCodeUE = isContinuationCode ? '' : codeCell.replace(/\s+/g, '');
          const cellIntituleUE = isContinuationCode ? '' : normalizedRow[columns.intitule] || '';
          const cellMatiere = isContinuationCode ? codeCell : dataCell(columns.ecue);
          const cellType = dataCell(columns.type);
          const cmHoraire = parseNumericCell(dataCell(columns.cm));
          const tdTpHoraire = parseNumericCell(dataCell(columns.tdTp));
          const tpeHoraire = parseNumericCell(dataCell(columns.tpe));
          const totalHoraire = parseNumericCell(dataCell(columns.total));
          const vhCell = dataCell(columns.vh);
          const vhHoraire = vhCell ? parseNumericCell(vhCell) :
            (!cmHoraire && !tdTpHoraire && !tpeHoraire && totalHoraire ? totalHoraire : null);
          const creditEcts = parseNumericCell(dataCell(columns.credit));
          if (isFormatBUeTitleContinuation(normalizedRow, columns)) continue;
          if (!cellCodeUE && !cellMatiere) {
            if (normalizedRow.some(cell => cell.trim() !== '')) {
              ignored++;
              ignoredRows.push({ ligne: lineNumber, raison: "Ligne non reconnue comme UE ou ECUE" });
            }
            continue;
          }

          const isNewBlock = cellCodeUE !== '' && cellCodeUE !== blockUeCode;
          const isRowspanContinuation = cellCodeUE === '' && cellMatiere !== '';
          const isUeWithoutMatiere = cellCodeUE !== '' && cellMatiere === '';
          const isSameUeNewMatiere = cellCodeUE !== '' && cellCodeUE === blockUeCode && cellMatiere !== '';

          if (isNewBlock || isUeWithoutMatiere) {
            await flushBlock();
            blockUeCode = cellCodeUE;
            blockUeIntitule = cellIntituleUE || cellCodeUE;
            blockSemestre = currentSemestre || detectSemestreFromUeCode(blockUeCode) || semestreDemande || '';
            if (!blockSemestre) {
              blockSemestre = 'semestre1';
              ignored++;
              ignoredRows.push({
                ligne: lineNumber,
                raison: `Semestre non détecté pour l’UE ${blockUeCode}. semestre1 utilisé par défaut.`,
              });
            }
            const fallbackCode = createFallbackEcueCode(blockUeCode, blockEcueData.map(ecue => ecue.ecueCode));
            const parsed = parseMatiereCell(cellMatiere, fallbackCode);
            const cmH = cmHoraire, tdT = tdTpHoraire, tpe = tpeHoraire, cr = creditEcts;
            const et = cellType.toUpperCase() || null;
            const vt = ['F', 'T', 'S', 'C', 'L', 'M'].includes(et || '') ? et : null;
            if (parsed) {
              blockEcueData.push({ ecueCode: parsed.ecueCode, ecueLibelle: parsed.ecueLibelle, codeGenerated: parsed.codeGenerated, cmHoraire: cmH, tdTpHoraire: tdT, tpeHoraire: tpe, vhHoraire, creditEcts: cr, type: vt, ligne: lineNumber });
            } else if (cellMatiere) {
              ignored++;
              ignoredRows.push({ ligne: lineNumber, raison: `Format de l'ECUE non reconnu dans l'UE ${blockUeCode}` });
            } else {
              blockEcueData.push({ ecueCode: blockUeCode, ecueLibelle: blockUeIntitule || blockUeCode, codeGenerated: false, cmHoraire: cmH, tdTpHoraire: tdT, tpeHoraire: tpe, vhHoraire, creditEcts: cr, type: vt, ligne: lineNumber });
            }
          } else if (isRowspanContinuation || isSameUeNewMatiere) {
            const fallbackCode = createFallbackEcueCode(blockUeCode, blockEcueData.map(ecue => ecue.ecueCode));
            const parsed = parseMatiereCell(cellMatiere, fallbackCode);
            const cmH = cmHoraire, tdT = tdTpHoraire, tpe = tpeHoraire, cr = creditEcts;
            const et = cellType.toUpperCase() || null;
            const vt = ['F', 'T', 'S', 'C', 'L', 'M'].includes(et || '') ? et : null;
            if (parsed) {
              blockEcueData.push({ ecueCode: parsed.ecueCode, ecueLibelle: parsed.ecueLibelle, codeGenerated: parsed.codeGenerated, cmHoraire: cmH, tdTpHoraire: tdT, tpeHoraire: tpe, vhHoraire, creditEcts: cr, type: vt, ligne: lineNumber });
            } else if (cellMatiere) {
              ignored++;
              ignoredRows.push({ ligne: lineNumber, raison: `ECUE non reconnue dans l'UE ${blockUeCode}` });
            }
          }
        }
        await flushBlock();
      }
      lineOffset += matrix.length;
      }

      // Résolution groupée des noms d'enseignants (UNE requête)
      let enseignantMap: Map<number, string> = new Map();
      if (enseignantIds.size > 0) {
        try {
          const enseignants = await Enseignant.findAll({
            where: { id: { [Op.in]: Array.from(enseignantIds) } },
            include: [{ association: Enseignant.associations.utilisateur, attributes: ["nom", "prenoms"] }],
          });
          for (const ens of enseignants) {
            const user = (ens as any).utilisateur;
            if (user) {
              enseignantMap.set(ens.id as unknown as number, `${user.prenoms} ${user.nom}`);
            }
          }
        } catch { /* ignore, enseignant restera null */ }
      }
      for (const r of results) {
        if (r.enseignantId && enseignantMap.has(r.enseignantId)) {
          r.enseignant = enseignantMap.get(r.enseignantId)!;
        } else if (r) {
          r.enseignant = null;
        }
      }

      return res.status(200).json({ success: true, importedCount: imported, errorCount: errors, ignoredCount: ignored, details: results, ignoredRows: ignoredRows });
    } catch (error: any) {
      console.error("Erreur import UE:", error);
      return res.status(500).json({ success: false, message: error.message });
    } finally {
      if (coursModified) {
        await RedisClient.getInstance().delByPattern("cache:*:*:*inscription/cours*");
      }
      fs.unlink(filePath, () => {});
    }
  }

  /**
   * GET /excel/ue/export
   * Exporte toutes les UE (Cours) au format Excel.
   */
  static async exportUe(req: Request, res: Response): Promise<Response> {
    try {
      const coursList = await Cours.findAll({
        include: [
          { association: Cours.associations.parcours, attributes: ["titre"] },
          {
            association: Cours.associations.enseignant,
            attributes: ["id"],
            include: [{ association: Enseignant.associations.utilisateur, attributes: ["email"] }],
          },
        ],
      });

      const wb = new ExcelJS.Workbook();
      wb.creator = "EasyEcole";
      const ws = wb.addWorksheet(sanitizeSheetName("UE"));

      ws.columns = [
        { header: "Code", key: "code", width: 15 },
        { header: "Intitulé", key: "intitule", width: 40 },
        { header: "Crédit", key: "credit", width: 10 },
        { header: "Crédit ECTS", key: "creditEcts", width: 12 },
        { header: "Semestre", key: "semestre", width: 14 },
        { header: "Coefficient", key: "coefficient", width: 12 },
        { header: "Volume horaire", key: "volumeHoraire", width: 16 },
        { header: "Obligatoire", key: "estObligatoire", width: 14 },
        { header: "Objectifs", key: "objectifs", width: 30 },
        { header: "Parcours", key: "parcours", width: 25 },
        { header: "Enseignant", key: "enseignantEmail", width: 28 },
      ];

      applyHeaderStyle(ws.getRow(1));

      coursList.forEach((c, i) => {
        const row = ws.addRow({
          code: c.code,
          intitule: c.intitule,
          credit: c.credit,
          creditEcts: c.creditEcts,
          semestre: c.semestre,
          coefficient: c.coefficient,
          volumeHoraire: c.volumeHoraire,
          estObligatoire: c.estObligatoire ? "Oui" : "Non",
          objectifs: c.objectifs,
          parcours: (c as any).parcours?.titre ?? "",
          enseignantEmail: (c as any).enseignant?.utilisateur?.email ?? "",
        });
        applyDataStyle(row);
      });

      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", "attachment; filename=\"ue.xlsx\"");
      await wb.xlsx.write(res);
      return res.status(200).end();
    } catch (error: any) {
      console.error("Erreur export UE:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  /**
   * GET /excel/ue/export-word
   * Exporte les UE/ECUE dans la structure de tableau des maquettes ESA, rempli avec les données réelles.
   * Query: parcoursTitre (obligatoire).
   */
  static async exportUeWord(req: Request, res: Response): Promise<Response> {
    try {
      const parcoursTitre = String(req.query.parcoursTitre || req.query.modele || "").trim();
      if (!parcoursTitre) {
        return res.status(400).json({ success: false, message: "parcoursTitre requis" });
      }

      const parcours = await resolveParcours(parcoursTitre);
      if (!parcours) {
        return res.status(404).json({ success: false, message: `Parcours "${parcoursTitre}" introuvable` });
      }
      const parcoursId = parcours.id;

      const coursList = await Cours.findAll({
        where: { parcoursId },
        include: [
          { association: Cours.associations.ecues, order: [["code", "ASC"]] },
          { association: Cours.associations.parcours, attributes: ["titre", "type", "grade"] },
        ],
      }) as any;

      if (coursList.length === 0) {
        return res.status(404).json({ success: false, message: `Aucun UE trouvé pour le parcours "${parcoursTitre}"` });
      }

      const typeLabel = parcours.type ? `${parcours.type} ${parcours.grade || ""}`.trim() : parcours.type || "";
      const firstCours = coursList[0];
      const annee = (firstCours as any).annee || new Date().getFullYear().toString();
      const title = `${typeLabel} – ${annee}`;
      const slug = `${parcours.type?.toLowerCase() || "master"}-${parcoursTitre.toLowerCase().replace(/[^a-z0-9]/g, "-")}`;

      // Helpers
      const thinBorder = {
        top: { style: "single" as any, size: 4, color: "999999" },
        bottom: { style: "single" as any, size: 4, color: "999999" },
        left: { style: "single" as any, size: 4, color: "999999" },
        right: { style: "single" as any, size: 4, color: "999999" },
        insideH: { style: "single" as any, size: 4, color: "999999" },
        insideV: { style: "single" as any, size: 4, color: "999999" },
      };

      const makeHeaderCell = (text: string, colSpan: number = 1, isMerged = false): TableCell => {
        const para = new Paragraph({
          children: [new TextRun({ text, bold: true, size: 9, font: "Calibri" })],
          alignment: AlignmentType.CENTER,
          verticalAlign: VerticalAlign.CENTER,
        } as any);
        const opts: Record<string, any> = {
          children: [para],
          borders: thinBorder,
          shading: { fill: "1E40AF" },
        };
        if (colSpan > 1) opts.gridSpan = new GridSpan(colSpan);
        if (isMerged) opts.verticalMerge = new VerticalMerge({ merge: "continue" } as any);
        return new TableCell(opts as any);
      };

      const makeDataCell = (text: string, vMerge?: VerticalMerge): TableCell => {
        const para = new Paragraph({
          children: [new TextRun({ text, size: 9, font: "Calibri" })],
          alignment: AlignmentType.CENTER,
          verticalAlign: VerticalAlign.CENTER,
        } as any);
        const opts: Record<string, any> = {
          children: [para],
          borders: thinBorder,
        };
        if (vMerge) opts.verticalMerge = vMerge;
        return new TableCell(opts as any);
      };

      const makeSectionCell = (text: string): TableCell => {
        const para = new Paragraph({
          children: [new TextRun({ text, bold: true, size: 10, font: "Calibri" })],
          alignment: AlignmentType.CENTER,
          verticalAlign: VerticalAlign.CENTER,
        } as any);
        return new TableCell({
          gridSpan: new GridSpan(11),
          children: [para],
          borders: thinBorder,
          shading: { fill: "D9E2F3" },
        } as any);
      };

      // Construire le document
      const children: any[] = [];

      children.push(new Paragraph({
        children: [new TextRun({ text: title, bold: true, size: 18, font: "Calibri" })],
        alignment: AlignmentType.CENTER,
      }));
      children.push(new Paragraph({
        children: [new TextRun({ text: `${parcours.titre} — ${annee}`, size: 12, font: "Calibri" })],
        alignment: AlignmentType.CENTER,
      }));
      children.push(new Paragraph({ children: [], spacing: { after: 200 } }));

      // Regrouper par semestre
      const semMap: Record<string, any[]> = {};
      for (const cours of coursList) {
        const s: string = cours.semestre || "semestre1";
        if (!semMap[s]) semMap[s] = [];
        semMap[s].push(cours);
      }
      const sortedSemestres = Object.keys(semMap).sort((a: string, b: string) => {
        return parseInt(a.replace("semestre", "")) - parseInt(b.replace("semestre", ""));
      });

      for (const sem of sortedSemestres) {
        const coursInSem = semMap[sem];
        const mineures = coursInSem.filter((c: any) => c.categorieUe === "MINEURE").sort((a: any, b: any) => a.code.localeCompare(b.code));
        const majeures = coursInSem.filter((c: any) => c.categorieUe === "MAJEURE").sort((a: any, b: any) => a.code.localeCompare(b.code));
        const libres = coursInSem.filter((c: any) => c.categorieUe === "LIBRE").sort((a: any, b: any) => a.code.localeCompare(b.code));

        const allSections = [
          ...mineures.map(c => ({ data: c, section: "UNITES D'ENSEIGNEMENT MINEURES" })),
          ...majeures.map(c => ({ data: c, section: "UNITES D'ENSEIGNEMENT MAJEURES" })),
          ...libres.map(c => ({ data: c, section: "UNITES D'ENSEIGNEMENT LIBRES" })),
        ];

        const rows: TableRow[] = [];

        // Header level 1
        rows.push(new TableRow({
          children: [
            makeHeaderCell("CODE DE L'UE"),
            makeHeaderCell("CONTENUS DES ENSEIGNEMENTS", 2),
            makeHeaderCell("TYPE"),
            makeHeaderCell("CM"),
            makeHeaderCell("TD/TP"),
            makeHeaderCell("TPE"),
            makeHeaderCell("TOTAL"),
            makeHeaderCell("TOTAL PRESENTIEL"),
            makeHeaderCell("CREDIT"),
            makeHeaderCell("ENSEIGNANT/QUALIFICATION/STATUT"),
          ],
        }));

        // Header level 2
        rows.push(new TableRow({
          children: [
            makeHeaderCell(""),
            makeHeaderCell("UE"),
            makeHeaderCell("ECUE"),
            makeHeaderCell("TYPE"),
            makeHeaderCell("CM"),
            makeHeaderCell("TD/TP"),
            makeHeaderCell("TPE"),
            makeHeaderCell("TOTAL"),
            makeHeaderCell("TOTAL PRESENTIEL"),
            makeHeaderCell("CREDIT"),
            makeHeaderCell("ENSEIGNANT/QUALIFICATION/STATUT"),
          ],
        }));

        let prevSection = "";
        for (const { data: cours, section } of allSections) {
          if (section !== prevSection) {
            rows.push(new TableRow({ children: [makeSectionCell(section)] }));
            prevSection = section;
          }

          const ecues = cours.ecues || [];
          if (ecues.length === 0) {
            rows.push(new TableRow({
              children: [
                makeDataCell(cours.code),
                makeDataCell(cours.intitule),
                makeDataCell(""), makeDataCell(""), makeDataCell(""),
                makeDataCell(""), makeDataCell(""), makeDataCell(""),
                makeDataCell(String(cours.credit || "")), makeDataCell(""),
              ],
            }));
          } else {
            const ueVM = ecues.length > 1 ? new VerticalMerge({ merge: "restart" } as any) : undefined;
            rows.push(new TableRow({
              children: [
                makeDataCell(cours.code, ueVM),
                makeDataCell(cours.intitule, ueVM),
                makeDataCell(ecues[0].type || ""),
                makeDataCell(String(ecues[0].cmHoraire || "")),
                makeDataCell(String(ecues[0].tdTpHoraire || "")),
                makeDataCell(String(ecues[0].tpeHoraire || "")),
                makeDataCell(String(ecues[0].vhHoraire ?? (ecues[0].cmHoraire || 0) + (ecues[0].tdTpHoraire || 0) + (ecues[0].tpeHoraire || 0))),
                makeDataCell(String((ecues[0].cmHoraire || 0) + (ecues[0].tdTpHoraire || 0) + (ecues[0].tpeHoraire || 0))),
                makeDataCell(String(ecues[0].creditEcts || "")),
                makeDataCell(""),
              ],
            }));
            for (let i = 1; i < ecues.length; i++) {
              const vmCont = new VerticalMerge({ merge: "continue" } as any);
              rows.push(new TableRow({
                children: [
                  makeDataCell("", vmCont),
                  makeDataCell("", vmCont),
                  makeDataCell(ecues[i].type || ""),
                  makeDataCell(String(ecues[i].cmHoraire || "")),
                  makeDataCell(String(ecues[i].tdTpHoraire || "")),
                  makeDataCell(String(ecues[i].tpeHoraire || "")),
                  makeDataCell(String(ecues[i].vhHoraire ?? (ecues[i].cmHoraire || 0) + (ecues[i].tdTpHoraire || 0) + (ecues[i].tpeHoraire || 0))),
                  makeDataCell(String((ecues[i].cmHoraire || 0) + (ecues[i].tdTpHoraire || 0) + (ecues[i].tpeHoraire || 0))),
                  makeDataCell(String(ecues[i].creditEcts || "")),
                  makeDataCell(""),
                ],
              }));
            }
          }
        }

        const semNum = sem.replace("semestre", "");
        rows.push(new TableRow({
          children: [makeDataCell(`TOTAL SEMESTRE ${semNum}`)],
        }));

        const table = new Table({
          rows,
          width: { size: 100, type: WidthType.PERCENTAGE },
          layout: TableLayoutType.FIXED,
          borders: thinBorder,
        });

        children.push(table);
        children.push(new Paragraph({ children: [], spacing: { after: 200 } }));
      }

      const doc = new Document({
        sections: [{ properties: {}, children }],
      });

      const buffer = await Packer.toBuffer(doc);
      const filename = `maquette-${slug}.docx`;
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      return res.status(200).send(buffer);

    } catch (error: any) {
      console.error("Erreur export Word UE:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

// ========================================================================
//  ENSEIGNANTS — Import / Export / Template
// ========================================================================

/**
 * GET /excel/enseignants/template
 */
static async downloadEnseignantTemplate(req: Request, res: Response): Promise<Response> {
    try {
      const wb = new ExcelJS.Workbook();
      wb.creator = "EasyEcole";
      const ws = wb.addWorksheet("Enseignants");

      ws.columns = [
        { header: "Nom", key: "nom", width: 20 },
        { header: "Prénoms", key: "prenoms", width: 25 },
        { header: "Email", key: "email", width: 30 },
        { header: "Identifiant", key: "identifiant", width: 18 },
        { header: "Contact", key: "contact", width: 18 },
        { header: "Fonction", key: "fonction", width: 25 },
        { header: "Date naissance (JJ/MM/AAAA)", key: "dateNaissance", width: 28 },
        { header: "Lieu naissance", key: "lieuNaissance", width: 20 },
      ];

      applyHeaderStyle(ws.getRow(1));

      ws.addRow({
        nom: "Dupont",
        prenoms: "Jean Marc",
        email: "jean.dupont@ecole.com",
        identifiant: "jdupont",
        contact: "+221 77 123 45 67",
        fonction: "Professeur de Mathématiques",
        dateNaissance: "15/06/1980",
        lieuNaissance: "Dakar",
      });

      const instr = wb.addWorksheet("Instructions");
      instr.addRow(["Import des Enseignants"]);
      instr.addRow([]);
      instr.addRow(["Colonnes obligatoires : Nom, Prénoms, Email, Identifiant"]);
      instr.addRow(["Un mot de passe temporaire sera généré automatiquement."]);
      instr.addRow(["L'email doit être unique — si déjà existant, la ligne sera ignorée."]);

      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", "attachment; filename=\"template-enseignants.xlsx\"");
      await wb.xlsx.write(res);
      return res.status(200).end();
    } catch (error) {
      console.error("Erreur template enseignants:", error);
      return res.status(500).json({ success: false, message: "Erreur lors de la génération du template" });
    }
  }

  /**
 * GET /excel/enseignants/template-word
 * Télécharge un template Word pour l'import des enseignants.
 */
  static async downloadEnseignantWordTemplate(req: Request, res: Response): Promise<Response> {
    try {
      const headers = ["Nom", "Prénoms", "Email", "Identifiant", "Contact", "Fonction", "Date naissance (JJ/MM/AAAA)", "Lieu naissance"];
      const buffer = await createWordTemplate(headers, "Template Enseignants");
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      res.setHeader("Content-Disposition", "attachment; filename=\"template-enseignants.docx\"");
      return res.status(200).send(buffer);
    } catch (error) {
      console.error("Erreur template Word enseignants:", error);
      return res.status(500).json({ success: false, message: "Erreur lors de la génération du template Word" });
    }
  }

  /**
    * POST /excel/enseignants/import
    * Supporte .xlsx et .docx.
    */
  static async importEnseignants(req: Request, res: Response): Promise<Response> {
    if (!req.file) return res.status(400).json({ success: false, message: "Aucun fichier fourni" });
    const filePath = req.file.path;
    const results: { email?: string; statut: string; message: string; motDePasse?: string; matricule?: string; qrCode?: string }[] = [];
    const isWord = /\.docx$/i.test(req.file.originalname);

    try {
      let rows: string[][];
      if (isWord) {
        rows = await lireTableauWordSimple(filePath);
      } else {
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.readFile(filePath);
        const ws = wb.getWorksheet("Enseignants");
        if (!ws) return res.status(400).json({ success: false, message: "Feuille 'Enseignants' introuvable" });
        rows = [];
        for (let i = 2; i <= ws.rowCount; i++) {
          const row = ws.getRow(i);
          const cells: string[] = [];
          for (let j = 1; j <= 8; j++) cells.push(row.getCell(j)?.toString()?.trim() || '');
          if (cells.some(c => c !== '')) rows.push(cells);
        }
      }
      if (rows.length < 1) return res.status(400).json({ success: false, message: "Le fichier ne contient aucune ligne exploitable" });

      let imported = 0, errors = 0;

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const nom = row[0] || '';
        const prenoms = row[1] || '';
        const email = row[2] || '';
        const identifiant = row[3] || '';
        const contact = row[4] || null;
        const fonction = row[5] || null;
        const dateNaissance = parseExcelDate(row[6]);
        const lieuNaissance = row[7] || null;

        if (!nom || !prenoms || !email || !identifiant) {
          errors++;
          results.push({ email, statut: "erreur", message: "Nom, prénoms, email et identifiant sont obligatoires" });
          continue;
        }

        try {
          const existant = await Utilisateur.findOne({ where: { email } });
          if (existant) {
            errors++;
            results.push({ email, statut: "erreur", message: "Cet email est déjà utilisé" });
            continue;
          }

          const tempPassword = generateTempPassword();
          const utilisateur = await Utilisateur.create({
            nom, prenoms,
            email: email!, identifiant: identifiant!,
            contact: contact || '',
            motDePasse: bcrypt.hashSync(tempPassword, 12),
            role: RolesUtilisateur.ENSEIGNANT,
          });

          const enseignant = await Enseignant.create({
            utilisateurId: utilisateur.id,
            dateNaissance: dateNaissance ?? undefined,
            lieuNaissance: lieuNaissance ?? undefined,
            fonction: fonction ?? undefined,
          } as any);
          const badge = await EnseignantBadgeService.ensureIdentity(
            enseignant,
            (req as any).etablissementId || null,
          );

          imported++;
          results.push({
            email,
            statut: "succès",
            message: `Enseignant créé avec le matricule ${badge.matricule} et son QR code.`,
            motDePasse: tempPassword,
            matricule: badge.matricule,
            qrCode: badge.qrCode,
          });
        } catch (err: any) {
          errors++;
          results.push({ email, statut: "erreur", message: err.message });
        }
      }

      return res.status(200).json({ success: true, importedCount: imported, errorCount: errors, details: results });
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    } finally {
      fs.unlink(filePath, () => {});
    }
  }

  /**
   * GET /excel/enseignants/export
   */
  static async exportEnseignants(req: Request, res: Response): Promise<Response> {
    try {
      const enseignants = await Enseignant.findAll({
        include: [{ association: Enseignant.associations.utilisateur }],
      });

      const wb = new ExcelJS.Workbook();
      wb.creator = "EasyEcole";
      const ws = wb.addWorksheet(sanitizeSheetName("Enseignants"));

      ws.columns = [
        { header: "Nom", key: "nom", width: 20 },
        { header: "Prénoms", key: "prenoms", width: 25 },
        { header: "Email", key: "email", width: 30 },
        { header: "Identifiant", key: "identifiant", width: 18 },
        { header: "Contact", key: "contact", width: 18 },
        { header: "Fonction", key: "fonction", width: 25 },
        { header: "Date naissance", key: "dateNaissance", width: 18 },
        { header: "Lieu naissance", key: "lieuNaissance", width: 20 },
      ];

      applyHeaderStyle(ws.getRow(1));

      enseignants.forEach((e) => {
        const u = e.utilisateur!;
        const row = ws.addRow({
          nom: u.nom,
          prenoms: u.prenoms,
          email: u.email,
          identifiant: u.identifiant,
          contact: u.contact,
          fonction: e.fonctionAdministrative,
          dateNaissance: e.dateNaissance ? new Date(e.dateNaissance).toLocaleDateString("fr-FR") : "",
          lieuNaissance: e.lieuNaissance,
        });
        applyDataStyle(row);
      });

      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", "attachment; filename=\"enseignants.xlsx\"");
      await wb.xlsx.write(res);
      return res.status(200).end();
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  // ========================================================================
  //  APPRENANTS — Import / Export / Template
  // ========================================================================

  /**
   * GET /excel/apprenants/template
   */
  static async downloadApprenantTemplate(req: Request, res: Response): Promise<Response> {
    try {
      const wb = new ExcelJS.Workbook();
      wb.creator = "EasyEcole";
      const ws = wb.addWorksheet("Apprenants");

      ws.columns = [
        // Colonnes existantes (13)
        { header: "Matricule", key: "matricule", width: 18 },
        { header: "Nom", key: "nom", width: 20 },
        { header: "Prénoms", key: "prenoms", width: 24 },
        { header: "Identifiant", key: "identifiant", width: 16 },
        { header: "Email", key: "email", width: 28 },
        { header: "Téléphone", key: "telephone", width: 18 },
        { header: "Sexe", key: "sexe", width: 8 },
        { header: "Parcours", key: "parcours", width: 26 },
        { header: "Filière", key: "filiere", width: 26 },
        { header: "Classe", key: "classe", width: 18 },
        { header: "Niveau", key: "niveau", width: 16 },
        { header: "Promotion (année académique)", key: "promotion", width: 24 },
        { header: "Salle", key: "salle", width: 20 },
        { header: "Statut dossier", key: "statutDossier", width: 16 },
        // Nouvelles colonnes (Apprenant)
        { header: "Date naissance", key: "dateNaissance", width: 18 },
        { header: "Lieu naissance", key: "lieuNaissance", width: 18 },
        { header: "Nationalité", key: "nationalite", width: 18 },
        { header: "Type pièce identité", key: "typePieceIdentite", width: 20 },
        { header: "Numéro pièce", key: "numeroPiece", width: 20 },
        { header: "Statut handicap", key: "statutHandicap", width: 14 },
        { header: "Nature handicap", key: "natureHandicap", width: 22 },
        { header: "Année obtention Bac", key: "anneeObtentionBac", width: 18 },
        { header: "Série Bac", key: "serieBac", width: 18 },
        { header: "Photo", key: "photo", width: 20 },
        { header: "QR Code", key: "qrCode", width: 20 },
        // Nouvelles colonnes (Adresse)
        { header: "Boîte postale", key: "boitePostale", width: 20 },
        { header: "Quartier", key: "quartier", width: 20 },
        { header: "Ville", key: "ville", width: 20 },
        { header: "Pays", key: "pays", width: 20 },
        { header: "Tél domicile", key: "telDomicile", width: 18 },
        // Nouvelles colonnes (Parents)
        { header: "Nom Père", key: "nomPere", width: 22 },
        { header: "Profession Père", key: "professionPere", width: 24 },
        { header: "Nom Mère", key: "nomMere", width: 22 },
        { header: "Profession Mère", key: "professionMere", width: 24 },
        // Nouvelles colonnes (Personne à prévenir)
        { header: "Nom personne prévenir", key: "nomPersonnePrevenir", width: 24 },
        { header: "Tél personne prévenir", key: "telPersonnePrevenir", width: 20 },
        // Nouvelles colonnes (Salarié)
        { header: "Est salarié", key: "estSalarie", width: 14 },
        { header: "Profession", key: "professionSalarie", width: 24 },
        // Colonnes import spécifiques (Session, Parcours)
        { header: "Session (titre)", key: "session", width: 22 },
        { header: "Parcours (titre)", key: "parcoursImport", width: 22 },
      ];

      applyHeaderStyle(ws.getRow(1));

      const instr = wb.addWorksheet("Instructions");
      instr.addRow(["Import des étudiants provenant de la base du client"]);
      instr.addRow([]);
      instr.addRow([
        "Renseignez une ligne par étudiant dans l'onglet Apprenants. L'onglet est volontairement vide : aucun étudiant fictif ne sera importé par erreur."
      ]);
      instr.addRow([]);
      instr.addRow([
        "Colonnes obligatoires : Nom, Prénoms, Identifiant, Email, Date naissance, Lieu naissance, Session (titre), Parcours (titre)."
      ]);
      instr.addRow([
        "La date de naissance doit être saisie au format JJ/MM/AAAA. Ne modifiez pas l'ordre ni le nom des colonnes."
      ]);
      instr.addRow([
        "Chaque ligne crée un compte apprenant et une demande d'inscription. L'étudiant pourra ensuite compléter son inscription dans EasyEcole."
      ]);
      instr.addRow([]);
      instr.addRow([
        "Session (titre) : indiquez le titre exact d'une session déjà créée dans EasyEcole."
      ]);
      instr.addRow([
        "Parcours (titre) : indiquez le titre exact d'un parcours déjà créé dans EasyEcole."
      ]);
      instr.addRow([]);
      instr.addRow([
        "Les adresses e-mail doivent être uniques et ne pas correspondre à un compte déjà existant dans EasyEcole."
      ]);
      instr.addRow([
        "Le matricule est facultatif; s'il est absent, il sera généré par le système."
      ]);

      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", "attachment; filename=\"template-apprenants.xlsx\"");
      await wb.xlsx.write(res);
      return res.status(200).end();
    } catch (error) {
      console.error("Erreur template apprenants:", error);
      return res.status(500).json({ success: false, message: "Erreur lors de la génération du template" });
    }
  }

  /**
   * GET /excel/apprenants/template/migration
   * Télécharge un modèle vierge de migration avec les cinq feuilles attendues par l'import.
   */
  static async downloadApprenantsMigrationTemplate(req: Request, res: Response): Promise<Response> {
    try {
      const wb = new ExcelJS.Workbook();
      wb.creator = "EasyEcole";

      const sheets = [
        {
          name: "Identité",
          headers: [
            "Matricule", "Nom", "Prénoms", "Email", "Téléphone", "Sexe", "Parcours", "Filière",
            "Classe", "Niveau", "Promotion (année académique)", "Salle", "Statut dossier",
            "Date naissance", "Lieu naissance", "Nationalité", "Type pièce identité", "Numéro pièce",
            "Statut handicap", "Nature handicap", "Année obtention Bac", "Série Bac", "Photo", "QR Code",
            "Boîte postale", "Quartier", "Ville", "Pays", "Tél domicile", "Nom Père", "Profession Père",
            "Nom Mère", "Profession Mère", "Nom personne prévenir", "Tél personne prévenir", "Est salarié",
            "Profession",
          ],
          widths: [
            18, 20, 24, 28, 18, 8, 26, 26, 18, 16, 24, 20, 16, 18, 18, 18, 20, 20, 14,
            22, 18, 18, 20, 20, 20, 20, 20, 20, 18, 22, 24, 22, 24, 24, 20, 14, 24,
          ],
        },
        {
          name: "Cursus",
          headers: [
            "CursusApprenantId", "UtilisateurId", "Matricule", "ParcoursId", "Parcours titre",
            "NiveauId", "ClasseId", "Classe libellé", "Année académiqueId", "Année libellé",
            "EtablissementId", "Statut étudiant", "Période", "Email", "Niveau libellé",
          ],
          widths: [18, 14, 18, 14, 26, 14, 14, 24, 16, 24, 16, 16, 14, 28, 22],
        },
        {
          name: "Finance",
          headers: [
            "Matricule", "Nom", "Prénoms", "Email", "Session ID", "Session Libellé",
            "Année Académique", "Semestre", "DossierEtudiant ID", "Echeance ID",
            "Echeance Montant", "Echeance Date", "Echeance Statut", "Bordereau ID",
            "Bordereau Référence", "Bordereau Montant", "Bordereau Date Dépôt",
            "Bordereau Statut", "Type Opération Bordereau", "Somme Payée", "Reste à Payer",
            "Date Paiement", "Frais de scolarité dossier", "Mode de paiement dossier",
            "Nombre de mensualités dossier", "Démarrage parcours dossier", "Type échéance",
            "Numéro échéance", "Fichier bordereau",
          ],
          widths: [
            18, 20, 24, 28, 14, 24, 22, 14, 18, 14, 16, 18, 16, 16, 22, 16, 18, 16, 26,
            16, 18, 18, 22, 22, 28, 24, 18, 18, 30,
          ],
        },
        {
          name: "Notes",
          headers: [
            "Matricule", "Nom", "Prénoms", "Email", "Cours Code", "Cours Intitulé", "ECUE Code",
            "ECUE Intitulé", "Note", "Coefficient", "Crédit", "Semestre", "Année Académique",
            "Type Note", "Date Saisie", "Enseignant Nom", "Enseignant Email", "Enseignant ID",
            "Date Évaluation", "Heure début", "Heure fin", "Statut Note",
          ],
          widths: [18, 20, 24, 28, 15, 35, 15, 35, 10, 12, 10, 14, 20, 16, 16, 25, 30, 14, 16, 14, 14, 14],
        },
        {
          name: "Enseignants_Cours",
          headers: [
            "Cours Code", "Cours Intitulé", "ECUE Code", "Parcours", "Semestre", "Enseignant Nom",
            "Enseignant Email", "Enseignant ID", "Classe",
          ],
          widths: [15, 35, 15, 26, 14, 25, 30, 14, 20],
        },
      ];

      sheets.forEach(({ name, headers, widths }) => {
        const worksheet = wb.addWorksheet(sanitizeSheetName(name));
        worksheet.columns = headers.map((header, index) => ({
          header,
          key: `column${index + 1}`,
          width: widths[index],
        }));
        worksheet.views = [{ state: "frozen", ySplit: 1 }];
        applyHeaderStyle(worksheet.getRow(1));
      });

      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", 'attachment; filename="modele-migration-client-5-onglets.xlsx"');
      await wb.xlsx.write(res);
      return res.status(200).end();
    } catch (error) {
      console.error("Erreur template migration apprenants:", error);
      return res.status(500).json({ success: false, message: "Erreur lors de la génération du modèle de migration" });
    }
  }

  /**
   * GET /excel/apprenants/template-word
   * Télécharge un template Word pour l'import des apprenants.
   */
  static async downloadApprenantWordTemplate(req: Request, res: Response): Promise<Response> {
    try {
      const headers = [
        "Matricule", "Nom", "Prénoms", "Identifiant", "Email", "Téléphone", "Sexe",
        "Parcours", "Filière", "Classe", "Niveau", "Promotion", "Salle", "Statut dossier",
        "Date naissance", "Lieu naissance", "Nationalité", "Type pièce identité", "Numéro pièce",
        "Statut handicap", "Nature handicap", "Année obtention Bac", "Série Bac",
        "Photo", "QR Code", "Boîte postale", "Quartier", "Ville", "Pays", "Tél domicile",
        "Nom Père", "Profession Père", "Nom Mère", "Profession Mère",
        "Nom personne prévenir", "Tél personne prévenir", "Est salarié", "Profession",
        "Session (titre)", "Parcours (titre)"
      ];
      const buffer = await createWordTemplate(headers, "Template Apprenants");
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      res.setHeader("Content-Disposition", "attachment; filename=\"template-apprenants.docx\"");
      return res.status(200).send(buffer);
    } catch (error) {
      console.error("Erreur template Word apprenants:", error);
      return res.status(500).json({ success: false, message: "Erreur lors de la génération du template Word" });
    }
  }

  /**
    * POST /excel/apprenants/import
    * Crée l'utilisateur + l'apprenant + la demande d'inscription liée à la session/parcours.
    * Supporte .xlsx et .docx.
    */
  static async importApprenants(req: Request, res: Response): Promise<Response> {
    if (!req.file) return res.status(400).json({ success: false, message: "Aucun fichier fourni" });
    const filePath = req.file.path;
    const results: { email?: string; statut: string; message: string; motDePasse?: string }[] = [];
    const isWord = /\.docx$/i.test(req.file.originalname);

    try {
      let rows: string[][];
      if (isWord) {
        rows = await lireTableauWordSimple(filePath);
      } else {
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.readFile(filePath);
        const ws = wb.getWorksheet("Apprenants");
        if (!ws) {
          if (wb.getWorksheet("Identité")) {
            return res.status(400).json({
              success: false,
              message: "Ce classeur est une migration complète. Choisissez « Migration Complète (5 onglets) » dans Type d'import pour l'importer.",
            });
          }
          return res.status(400).json({ success: false, message: "Feuille 'Apprenants' introuvable" });
        }
        rows = [];
        // Lecture de toutes les 38 colonnes
        for (let i = 2; i <= ws.rowCount; i++) {
          const row = ws.getRow(i);
          const cells: string[] = [];
          for (let j = 1; j <= 40; j++) cells.push(row.getCell(j)?.toString()?.trim() || '');
          if (cells.some(c => c !== '')) rows.push(cells);
        }
      }
      if (rows.length < 1) return res.status(400).json({ success: false, message: "Le fichier ne contient aucune ligne exploitable" });

      let imported = 0, errors = 0;

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        // Colonnes existantes (13)
        const matricule = row[0] || '';
        const nom = row[1] || '';
        const prenoms = row[2] || '';
        const identifiant = row[3] || '';
        const email = row[4] || '';
        const contact = row[5] || null;
        const sexe = row[6] || 'M';
        const parcoursTitre = row[7] || '';
        const filiereTitre = row[8] || '';
        const classeLibelle = row[9] || '';
        const niveauLibelle = row[10] || '';
        const promotion = row[11] || '';
        const salle = row[12] || '';
        const statutDossier = row[13] || '';
        // Nouvelles colonnes (Apprenant)
        const dateNaissance = parseExcelDate(row[14]);
        const lieuNaissance = row[15] || null;
        const nationalite = row[16] || '';
        const typePieceIdentite = row[17] || '';
        const numeroPiece = row[18] || '';
        const statutHandicap = (row[19] || '').toLowerCase() === 'oui' || (row[19] || '').toLowerCase() === 'true' ? true : false;
        const natureHandicap = row[20] || null;
        const anneeObtentionBac = row[21] || null;
        const serieBac = row[22] || null;
        const photo = row[23] || null;
        const qrCode = row[24] || null;
        // Nouvelles colonnes (Adresse)
        const boitePostale = row[25] || '';
        const quartier = row[26] || '';
        const ville = row[27] || '';
        const pays = row[28] || '';
        const telDomicile = row[29] || null;
        // Nouvelles colonnes (Parents)
        const nomPere = row[30] || '';
        const professionPere = row[31] || '';
        const nomMere = row[32] || '';
        const professionMere = row[33] || '';
        // Nouvelles colonnes (Personne à prévenir)
        const nomPersonnePrevenir = row[34] || '';
        const telPersonnePrevenir = row[35] || null;
        // Nouvelles colonnes (Salarié)
        const estSalarie = (row[36] || '').toLowerCase() === 'oui' || (row[36] || '').toLowerCase() === 'true' ? true : false;
        const professionSalarie = row[37] || null;
        // Colonnes import spécifiques
        const sessionTitre = row[38] || '';
        const parcoursImportTitre = row[39] || '';

        // Validation des champs obligatoires
        if (!nom || !prenoms || !email || !identifiant || !dateNaissance || !lieuNaissance || !sessionTitre || !parcoursImportTitre) {
          errors++;
          results.push({
            email,
            statut: "erreur",
            message: "Tous les champs sont obligatoires : nom, prénoms, email, identifiant, date naissance, lieu naissance, session, parcours",
          });
          continue;
        }

        try {
          // 1. Vérifier email unique
          const existant = await Utilisateur.findOne({ where: { email } });
          if (existant) {
            errors++;
            results.push({ email, statut: "erreur", message: "Cet email est déjà utilisé" });
            continue;
          }

          // 2. Résoudre session
          const session = await Session.findOne({ where: { description: { [Op.like]: sessionTitre } } });
          if (!session) {
            errors++;
            results.push({ email, statut: "erreur", message: `Session "${sessionTitre}" introuvable` });
            continue;
          }

          // 3. Résoudre parcours
          const parcours = await resolveParcours(parcoursImportTitre);
          if (!parcours) {
            errors++;
            results.push({ email, statut: "erreur", message: `Parcours "${parcoursImportTitre}" introuvable` });
            continue;
          }

          // 4. Créer utilisateur
          const tempPassword = generateTempPassword();
          const utilisateur = await Utilisateur.create({
            nom, prenoms,
            email: email!, identifiant: identifiant!,
            contact: contact || '',
            motDePasse: bcrypt.hashSync(tempPassword, 12),
            role: RolesUtilisateur.APPRENANT,
          });

          // 5. Créer les enregistrements associés (adresse, parents, personne à prévenir, salarié)
          // Création de l'adresse
          const adresse = await AdresseApprenant.create({
            boitePostale: boitePostale || undefined,
            quartier: quartier || undefined,
            ville: ville || undefined,
            pays: pays || undefined,
            telDomicile: telDomicile || undefined,
          } as any);

          // Création des informations parents
          const infosParents = await InformationsParentsApprenant.create({
            nomPrenomsPere: nomPere || undefined,
            professionPere: professionPere || undefined,
            nomPrenomsMere: nomMere || undefined,
            professionMere: professionMere || undefined,
          } as any);

          // Création de la personne à prévenir (si renseignée)
          let personnePrevenirId: string | undefined;
          if (nomPersonnePrevenir) {
            const parts = nomPersonnePrevenir.split(' ');
            const personneNom = parts[0] || '';
            const personnePrenoms = parts.slice(1).join(' ') || '';
            const personnePrevenir = await PersonnePrevenirApprenant.create({
              nom: personneNom,
              prenoms: personnePrenoms,
              telMobile: telPersonnePrevenir || undefined,
            } as any);
            personnePrevenirId = personnePrevenir.id;
          }

          // Création des informations salarié
          const infoSalarie = await InformationsSalarieApprenant.create({
            estSalarie,
            profession: professionSalarie || undefined,
          } as any);

          // 6. Créer apprenant avec tous les champs et les foreign keys
          await Apprenant.create({
            utilisateurId: utilisateur.id,
            dateNaissance,
            lieuNaissance,
            sexe,
            nationalite,
            typePieceIdentite,
            numeroPiece,
            statutHandicap,
            natureHandicap,
            anneeObtentionBac,
            serieBac,
            photo,
            qrCode,
            adresseId: adresse.id,
            informationsParentsId: infosParents.id,
            personnePrevenirId,
            informationsSalarieId: infoSalarie.id,
          } as any);

          // 7. Créer demande d'inscription (auto-redirection)
          await DemandeInscription.create({
            utilisateurId: utilisateur.id,
            sessionId: session.id,
            dateDemande: new Date(),
            matricule: matricule || `TMP-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          });

          imported++;
          results.push({ email, statut: "succès", message: "Apprenant créé avec demande d'inscription", motDePasse: tempPassword });
        } catch (err: any) {
          errors++;
          results.push({ email, statut: "erreur", message: err.message });
        }
      }

      return res.status(200).json({ success: true, importedCount: imported, errorCount: errors, details: results });
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    } finally {
      fs.unlink(filePath, () => {});
    }
  }

  /**
   * POST /excel/apprenants/import/migration
   * Import complet des apprenants depuis les cinq feuilles du classeur de migration.
   */
  static async importApprenantsMigration(req: Request, res: Response): Promise<Response> {
    if (!req.file) return res.status(400).json({ success: false, message: "Aucun fichier fourni" });
    
    const filePath = req.file.path;
    try {
      if (!/\.xlsx$/i.test(req.file.originalname)) {
        return res.status(400).json({ success: false, message: "L'import migration requiert un classeur Excel .xlsx." });
      }

      const wb = new ExcelJS.Workbook();
      await wb.xlsx.readFile(filePath);
      
      // Parse Identité sheet
      const wsIdentite = wb.getWorksheet("Identité");
      if (!wsIdentite) return res.status(400).json({ success: false, message: "Feuille 'Identité' introuvable" });
      
      // Parse Cursus sheet
      const wsCursus = wb.getWorksheet("Cursus");
      if (!wsCursus) return res.status(400).json({ success: false, message: "Feuille 'Cursus' introuvable" });
      
      // Parse Finance sheet
      const wsFinance = wb.getWorksheet("Finance");
      if (!wsFinance) return res.status(400).json({ success: false, message: "Feuille 'Finance' introuvable" });

      const wsNotes = wb.getWorksheet("Notes");
      if (!wsNotes) return res.status(400).json({ success: false, message: "Feuille 'Notes' introuvable" });

      const wsEnseignantsCours = wb.getWorksheet("Enseignants_Cours");
      if (!wsEnseignantsCours) {
        return res.status(400).json({ success: false, message: "Feuille 'Enseignants_Cours' introuvable" });
      }

      const normalizeHeader = (value: unknown) => String(value || "")
        .trim()
        .toLocaleLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      const noteHeaders = Array.from(
        { length: wsNotes.columnCount },
        (_, index) => normalizeHeader(wsNotes.getRow(1).getCell(index + 1).text),
      );
      const requiredNoteHeaders = [
        "email",
        "cours code",
        "note",
        "coefficient",
        "annee academique",
        "type note",
        "date evaluation",
        "heure debut",
        "heure fin",
        "statut note",
      ];
      const missingNoteHeaders = requiredNoteHeaders.filter(header => !noteHeaders.includes(header));
      if (missingNoteHeaders.length > 0) {
        return res.status(400).json({
          success: false,
          message: `La feuille 'Notes' ne contient pas les nouvelles métadonnées (${missingNoteHeaders.join(", ")}). Réexportez le classeur depuis la version actuelle avant de l'importer.`,
        });
      }

      const assignmentHeaders = Array.from(
        { length: wsEnseignantsCours.columnCount },
        (_, index) => normalizeHeader(wsEnseignantsCours.getRow(1).getCell(index + 1).text),
      );
      const requiredAssignmentHeaders = ["cours code", "parcours", "enseignant email", "classe"];
      const missingAssignmentHeaders = requiredAssignmentHeaders.filter(header => !assignmentHeaders.includes(header));
      if (missingAssignmentHeaders.length > 0) {
        return res.status(400).json({
          success: false,
          message: `La feuille 'Enseignants_Cours' ne contient pas les colonnes requises : ${missingAssignmentHeaders.join(", ")}.`,
        });
      }
      
      // Process Identité data
      const apprenantsData = [];
      for (let rowNum = 2; rowNum <= wsIdentite.rowCount; rowNum++) {
        const row = wsIdentite.getRow(rowNum);
        const values = [];
        for (let colNum = 1; colNum <= 40; colNum++) {
          values.push(row.getCell(colNum)?.toString()?.trim() || '');
        }
        if (values.some(v => v !== '')) {
          apprenantsData.push(values);
        }
      }
      
      // Process Cursus data
      const cursusData = [];
      for (let rowNum = 2; rowNum <= wsCursus.rowCount; rowNum++) {
        const row = wsCursus.getRow(rowNum);
        const values = [];
        for (let colNum = 1; colNum <= 15; colNum++) {
          values.push(row.getCell(colNum)?.toString()?.trim() || '');
        }
        if (values.some(v => v !== '')) {
          cursusData.push(values);
        }
      }
      
      // Process Finance data
      const financeData = [];
      for (let rowNum = 2; rowNum <= wsFinance.rowCount; rowNum++) {
        const row = wsFinance.getRow(rowNum);
        const values = [];
        for (let colNum = 1; colNum <= 29; colNum++) {
          values.push(row.getCell(colNum)?.toString()?.trim() || '');
        }
        if (values.some(v => v !== '')) {
          financeData.push(values);
        }
      }

      const notesData: Array<{ values: string[]; line: number }> = [];
      for (let rowNum = 2; rowNum <= wsNotes.rowCount; rowNum++) {
        const row = wsNotes.getRow(rowNum);
        const values = [];
        for (let colNum = 1; colNum <= 22; colNum++) {
          values.push(row.getCell(colNum)?.toString()?.trim() || "");
        }
        if (values.some(value => value !== "")) notesData.push({ values, line: rowNum });
      }

      const enseignantsCoursData: Array<{ values: string[]; line: number }> = [];
      for (let rowNum = 2; rowNum <= wsEnseignantsCours.rowCount; rowNum++) {
        const row = wsEnseignantsCours.getRow(rowNum);
        const values = [];
        for (let colNum = 1; colNum <= 9; colNum++) {
          values.push(row.getCell(colNum)?.toString()?.trim() || "");
        }
        if (values.some(value => value !== "")) enseignantsCoursData.push({ values, line: rowNum });
      }
      
      // Import each apprenant from Identité data
      let imported = 0, errors = 0;
      let importedNotes = 0;
      let existingNotes = 0;
      let importedTeacherAssignments = 0;
      let publishedNotesAsDraft = 0;
      let importedCursus = 0;
      let importedFinanceRows = 0;
      const results = [];
      const normalize = (value: unknown) => String(value || '').trim().toLowerCase();
      
      for (const values of apprenantsData) {
        let migrationTempPassword: string | undefined;
        let migrationSection: "apprenant" | "cursus" | "finance" = "apprenant";
        try {
          const [
            matricule, nom, prenoms, email, telephone, sexe, parcours, filiere, classe, niveau, promotion, salle, statutDossier,
            dateNaissance, lieuNaissance, nationalite, typePieceIdentite, numeroPiece, statutHandicap, natureHandicap,
            anneeObtentionBac, serieBac, photo, qrCode,
            boitePostale, quartier, ville, pays, telDomicile,
            nomPere, professionPere, nomMere, professionMere,
            nomPersonnePrevenir, telPersonnePrevenir,
            estSalarie, professionSalarie
          ] = values;
          const parcoursIdentite = parcours;
          const classeIdentite = classe;
          const niveauIdentite = niveau;
          const promotionIdentite = promotion;
          
          // Validate required fields
          const dateNaissanceImportee = parseExcelDate(dateNaissance);
          if (!nom || !prenoms || !email || !dateNaissanceImportee || !lieuNaissance) {
            errors++;
            results.push({ type: "apprenant", email, statut: "erreur", message: "Champs obligatoires manquants ou invalides : nom, prénoms, email, date de naissance et lieu de naissance" });
            continue;
          }
          
          // Check if user already exists
          let utilisateur = await Utilisateur.findOne({ where: { email } });
          let isNewUser = false;
          
          if (!utilisateur) {
            // Create new user
            const tempPassword = generateTempPassword();
            let identifiant = email.split('@')[0];
            if (await Utilisateur.findOne({ where: { identifiant } })) {
              identifiant = `${identifiant}-${generateTempPassword().slice(0, 6)}`;
            }
            utilisateur = await Utilisateur.create({
              nom,
              prenoms,
              email: email!,
              identifiant,
              contact: telephone || '',
              motDePasse: bcrypt.hashSync(tempPassword, 12),
              role: RolesUtilisateur.APPRENANT,
            });
            isNewUser = true;
            migrationTempPassword = tempPassword;
          } else if (utilisateur.role !== RolesUtilisateur.APPRENANT) {
            errors++;
            results.push({ type: "apprenant", email, statut: "erreur", message: "Cette adresse email appartient déjà à un compte qui n'est pas apprenant." });
            continue;
          }
          
          // Create or update apprenant
          let apprenant = await Apprenant.findOne({ where: { utilisateurId: utilisateur.id } });
          if (!apprenant) {
            apprenant = await Apprenant.create({
              utilisateurId: utilisateur.id,
              dateNaissance: dateNaissanceImportee,
              lieuNaissance,
              sexe: (sexe === 'M' || sexe === 'F' || sexe === 'Autre') ? sexe : 'M',
            } as any);
          }
          
          apprenant.dateNaissance = dateNaissanceImportee;
          apprenant.lieuNaissance = lieuNaissance;
          apprenant.sexe = (sexe === 'M' || sexe === 'F' || sexe === 'Autre') ? sexe : 'M'; // Must be valid enum
          apprenant.nationalite = nationalite || '';
          apprenant.typePieceIdentite = typePieceIdentite || '';
          apprenant.numeroPiece = numeroPiece || '';
          apprenant.statutHandicap = statutHandicap?.toLowerCase() === 'oui' || statutHandicap?.toLowerCase() === 'true';
          (apprenant as any).natureHandicap = natureHandicap || null;
          (apprenant as any).anneeObtentionBac = anneeObtentionBac || null;
          (apprenant as any).serieBac = serieBac || null;
          (apprenant as any).photo = photo || null;
          (apprenant as any).qrCode = qrCode || null;
          apprenant.statutEtudiant = statutDossier === 'archive' ? 'ancien' : 'nouveau'; // Map from dossier statut
          apprenant.periode = null; // Not in Identité sheet, leave as null
          await apprenant.save();
          
          // Create or update adresse
          let adresse = await AdresseApprenant.findOne({ where: { apprenantId: apprenant.id } });
          if (!adresse) {
            adresse = await AdresseApprenant.create({
              apprenantId: apprenant.id,
              boitePostale: boitePostale || '',
              prorietaireBoitePostale: '',
              telMobile: telephone || '',
              quartier: quartier || '',
              ville: ville || '',
              pays: pays || '',
            } as any);
          }
          (adresse as any).boitePostale = boitePostale || '';
          (adresse as any).quartier = quartier || '';
          (adresse as any).ville = ville || '';
          (adresse as any).pays = pays || '';
          (adresse as any).telDomicile = telDomicile || null;
          await adresse.save();
          apprenant.adresseId = adresse.id;
          
          // Create or update informations parents
          let infosParents = await InformationsParentsApprenant.findOne({ where: { apprenantId: apprenant.id } });
          if (!infosParents) {
            infosParents = await InformationsParentsApprenant.create({
              apprenantId: apprenant.id,
              nomPrenomsPere: nomPere || '',
              professionPere: professionPere || '',
              nomPrenomsMere: nomMere || '',
              professionMere: professionMere || '',
            } as any);
          }
          (infosParents as any).nomPrenomsPere = nomPere || '';
          (infosParents as any).professionPere = professionPere || '';
          (infosParents as any).nomPrenomsMere = nomMere || '';
          (infosParents as any).professionMere = professionMere || '';
          await infosParents.save();
          apprenant.informationsParentsId = infosParents.id;
          
          // Create or update personne à prévenir
          let personnePrevenirId = null;
          if (nomPersonnePrevenir) {
            let personnePrevenir = await PersonnePrevenirApprenant.findOne({ where: { apprenantId: apprenant.id } });
            if (!personnePrevenir) {
              const parts = nomPersonnePrevenir.split(' ');
              personnePrevenir = await PersonnePrevenirApprenant.create({
                apprenantId: apprenant.id,
                nom: parts[0] || '',
                prenoms: parts.slice(1).join(' ') || '',
                telMobile: telPersonnePrevenir || '',
                boitePostale: boitePostale || '',
                quartier: quartier || '',
                ville: ville || '',
                pays: pays || '',
              } as any);
            }
            const parts = nomPersonnePrevenir.split(' ');
            (personnePrevenir as any).nom = parts[0] || '';
            (personnePrevenir as any).prenoms = parts.slice(1).join(' ') || '';
            (personnePrevenir as any).telMobile = telPersonnePrevenir || '';
            await personnePrevenir.save();
            personnePrevenirId = personnePrevenir.id;
          }
          (apprenant as any).personnePrevenirId = personnePrevenirId;
          
          // Create or update informations salarié
          let infoSalarie = await InformationsSalarieApprenant.findOne({ where: { apprenantId: apprenant.id } });
          if (!infoSalarie) {
            infoSalarie = await InformationsSalarieApprenant.create({ apprenantId: apprenant.id } as any);
          }
          infoSalarie.estSalarie = estSalarie?.toLowerCase() === 'oui' || estSalarie?.toLowerCase() === 'true' ? true : false;
          (infoSalarie as any).profession = professionSalarie || null;
          await infoSalarie.save();
          apprenant.informationsSalarieId = infoSalarie.id;
          
          await apprenant.save();

          const normalizedEmail = email.trim().toLowerCase();
          
          // Update or create dossier if a matricule is provided.
          if (matricule) {
            let dossier = await DossierEtudiant.findOne({ where: { matricule } });
            if (dossier && Number(dossier.utilisateurId) !== Number(utilisateur.id)) {
              throw new Error(`Le matricule ${matricule} est déjà associé à un autre compte.`);
            }
            if (!dossier) {
              dossier = await DossierEtudiant.findOne({ where: { utilisateurId: utilisateur.id } });
            }
            const financeRow = financeData.find(row => normalize(row[3]) === normalizedEmail);
            const fraisScolarite = financeRow?.[22] ? Number(financeRow[22]) : null;
            const nbMensualites = Number(financeRow?.[24]);
            const demarrageParcours = parseExcelDate(financeRow?.[25]);
            if (!dossier) {
              dossier = await DossierEtudiant.create({
                matricule,
                utilisateurId: utilisateur.id,
                fraisScolarite: fraisScolarite !== null && Number.isFinite(fraisScolarite) ? fraisScolarite : 0,
                modePaiement: financeRow?.[23] === 'mensuel' ? 'mensuel' : 'unique',
                nbMensualites: Number.isInteger(nbMensualites) && nbMensualites > 0 ? nbMensualites : 1,
                demarrageParcours: demarrageParcours || new Date(),
              } as any);
            } else {
              dossier.utilisateurId = utilisateur.id;
              if (fraisScolarite !== null && Number.isFinite(fraisScolarite)) dossier.fraisScolarite = fraisScolarite;
              if (financeRow?.[23] === 'mensuel' || financeRow?.[23] === 'unique') dossier.modePaiement = financeRow[23] as any;
              if (Number.isInteger(nbMensualites) && nbMensualites > 0) dossier.nbMensualites = nbMensualites;
              if (demarrageParcours) dossier.demarrageParcours = demarrageParcours;
            }
            // Map statutDossier to correct enum
            const statutMap: Record<string, 'actif' | 'suspendu' | 'archive'> = {
              'actif': 'actif',
              'suspendu': 'suspendu',
              'archive': 'archive',
              'en cours': 'actif',
              'validé': 'actif',
              'validée': 'actif'
            };
            dossier.statut = statutMap[statutDossier?.toLowerCase().trim()] || 'actif';
            await dossier.save();
          }
          // Les identifiants utilisateurs du classeur source ne sont pas ceux de la base cible.
          // Les identifiants utilisateurs du classeur source ne sont pas ceux de la base cible.
          const normalizedMatricule = (matricule || '').trim().toLowerCase();
          const cursusRows = cursusData.filter(row => {
            const cursusEmail = normalize(row[13]);
            const cursusMatricule = normalize(row[2]);
            return cursusEmail
              ? cursusEmail === normalizedEmail
              : Boolean(normalizedMatricule && cursusMatricule === normalizedMatricule);
          });
          migrationSection = "cursus";
          for (const cursusRow of cursusRows) {
            const [
              _sourceCursusId, _sourceUtilisateurId, _matriculeCursus, _sourceParcoursId, parcoursTitre, _sourceNiveauId, _sourceClasseId, classeLibelle, _sourceAnneeAcademiqueId, anneeLibelle, _sourceEtablissementId, statutEtudiantStr, periodeStr
            ] = cursusRow;
            
            const niveauExportLibelle = cursusRow[14] ? String(cursusRow[14]).trim() : '';
            const parcoursLabel = String(parcoursTitre || parcoursIdentite || '').trim();
            const classeLabel = String(classeLibelle || classeIdentite || '').trim();
            const anneeLabel = String(anneeLibelle || promotionIdentite || '').trim();
            const niveauLabel = niveauExportLibelle || String(niveauIdentite || '').trim();
            const parcoursCible = parcoursLabel
              ? await Parcours.findOne({ where: { titre: parcoursLabel } })
              : null;
            const niveauCible = niveauLabel
              ? await NiveauEtude.findOne({ where: { libelle: niveauLabel } })
              : null;
            const anneeAcademique = anneeLabel
              ? await AnneeAcademique.findOne({ where: { libelle: anneeLabel } })
              : null;
            if (!parcoursCible || !niveauCible || !anneeAcademique) {
              const missing = [
                !parcoursCible ? `parcours "${parcoursLabel}"` : null,
                !niveauCible ? `niveau "${niveauLabel}"` : null,
                !anneeAcademique ? `année académique "${anneeLabel}"` : null,
              ].filter(Boolean);
              throw new Error(`Références de cursus introuvables pour ${email} : ${missing.join(", ")}.`);
            }
            const classeCible = classeLabel
              ? await resolveMigrationClass(classeLabel, parcoursCible.id, niveauCible.id)
              : null;

            let cursusApprenant = await CursusApprenant.findOne({
              where: {
                utilisateurId: utilisateur.id,
                parcoursId: parcoursCible.id,
                niveauEtudeId: niveauCible.id,
                anneeAcademiqueId: anneeAcademique.id,
                classeId: classeCible?.id || null,
              }
            });
            if (!cursusApprenant) {
              cursusApprenant = await CursusApprenant.create({
                utilisateurId: utilisateur.id,
                etablissementId: parcoursCible.etablissementId ?? classeCible?.etablissementId ?? null,
                parcoursId: parcoursCible.id,
                niveauEtudeId: niveauCible.id,
                anneeAcademiqueId: anneeAcademique.id,
                classeId: classeCible?.id || null,
                intituleParcours: parcoursCible.titre,
              } as any);
            }
            
            apprenant.statutEtudiant = statutEtudiantStr === 'ancien' ? 'ancien' : 'nouveau';
            if (periodeStr === 'matin' || periodeStr === 'soir' || periodeStr === 'en_ligne') apprenant.periode = periodeStr;
            await apprenant.save();
            await cursusApprenant.save();
            importedCursus++;
          }
          
          // Process finance data for this user
          migrationSection = "finance";
          const financeRows = financeData.filter(row => normalize(row[3]) === normalizedEmail);
          
          for (const financeRow of financeRows) {
            const [
              matriculeFin, nomFin, prenomsFin, emailFin, sessionIdStr, sessionLibelle, anneeAcademiqueFin, semestre,
              dossierEtudiantIdStr, echeanceIdStr, echeanceMontantStr, echeanceDateStr, echeanceStatut,
              bordereauIdStr, bordereauReference, bordereauMontantStr, bordereauDateDepotStr, bordereauStatut,
              typeOperationLibelle, sommePayeeStr, resteAPayerStr, datePaiementStr,
              fraisScolariteStr, modePaiementStr, nbMensualitesStr, demarrageParcoursStr,
              typeEcheanceStr, numeroEcheanceStr, fichierBordereau
            ] = financeRow;

            const hasEcheanceData = Boolean(echeanceMontantStr || echeanceDateStr || echeanceStatut || sommePayeeStr);
            const hasBordereauData = Boolean(bordereauReference || bordereauMontantStr || bordereauDateDepotStr || bordereauStatut || fichierBordereau);
            if (!hasEcheanceData && !hasBordereauData) continue;
            
            // Les IDs du fichier source ne doivent jamais être réutilisés en base cible.
            let dossier = null;
            if (matriculeFin) {
              dossier = await DossierEtudiant.findOne({ where: { matricule: matriculeFin } });
              if (dossier && Number(dossier.utilisateurId) !== Number(utilisateur.id)) {
                throw new Error(`Le matricule ${matriculeFin} est déjà associé à un autre compte.`);
              }
            }
            if (!dossier) dossier = await DossierEtudiant.findOne({ where: { utilisateurId: utilisateur.id } });
            if (!dossier) {
              const frais = fraisScolariteStr ? Number(fraisScolariteStr) : 0;
              const mensualites = Number(nbMensualitesStr);
              dossier = await DossierEtudiant.create({
                matricule: matriculeFin || `MAT-${utilisateur.id}`,
                utilisateurId: utilisateur.id,
                fraisScolarite: Number.isFinite(frais) ? frais : 0,
                modePaiement: modePaiementStr === 'mensuel' ? 'mensuel' : 'unique',
                nbMensualites: Number.isInteger(mensualites) && mensualites > 0 ? mensualites : 1,
                demarrageParcours: parseExcelDate(demarrageParcoursStr) || new Date(),
              } as any);
            }
            
            // Find or create echeance
            const montantEcheance = echeanceMontantStr ? Number(echeanceMontantStr) : 0;
            const dateEcheance = parseExcelDate(echeanceDateStr);
            if (!dateEcheance || !Number.isFinite(montantEcheance)) {
              throw new Error(`Échéance invalide pour ${email} : montant ou date limite manquant.`);
            }
            const typeEcheance = typeEcheanceStr === 'scolarite' || typeEcheanceStr === 'inscription'
              ? typeEcheanceStr
              : (String(typeOperationLibelle || '').toLowerCase().includes('scolar') ? 'scolarite' : 'inscription');
            const numeroEcheanceSource = Number(numeroEcheanceStr);
            const numeroEcheance = Number.isInteger(numeroEcheanceSource) && numeroEcheanceSource > 0
              ? numeroEcheanceSource
              : (await Echeance.count({ where: { dossierEtudiantId: dossier.id } })) + 1;
            let echeance = numeroEcheanceStr
              ? await Echeance.findOne({
                where: { dossierEtudiantId: dossier.id, type: typeEcheance, numeroEcheance }
              })
              : null;
            if (!echeance) {
              echeance = await Echeance.findOne({
                where: {
                  dossierEtudiantId: dossier.id,
                  type: typeEcheance,
                  montant: montantEcheance,
                  dateLimite: dateEcheance,
                }
              });
            }
            if (!echeance) {
              echeance = await Echeance.create({
                dossierEtudiantId: dossier.id,
                type: typeEcheance,
                numeroEcheance,
                montant: montantEcheance,
                dateLimite: dateEcheance,
                statut: echeanceStatut === 'impaye' || echeanceStatut === 'paye' || echeanceStatut === 'en_retard' || echeanceStatut === 'partiel' 
                       ? echeanceStatut : 'impaye'
              } as any);
            } else {
              echeance.montant = montantEcheance;
              echeance.dateLimite = dateEcheance;
              if (echeanceStatut === 'impaye' || echeanceStatut === 'paye' || echeanceStatut === 'en_retard' || echeanceStatut === 'partiel') {
                echeance.statut = echeanceStatut;
              }
              await echeance.save();
            }
            
            // Find or create bordereau only when the export contains bordereau data.
            let bordereau = null;
            if (hasBordereauData) {
              if (bordereauReference) {
                bordereau = await Bordereau.findOne({
                  where: {
                    utilisateurId: utilisateur.id,
                    numeroBordereau: bordereauReference,
                  }
                });
              }
              if (!bordereau) {
                const dateDepot = parseExcelDate(bordereauDateDepotStr);
                const montantBordereau = bordereauMontantStr ? Number(bordereauMontantStr) : null;
                let typeOperationId: number | null = null;
                if (typeOperationLibelle) {
                  const typeOperation = await TypeOperationBordereau.findOne({ where: { libelle: typeOperationLibelle } });
                  typeOperationId = typeOperation?.id || null;
                }
                bordereau = await Bordereau.create({
                  utilisateurId: utilisateur.id,
                  echeanceId: echeance.id,
                  fichier: fichierBordereau || '',
                  numeroBordereau: bordereauReference || null,
                  montant: montantBordereau !== null && Number.isFinite(montantBordereau) ? montantBordereau : null,
                  dateSoumission: dateDepot || undefined,
                  statut: bordereauStatut === 'en_attente' || bordereauStatut === 'valide' || bordereauStatut === 'rejete' ||
                    bordereauStatut === 'en_saisie_comptable' || bordereauStatut === 'traite'
                    ? bordereauStatut : 'en_attente',
                  typeOperationId,
                } as any);
              }
            }
            if (bordereau) {
              // Update existing bordereau
              if (bordereauReference && bordereauReference !== '') bordereau.numeroBordereau = bordereauReference;
              if (bordereauMontantStr && bordereauMontantStr !== '') bordereau.montant = Number(bordereauMontantStr);
              const dateDepot = parseExcelDate(bordereauDateDepotStr);
              if (dateDepot) bordereau.dateSoumission = dateDepot;
              if (bordereauStatut === 'en_attente' || bordereauStatut === 'valide' || bordereauStatut === 'rejete' || 
                 bordereauStatut === 'en_saisie_comptable' || bordereauStatut === 'traite') {
                bordereau.statut = bordereauStatut;
              }
              await bordereau.save();
            }
            
            // Update echeance with payment info if provided
            if (sommePayeeStr && sommePayeeStr !== '') {
              const sommePayee = Number(sommePayeeStr);
              echeance.montantPaye = sommePayee;
              echeance.datePaiement = parseExcelDate(datePaiementStr);
              // Recalculate statut based on payment
              const resteAPayer = (echeance.montant || 0) - sommePayee;
              if (sommePayee === 0) {
                echeance.statut = 'impaye';
              } else if (resteAPayer === 0) {
                echeance.statut = 'paye';
              } else {
                echeance.statut = 'partiel';
              }
              await echeance.save();
            }
            importedFinanceRows++;
          }
          
          imported++;
          results.push({
            type: "apprenant",
            email,
            statut: "succès",
            message: isNewUser ? "Apprenant créé" : "Apprenant mis à jour",
            ...(migrationTempPassword ? { motDePasse: migrationTempPassword } : {}),
          });
          
        } catch (err: any) {
          errors++;
          const email = values[3] || 'unknown';
          results.push({
            type: migrationSection,
            email,
            statut: "erreur",
            message: err instanceof Error ? err.message : String(err),
            ...(migrationTempPassword ? { motDePasse: migrationTempPassword } : {}),
          });
        }
      }

      const importedEmails = new Set(apprenantsData.map(row => normalize(row[3])).filter(Boolean));
      const importedMatricules = new Set(apprenantsData.map(row => normalize(row[0])).filter(Boolean));
      for (const cursusRow of cursusData) {
        const cursusMatricule = normalize(cursusRow[2]);
        const cursusEmail = normalize(cursusRow[13]);
        if ((cursusEmail && importedEmails.has(cursusEmail)) || (cursusMatricule && importedMatricules.has(cursusMatricule))) continue;
        errors++;
        results.push({
          type: "cursus",
          statut: "erreur",
          message: `Ligne de cursus non associée à un apprenant (matricule : ${cursusRow[2] || "absent"}).`,
        });
      }
      for (const financeRow of financeData) {
        const financeEmail = normalize(financeRow[3]);
        const financeMatricule = normalize(financeRow[0]);
        if ((financeEmail && importedEmails.has(financeEmail)) || (financeMatricule && importedMatricules.has(financeMatricule))) continue;
        errors++;
        results.push({
          type: "finance",
          email: financeRow[3],
          statut: "erreur",
          message: `Ligne financière non associée à un apprenant (matricule : ${financeRow[0] || "absent"}).`,
        });
      }

      const assignmentByCourse = new Map<string, { values: string[]; line: number }>();
      const conflictingAssignmentKeys = new Set<string>();
      for (const assignment of enseignantsCoursData) {
        const [coursCode, , , parcoursLabel, , , enseignantEmail, , classeLabel] = assignment.values;
        if (!enseignantEmail) continue;

        const key = [
          normalize(coursCode),
          normalize(parcoursLabel),
        ].join("|");
        const previous = assignmentByCourse.get(key);
        if (previous && normalize(previous.values[6]) !== normalize(enseignantEmail)) {
          if (!conflictingAssignmentKeys.has(key)) {
            errors++;
            results.push({
              type: "affectation",
              ligne: assignment.line,
              statut: "erreur",
              message: `Plusieurs enseignants sont affectés au cours ${coursCode} (${parcoursLabel}).`,
            });
            conflictingAssignmentKeys.add(key);
          }
          continue;
        }
        assignmentByCourse.set(key, assignment);
      }

      const teacherCache = new Map<string, Enseignant | null>();
      for (const [key, assignment] of assignmentByCourse) {
        if (conflictingAssignmentKeys.has(key)) continue;
        const [coursCode, , , parcoursLabel, , , enseignantEmail, , classeLabel] = assignment.values;
        try {
          const parcoursCible = await Parcours.findOne({ where: { titre: parcoursLabel } });
          if (!parcoursCible) throw new Error(`Parcours introuvable : ${parcoursLabel}.`);

          const niveauLabel = inferMigrationNiveauLabel(classeLabel);
          const niveauCours = niveauLabel
            ? await NiveauEtude.findOne({ where: { libelle: niveauLabel } })
            : null;
          const classeCible = classeLabel && niveauCours
            ? await resolveMigrationClass(classeLabel, parcoursCible.id, niveauCours.id)
            : classeLabel
              ? await Classe.findOne({ where: { libelle: classeLabel } })
              : null;
          if (classeLabel && !classeCible) throw new Error(`Classe introuvable : ${classeLabel}.`);

          let cours = classeCible
            ? await Cours.findOne({
              where: { code: coursCode, parcoursId: parcoursCible.id, classeId: classeCible.id },
            })
            : null;
          if (!cours) {
            const courseCandidates = await Cours.findAll({
              where: { code: coursCode, parcoursId: parcoursCible.id },
            });
            cours = courseCandidates.find(candidate =>
              !candidate.classeId || Number(candidate.classeId) === Number(classeCible?.id),
            ) || null;
          }
          if (!cours) throw new Error(`Cours ${coursCode} introuvable dans le parcours ${parcoursLabel}.`);

          const normalizedTeacherEmail = normalize(enseignantEmail);
          let enseignant = teacherCache.get(normalizedTeacherEmail);
          if (enseignant === undefined) {
            enseignant = await resolveEnseignant(enseignantEmail);
            teacherCache.set(normalizedTeacherEmail, enseignant);
          }
          if (!enseignant) throw new Error(`Enseignant introuvable : ${enseignantEmail}.`);

          if (Number(cours.enseignantId) !== Number(enseignant.id)) {
            cours.enseignantId = enseignant.id;
            await cours.save();
          }
          importedTeacherAssignments++;
          results.push({
            type: "affectation",
            ligne: assignment.line,
            code: coursCode,
            statut: "succès",
            message: `Enseignant ${enseignantEmail} affecté au cours ${coursCode}.`,
          });
        } catch (error) {
          errors++;
          results.push({
            type: "affectation",
            ligne: assignment.line,
            code: coursCode,
            statut: "erreur",
            message: error instanceof Error ? error.message : String(error),
          });
        }
      }

      const anneeCache = new Map<string, AnneeAcademique | null>();
      const typeNoteCache = new Map<string, TypeNoteEvaluation | null>();
      const coursCache = new Map<string, Cours[]>();
      const ecueCache = new Map<number, Ecue[]>();
      for (const noteRow of notesData) {
        const [
          matriculeNote, , , emailNote, coursCode, , , , noteStr, coefficientStr, , ,
          anneeLabel, typeNoteLabel, dateSaisieStr, , enseignantEmail, , dateEvaluationStr,
          heureDebutStr, heureFinStr, statutSource,
        ] = noteRow.values;
        if (!noteStr) continue;

        try {
          if ((!emailNote && !matriculeNote) || !coursCode || !anneeLabel || !typeNoteLabel) {
            throw new Error("Email ou matricule, cours, année académique et type de note sont obligatoires.");
          }
          const noteValue = validateNoteValue(noteStr);
          if (noteValue === null) continue;

          const evaluationDate = parseExcelDate(dateEvaluationStr);
          const heureDebut = parseExcelTime(heureDebutStr);
          const heureFin = parseExcelTime(heureFinStr);
          if (!evaluationDate || !heureDebut || !heureFin || heureFin <= heureDebut) {
            throw new Error("Date ou horaires d'évaluation manquants/invalides. Réexportez le classeur avec les métadonnées d'évaluation.");
          }
          const poids = Number(coefficientStr);
          if (!coefficientStr || !Number.isFinite(poids) || poids < 0) {
            throw new Error("Le coefficient de l'évaluation doit être un nombre positif.");
          }

          let utilisateur = emailNote
            ? await Utilisateur.findOne({ where: { email: emailNote } })
            : null;
          if (!utilisateur && matriculeNote) {
            const dossier = await DossierEtudiant.findOne({ where: { matricule: matriculeNote } });
            if (dossier) utilisateur = await Utilisateur.findByPk(dossier.utilisateurId);
          }
          if (!utilisateur || utilisateur.role !== RolesUtilisateur.APPRENANT) {
            throw new Error(`Apprenant introuvable pour la ligne ${noteRow.line}.`);
          }

          const normalizedYear = normalize(anneeLabel);
          let anneeAcademique = anneeCache.get(normalizedYear);
          if (anneeAcademique === undefined) {
            anneeAcademique = await AnneeAcademique.findOne({ where: { libelle: anneeLabel } });
            anneeCache.set(normalizedYear, anneeAcademique);
          }
          if (!anneeAcademique) throw new Error(`Année académique introuvable : ${anneeLabel}.`);

          const normalizedType = normalize(typeNoteLabel);
          let typeNote = typeNoteCache.get(normalizedType);
          if (typeNote === undefined) {
            const availableTypes = await TypeNoteEvaluation.findAll();
            typeNote = availableTypes.find(candidate => normalize(candidate.libelle) === normalizedType) || null;
            typeNoteCache.set(normalizedType, typeNote);
          }
          if (!typeNote) throw new Error(`Type d'évaluation introuvable : ${typeNoteLabel}.`);

          const courseKey = normalize(coursCode);
          let courseCandidates = coursCache.get(courseKey);
          if (!courseCandidates) {
            courseCandidates = await Cours.findAll({ where: { code: coursCode } });
            coursCache.set(courseKey, courseCandidates);
          }
          if (courseCandidates.length === 0) throw new Error(`Cours introuvable : ${coursCode}.`);

          const cursusListForStudent = await CursusApprenant.findAll({
            where: { utilisateurId: utilisateur.id, anneeAcademiqueId: anneeAcademique.id },
          });
          const matches = courseCandidates.flatMap(cours => cursusListForStudent
            .filter(cursus => Number(cursus.parcoursId) === Number(cours.parcoursId))
            .map(cursus => ({ cours, cursus })));
          if (matches.length === 0) {
            throw new Error(`Le cours ${coursCode} n'est pas rattaché au parcours de ${emailNote || matriculeNote} pour l'année ${anneeLabel}.`);
          }
          if (matches.length > 1) {
            throw new Error(`Impossible d'associer sans ambiguïté le cours ${coursCode} au cursus de ${emailNote || matriculeNote}.`);
          }
          const { cours, cursus } = matches[0];

          let enseignant: Enseignant | null = null;
          if (enseignantEmail) {
            const normalizedTeacherEmail = normalize(enseignantEmail);
            enseignant = teacherCache.get(normalizedTeacherEmail) || null;
            if (!enseignant) {
              enseignant = await resolveEnseignant(enseignantEmail);
              teacherCache.set(normalizedTeacherEmail, enseignant);
            }
          }
          if (!enseignant && cours.enseignantId) {
            enseignant = await Enseignant.findByPk(cours.enseignantId);
          }
          if (enseignantEmail && !enseignant) {
            throw new Error(`Enseignant introuvable pour l'évaluation du cours ${coursCode} : ${enseignantEmail}.`);
          }

          let ecues = ecueCache.get(Number(cours.id));
          if (!ecues) {
            ecues = await Ecue.findAll({
              where: { coursId: cours.id },
              attributes: ['id', 'enseignantId']
            });
            ecueCache.set(Number(cours.id), ecues);
          }
          const ecuesAffectesAuProf = enseignant
            ? ecues.filter(ecue => Number(ecue.enseignantId) === Number(enseignant!.id))
            : [];
          const ecue = ecues.length === 1
            ? ecues[0]
            : ecuesAffectesAuProf.length === 1 ? ecuesAffectesAuProf[0] : null;
          if (!ecue) {
            throw new Error(
              ecues.length === 0
                ? `Aucun ECUE n'est associé au cours ${coursCode}.`
                : `Impossible d'identifier l'ECUE pour le cours ${coursCode}; une seule affectation d'enseignant doit correspondre.`
            );
          }

          const sequelize = DatabaseConnection.getInstance().sequelize;
          const noteImportResult = await sequelize.transaction(async transaction => {
            let evaluationMetadataMismatch = false;
            let evaluation = await ListeNoteEvaluation.findOne({
              where: {
                coursId: cours.id,
                ecueId: ecue.id,
                typeNoteEvaluationId: typeNote!.id,
                anneeAcademiqueId: anneeAcademique!.id,
              },
              transaction,
              lock: transaction.LOCK.UPDATE,
            });
            if (!evaluation) {
              const isExam = String(typeNote!.categorie || "").toLowerCase() === "examen"
                || normalize(typeNote!.libelle).includes("examen");
              const evaluationDateLimit = isExam
                ? new Date(evaluationDate.getTime())
                : null;
              if (evaluationDateLimit) evaluationDateLimit.setDate(evaluationDateLimit.getDate() + 14);
              evaluation = await ListeNoteEvaluation.create({
                coursId: cours.id,
                ecueId: ecue.id,
                typeNoteEvaluationId: typeNote!.id,
                anneeAcademiqueId: anneeAcademique!.id,
                enseignantId: enseignant?.id || null,
                date: evaluationDate,
                dateLimiteSaisie: evaluationDateLimit,
                heureDebut,
                heureFin,
                poidsTypeNoteEvaluation: poids,
              } as any, { transaction });
            } else {
              const existingDate = evaluation.date ? parseExcelDate(String(evaluation.date)) : null;
              const existingStart = parseExcelTime(String(evaluation.heureDebut));
              const existingEnd = parseExcelTime(String(evaluation.heureFin));
              evaluationMetadataMismatch = Boolean(
                !existingDate ||
                existingDate.toISOString().slice(0, 10) !== evaluationDate.toISOString().slice(0, 10) ||
                existingStart !== heureDebut ||
                existingEnd !== heureFin ||
                Number(evaluation.poidsTypeNoteEvaluation) !== poids ||
                Number(evaluation.ecueId || 0) !== Number(ecue.id) ||
                Number(evaluation.enseignantId || 0) !== Number(enseignant?.id || 0),
              );
            }

            let participant = await CoursParticipant.findOne({
              where: { utilisateurId: utilisateur!.id, coursId: cours.id },
              transaction,
              lock: transaction.LOCK.UPDATE,
            });
            if (!participant) {
              participant = await CoursParticipant.create({
                utilisateurId: utilisateur!.id,
                coursId: cours.id,
                cursusApprenantId: cursus.id,
              }, { transaction });
            } else if (Number(participant.cursusApprenantId) !== Number(cursus.id)) {
              throw new Error(`L'inscription existante au cours ${coursCode} appartient à un autre cursus; aucune donnée n'a été remplacée.`);
            }

            const existingNote = await NoteEvaluation.findOne({
              where: {
                listeNoteEvaluationId: evaluation!.id,
                coursParticipantId: participant.id,
              },
              transaction,
              lock: transaction.LOCK.UPDATE,
            });
            if (existingNote) {
              if (existingNote.note === null || Number(existingNote.note) !== noteValue) {
                throw new Error(`Une note différente existe déjà pour ${emailNote || matriculeNote} / ${coursCode}; aucune donnée existante n'a été remplacée.`);
              }
              return { imported: false, existing: true, published: false, evaluationMetadataMismatch };
            }

            const dateSaisie = parseExcelDate(dateSaisieStr);
            const noteEvaluation = await NoteEvaluation.create({
              listeNoteEvaluationId: evaluation!.id,
              coursParticipantId: participant.id,
              note: noteValue,
              statut: "brouillon",
              ...(dateSaisie ? { createdAt: dateSaisie } : {}),
            } as any, { transaction });
            await AuditNote.create({
              noteEvaluationId: noteEvaluation.id,
              ancienneNote: null,
              nouvelleNote: noteValue,
              modifiePar: req.utilisateurId!,
              motif: "Import migration Excel",
            }, { transaction });

            return {
              imported: true,
              existing: false,
              published: normalize(statutSource) === "publie",
              evaluationMetadataMismatch,
            };
          });
          const evaluationMetadataWarning = noteImportResult.evaluationMetadataMismatch
            ? " Métadonnées de l'évaluation déjà existante conservées (elles diffèrent du classeur)."
            : "";
          if (noteImportResult.imported) {
            importedNotes++;
            if (noteImportResult.published) publishedNotesAsDraft++;
            results.push({
              type: "note",
              ligne: noteRow.line,
              email: emailNote,
              code: coursCode,
              statut: "succès",
              message: `${noteImportResult.published
                ? "Note importée en brouillon; elle devra être republiée manuellement."
                : "Note importée en brouillon."}${evaluationMetadataWarning}`,
            });
          } else {
            existingNotes++;
            results.push({
              type: "note",
              ligne: noteRow.line,
              email: emailNote,
              code: coursCode,
              statut: "succès",
              message: `Note déjà présente; aucune modification effectuée.${evaluationMetadataWarning}`,
            });
          }
        } catch (error) {
          errors++;
          results.push({
            type: "note",
            ligne: noteRow.line,
            email: emailNote,
            code: coursCode,
            statut: "erreur",
            message: error instanceof Error ? error.message : String(error),
          });
        }
      }
      
      return res.status(200).json({ 
        success: imported > 0 || importedNotes > 0 || importedTeacherAssignments > 0 || errors === 0,
        message: errors > 0
          ? "Import terminé avec des erreurs sur certaines lignes."
          : "Import terminé.",
        importedCount: imported, 
        importedNotesCount: importedNotes,
        existingNotesCount: existingNotes,
        importedTeacherAssignmentsCount: importedTeacherAssignments,
        publishedNotesAsDraftCount: publishedNotesAsDraft,
        migrationSummary: {
          apprenants: {
            total: apprenantsData.length,
            imported,
            errors: results.filter(result => result.type === "apprenant" && result.statut === "erreur").length,
          },
          cursus: {
            total: cursusData.length,
            imported: importedCursus,
            errors: results.filter(result => result.type === "cursus" && result.statut === "erreur").length,
          },
          finances: {
            total: financeData.filter(row =>
              [10, 11, 12, 14, 15, 16, 17, 19, 28].some(index => Boolean(row[index])),
            ).length,
            imported: importedFinanceRows,
            errors: results.filter(result => result.type === "finance" && result.statut === "erreur").length,
          },
          notes: {
            total: notesData.filter(row => Boolean(row.values[8])).length,
            imported: importedNotes,
            alreadyPresent: existingNotes,
            errors: results.filter(result => result.type === "note" && result.statut === "erreur").length,
          },
          affectations: {
            total: assignmentByCourse.size,
            imported: importedTeacherAssignments,
            errors: results.filter(result => result.type === "affectation" && result.statut === "erreur").length,
          },
        },
        errorCount: errors, 
        details: results 
      });
      
    } catch (error: any) {
      console.error("Erreur import migration complet:", error);
      return res.status(500).json({ success: false, message: error.message });
    } finally {
      fs.unlink(filePath, (unlinkError) => {
        if (unlinkError) console.error("Erreur suppression du fichier temporaire de migration:", unlinkError);
      });
    }
  }

  /**
   * GET /excel/apprenants/export
   */
  static async exportApprenants(req: Request, res: Response): Promise<Response> {
    try {
      const apprenants = await Apprenant.findAll({
        include: [
          { association: Apprenant.associations.utilisateur },
          {
            association: Apprenant.associations.identite,
            attributes: ["nationalite", "situationMatrimoniale", "etatPhysique"],
          },
        ],
      });

      const wb = new ExcelJS.Workbook();
      wb.creator = "EasyEcole";
      const ws = wb.addWorksheet(sanitizeSheetName("Apprenants"));

      ws.columns = [
        { header: "Nom", key: "nom", width: 18 },
        { header: "Prénoms", key: "prenoms", width: 22 },
        { header: "Email", key: "email", width: 28 },
        { header: "Identifiant", key: "identifiant", width: 16 },
        { header: "Contact", key: "contact", width: 16 },
        { header: "Date naissance", key: "dateNaissance", width: 18 },
        { header: "Lieu naissance", key: "lieuNaissance", width: 18 },
        { header: "Nationalité", key: "nationalite", width: 16 },
        { header: "Situation matrimoniale", key: "situationMatrimoniale", width: 22 },
      ];

      applyHeaderStyle(ws.getRow(1));

      apprenants.forEach((a) => {
        const u = a.utilisateur;
        if (!u) return;
        const identite = (a as any).identite;
        const row = ws.addRow({
          nom: u.nom,
          prenoms: u.prenoms,
          email: u.email,
          identifiant: u.identifiant,
          contact: u.contact,
          dateNaissance: a.dateNaissance ? new Date(a.dateNaissance).toLocaleDateString("fr-FR") : "",
          lieuNaissance: a.lieuNaissance,
          nationalite: identite?.nationalite ?? "",
          situationMatrimoniale: identite?.situationMatrimoniale ?? "",
        });
        applyDataStyle(row);
      });

      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", "attachment; filename=\"apprenants.xlsx\"");
      await wb.xlsx.write(res);
      return res.status(200).end();
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  // ========================================================================
  //  APPRENANTS (ÉTUDIANTS) — Export filtré (Lot C)
  // ========================================================================

  /**
   * GET /excel/apprenants/export/filtres
   * Exporte les apprenants (étudiants) avec filtres :
   *   parcoursId, filiereId (alias de parcoursId), anneeAcademiqueId,
   *   salleId, niveauId, classeId.
   * NB : la « filière » n'a pas de modèle dédié dans EasyEcole — elle est
   * portée par Parcours. filiereId est donc traité comme parcoursId.
   */
  static async exportApprenantsFiltres(req: Request, res: Response): Promise<Response> {
    try {
      const { parcoursId, filiereId, anneeAcademiqueId, salleId, niveauId, classeId } = req.query as Record<string, string>;

      // « Filière » = Parcours dans ce modèle (pas de modèle Filiere dédié)
      const parcoursIdFinal = parseIntParam(parcoursId ?? filiereId);
      const anneeIdFinal = parseIntParam(anneeAcademiqueId);
      const niveauIdFinal = parseIntParam(niveauId);
      const classeIdFinal = parseIntParam(classeId);
      const salleIdFinal = parseIntParam(salleId);

      const where: Record<string, any> = {};
      if (parcoursIdFinal) where.parcoursId = parcoursIdFinal;
      if (anneeIdFinal) where.anneeAcademiqueId = anneeIdFinal;
      if (niveauIdFinal) where.niveauEtudeId = niveauIdFinal;
      if (classeIdFinal) where.classeId = classeIdFinal;

      // Filtre salle : une salle est rattachée à une classe (et/ou un parcours)
      if (salleIdFinal) {
        const salle = await SalleDeClasse.findByPk(salleIdFinal);
        if (!salle) return res.status(400).json({ success: false, message: "Salle introuvable" });
        if (salle.classeId) {
          where.classeId = salle.classeId;
        } else if (salle.parcoursId) {
          where.parcoursId = salle.parcoursId;
        }
      }

      const cursusList = await CursusApprenant.findAll({
        where: where as any,
        include: [
          { association: CursusApprenant.associations.utilisateur },
          { association: CursusApprenant.associations.parcours, attributes: ["id", "titre"] },
          { association: CursusApprenant.associations.classe, attributes: ["id", "libelle"] },
          { association: CursusApprenant.associations.niveauEtude, attributes: ["id", "libelle"] },
          { association: CursusApprenant.associations.anneeAcademique, attributes: ["id", "libelle"] },
        ],
      } as any);

      // Dossiers étudiants (matricule / statut dossier)
      const userIds = cursusList.map((c) => (c as any).utilisateurId).filter(Boolean);
      const dossiers = userIds.length
        ? await DossierEtudiant.findAll({ where: { utilisateurId: { [Op.in]: userIds } } as any })
        : [];
      const dossierByUserId = new Map(dossiers.map((d) => [d.utilisateurId, d] as [number, DossierEtudiant]));

      // Charger les Apprenants avec toutes leurs associations pour l'export complet
      const apprenants = userIds.length
        ? await Apprenant.findAll({
            where: { utilisateurId: { [Op.in]: userIds } } as any,
            include: [
              { association: Apprenant.associations.utilisateur },
              { association: Apprenant.associations.adresse },
              { association: Apprenant.associations.informationsParents },
              { association: Apprenant.associations.personnePrevenir },
              { association: Apprenant.associations.informationsSalarie },
            ],
          } as any)
        : [];
      const apprenantByUserId = new Map(apprenants.map((a: any) => [a.utilisateurId, a] as [number, Apprenant]));

      // Salles associées aux classes des apprenants (une classe peut avoir plusieurs salles)
      const classeIds = [...new Set(cursusList.map((c) => (c as any).classeId).filter(Boolean))];
      const salles = classeIds.length
        ? await SalleDeClasse.findAll({ where: { classeId: { [Op.in]: classeIds } } as any, attributes: ["id", "libelle", "classeId"] })
        : [];
      const sallesByClasseId = new Map<number, string[]>();
      salles.forEach((s) => {
        if (!s.classeId) return;
        const arr = sallesByClasseId.get(s.classeId) ?? [];
        arr.push(s.libelle);
        sallesByClasseId.set(s.classeId, arr);
      });

      const wb = new ExcelJS.Workbook();
      wb.creator = "EasyEcole";
      const ws = wb.addWorksheet(sanitizeSheetName("Apprenants"));

      // ws.columns : 13 colonnes existantes + 23 nouvelles colonnes = 36 colonnes au total
      ws.columns = [
        // --- 13 colonnes existantes ---
        { header: "Matricule", key: "matricule", width: 18 },
        { header: "Nom", key: "nom", width: 20 },
        { header: "Prénoms", key: "prenoms", width: 24 },
        { header: "Email", key: "email", width: 28 },
        { header: "Téléphone", key: "telephone", width: 18 },
        { header: "Sexe", key: "sexe", width: 8 },
        { header: "Parcours", key: "parcours", width: 26 },
        { header: "Filière", key: "filiere", width: 26 },
        { header: "Classe", key: "classe", width: 18 },
        { header: "Niveau", key: "niveau", width: 16 },
        { header: "Promotion (année académique)", key: "promotion", width: 24 },
        { header: "Salle", key: "salle", width: 20 },
        { header: "Statut dossier", key: "statutDossier", width: 16 },
        // --- Nouvelles colonnes (Apprenant) ---
        { header: "Date naissance", key: "dateNaissance", width: 18 },
        { header: "Lieu naissance", key: "lieuNaissance", width: 18 },
        { header: "Nationalité", key: "nationalite", width: 18 },
        { header: "Type pièce identité", key: "typePieceIdentite", width: 20 },
        { header: "Numéro pièce", key: "numeroPiece", width: 20 },
        { header: "Statut handicap", key: "statutHandicap", width: 14 },
        { header: "Nature handicap", key: "natureHandicap", width: 22 },
        { header: "Année obtention Bac", key: "anneeObtentionBac", width: 18 },
        { header: "Série Bac", key: "serieBac", width: 18 },
        { header: "Photo", key: "photo", width: 20 },
        { header: "QR Code", key: "qrCode", width: 20 },
        // --- Nouvelles colonnes (Adresse) ---
        { header: "Boîte postale", key: "boitePostale", width: 20 },
        { header: "Quartier", key: "quartier", width: 20 },
        { header: "Ville", key: "ville", width: 20 },
        { header: "Pays", key: "pays", width: 20 },
        { header: "Tél domicile", key: "telDomicile", width: 18 },
        // --- Nouvelles colonnes (Parents) ---
        { header: "Nom Père", key: "nomPere", width: 22 },
        { header: "Profession Père", key: "professionPere", width: 24 },
        { header: "Nom Mère", key: "nomMere", width: 22 },
        { header: "Profession Mère", key: "professionMere", width: 24 },
        // --- Nouvelles colonnes (Personne à prévenir) ---
        { header: "Nom personne prévenir", key: "nomPersonnePrevenir", width: 24 },
        { header: "Tél personne prévenir", key: "telPersonnePrevenir", width: 20 },
        // --- Nouvelles colonnes (Salarié) ---
        { header: "Est salarié", key: "estSalarie", width: 14 },
        { header: "Profession", key: "professionSalarie", width: 24 },
      ];

      applyHeaderStyle(ws.getRow(1));

      cursusList.forEach((c: any) => {
        const u = c.utilisateur;
        const dossier = dossierByUserId.get(c.utilisateurId);
        const apprenant = apprenantByUserId.get(c.utilisateurId);
        const parcoursTitre = c.parcours?.titre ?? c.intituleParcours ?? "";
        const sallesClasse = sallesByClasseId.get(c.classeId) ?? [];

        // Données adresse
        const adresse = apprenant?.adresse;
        // Données parents
        const infosParents = apprenant?.informationsParents;
        // Données personne à prévenir
        const personnePrevenir = apprenant?.personnePrevenir;
        // Données salarié
        const infoSalarie = apprenant?.informationsSalarie;

        const row = ws.addRow({
          // Colonnes existantes (13)
          matricule: dossier?.matricule ?? "",
          nom: u?.nom ?? "",
          prenoms: u?.prenoms ?? "",
          email: u?.email ?? "",
          telephone: u?.contact ?? "",
          sexe: apprenant?.sexe ?? "", // CORRIGÉ : rempli depuis Apprenant.sexe
          parcours: parcoursTitre,
          filiere: parcoursTitre,
          classe: c.classe?.libelle ?? "",
          niveau: c.niveauEtude?.libelle ?? "",
          promotion: c.anneeAcademique?.libelle ?? "",
          salle: sallesClasse.join(", "),
          statutDossier: dossier?.statut ?? "",
          // Nouvelles colonnes Apprenant
          dateNaissance: apprenant?.dateNaissance ? new Date(apprenant.dateNaissance).toLocaleDateString("fr-FR") : "",
          lieuNaissance: apprenant?.lieuNaissance ?? "",
          nationalite: apprenant?.nationalite ?? "",
          typePieceIdentite: apprenant?.typePieceIdentite ?? "",
          numeroPiece: apprenant?.numeroPiece ?? "",
          statutHandicap: apprenant?.statutHandicap ? (apprenant.statutHandicap ? "Oui" : "Non") : "",
          natureHandicap: apprenant?.natureHandicap ?? "",
          anneeObtentionBac: apprenant?.anneeObtentionBac ?? "",
          serieBac: apprenant?.serieBac ?? "",
          photo: apprenant?.photo ?? "",
          qrCode: apprenant?.qrCode ?? "",
          // Nouvelles colonnes Adresse
          boitePostale: adresse?.boitePostale ?? "",
          quartier: adresse?.quartier ?? "",
          ville: adresse?.ville ?? "",
          pays: adresse?.pays ?? "",
          telDomicile: adresse?.telDomicile ?? "",
          // Nouvelles colonnes Parents
          nomPere: infosParents?.nomPrenomsPere ?? "",
          professionPere: infosParents?.professionPere ?? "",
          nomMere: infosParents?.nomPrenomsMere ?? "",
          professionMere: infosParents?.professionMere ?? "",
          // Nouvelles colonnes Personne à prévenir
          nomPersonnePrevenir: personnePrevenir ? `${personnePrevenir.nom} ${personnePrevenir.prenoms}`.trim() : "",
          telPersonnePrevenir: personnePrevenir?.telMobile ?? "",
          // Nouvelles colonnes Salarié
          estSalarie: infoSalarie?.estSalarie ? (infoSalarie.estSalarie ? "Oui" : "Non") : "",
          professionSalarie: infoSalarie?.profession ?? "",
        });
        applyDataStyle(row);
      });

      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", "attachment; filename=\"apprenants_filtres.xlsx\"");
      await wb.xlsx.write(res);
      return res.status(200).end();
    } catch (error: any) {
      console.error("Erreur export apprenants filtré:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  // ========================================================================
  //  APPRENANTS (ÉTUDIANTS) — Export Migration Complet
  // ========================================================================

  /**
   * GET /excel/apprenants/export/migration
   * Export complet des apprenants pour migration avec plusieurs feuilles :
   *   - Identité : toutes les 36 colonnes (données personnelles, adresse, parents, etc.)
   *   - Cursus : parcours, niveau, classe, année académique
   *   - Finance : dossiers, échéances, paiements
   */
  static async exportApprenantsComplet(req: Request, res: Response): Promise<Response> {
    try {
      // --- Charger tous les apprenants avec leurs associations ---
      const apprenants = await Apprenant.findAll({
        include: [
          { association: Apprenant.associations.utilisateur },
          { association: Apprenant.associations.adresse },
          { association: Apprenant.associations.informationsParents },
          { association: Apprenant.associations.personnePrevenir },
          { association: Apprenant.associations.informationsSalarie },
          { association: Apprenant.associations.identite },
        ],
      } as any);

      const userIds = apprenants.map((a: any) => a.utilisateurId).filter(Boolean);
      const dossiers = userIds.length
        ? await DossierEtudiant.findAll({ where: { utilisateurId: { [Op.in]: userIds } } as any })
        : [];
      const dossierByUserId = new Map(dossiers.map((d) => [d.utilisateurId, d] as [number, DossierEtudiant]));

      // Charger les cursus pour la feuille Cursus
      const cursusList = await CursusApprenant.findAll({
        include: [
          { association: CursusApprenant.associations.utilisateur },
          { association: CursusApprenant.associations.parcours, attributes: ["id", "titre"] },
          { association: CursusApprenant.associations.classe, attributes: ["id", "libelle"] },
          { association: CursusApprenant.associations.niveauEtude, attributes: ["id", "libelle"] },
          { association: CursusApprenant.associations.anneeAcademique, attributes: ["id", "libelle"] },
          { association: CursusApprenant.associations.etablissement, attributes: ["id", "nom"] },
          {
            association: CursusApprenant.associations.demandeInscription,
            include: [
              {
                association: DemandeInscription.associations.session,
                include: [
                  { association: Session.associations.anneeAcademique, attributes: ["id", "libelle"] },
                ],
              },
            ],
          },
        ],
      } as any);

      const wb = new ExcelJS.Workbook();
      wb.creator = "EasyEcole";

      // ====================================================================
      //  FEUILLE 1 : Identité (36 colonnes)
      // ====================================================================
      const wsIdentite = wb.addWorksheet(sanitizeSheetName("Identité"));

      const identiteColumns = [
        // Colonnes existantes (13)
        { header: "Matricule", key: "matricule", width: 18 },
        { header: "Nom", key: "nom", width: 20 },
        { header: "Prénoms", key: "prenoms", width: 24 },
        { header: "Email", key: "email", width: 28 },
        { header: "Téléphone", key: "telephone", width: 18 },
        { header: "Sexe", key: "sexe", width: 8 },
        { header: "Parcours", key: "parcours", width: 26 },
        { header: "Filière", key: "filiere", width: 26 },
        { header: "Classe", key: "classe", width: 18 },
        { header: "Niveau", key: "niveau", width: 16 },
        { header: "Promotion (année académique)", key: "promotion", width: 24 },
        { header: "Salle", key: "salle", width: 20 },
        { header: "Statut dossier", key: "statutDossier", width: 16 },
        // Nouvelles colonnes (Apprenant)
        { header: "Date naissance", key: "dateNaissance", width: 18 },
        { header: "Lieu naissance", key: "lieuNaissance", width: 18 },
        { header: "Nationalité", key: "nationalite", width: 18 },
        { header: "Type pièce identité", key: "typePieceIdentite", width: 20 },
        { header: "Numéro pièce", key: "numeroPiece", width: 20 },
        { header: "Statut handicap", key: "statutHandicap", width: 14 },
        { header: "Nature handicap", key: "natureHandicap", width: 22 },
        { header: "Année obtention Bac", key: "anneeObtentionBac", width: 18 },
        { header: "Série Bac", key: "serieBac", width: 18 },
        { header: "Photo", key: "photo", width: 20 },
        { header: "QR Code", key: "qrCode", width: 20 },
        // Nouvelles colonnes (Adresse)
        { header: "Boîte postale", key: "boitePostale", width: 20 },
        { header: "Quartier", key: "quartier", width: 20 },
        { header: "Ville", key: "ville", width: 20 },
        { header: "Pays", key: "pays", width: 20 },
        { header: "Tél domicile", key: "telDomicile", width: 18 },
        // Nouvelles colonnes (Parents)
        { header: "Nom Père", key: "nomPere", width: 22 },
        { header: "Profession Père", key: "professionPere", width: 24 },
        { header: "Nom Mère", key: "nomMere", width: 22 },
        { header: "Profession Mère", key: "professionMere", width: 24 },
        // Nouvelles colonnes (Personne à prévenir)
        { header: "Nom personne prévenir", key: "nomPersonnePrevenir", width: 24 },
        { header: "Tél personne prévenir", key: "telPersonnePrevenir", width: 20 },
        // Nouvelles colonnes (Salarié)
        { header: "Est salarié", key: "estSalarie", width: 14 },
        { header: "Profession", key: "professionSalarie", width: 24 },
      ];

      wsIdentite.columns = identiteColumns;
      applyHeaderStyle(wsIdentite.getRow(1));

      apprenants.forEach((a: any) => {
        const u = a.utilisateur;
        const dossier = dossierByUserId.get(a.utilisateurId);
        const adresse = a.adresse;
        const infosParents = a.informationsParents;
        const personnePrevenir = a.personnePrevenir;
        const infoSalarie = a.informationsSalarie;
        // Trouver le cursus correspondant
        const cursus = cursusList.find((c: any) => c.utilisateurId === a.utilisateurId);
        const parcoursTitre = cursus?.parcours?.titre ?? cursus?.intituleParcours ?? "";
        const sallesClasse = cursus?.classe ? [cursus.classe.libelle] : [];

        wsIdentite.addRow({
          // Existantes (13)
          matricule: dossier?.matricule ?? "",
          nom: u?.nom ?? "",
          prenoms: u?.prenoms ?? "",
          email: u?.email ?? "",
          telephone: u?.contact ?? "",
          sexe: a.sexe ?? "",
          parcours: parcoursTitre,
          filiere: parcoursTitre,
          classe: cursus?.classe?.libelle ?? "",
          niveau: cursus?.niveauEtude?.libelle ?? "",
          promotion: cursus?.anneeAcademique?.libelle ?? "",
          salle: sallesClasse.join(", "),
          statutDossier: dossier?.statut ?? "",
          // Nouvelles (Apprenant)
          dateNaissance: a.dateNaissance ? new Date(a.dateNaissance).toLocaleDateString("fr-FR") : "",
          lieuNaissance: a.lieuNaissance ?? "",
          nationalite: a.nationalite ?? "",
          typePieceIdentite: a.typePieceIdentite ?? "",
          numeroPiece: a.numeroPiece ?? "",
          statutHandicap: a.statutHandicap ? "Oui" : "Non",
          natureHandicap: a.natureHandicap ?? "",
          anneeObtentionBac: a.anneeObtentionBac ?? "",
          serieBac: a.serieBac ?? "",
          photo: a.photo ?? "",
          qrCode: a.qrCode ?? "",
          // Nouvelles (Adresse)
          boitePostale: adresse?.boitePostale ?? "",
          quartier: adresse?.quartier ?? "",
          ville: adresse?.ville ?? "",
          pays: adresse?.pays ?? "",
          telDomicile: adresse?.telDomicile ?? "",
          // Nouvelles (Parents)
          nomPere: infosParents?.nomPrenomsPere ?? "",
          professionPere: infosParents?.professionPere ?? "",
          nomMere: infosParents?.nomPrenomsMere ?? "",
          professionMere: infosParents?.professionMere ?? "",
          // Nouvelles (Personne à prévenir)
          nomPersonnePrevenir: personnePrevenir ? `${personnePrevenir.nom} ${personnePrevenir.prenoms}`.trim() : "",
          telPersonnePrevenir: personnePrevenir?.telMobile ?? "",
          // Nouvelles (Salarié)
          estSalarie: infoSalarie?.estSalarie ? "Oui" : "Non",
          professionSalarie: infoSalarie?.profession ?? "",
        });
        applyDataStyle(wsIdentite.getRow(wsIdentite.rowCount));
      });

      // ====================================================================
      //  FEUILLE 2 : Cursus
      // ====================================================================
      const wsCursus = wb.addWorksheet(sanitizeSheetName("Cursus"));
      wsCursus.columns = [
        { header: "CursusApprenantId", key: "cursusApprenantId", width: 18 },
        { header: "UtilisateurId", key: "utilisateurId", width: 14 },
        { header: "Matricule", key: "matricule", width: 18 },
        { header: "ParcoursId", key: "parcoursId", width: 14 },
        { header: "Parcours titre", key: "parcoursTitre", width: 26 },
        { header: "NiveauId", key: "niveauId", width: 14 },
        { header: "ClasseId", key: "classeId", width: 14 },
        { header: "Classe libellé", key: "classeLibelle", width: 24 },
        { header: "Année académiqueId", key: "anneeAcademiqueId", width: 16 },
        { header: "Année libellé", key: "anneeLibelle", width: 24 },
        { header: "EtablissementId", key: "etablissementId", width: 16 },
        { header: "Statut étudiant", key: "statutEtudiant", width: 16 },
        { header: "Période", key: "periode", width: 14 },
        { header: "Email", key: "email", width: 28 },
        { header: "Niveau libellé", key: "niveauLibelle", width: 22 },
      ];
      applyHeaderStyle(wsCursus.getRow(1));

      cursusList.forEach((c: any) => {
        const a = apprenants.find((a: any) => a.utilisateurId === c.utilisateurId);
        wsCursus.addRow({
          cursusApprenantId: c.id,
          utilisateurId: c.utilisateurId,
          matricule: dossierByUserId.get(c.utilisateurId)?.matricule ?? "",
          parcoursId: c.parcoursId ?? "",
          parcoursTitre: c.parcours?.titre ?? c.intituleParcours ?? "",
          niveauId: c.niveauEtudeId ?? "",
          classeId: c.classeId ?? "",
          classeLibelle: c.classe?.libelle ?? "",
          anneeAcademiqueId: c.anneeAcademiqueId ?? "",
          anneeLibelle: c.anneeAcademique?.libelle ?? "",
          etablissementId: c.etablissementId ?? "",
          statutEtudiant: a?.statutEtudiant ?? "",
          periode: a?.periode ?? "",
          email: c.utilisateur?.email ?? a?.utilisateur?.email ?? "",
          niveauLibelle: c.niveauEtude?.libelle ?? "",
        });
        applyDataStyle(wsCursus.getRow(wsCursus.rowCount));
      });

      // Charger les Dossiers avec Échéances -> Bordereaux -> TypeOperationBordereau
      const dossiersWithDetails = await DossierEtudiant.findAll({
        where: { utilisateurId: { [Op.in]: userIds } } as any,
        include: [
          {
            association: DossierEtudiant.associations.echeances as any,
            include: [
              {
                association: Echeance.associations.bordereaux as any,
                include: [
                  { association: Bordereau.associations.typeOperation as any, attributes: ["id", "libelle"] },
                ],
              },
            ],
          },
        ],
      } as any);
      const dossierById = new Map(dossiersWithDetails.map((d: any) => [d.id, d] as [number, DossierEtudiant]));

      // ====================================================================
      //  FEUILLE 3 : Finance (enrichie)
      // ====================================================================
      const wsFinance = wb.addWorksheet(sanitizeSheetName("Finance"));
      wsFinance.columns = [
        // --- Identification ---
        { header: "Matricule", key: "matricule", width: 18 },
        { header: "Nom", key: "nom", width: 20 },
        { header: "Prénoms", key: "prenoms", width: 24 },
        { header: "Email", key: "email", width: 28 },
        // --- Session ---
        { header: "Session ID", key: "sessionId", width: 14 },
        { header: "Session Libellé", key: "sessionLibelle", width: 24 },
        { header: "Année Académique", key: "anneeAcademique", width: 22 },
        { header: "Semestre", key: "semestre", width: 14 },
        // --- Dossier / Échéance ---
        { header: "DossierEtudiant ID", key: "dossierEtudiantId", width: 18 },
        { header: "Echeance ID", key: "echeanceId", width: 14 },
        { header: "Echeance Montant", key: "echeanceMontant", width: 16 },
        { header: "Echeance Date", key: "echeanceDate", width: 18 },
        { header: "Echeance Statut", key: "echeanceStatut", width: 16 },
        // --- Bordereau ---
        { header: "Bordereau ID", key: "bordereauId", width: 16 },
        { header: "Bordereau Référence", key: "bordereauReference", width: 22 },
        { header: "Bordereau Montant", key: "bordereauMontant", width: 16 },
        { header: "Bordereau Date Dépôt", key: "bordereauDateDepot", width: 18 },
        { header: "Bordereau Statut", key: "bordereauStatut", width: 16 },
        { header: "Type Opération Bordereau", key: "typeOperationLibelle", width: 26 },
        // --- Paiement ---
        { header: "Somme Payée", key: "sommePayee", width: 16 },
        { header: "Reste à Payer", key: "resteAPayer", width: 18 },
        { header: "Date Paiement", key: "datePaiement", width: 18 },
        { header: "Frais de scolarité dossier", key: "fraisScolarite", width: 22 },
        { header: "Mode de paiement dossier", key: "modePaiement", width: 22 },
        { header: "Nombre de mensualités dossier", key: "nbMensualites", width: 28 },
        { header: "Démarrage parcours dossier", key: "demarrageParcours", width: 24 },
        { header: "Type échéance", key: "typeEcheance", width: 18 },
        { header: "Numéro échéance", key: "numeroEcheance", width: 18 },
        { header: "Fichier bordereau", key: "fichierBordereau", width: 30 },
      ];
      applyHeaderStyle(wsFinance.getRow(1));

      // Populate Finance data: one row per Echeance (with its Bordereaux)
      apprenants.forEach((a: any) => {
        const u = a.utilisateur;
        const cursus = cursusList.find((c: any) => c.utilisateurId === a.utilisateurId);
        const dossier = dossierByUserId.get(a.utilisateurId);
        const dossierDetails = dossier ? dossierById.get(dossier.id) : undefined;

        // Session info from CursusApprenant -> DemandeInscription -> Session -> AnneeAcademique
        const demandeInscription = cursus?.demandeInscription;
        const session = demandeInscription?.session;
        const anneeAcademique = session?.anneeAcademique;

        const nom = u?.nom ?? "";
        const prenoms = u?.prenoms ?? "";
        const email = u?.email ?? "";
        const matricule = dossier?.matricule ?? "";

        // If no dossier/echeances, still emit one row with empty finance data
        if (!dossierDetails || !dossierDetails.echeances || dossierDetails.echeances.length === 0) {
          wsFinance.addRow({
            matricule, nom, prenoms, email,
            sessionId: session?.id ?? "",
            sessionLibelle: session?.description ?? "",
            anneeAcademique: anneeAcademique?.libelle ?? "",
            semestre: "",
            dossierEtudiantId: dossier?.id ?? "",
            echeanceId: "",
            echeanceMontant: "",
            echeanceDate: "",
            echeanceStatut: "",
            bordereauId: "",
            bordereauReference: "",
            bordereauMontant: "",
            bordereauDateDepot: "",
            bordereauStatut: "",
            typeOperationLibelle: "",
            sommePayee: "",
            resteAPayer: "",
            datePaiement: "",
            fraisScolarite: dossier?.fraisScolarite ?? "",
            modePaiement: dossier?.modePaiement ?? "",
            nbMensualites: dossier?.nbMensualites ?? "",
            demarrageParcours: dossier?.demarrageParcours ? new Date(dossier.demarrageParcours).toLocaleDateString("fr-FR") : "",
            typeEcheance: "",
            numeroEcheance: "",
            fichierBordereau: "",
          });
          applyDataStyle(wsFinance.getRow(wsFinance.rowCount));
          return;
        }

        // Emit one row per Echeance (with all its Bordereaux)
        dossierDetails.echeances.forEach((echeance: any) => {
          const bordereaux = echeance.bordereaux ?? [];
          if (bordereaux.length === 0) {
            // No bordereau: still emit row with echeance info
            wsFinance.addRow({
              matricule, nom, prenoms, email,
              sessionId: session?.id ?? "",
              sessionLibelle: session?.description ?? "",
              anneeAcademique: anneeAcademique?.libelle ?? "",
              semestre: "",
              dossierEtudiantId: dossier?.id ?? "",
              echeanceId: echeance.id,
              echeanceMontant: echeance.montant ?? "",
              echeanceDate: echeance.dateLimite ? new Date(echeance.dateLimite).toLocaleDateString("fr-FR") : "",
              echeanceStatut: echeance.statut ?? "",
              bordereauId: "",
              bordereauReference: "",
              bordereauMontant: "",
              bordereauDateDepot: "",
              bordereauStatut: "",
              typeOperationLibelle: "",
              sommePayee: echeance.montantPaye ?? 0,
              resteAPayer: (echeance.montant ?? 0) - (echeance.montantPaye ?? 0),
              datePaiement: echeance.datePaiement ? new Date(echeance.datePaiement).toLocaleDateString("fr-FR") : "",
              fraisScolarite: dossier?.fraisScolarite ?? "",
              modePaiement: dossier?.modePaiement ?? "",
              nbMensualites: dossier?.nbMensualites ?? "",
              demarrageParcours: dossier?.demarrageParcours ? new Date(dossier.demarrageParcours).toLocaleDateString("fr-FR") : "",
              typeEcheance: echeance.type ?? "",
              numeroEcheance: echeance.numeroEcheance ?? "",
              fichierBordereau: "",
            });
          } else {
            // One row per bordereau
            bordereaux.forEach((bordereau: any) => {
              wsFinance.addRow({
                matricule, nom, prenoms, email,
                sessionId: session?.id ?? "",
                sessionLibelle: session?.description ?? "",
                anneeAcademique: anneeAcademique?.libelle ?? "",
                semestre: "",
                dossierEtudiantId: dossier?.id ?? "",
                echeanceId: echeance.id,
                echeanceMontant: echeance.montant ?? "",
                echeanceDate: echeance.dateLimite ? new Date(echeance.dateLimite).toLocaleDateString("fr-FR") : "",
                echeanceStatut: echeance.statut ?? "",
                bordereauId: bordereau.id,
                bordereauReference: bordereau.numeroBordereau ?? bordereau.referenceBancaire ?? "",
                bordereauMontant: bordereau.montant ?? "",
                bordereauDateDepot: bordereau.dateSoumission ? new Date(bordereau.dateSoumission).toLocaleDateString("fr-FR") : "",
                bordereauStatut: bordereau.statut ?? "",
                typeOperationLibelle: bordereau.typeOperation?.libelle ?? "",
                sommePayee: bordereau.montant ?? echeance.montantPaye ?? 0,
                resteAPayer: echeance.montant - (bordereau.montant ?? echeance.montantPaye ?? 0),
                datePaiement: bordereau.datePaiement ? new Date(bordereau.datePaiement).toLocaleDateString("fr-FR") : "",
                fraisScolarite: dossier?.fraisScolarite ?? "",
                modePaiement: dossier?.modePaiement ?? "",
                nbMensualites: dossier?.nbMensualites ?? "",
                demarrageParcours: dossier?.demarrageParcours ? new Date(dossier.demarrageParcours).toLocaleDateString("fr-FR") : "",
                typeEcheance: echeance.type ?? "",
                numeroEcheance: echeance.numeroEcheance ?? "",
                fichierBordereau: bordereau.fichier ?? "",
              });
            });
          }
          applyDataStyle(wsFinance.getRow(wsFinance.rowCount));
        });
      });

      // ====================================================================
      //  FEUILLE 4 : Notes
      // ====================================================================
      const wsNotes = wb.addWorksheet(sanitizeSheetName("Notes"));

      const notesColumns = [
        { header: "Matricule", key: "matricule", width: 18 },
        { header: "Nom", key: "nom", width: 20 },
        { header: "Prénoms", key: "prenoms", width: 24 },
        { header: "Email", key: "email", width: 28 },
        { header: "Cours Code", key: "coursCode", width: 15 },
        { header: "Cours Intitulé", key: "coursIntitule", width: 35 },
        { header: "ECUE Code", key: "ecueCode", width: 15 },
        { header: "ECUE Intitulé", key: "ecueIntitule", width: 35 },
        { header: "Note", key: "note", width: 10 },
        { header: "Coefficient", key: "coefficient", width: 12 },
        { header: "Crédit", key: "credit", width: 10 },
        { header: "Semestre", key: "semestre", width: 14 },
        { header: "Année Académique", key: "anneeAcademique", width: 20 },
        { header: "Type Note", key: "typeNote", width: 16 },
        { header: "Date Saisie", key: "dateSaisie", width: 16 },
        { header: "Enseignant Nom", key: "enseignantNom", width: 25 },
        { header: "Enseignant Email", key: "enseignantEmail", width: 30 },
        { header: "Enseignant ID", key: "enseignantId", width: 14 },
        { header: "Date Évaluation", key: "dateEvaluation", width: 16 },
        { header: "Heure début", key: "heureDebut", width: 14 },
        { header: "Heure fin", key: "heureFin", width: 14 },
        { header: "Statut Note", key: "statutNote", width: 14 },
      ];

      wsNotes.columns = notesColumns;
      applyHeaderStyle(wsNotes.getRow(1));

      // --- Requêtes batch pour les notes ---
      const cursusApprenantIds = cursusList.map((c: any) => c.id).filter(Boolean);

      // Charger les CoursParticipant avec leurs associations (cours, ecues, enseignant, cursusApprenant/utilisateur)
      const coursParticipants = cursusApprenantIds.length
        ? await CoursParticipant.findAll({
            where: { cursusApprenantId: { [Op.in]: cursusApprenantIds } },
            include: [
              { association: CoursParticipant.associations.cours, include: [
                { association: Cours.associations.ecues },
                { association: Cours.associations.enseignant, include: [
                  { association: Enseignant.associations.utilisateur, attributes: ["nom", "prenoms", "email"] }
                ]},
                { association: Cours.associations.parcours, attributes: ["titre"] },
                { association: Cours.associations.classe, attributes: ["libelle"] },
              ]},
              { association: CoursParticipant.associations.cursusApprenant, include: [
                { association: CursusApprenant.associations.utilisateur }
              ]},
            ],
          } as any)
        : [];

      // Charger les NoteEvaluation avec leurs listeNoteEvaluation et typeNoteEvaluation
      const cpIds = coursParticipants.map((cp: any) => cp.id).filter(Boolean);
      const notesEvaluations = cpIds.length
        ? await NoteEvaluation.findAll({
            where: { coursParticipantId: { [Op.in]: cpIds } },
            include: [
              { association: NoteEvaluation.associations.listeNoteEvaluation, include: [
                { association: ListeNoteEvaluation.associations.typeNoteEvaluation, attributes: ["libelle"] },
                { association: ListeNoteEvaluation.associations.anneeAcademique, attributes: ["libelle"] },
                { association: ListeNoteEvaluation.associations.enseignant, include: [
                  { association: Enseignant.associations.utilisateur, attributes: ["nom", "prenoms", "email"] }
                ]},
              ]},
            ],
          } as any)
        : [];

      // Construire une map: coursParticipantId -> liste de NoteEvaluation
      const notesByCpId = new Map<number, any[]>();
      notesEvaluations.forEach((ne: any) => {
        const cpId = ne.coursParticipantId;
        const arr = notesByCpId.get(cpId) ?? [];
        arr.push(ne);
        notesByCpId.set(cpId, arr);
      });

      // Pour chaque CoursParticipant, générer les lignes (avec ou sans note)
      let noteRowCount = 0;

      coursParticipants.forEach((cp: any) => {
        const cursusApp = cp.cursusApprenant;
        const utilisateur = cursusApp?.utilisateur;
        if (!utilisateur) return;

        const cours = cp.cours;
        if (!cours) return;

        const notesForCp = notesByCpId.get(cp.id) ?? [];
        const notesToShow = notesForCp;

        if (notesToShow.length === 0) {
          // Si pas de note, lister le cours avec des champs vides
          const ecue = cours.ecues?.[0]; // Premier ECUE si existe
          const matricule = dossierByUserId.get(utilisateur.id)?.matricule ?? "";
          wsNotes.addRow({
            matricule: matricule,
            nom: utilisateur.nom ?? "",
            prenoms: utilisateur.prenoms ?? "",
            email: utilisateur.email ?? "",
            coursCode: cours.code ?? "",
            coursIntitule: cours.intitule ?? "",
            ecueCode: ecue?.code ?? "",
            ecueIntitule: ecue?.libelle ?? "",
            note: "",
            coefficient: cours.coefficient ?? "",
            credit: cours.credit ?? "",
            semestre: cours.semestre ?? "",
            anneeAcademique: "",
            typeNote: "",
            dateSaisie: "",
            enseignantNom: cours.enseignant?.utilisateur?.nom ?? "",
            enseignantEmail: cours.enseignant?.utilisateur?.email ?? "",
            enseignantId: cours.enseignantId ?? "",
            dateEvaluation: "",
            heureDebut: "",
            heureFin: "",
            statutNote: "",
          });
          applyDataStyle(wsNotes.getRow(wsNotes.rowCount));
          noteRowCount++;
        } else {
          notesToShow.forEach((ne: any) => {
            const lne = ne.listeNoteEvaluation;
            const typeNote = lne?.typeNoteEvaluation?.libelle ?? "";
            const ecue = cours.ecues?.[0]; // Premier ECUE principal
            const anneeLibelle = lne?.anneeAcademique?.libelle ?? "";
            const enseignant = lne?.enseignant;

            // Formater la date de saisie
            let dateSaisieStr = "";
            if (ne.createdAt) {
              dateSaisieStr = new Date(ne.createdAt).toLocaleDateString("fr-FR");
            }

            wsNotes.addRow({
              matricule: dossierByUserId.get(utilisateur.id)?.matricule ?? "",
              nom: utilisateur.nom ?? "",
              prenoms: utilisateur.prenoms ?? "",
              email: utilisateur.email ?? "",
              coursCode: cours.code ?? "",
              coursIntitule: cours.intitule ?? "",
              ecueCode: ecue?.code ?? "",
              ecueIntitule: ecue?.libelle ?? "",
              note: ne.note ?? "",
              coefficient: lne?.poidsTypeNoteEvaluation ?? cours.coefficient ?? "",
              credit: cours.credit ?? "",
              semestre: cours.semestre ?? "",
              anneeAcademique: anneeLibelle ?? "",
              typeNote: typeNote ?? "",
              dateSaisie: dateSaisieStr,
              enseignantNom: enseignant?.utilisateur?.nom ?? "",
              enseignantEmail: enseignant?.utilisateur?.email ?? "",
              enseignantId: enseignant?.id ?? "",
              dateEvaluation: lne?.date ? new Date(lne.date).toLocaleDateString("fr-FR") : "",
              heureDebut: lne?.heureDebut ?? "",
              heureFin: lne?.heureFin ?? "",
              statutNote: ne.statut ?? "brouillon",
            });
            applyDataStyle(wsNotes.getRow(wsNotes.rowCount));
            noteRowCount++;
          });
        }
      });

      // ====================================================================
      //  FEUILLE 5 : Enseignants_Cours
      // ====================================================================
      const wsEnseignantsCours = wb.addWorksheet(sanitizeSheetName("Enseignants_Cours"));

      const ensCoursColumns = [
        { header: "Cours Code", key: "coursCode", width: 15 },
        { header: "Cours Intitulé", key: "coursIntitule", width: 35 },
        { header: "ECUE Code", key: "ecueCode", width: 15 },
        { header: "Parcours", key: "parcours", width: 26 },
        { header: "Semestre", key: "semestre", width: 14 },
        { header: "Enseignant Nom", key: "enseignantNom", width: 25 },
        { header: "Enseignant Email", key: "enseignantEmail", width: 30 },
        { header: "Enseignant ID", key: "enseignantId", width: 14 },
        { header: "Classe", key: "classe", width: 20 },
      ];

      wsEnseignantsCours.columns = ensCoursColumns;
      applyHeaderStyle(wsEnseignantsCours.getRow(1));

      // Charger tous les cours avec leurs associations
      const allCours = await Cours.findAll({
        include: [
          { association: Cours.associations.ecues },
          { association: Cours.associations.enseignant, include: [
            { association: Enseignant.associations.utilisateur, attributes: ["nom", "prenoms", "email"] }
          ]},
          { association: Cours.associations.parcours, attributes: ["titre"] },
          { association: Cours.associations.classe, attributes: ["libelle"] },
        ],
      }) as any;

      allCours.forEach((cours: any) => {
        const ecues = cours.ecues ?? [];
        if (ecues.length === 0) {
          // Cours sans ECUE : une ligne
          wsEnseignantsCours.addRow({
            coursCode: cours.code ?? "",
            coursIntitule: cours.intitule ?? "",
            ecueCode: "",
            parcours: cours.parcours?.titre ?? "",
            semestre: cours.semestre ?? "",
            enseignantNom: cours.enseignant?.utilisateur?.nom ?? "",
            enseignantEmail: cours.enseignant?.utilisateur?.email ?? "",
            enseignantId: cours.enseignantId ?? "",
            classe: cours.classe?.libelle ?? "",
          });
          applyDataStyle(wsEnseignantsCours.getRow(wsEnseignantsCours.rowCount));
        } else {
          ecues.forEach((ecue: any) => {
            wsEnseignantsCours.addRow({
              coursCode: cours.code ?? "",
              coursIntitule: cours.intitule ?? "",
              ecueCode: ecue.code ?? "",
              parcours: cours.parcours?.titre ?? "",
              semestre: cours.semestre ?? "",
              enseignantNom: cours.enseignant?.utilisateur?.nom ?? "",
              enseignantEmail: cours.enseignant?.utilisateur?.email ?? "",
              enseignantId: cours.enseignantId ?? "",
              classe: cours.classe?.libelle ?? "",
            });
            applyDataStyle(wsEnseignantsCours.getRow(wsEnseignantsCours.rowCount));
          });
        }
      });

      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", 'attachment; filename="apprenants_migration_complet.xlsx"');
      await wb.xlsx.write(res);
      return res.status(200).end();
    } catch (error: any) {
      console.error("Erreur export migration complet:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  // ========================================================================
  //  ENSEIGNANTS — Export filtré (Lot C)
  // ========================================================================

  /**
   * GET /excel/enseignants/export/filtres
   * Exporte les enseignants avec filtres : filiereId, coursId, anneeAcademiqueId.
   * Le filtre anneeAcademiqueId est appliqué via les semestres académiques du
   * parcours des cours enseignés (pas de lien direct Enseignant->Année).
   */
  static async exportEnseignantsFiltres(req: Request, res: Response): Promise<Response> {
    try {
      const { filiereId, coursId, anneeAcademiqueId } = req.query as Record<string, string>;

      const filiereIdFinal = parseIntParam(filiereId);
      const coursIdFinal = parseIntParam(coursId);
      const anneeIdFinal = parseIntParam(anneeAcademiqueId);

      // Parcours liés à l'année académique (via SemestreAcademique)
      let parcoursIdsAnnee: number[] | null = null;
      if (anneeIdFinal) {
        const semestres = await SemestreAcademique.findAll({
          where: { anneeAcademiqueId: anneeIdFinal } as any,
          attributes: ["parcoursId"],
        });
        parcoursIdsAnnee = [...new Set(semestres.map((s) => s.parcoursId).filter(Boolean))];
      }

      // Résolution des enseignants par leurs cours (filtres filiereId / coursId / annee)
      let matchedEnseignantIds: number[] | null = null;
      const coursWhere: Record<string, any> = {};
      if (coursIdFinal) coursWhere.id = coursIdFinal;

      if (filiereIdFinal && parcoursIdsAnnee !== null) {
        const ids = parcoursIdsAnnee.filter((p) => p === filiereIdFinal);
        if (ids.length === 0) matchedEnseignantIds = [];
        else coursWhere.parcoursId = { [Op.in]: ids };
      } else if (filiereIdFinal) {
        coursWhere.parcoursId = filiereIdFinal;
      } else if (parcoursIdsAnnee !== null) {
        coursWhere.parcoursId = { [Op.in]: parcoursIdsAnnee };
      }

      if (matchedEnseignantIds === null && Object.keys(coursWhere).length > 0) {
        const matched = await Cours.findAll({ where: coursWhere as any, attributes: ["enseignantId"] });
        matchedEnseignantIds = [...new Set(matched.map((c: any) => c.enseignantId).filter(Boolean))];
      }

      const enseignantWhere: any = matchedEnseignantIds !== null ? { id: { [Op.in]: matchedEnseignantIds } } : {};
      const enseignants = await Enseignant.findAll({
        where: enseignantWhere,
        include: [{ association: Enseignant.associations.utilisateur }],
      } as any);

      // Cours enseignés (concaténés) — tous les cours, par enseignant
      const coursTous = await Cours.findAll({ attributes: ["id", "intitule", "enseignantId"] });
      const coursParEnseignant = new Map<number, string[]>();
      coursTous.forEach((c: any) => {
        if (!c.enseignantId) return;
        const arr = coursParEnseignant.get(c.enseignantId) ?? [];
        arr.push(c.intitule);
        coursParEnseignant.set(c.enseignantId, arr);
      });

      const wb = new ExcelJS.Workbook();
      wb.creator = "EasyEcole";
      const ws = wb.addWorksheet(sanitizeSheetName("Enseignants"));

      ws.columns = [
        { header: "Nom", key: "nom", width: 20 },
        { header: "Prénoms", key: "prenoms", width: 24 },
        { header: "Email", key: "email", width: 30 },
        { header: "Téléphone", key: "telephone", width: 18 },
        { header: "Spécialité", key: "specialite", width: 28 },
        { header: "Statut", key: "statut", width: 12 },
        { header: "Cours enseignés", key: "cours", width: 50 },
      ];

      applyHeaderStyle(ws.getRow(1));

      enseignants.forEach((e: any) => {
        const u = e.utilisateur;
        const row = ws.addRow({
          nom: u?.nom ?? "",
          prenoms: u?.prenoms ?? "",
          email: u?.email ?? "",
          telephone: u?.contact ?? "",
          specialite: e.specialite ?? "",
          statut: u?.dateVerificationEmail ? "actif" : "inactif",
          cours: (coursParEnseignant.get(e.id) ?? []).join(", "),
        });
        applyDataStyle(row);
      });

      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", "attachment; filename=\"enseignants_filtres.xlsx\"");
      await wb.xlsx.write(res);
      return res.status(200).end();
    } catch (error: any) {
      console.error("Erreur export enseignants filtré:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  // ========================================================================
  //  UTILISATEURS PAR RÔLE — Template / Import / Export (Lot C)
  // ========================================================================

  /**
   * GET /excel/utilisateurs/template?role=...
   * Télécharge un template Excel adapté au rôle demandé.
   */
  static async downloadUtilisateurTemplate(req: Request, res: Response): Promise<Response> {
    try {
      const rawRole = (req.query.role as string | undefined)?.trim();
      const role = rawRole ? normalizeRole(rawRole) : null;
      if (rawRole && !role) {
        return res.status(400).json({
          success: false,
          message: `Rôle invalide. Valeurs acceptées : ${Object.values(RolesUtilisateur).join(", ")}`,
        });
      }

      const roleFinal = role ?? RolesUtilisateur.ADMIN;
      const sheetName = ROLE_SHEET_NAMES[roleFinal] ?? "Utilisateurs";

      const wb = new ExcelJS.Workbook();
      wb.creator = "EasyEcole";
      const ws = wb.addWorksheet(sheetName);

      const commonColumns = [
        { header: "Nom", key: "nom", width: 20 },
        { header: "Prénoms", key: "prenoms", width: 24 },
        { header: "Email", key: "email", width: 30 },
        { header: "Téléphone", key: "telephone", width: 18 },
        { header: "Identifiant", key: "identifiant", width: 18 },
        { header: "Mot de passe (optionnel)", key: "motDePasse", width: 24 },
      ];

      if (roleFinal === RolesUtilisateur.PARENT) {
        ws.columns = [...commonColumns, { header: "Matricule enfant (optionnel)", key: "enfantMatricule", width: 26 }];
      } else if (roleFinal === RolesUtilisateur.APPRENANT || roleFinal === RolesUtilisateur.ENSEIGNANT) {
        ws.columns = [
          ...commonColumns,
          { header: "Date naissance (JJ/MM/AAAA)", key: "dateNaissance", width: 26 },
          { header: "Lieu naissance", key: "lieuNaissance", width: 20 },
          ...(roleFinal === RolesUtilisateur.ENSEIGNANT
            ? [{ header: "Fonction / Spécialité", key: "fonction", width: 28 }]
            : []),
        ];
      } else {
        ws.columns = [...commonColumns, { header: "Statut (actif/inactif)", key: "statut", width: 20 }];
      }

      applyHeaderStyle(ws.getRow(1));

      // Ligne d'exemple
      const exemple: Record<string, any> = {
        nom: "Dupont",
        prenoms: "Jean",
        email: "jean.dupont@ecole.com",
        telephone: "+221 77 123 45 67",
        identifiant: "jdupont",
      };
      if (roleFinal === RolesUtilisateur.PARENT) {
        exemple.enfantMatricule = "ESA-2025-INF-XXXX";
      } else if (roleFinal === RolesUtilisateur.APPRENANT || roleFinal === RolesUtilisateur.ENSEIGNANT) {
        exemple.dateNaissance = "15/06/1995";
        exemple.lieuNaissance = "Dakar";
        if (roleFinal === RolesUtilisateur.ENSEIGNANT) exemple.fonction = "Professeur de Mathématiques";
      } else {
        exemple.statut = "actif";
      }
      ws.addRow(exemple);

      const instr = wb.addWorksheet("Instructions");
      instr.addRow([`Import des utilisateurs — rôle : ${ROLE_LABELS[roleFinal] ?? roleFinal}`]);
      instr.addRow([]);
      instr.addRow(["Colonnes obligatoires : Nom, Prénoms, Email, Identifiant"]);
      instr.addRow(["Mot de passe : laisser vide pour générer un mot de passe temporaire automatiquement."]);
      if (roleFinal === RolesUtilisateur.PARENT) {
        instr.addRow(["Matricule enfant : matricule d'un étudiant existant pour lier le parent (optionnel)."]);
      } else if (roleFinal === RolesUtilisateur.APPRENANT || roleFinal === RolesUtilisateur.ENSEIGNANT) {
        instr.addRow(["Date naissance : JJ/MM/AAAA — obligatoire pour un apprenant."]);
        instr.addRow(["Lieu naissance : obligatoire pour un apprenant."]);
      } else {
        instr.addRow(["Statut : 'actif' pour valider immédiatement le compte (email vérifié), sinon 'inactif'."]);
      }
      instr.addRow(["L'email doit être unique — si déjà existant, la ligne sera ignorée."]);

      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", "attachment; filename=\"template-utilisateurs.xlsx\"");
      await wb.xlsx.write(res);
      return res.status(200).end();
    } catch (error) {
      console.error("Erreur template utilisateurs:", error);
      return res.status(500).json({ success: false, message: "Erreur lors de la génération du template" });
    }
  }

/**
 * GET /excel/utilisateurs/template-word?role=...
 * Télécharge un template Word pour l'import d'utilisateurs par rôle.
 */
  static async downloadUtilisateurWordTemplate(req: Request, res: Response): Promise<Response> {
    try {
      const rawRole = (req.query.role as string | undefined)?.trim();
      const role = rawRole ? normalizeRole(rawRole) : null;
      if (rawRole && !role) {
        return res.status(400).json({
          success: false,
          message: `Rôle invalide. Valeurs acceptées : ${Object.values(RolesUtilisateur).join(", ")}`,
        });
      }

      const roleFinal = role ?? RolesUtilisateur.ADMIN;
      const headers = ["Nom", "Prénoms", "Email", "Téléphone", "Identifiant", "Mot de passe (optionnel)"];

      let extraHeaders: string[] = [];
      if (roleFinal === RolesUtilisateur.PARENT) {
        extraHeaders = ["Matricule enfant (optionnel)"];
      } else if (roleFinal === RolesUtilisateur.APPRENANT || roleFinal === RolesUtilisateur.ENSEIGNANT) {
        extraHeaders = ["Date naissance (JJ/MM/AAAA)", "Lieu naissance"];
        if (roleFinal === RolesUtilisateur.ENSEIGNANT) extraHeaders.push("Fonction / Spécialité");
      } else {
        extraHeaders = ["Statut (actif/inactif)"];
      }

      const buffer = await createWordTemplate([...headers, ...extraHeaders], `Template Utilisateurs — ${ROLE_LABELS[roleFinal] ?? roleFinal}`);
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      res.setHeader("Content-Disposition", `attachment; filename="template-utilisateurs.docx"`);
      return res.status(200).send(buffer);
    } catch (error) {
      console.error("Erreur template Word utilisateurs:", error);
      return res.status(500).json({ success: false, message: "Erreur lors de la génération du template Word" });
    }
  }

  /**
    * GET /excel/utilisateurs/export?role=...&format=xlsx|docx
    * Exporte les utilisateurs filtrés par rôle, site et recherche au format choisi.
    * Si le rôle a une table associée (Apprenant, Enseignant, ...), les infos
    * du profil sont incluses. Sans rôle : tous les utilisateurs.
    */
  static async exportUtilisateursParRole(req: Request, res: Response): Promise<Response> {
    try {
      const requesterRole = req.utilisateurRole as RolesUtilisateur;
      const rolesAutorises = [
        RolesUtilisateur.ADMIN,
        RolesUtilisateur.INSTITUTION,
        RolesUtilisateur.SECRETAIRE,
        RolesUtilisateur.SURVEILLANT,
      ];
      if (!rolesAutorises.includes(requesterRole)) {
        return res.status(403).json({ success: false, message: "Accès interdit à l’export des utilisateurs." });
      }

      const rawFormat = req.query.format;
      const format = rawFormat === undefined
        ? "xlsx"
        : typeof rawFormat === "string" ? rawFormat.trim().toLowerCase() : "";
      if (format !== "xlsx" && format !== "docx") {
        return res.status(400).json({ success: false, message: "Format d’export non pris en charge (xlsx ou docx)." });
      }

      const rawRole = (req.query.role as string | undefined)?.trim();
      const role = rawRole ? normalizeRole(rawRole) : undefined;
      if (rawRole && !role) {
        return res.status(400).json({
          success: false,
          message: `Rôle invalide. Valeurs acceptées : ${Object.values(RolesUtilisateur).join(", ")}`,
        });
      }

      const rawSiteId = req.query.etablissementId;
      const requestedSiteId = rawSiteId === undefined || rawSiteId === ''
        ? undefined
        : Number(rawSiteId);
      if (requestedSiteId !== undefined && (!Number.isSafeInteger(requestedSiteId) || requestedSiteId <= 0)) {
        return res.status(400).json({ success: false, message: "Identifiant de site invalide." });
      }
      const rawSearch = typeof req.query.search === "string" ? req.query.search.trim() : "";
      if (rawSearch.length > 200) {
        return res.status(400).json({ success: false, message: "La recherche ne peut pas dépasser 200 caractères." });
      }

      let siteId = requestedSiteId;
      if (requesterRole !== RolesUtilisateur.ADMIN && requesterRole !== RolesUtilisateur.SURVEILLANT) {
        siteId = siteId ?? (Number(req.etablissementId) || undefined);
        if (!siteId) return res.status(403).json({ success: false, message: "Aucun site actif sélectionné." });
        const affectations = await SiteUtilisateur.findAll({
          where: { utilisateurId: req.utilisateurId },
          attributes: ["etablissementId"],
        });
        const sitesAutorises = new Set([
          ...affectations.map((item: any) => Number(item.etablissementId)),
          ...(req.etablissementId ? [Number(req.etablissementId)] : []),
        ]);
        if (!sitesAutorises.has(siteId)) {
          return res.status(403).json({ success: false, message: "Vous n’êtes pas affecté à ce site." });
        }
      }

      let idsPourFiltre: number[] | null = null;
      if (siteId !== undefined) {
        const site = await Etablissement.findOne({ where: { id: siteId, actif: true } });
        if (!site) return res.status(400).json({ success: false, message: "Le site n’existe pas ou est inactif." });
        const [affectations, utilisateursDirects] = await Promise.all([
          SiteUtilisateur.findAll({
            where: { etablissementId: siteId },
            attributes: ["utilisateurId"],
          }),
          Utilisateur.findAll({
            where: { etablissementId: siteId },
            attributes: ["id"],
          }),
        ]);
        idsPourFiltre = [...new Set([
          ...affectations.map((item: any) => Number(item.utilisateurId)),
          ...utilisateursDirects.map((item: any) => Number(item.id)),
        ])];
      }

      if (requesterRole === RolesUtilisateur.SURVEILLANT) {
        if (!req.utilisateurId) return res.status(403).json({ success: false });
        const comptesCrees = await SiteUtilisateur.findAll({
          where: { affectePar: req.utilisateurId },
          attributes: ["utilisateurId"],
        });
        const idsCrees = new Set(comptesCrees.map((item: any) => Number(item.utilisateurId)));
        idsPourFiltre = idsPourFiltre === null
          ? [...idsCrees]
          : idsPourFiltre.filter(id => idsCrees.has(id));
      }

      const clauses: Record<string, any>[] = [];
      if (role) clauses.push({ role });
      if (idsPourFiltre !== null) clauses.push({ id: { [Op.in]: idsPourFiltre } });
      if (rawSearch) {
        const searchLike = { [Op.like]: `%${rawSearch}%` };
        clauses.push({
          [Op.or]: [
            { nom: searchLike },
            { prenoms: searchLike },
            { email: searchLike },
            { identifiant: searchLike },
          ],
        });
      }
      const where = clauses.length > 0 ? { [Op.and]: clauses } : {};

      const includes: any[] = [];
      if (!role || role === RolesUtilisateur.APPRENANT) {
        includes.push({ association: Utilisateur.associations.apprenant, required: false });
      }
      if (!role || role === RolesUtilisateur.ENSEIGNANT) {
        includes.push({ association: Utilisateur.associations.enseignant, required: false });
      }
      if (!role || role === RolesUtilisateur.INSTITUTION) {
        includes.push({ association: Utilisateur.associations.institution, required: false });
      }
      if (!role || role === RolesUtilisateur.CAISSIER_BANQUE) {
        includes.push({ association: Utilisateur.associations.caissierBanque, required: false });
      }
      if (!role || role === RolesUtilisateur.COMITE_ORIENTATION) {
        includes.push({ association: Utilisateur.associations.comiteOrientation, required: false });
      }
      if (!role || role === RolesUtilisateur.PARENT) {
        includes.push({
          association: "parentEnfants" as any,
          required: false,
          include: [
            {
              association: "apprenant" as any,
              required: false,
              include: [{ association: Apprenant.associations.utilisateur, attributes: ["nom", "prenoms", "email"], required: false }],
            },
          ],
        });
      }

      const utilisateurs = await Utilisateur.findAll({
        where: where as any,
        include: includes,
        order: [["createdAt", "DESC"]],
      } as any);

      // Matricules des apprenants (colonne Matricule)
      const apprenantUserIds = utilisateurs
        .filter((u: any) => u.apprenant || role === RolesUtilisateur.APPRENANT)
        .map((u) => u.id);
      const dossiers = apprenantUserIds.length
        ? await DossierEtudiant.findAll({ where: { utilisateurId: { [Op.in]: apprenantUserIds } } as any })
        : [];
      const dossierByUserId = new Map(dossiers.map((d) => [d.utilisateurId, d] as [number, DossierEtudiant]));

      const showApprenant = !role || role === RolesUtilisateur.APPRENANT;
      const showProfil = !role || [
        RolesUtilisateur.APPRENANT,
        RolesUtilisateur.ENSEIGNANT,
        RolesUtilisateur.INSTITUTION,
        RolesUtilisateur.CAISSIER_BANQUE,
        RolesUtilisateur.COMITE_ORIENTATION,
      ].includes(role);
      const showParent = !role || role === RolesUtilisateur.PARENT;

      const columns: any[] = [
        { header: "Nom", key: "nom", width: 20 },
        { header: "Prénoms", key: "prenoms", width: 24 },
        { header: "Email", key: "email", width: 30 },
        { header: "Téléphone", key: "telephone", width: 18 },
        { header: "Identifiant", key: "identifiant", width: 18 },
        { header: "Rôle", key: "role", width: 22 },
        { header: "Statut", key: "statut", width: 12 },
        { header: "Date création", key: "createdAt", width: 20 },
      ];
      if (showApprenant) columns.push({ header: "Matricule", key: "matricule", width: 18 });
      if (showProfil) {
        columns.push({ header: "Fonction", key: "fonction", width: 26 });
        columns.push({ header: "Date naissance", key: "dateNaissance", width: 18 });
        columns.push({ header: "Lieu naissance", key: "lieuNaissance", width: 20 });
      }
      if (showParent) columns.push({ header: "Enfants", key: "enfants", width: 34 });

      const exportRows: Array<Record<string, any>> = utilisateurs.map((u: any) => {
        const profil = u.apprenant || u.enseignant || u.institution || u.caissierBanque || u.comiteOrientation;
        const enfants = (u.parentEnfants ?? [])
          .map((pe: any) => {
            const enfant = pe.apprenant?.utilisateur;
            return enfant ? `${enfant.nom} ${enfant.prenoms}`.trim() : "";
          })
          .filter(Boolean)
          .join(", ");

        const rowData: Record<string, any> = {
          nom: u.nom,
          prenoms: u.prenoms,
          email: u.email,
          telephone: u.contact,
          identifiant: u.identifiant,
          role: u.role,
          statut: u.dateVerificationEmail ? "actif" : "inactif",
          createdAt: u.createdAt ? new Date(u.createdAt).toLocaleDateString("fr-FR") : "",
        };
        if (showApprenant) rowData.matricule = dossierByUserId.get(u.id)?.matricule ?? "";
        if (showProfil) {
          rowData.fonction = (profil as any)?.fonctionAdministrative ?? (profil as any)?.fonction ?? "";
          rowData.dateNaissance = profil?.dateNaissance ? new Date(profil.dateNaissance).toLocaleDateString("fr-FR") : "";
          rowData.lieuNaissance = profil?.lieuNaissance ?? "";
        }
        if (showParent) rowData.enfants = enfants;

        return rowData;
      });

      const filename = `utilisateurs${siteId ? `_site_${siteId}` : ""}`;
      if (format === "docx") {
        const roleLabel = role ? ROLE_LABELS[role] ?? role : "Tous les rôles";
        const siteLabel = siteId ? `Site ${siteId}` : "Tous les sites";
        const searchLabel = rawSearch ? `Recherche : ${rawSearch}` : "";
        const subtitle = [`${exportRows.length} utilisateur(s)`, roleLabel, siteLabel, searchLabel]
          .filter(Boolean)
          .join(" · ");
        const buffer = await createUsersWordExport(
          columns,
          exportRows,
          role ? `Liste des utilisateurs — ${roleLabel}` : "Liste des utilisateurs",
          subtitle
        );
        res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
        res.setHeader("Content-Disposition", `attachment; filename="${filename}.docx"`);
        return res.status(200).send(buffer);
      }

      const wb = new ExcelJS.Workbook();
      wb.creator = "EasyEcole";
      const ws = wb.addWorksheet(sanitizeSheetName(role ? (ROLE_SHEET_NAMES[role] ?? "Utilisateurs") : "Utilisateurs"));
      ws.columns = columns;
      applyHeaderStyle(ws.getRow(1));
      exportRows.forEach(rowData => applyDataStyle(ws.addRow(rowData)));

      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}.xlsx"`);
      await wb.xlsx.write(res);
      return res.status(200).end();
    } catch (error: any) {
      console.error("Erreur export utilisateurs:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  /**
    * POST /excel/utilisateurs/import?role=...
    * Importe des utilisateurs depuis un fichier Excel (.xlsx) ou Word (.docx).
    * Crée automatiquement le compte Utilisateur (mot de passe généré si absent).
    * Retourne un rapport par ligne : { success, importedCount, errorCount, details }.
    */
  static async importUtilisateursParRole(req: Request, res: Response): Promise<Response> {
    if (!req.file) return res.status(400).json({ success: false, message: "Aucun fichier fourni" });

    const rawRole = (req.query.role as string | undefined)?.trim();
    const role = rawRole ? normalizeRole(rawRole) : null;
    if (!role) {
      return res.status(400).json({
        success: false,
        message: `Le paramètre 'role' est obligatoire. Valeurs acceptées : ${Object.values(RolesUtilisateur).join(", ")}`,
      });
    }

    const filePath = req.file.path;
    const results: {
      ligne: number;
      email?: string;
      statut: string;
      message: string;
      motDePasse?: string;
      matricule?: string;
      qrCode?: string;
    }[] = [];
    const isWord = /\.docx$/i.test(req.file.originalname);

    try {
      let rows: string[][];
      if (isWord) {
        rows = await lireTableauWordSimple(filePath);
      } else {
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.readFile(filePath);
        const sheetName = ROLE_SHEET_NAMES[role] ?? "Utilisateurs";
        let ws = wb.getWorksheet(sheetName);
        if (!ws) ws = wb.worksheets[0]; // fallback : première feuille
        if (!ws) return res.status(400).json({ success: false, message: "Aucune feuille de calcul trouvée dans le fichier" });
        rows = [];
        for (let i = 2; i <= ws.rowCount; i++) {
          const row = ws.getRow(i);
          const cells: string[] = [];
          for (let j = 1; j <= 9; j++) cells.push(row.getCell(j)?.toString()?.trim() || '');
          if (cells.some(c => c !== '')) rows.push(cells);
        }
      }
      if (rows.length < 1) return res.status(400).json({ success: false, message: "Le fichier ne contient aucune ligne exploitable" });

      let imported = 0, errors = 0;

      for (let idx = 0; idx < rows.length; idx++) {
        const row = rows[idx];
        const nom = row[0] || '';
        const prenoms = row[1] || '';
        const email = row[2] || '';
        const telephone = row[3] || null;
        const identifiant = row[4] || '';
        const motDePasseSaisi = row[5] || null;
        const col7 = row[6] || null; // statut | dateNaissance | matricule enfant
        const col8 = row[7] || null; // lieuNaissance
        const col9 = row[8] || null; // fonction

        if (!nom && !prenoms && !email && !identifiant) continue; // ligne vide

        if (!nom || !prenoms || !email || !identifiant) {
          errors++;
          results.push({ ligne: idx + 1, email, statut: "erreur", message: "Nom, prénoms, email et identifiant sont obligatoires" });
          continue;
        }

        try {
          // 0. Données spécifiques au rôle — validées AVANT création du compte
          let dateNaissance: Date | null = null;
          let lieuNaissance: string | null = null;
          let fonction: string | null = null;
          let apprenantEnfant: Apprenant | null = null;

          if (role === RolesUtilisateur.ENSEIGNANT) {
            dateNaissance = parseExcelDate(col7);
            lieuNaissance = col8;
            fonction = col9;
          } else if (role === RolesUtilisateur.APPRENANT) {
            dateNaissance = parseExcelDate(col7);
            lieuNaissance = col8;
          } else if (role === RolesUtilisateur.PARENT && col7) {
            const dossier = await DossierEtudiant.findOne({ where: { matricule: col7 } });
            if (dossier) {
              apprenantEnfant = await Apprenant.findOne({ where: { utilisateurId: dossier.utilisateurId } });
            }
            if (!dossier || !apprenantEnfant) {
              errors++;
              results.push({ ligne: idx + 1, email, statut: "erreur", message: `Matricule enfant "${col7}" introuvable ou non rattaché à un apprenant` });
              continue;
            }
          }

          if (role === RolesUtilisateur.APPRENANT && (!dateNaissance || !lieuNaissance)) {
            errors++;
            results.push({ ligne: idx + 1, email, statut: "erreur", message: "Date naissance et lieu naissance sont obligatoires pour un apprenant" });
            continue;
          }

          // 1. Email unique
          const existant = await Utilisateur.findOne({ where: { email } });
          if (existant) {
            errors++;
            results.push({ ligne: idx + 1, email, statut: "erreur", message: "Cet email est déjà utilisé" });
            continue;
          }

          // 2. Mot de passe : saisi ou généré automatiquement
          const motDePasseFinal = motDePasseSaisi || generateTempPassword();
          const dateVerificationEmail =
            role === RolesUtilisateur.APPRENANT || role === RolesUtilisateur.ENSEIGNANT || role === RolesUtilisateur.PARENT
              ? undefined
              : isActifStatut(col7)
                ? new Date()
                : undefined;

          // 3. Créer l'utilisateur
          const utilisateur = await Utilisateur.create({
            nom,
            prenoms,
            email: email!,
            identifiant: identifiant!,
            contact: telephone || "",
            motDePasse: bcrypt.hashSync(motDePasseFinal, 12),
            role,
            dateVerificationEmail,
          } as any);

          // 4. Enregistrements spécifiques au rôle
          let teacherBadge: { matricule: string; qrCode: string } | undefined;
          if (role === RolesUtilisateur.ENSEIGNANT) {
            const enseignant = await Enseignant.create({
              utilisateurId: utilisateur.id,
              dateNaissance: dateNaissance ?? undefined,
              lieuNaissance: lieuNaissance ?? undefined,
              fonction: fonction ?? undefined,
            } as any);
            teacherBadge = await EnseignantBadgeService.ensureIdentity(
              enseignant,
              (req as any).etablissementId || null,
            );
          } else if (role === RolesUtilisateur.APPRENANT) {
            await Apprenant.create({
              utilisateurId: utilisateur.id,
              dateNaissance: dateNaissance!,
              lieuNaissance: lieuNaissance!,
            } as any);
          } else if (role === RolesUtilisateur.PARENT && apprenantEnfant) {
            await ParentEnfant.create({
              parentUtilisateurId: utilisateur.id,
              apprenantId: apprenantEnfant.id,
            } as any);
          }

          imported++;
          results.push({
            ligne: idx + 1,
            email,
            statut: "succès",
            message: teacherBadge
              ? `Compte enseignant créé avec le matricule ${teacherBadge.matricule} et son QR code.`
              : "Compte créé",
            motDePasse: motDePasseSaisi ? undefined : motDePasseFinal,
            ...(teacherBadge ? { matricule: teacherBadge.matricule, qrCode: teacherBadge.qrCode } : {}),
          });
        } catch (err: any) {
          errors++;
          results.push({ ligne: idx + 1, email, statut: "erreur", message: err.message });
        }
      }

      return res.status(200).json({ success: true, importedCount: imported, errorCount: errors, details: results });
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    } finally {
      fs.unlink(filePath, () => {});
    }
  }
}
