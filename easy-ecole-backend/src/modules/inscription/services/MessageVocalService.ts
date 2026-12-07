import { Op, UniqueConstraintError } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { BordereauEcheance } from "../../comptabilite/models/BordereauEcheance";
import { Bordereau } from "../models/Bordereau";
import { CursusApprenant } from "../models/CursusApprenant";
import { DiffusionVocale, SourceDiffusionVocale } from "../models/DiffusionVocale";
import { DossierEtudiant } from "../models/DossierEtudiant";
import { Echeance } from "../models/Echeance";
import { MessageVocal } from "../models/MessageVocal";
import { MessageVocalVersion } from "../models/MessageVocalVersion";
import { NiveauEtude } from "../models/NiveauEtude";
import { formaterMessagePointage, SituationFinanciere } from "./SituationFinanciereService";
import { rendreMessageVocal } from "./MessageVocalTemplate";
import { RecouvrementPaiementService } from "./RecouvrementPaiementService";

export const SITUATIONS_MESSAGE_NORMAL = [
  "situation_non_configuree",
  "a_jour",
  "aucun_paiement",
  "paiement_partiel",
  "en_retard",
  "tres_en_retard",
  "frais_inscription_impayes",
] as const;

export const SITUATIONS_MESSAGE_RECOUVREMENT = [
  "paye_jour_meme",
  "non_paye",
  "paye_partiellement",
  "deja_paye_avant",
] as const;

export interface SelectionMessageResult {
  message: string | null;
  diffusionId: number | null;
  categorie: "normal" | "recouvrement";
  situation: string;
  erreur?: string;
  dejaTraitee?: boolean;
}

interface SelectionMessageInput {
  dossier: DossierEtudiant;
  utilisateurId: number;
  nom: string;
  prenoms: string;
  matricule: string;
  niveauEtude: string;
  situationFinanciere: SituationFinanciere;
  source: SourceDiffusionVocale;
  referenceSource: string;
  date: Date;
  numeroPassage?: number;
  heurePassage?: string;
}

function dateOnly(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  const result = String(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(result) ? result : null;
}

function formatMontant(value: number): string {
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Math.round(value))} FCFA`;
}

function formatDate(value: Date | null): string {
  return value
    ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(value)
    : "";
}

function formatHeureVocale(value: string | undefined): string {
  const match = /^(\d{1,2}):(\d{2})/.exec(value || "");
  return match ? `${match[1].padStart(2, "0")} heures ${match[2]}` : "";
}

function resteEcheance(echeance: Echeance): number {
  return Math.max(0, Number(echeance.montant || 0) - Number(echeance.montantPaye || 0));
}

function fallbackRecouvrement(situation: string, montantRestant: number, mois: string): string {
  const contexte = mois ? ` pour ${mois}` : "";
  const montant = formatMontant(montantRestant);
  switch (situation) {
    case "paye_jour_meme":
      return "Votre paiement du jour a bien été enregistré. Merci.";
    case "paye_partiellement":
      return `Votre paiement a été enregistré${contexte}. Il reste ${montant} à régler.`;
    case "deja_paye_avant":
      return "Votre paiement enregistré a déjà soldé l’échéance de recouvrement. Merci.";
    default:
      return `Votre échéance${contexte} n’est pas encore réglée. Le montant restant est de ${montant}.`;
  }
}

function fallbackNormal(
  situationFinanciere: SituationFinanciere,
  nom: string,
  numeroPassage?: number,
  heurePassage?: string,
): string {
  return formaterMessagePointage(
    situationFinanciere,
    nom,
    "",
    heurePassage,
    false,
    numeroPassage,
  );
}

export class ErreurMessageVocal extends Error {
  constructor(message: string, public readonly statusCode = 400) {
    super(message);
  }
}

export class MessageVocalService {
  static async lister(): Promise<MessageVocal[]> {
    return MessageVocal.findAll({ order: [["categorie", "ASC"], ["situation", "ASC"], ["niveauEtudeId", "ASC"]] });
  }

  static async enregistrer(
    value: unknown,
    acteurId: number | null,
    id?: number,
  ): Promise<MessageVocal> {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new ErreurMessageVocal("Configuration de message invalide.");
    }
    const input = value as Record<string, unknown>;
    const categorie = input.categorie;
    const situation = typeof input.situation === "string" ? input.situation : "";
    const contenu = typeof input.contenu === "string" ? input.contenu.trim() : "";
    const niveauEtudeId = input.niveauEtudeId === null || input.niveauEtudeId === ""
      ? null
      : Number(input.niveauEtudeId);
    const situations = categorie === "normal"
      ? SITUATIONS_MESSAGE_NORMAL as readonly string[]
      : categorie === "recouvrement"
        ? SITUATIONS_MESSAGE_RECOUVREMENT as readonly string[]
        : [];
    if (!situations.length || !situations.includes(situation)) {
      throw new ErreurMessageVocal("La catégorie ou la situation du message est invalide.");
    }
    if (!contenu || contenu.length > 2000) {
      throw new ErreurMessageVocal("Le message doit contenir entre 1 et 2 000 caractères.");
    }
    if (niveauEtudeId !== null && (!Number.isSafeInteger(niveauEtudeId) || niveauEtudeId <= 0)) {
      throw new ErreurMessageVocal("Le niveau académique sélectionné est invalide.");
    }
    if (niveauEtudeId !== null && !(await NiveauEtude.findByPk(niveauEtudeId))) {
      throw new ErreurMessageVocal("Le niveau académique sélectionné n’existe pas.", 404);
    }

    const fields = {
      categorie: categorie as "normal" | "recouvrement",
      situation,
      niveauEtudeId,
      contenu,
      actif: input.actif === undefined ? true : input.actif === true,
      modifieParId: acteurId,
    };
    const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
    try {
      if (id) {
        const message = await MessageVocal.findByPk(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!message) throw new ErreurMessageVocal("Modèle de message introuvable.", 404);
        const version = Number(message.version) + 1;
        await message.update({ ...fields, version }, { transaction });
        await MessageVocalVersion.create({
          messageVocalId: Number(message.id),
          version,
          ...fields,
        }, { transaction });
        await transaction.commit();
        return message;
      }
      const message = await MessageVocal.create({ ...fields, version: 1 }, { transaction });
      await MessageVocalVersion.create({
        messageVocalId: Number(message.id),
        version: 1,
        ...fields,
      }, { transaction });
      await transaction.commit();
      return message;
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  static async selectionnerEtRendre(input: SelectionMessageInput): Promise<SelectionMessageResult> {
    const echeances = input.dossier.echeances || [];
    const today = dateOnly(input.date);
    const recouvrement = echeances.filter(echeance =>
      Number(echeance.montant) > 0 && dateOnly(echeance.dateRecouvrement) === today);
    let categorie: "normal" | "recouvrement" = recouvrement.length > 0 ? "recouvrement" : "normal";
    let situation: string = input.situationFinanciere.statutDetail;
    let montantRestantRecouvrement = 0;
    let montantPayeJour = 0;
    let montantAttenduRecouvrement = 0;
    let montantPayeRecouvrement = 0;
    let dateRecouvrementEffective: string | null = null;
    const moisRecouvrement = Array.from(new Set(recouvrement.map(item => item.moisConcerne || "").filter(Boolean))).join(", ");
    let modele: MessageVocal | null = null;

    try {
      const existing = await DiffusionVocale.findOne({
        where: { source: input.source, referenceSource: input.referenceSource },
      });
      if (existing) {
        return {
          message: null,
          diffusionId: Number(existing.id),
          categorie: existing.categorie,
          situation: existing.situation,
          dejaTraitee: true,
        };
      }

      const situationRecouvrement = await RecouvrementPaiementService.calculerDossier(input.dossier, input.date);
      if (situationRecouvrement) {
        categorie = "recouvrement";
        montantAttenduRecouvrement = situationRecouvrement.montantCible;
        montantPayeRecouvrement = situationRecouvrement.montantPaye;
        montantPayeJour = situationRecouvrement.montantPayeJour;
        montantRestantRecouvrement = situationRecouvrement.montantRestant;
        dateRecouvrementEffective = situationRecouvrement.dateRecouvrement;
        situation = montantRestantRecouvrement <= 0
          ? montantPayeJour >= montantAttenduRecouvrement ? "paye_jour_meme" : "deja_paye_avant"
          : montantPayeRecouvrement > 0 ? "paye_partiellement" : "non_paye";
      } else if (categorie === "recouvrement") {
        montantAttenduRecouvrement = recouvrement.reduce((sum, item) => sum + Number(item.montant || 0), 0);
        montantPayeRecouvrement = recouvrement.reduce((sum, item) => sum + Number(item.montantPaye || 0), 0);
        montantRestantRecouvrement = recouvrement.reduce((sum, item) => sum + resteEcheance(item), 0);
        const echeanceIds = recouvrement.map(item => Number(item.id)).filter(Number.isSafeInteger);
        if (echeanceIds.length > 0) {
          const imputations = await BordereauEcheance.findAll({
            where: { echeanceId: { [Op.in]: echeanceIds } },
            attributes: ["bordereauId", "montantImpute"],
          });
          const bordereauIds = Array.from(new Set(imputations.map(item => Number(item.bordereauId))));
          const bordereauxDuJour = bordereauIds.length > 0
            ? await Bordereau.findAll({
              where: { id: { [Op.in]: bordereauIds }, statut: "traite", datePaiement: today },
              attributes: ["id"],
            })
            : [];
          const idsPayesDuJour = new Set(bordereauxDuJour.map(item => Number(item.id)));
          montantPayeJour = imputations.reduce((sum, item) =>
            sum + (idsPayesDuJour.has(Number(item.bordereauId)) ? Number(item.montantImpute || 0) : 0), 0);
        }
        if (montantRestantRecouvrement <= 0) {
          situation = montantPayeJour > 0 ? "paye_jour_meme" : "deja_paye_avant";
        } else if (montantPayeJour > 0 || recouvrement.some(item => Number(item.montantPaye || 0) > 0)) {
          situation = "paye_partiellement";
        } else {
          situation = "non_paye";
        }
      }

      const cursus = await CursusApprenant.findOne({
        where: { utilisateurId: input.utilisateurId },
        include: [{ association: CursusApprenant.associations.niveauEtude, attributes: ["id", "libelle"], required: false }],
        order: [["updatedAt", "DESC"]],
      });
      const niveauId = cursus?.niveauEtudeId ? Number(cursus.niveauEtudeId) : null;
      modele = await MessageVocal.findOne({
        where: { categorie, situation, niveauEtudeId: niveauId, actif: true },
        order: [["updatedAt", "DESC"], ["id", "DESC"]],
      }) || await MessageVocal.findOne({
        where: { categorie, situation, niveauEtudeId: null, actif: true },
        order: [["updatedAt", "DESC"], ["id", "DESC"]],
      });
      const moisConcernes = categorie === "recouvrement"
        ? moisRecouvrement
        : Array.from(new Set(echeances.filter(item => resteEcheance(item) > 0).map(item => item.moisConcerne || "").filter(Boolean))).join(", ");
      const dateParts = dateRecouvrementEffective?.split("-").map(Number);
      const dateLimite = dateParts
        ? new Date(dateParts[0], dateParts[1] - 1, dateParts[2])
        : input.situationFinanciere.prochaineEcheance?.dateLimite || null;
      const variables: Record<string, string> = {
        nom_etudiant: input.nom.trim(),
        prenom_etudiant: input.prenoms.trim(),
        niveau: input.niveauEtude && input.niveauEtude !== "Niveau non renseigné" ? input.niveauEtude : "",
        matricule: input.matricule.trim(),
        montant_total: formatMontant(input.situationFinanciere.sommeGlobale),
        montant_attendu: formatMontant(categorie === "recouvrement"
          ? montantAttenduRecouvrement
          : input.situationFinanciere.montantAttenduDate),
        montant_paye: formatMontant(categorie === "recouvrement"
          ? montantPayeRecouvrement
          : input.situationFinanciere.montantPaye),
        montant_restant: formatMontant(categorie === "recouvrement" ? montantRestantRecouvrement : input.situationFinanciere.resteAPayer),
        mois_concernes: moisConcernes,
        date_limite: formatDate(dateLimite),
        frais_inscription: formatMontant(input.situationFinanciere.resteInscriptionSession),
      };
      if (Number.isSafeInteger(input.numeroPassage) && Number(input.numeroPassage) > 0) {
        variables.numero_passage = String(input.numeroPassage);
      }
      const heurePassage = formatHeureVocale(input.heurePassage);
      if (heurePassage) variables.heure_passage = heurePassage;
      const contenu = modele
        ? rendreMessageVocal(modele.contenu, variables)
        : categorie === "recouvrement"
          ? fallbackRecouvrement(situation, montantRestantRecouvrement, moisRecouvrement)
          : fallbackNormal(
            input.situationFinanciere,
            `${input.prenoms.trim()} ${input.nom.trim()}`.trim(),
            input.numeroPassage,
            input.heurePassage,
          );
      const diffusion = await DiffusionVocale.create({
        dossierEtudiantId: Number(input.dossier.id),
        messageVocalId: modele ? Number(modele.id) : null,
        messageVersion: modele ? Number(modele.version) : null,
        source: input.source,
        referenceSource: input.referenceSource,
        categorie,
        situation,
        contenu,
        statut: "selectionne",
        erreur: null,
      });
      return { message: contenu, diffusionId: Number(diffusion.id), categorie, situation };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Erreur inattendue lors de la sélection du message.";
      try {
        const diffusion = await DiffusionVocale.create({
          dossierEtudiantId: Number(input.dossier.id),
          messageVocalId: modele ? Number(modele.id) : null,
          messageVersion: modele ? Number(modele.version) : null,
          source: input.source,
          referenceSource: input.referenceSource,
          categorie,
          situation,
          contenu: "",
          statut: "echec",
          erreur: message,
        });
        return { message: null, diffusionId: Number(diffusion.id), categorie, situation, erreur: message };
      } catch (logError) {
        if (logError instanceof UniqueConstraintError) {
          const existingDiffusion = await DiffusionVocale.findOne({
            where: { source: input.source, referenceSource: input.referenceSource },
          });
          if (existingDiffusion) {
            return {
              message: null,
              diffusionId: Number(existingDiffusion.id),
              categorie: existingDiffusion.categorie,
              situation: existingDiffusion.situation,
              dejaTraitee: true,
            };
          }
        }
        console.error("[MessageVocal] impossible d’enregistrer l’échec de sélection", logError);
        return { message: null, diffusionId: null, categorie, situation, erreur: message };
      }
    }
  }

  static async enregistrerResultat(
    id: number,
    statut: "diffuse" | "echec",
    erreur: string | null,
  ): Promise<DiffusionVocale> {
    const diffusion = await DiffusionVocale.findByPk(id);
    if (!diffusion) throw new ErreurMessageVocal("Diffusion vocale introuvable.", 404);
    if (diffusion.statut === "echec" || diffusion.statut === "diffuse") return diffusion;
    await diffusion.update({ statut, erreur });
    return diffusion;
  }
}
