import { Op, Transaction } from "sequelize";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { AnneeAcademique } from "../models/AnneeAcademique";
import { CursusApprenant } from "../models/CursusApprenant";
import { DossierEtudiant } from "../models/DossierEtudiant";
import { Echeance } from "../models/Echeance";
import { Echeancier } from "../models/Echeancier";
import { EcheancierAffectation } from "../models/EcheancierAffectation";
import { EcheancierLigne } from "../models/EcheancierLigne";
import { EcheancierVersion } from "../models/EcheancierVersion";
import { NiveauEtude } from "../models/NiveauEtude";

export interface LigneEcheancierEntree {
  niveauEtudeId: number;
  moisConcerne: string;
  montant: number;
  dateLimite: string;
  dateRecouvrement: string | null;
}

export interface ConfigurationEcheancierEntree {
  nom: string;
  anneeAcademiqueId: number;
  montantInscription: number;
  dateDebut: string;
  seuilTresEnRetardJours: number;
  statut: "actif" | "inactif";
  lignes: LigneEcheancierEntree[];
}

export class ErreurEcheancier extends Error {
  constructor(message: string, public readonly statusCode: number = 400) {
    super(message);
    this.name = "ErreurEcheancier";
  }
}

function estDateValide(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function estMoisValide(value: string): boolean {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return false;
  return true;
}

function dateLimiteDuMois(moisConcerne: string): string {
  const [year, month] = moisConcerne.split("-").map(Number);
  const date = new Date(year, month, 4);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-04`;
}

function montantValide(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

function dateOnlyDate(value: Date | string): Date {
  const [year, month, day] = dateOnlyText(value).split("-").map(Number);
  return new Date(year, month - 1, day);
}

function dateOnlyText(value: Date | string | null | undefined): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  return value instanceof Date && !Number.isNaN(value.getTime())
    ? `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`
    : "";
}

function moisEcheanceExistante(echeance: Echeance): string {
  const moisConcerne = String(echeance.moisConcerne || "");
  if (echeance.echeancierAffectationId && estMoisValide(moisConcerne)) return moisConcerne;

  const dateLimite = dateOnlyText(echeance.dateLimite);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateLimite)) {
    const [year, month] = dateLimite.split("-").map(Number);
    const moisPaiement = new Date(year, month - 2, 1);
    return `${moisPaiement.getFullYear()}-${String(moisPaiement.getMonth() + 1).padStart(2, "0")}`;
  }
  return estMoisValide(moisConcerne) ? moisConcerne : "";
}

export function validerConfigurationEcheancier(value: unknown): ConfigurationEcheancierEntree {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ErreurEcheancier("Configuration d’échéancier invalide.");
  }
  const input = value as Record<string, unknown>;
  const nom = typeof input.nom === "string" ? input.nom.trim() : "";
  const anneeAcademiqueId = Number(input.anneeAcademiqueId);
  const montantInscription = Number(input.montantInscription);
  const dateDebut = typeof input.dateDebut === "string" ? input.dateDebut : "";
  const seuilTresEnRetardJours = Number(input.seuilTresEnRetardJours);
  const statut = input.statut === "actif" ? "actif" : input.statut === "inactif" ? "inactif" : null;

  if (!nom || nom.length > 160) throw new ErreurEcheancier("Le nom est obligatoire (160 caractères maximum).");
  if (!Number.isSafeInteger(anneeAcademiqueId) || anneeAcademiqueId <= 0) throw new ErreurEcheancier("Année académique invalide.");
  if (!montantValide(montantInscription)) throw new ErreurEcheancier("Les frais d’inscription doivent être un montant FCFA entier positif ou nul.");
  if (!estDateValide(dateDebut)) throw new ErreurEcheancier("Date de début invalide.");
  if (!Number.isSafeInteger(seuilTresEnRetardJours) || seuilTresEnRetardJours < 1 || seuilTresEnRetardJours > 365) {
    throw new ErreurEcheancier("Le seuil de très grand retard doit être compris entre 1 et 365 jours.");
  }
  if (!statut) throw new ErreurEcheancier("Statut d’échéancier invalide.");
  if (!Array.isArray(input.lignes) || input.lignes.length === 0) {
    throw new ErreurEcheancier("Configurez au moins un montant mensuel.");
  }

  const keys = new Set<string>();
  const lignes = input.lignes.map((rawLine): LigneEcheancierEntree => {
    if (!rawLine || typeof rawLine !== "object" || Array.isArray(rawLine)) {
      throw new ErreurEcheancier("Une ligne mensuelle est invalide.");
    }
    const line = rawLine as Record<string, unknown>;
    const niveauEtudeId = Number(line.niveauEtudeId);
    const moisConcerne = typeof line.moisConcerne === "string" ? line.moisConcerne : "";
    const montant = Number(line.montant);
    const dateLimite = typeof line.dateLimite === "string" ? line.dateLimite : "";
    const dateRecouvrement = line.dateRecouvrement === null || line.dateRecouvrement === ""
      ? null
      : typeof line.dateRecouvrement === "string" ? line.dateRecouvrement : undefined;

    if (!Number.isSafeInteger(niveauEtudeId) || niveauEtudeId <= 0) throw new ErreurEcheancier("Niveau académique invalide.");
    if (!estMoisValide(moisConcerne)) throw new ErreurEcheancier("Mois invalide (format attendu : AAAA-MM).");
    if (!montantValide(montant)) throw new ErreurEcheancier("Chaque montant mensuel doit être un montant FCFA entier positif ou nul.");
    if (!estDateValide(dateLimite) || dateLimite !== dateLimiteDuMois(moisConcerne) || dateLimite < dateDebut) {
      throw new ErreurEcheancier("La date limite doit être le 04 du mois suivant le mois concerné.");
    }
    if (dateRecouvrement === undefined ||
        (dateRecouvrement !== null && (!estDateValide(dateRecouvrement) || dateRecouvrement.slice(0, 7) !== moisConcerne))) {
      throw new ErreurEcheancier("La date de recouvrement doit être valide et appartenir au mois concerné.");
    }
    const key = `${niveauEtudeId}:${moisConcerne}`;
    if (keys.has(key)) throw new ErreurEcheancier("Un niveau ne peut avoir qu’un montant par mois.");
    keys.add(key);
    return { niveauEtudeId, moisConcerne, montant, dateLimite, dateRecouvrement };
  });

  return {
    nom,
    anneeAcademiqueId,
    montantInscription,
    dateDebut,
    seuilTresEnRetardJours,
    statut,
    lignes,
  };
}

export class EcheancierService {
  private static async creerVersion(
    echeancier: Echeancier,
    version: number,
    input: ConfigurationEcheancierEntree,
    acteurId: number | null,
    transaction: Transaction
  ): Promise<void> {
    await EcheancierVersion.create({
      echeancierId: echeancier.id,
      version,
      montantInscription: input.montantInscription,
      dateDebut: dateOnlyDate(input.dateDebut),
      seuilTresEnRetardJours: input.seuilTresEnRetardJours,
      modifieParId: acteurId,
    }, { transaction });
    await EcheancierLigne.bulkCreate(input.lignes.map(ligne => ({
      echeancierId: echeancier.id,
      version,
      niveauEtudeId: ligne.niveauEtudeId,
      moisConcerne: ligne.moisConcerne,
      montant: ligne.montant,
      dateLimite: dateOnlyDate(ligne.dateLimite),
      dateRecouvrement: ligne.dateRecouvrement ? dateOnlyDate(ligne.dateRecouvrement) : null,
    })), { transaction });
  }

  static async lister(): Promise<Array<Record<string, unknown>>> {
    const echeanciers = await Echeancier.findAll({
      include: [{ association: Echeancier.associations.anneeAcademique }],
      order: [["updatedAt", "DESC"], ["id", "DESC"]],
    });
    return Promise.all(echeanciers.map(async echeancier => ({
      ...echeancier.toJSON(),
      lignes: await EcheancierLigne.findAll({
        where: { echeancierId: echeancier.id, version: echeancier.version },
        include: [{ association: EcheancierLigne.associations.niveauEtude }],
        order: [["moisConcerne", "ASC"], ["niveauEtudeId", "ASC"]],
      }),
    })));
  }

  static async creer(value: unknown, acteurId: number | null): Promise<Echeancier> {
    const input = validerConfigurationEcheancier(value);
    const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
    try {
      const annee = await AnneeAcademique.findByPk(input.anneeAcademiqueId, { transaction });
      if (!annee) throw new ErreurEcheancier("Année académique introuvable.");
      const niveaux = Array.from(new Set(input.lignes.map(ligne => ligne.niveauEtudeId)));
      const niveauxExistants = await NiveauEtude.count({ where: { id: { [Op.in]: niveaux } }, transaction });
      if (niveauxExistants !== niveaux.length) throw new ErreurEcheancier("Un ou plusieurs niveaux académiques sont introuvables.");

      const echeancier = await Echeancier.create({
        nom: input.nom,
        anneeAcademiqueId: input.anneeAcademiqueId,
        montantInscription: input.montantInscription,
        dateDebut: dateOnlyDate(input.dateDebut),
        seuilTresEnRetardJours: input.seuilTresEnRetardJours,
        version: 1,
        statut: input.statut,
        creeParId: acteurId,
      }, { transaction });
      await this.creerVersion(echeancier, 1, input, acteurId, transaction);
      await transaction.commit();
      return echeancier;
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  static async modifier(id: number, value: unknown, acteurId: number | null): Promise<Echeancier> {
    const input = validerConfigurationEcheancier(value);
    const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
    try {
      const echeancier = await Echeancier.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!echeancier) throw new ErreurEcheancier("Échéancier introuvable.", 404);
      if (echeancier.statut === "archive") throw new ErreurEcheancier("Un échéancier archivé ne peut pas être modifié.", 409);

      const annee = await AnneeAcademique.findByPk(input.anneeAcademiqueId, { transaction });
      if (!annee) throw new ErreurEcheancier("Année académique introuvable.");
      const niveaux = Array.from(new Set(input.lignes.map(ligne => ligne.niveauEtudeId)));
      const niveauxExistants = await NiveauEtude.count({ where: { id: { [Op.in]: niveaux } }, transaction });
      if (niveauxExistants !== niveaux.length) throw new ErreurEcheancier("Un ou plusieurs niveaux académiques sont introuvables.");

      const nouvelleVersion = Number(echeancier.version) + 1;
      await echeancier.update({
        nom: input.nom,
        anneeAcademiqueId: input.anneeAcademiqueId,
        montantInscription: input.montantInscription,
        dateDebut: dateOnlyDate(input.dateDebut),
        seuilTresEnRetardJours: input.seuilTresEnRetardJours,
        version: nouvelleVersion,
        statut: input.statut,
      }, { transaction });
      await this.creerVersion(echeancier, nouvelleVersion, input, acteurId, transaction);
      await transaction.commit();
      return echeancier;
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  static async dupliquer(id: number, acteurId: number | null): Promise<Echeancier> {
    const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
    try {
      const original = await Echeancier.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!original) throw new ErreurEcheancier("Échéancier introuvable.", 404);
      const lignes = await EcheancierLigne.findAll({
        where: { echeancierId: id, version: original.version },
        transaction,
      });
      const input: ConfigurationEcheancierEntree = {
        nom: `${original.nom} (copie)`.slice(0, 160),
        anneeAcademiqueId: Number(original.anneeAcademiqueId),
        montantInscription: Number(original.montantInscription),
        dateDebut: dateOnlyText(original.dateDebut),
        seuilTresEnRetardJours: Number(original.seuilTresEnRetardJours),
        statut: "inactif",
        lignes: lignes.map(ligne => ({
          niveauEtudeId: Number(ligne.niveauEtudeId),
          moisConcerne: ligne.moisConcerne,
          montant: Number(ligne.montant),
          dateLimite: dateOnlyText(ligne.dateLimite),
          dateRecouvrement: ligne.dateRecouvrement ? dateOnlyText(ligne.dateRecouvrement) : null,
        })),
      };
      const validation = validerConfigurationEcheancier(input);
      const copie = await Echeancier.create({
        nom: validation.nom,
        anneeAcademiqueId: validation.anneeAcademiqueId,
        montantInscription: validation.montantInscription,
        dateDebut: dateOnlyDate(validation.dateDebut),
        seuilTresEnRetardJours: validation.seuilTresEnRetardJours,
        version: 1,
        statut: "inactif",
        creeParId: acteurId,
      }, { transaction });
      await this.creerVersion(copie, 1, validation, acteurId, transaction);
      await transaction.commit();
      return copie;
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  static async affecter(id: number, acteurId: number | null): Promise<{
    affectationsCreees: number;
    echeancesActualisees: number;
    echeancesAjoutees: number;
    echeancesRetirees: number;
    dossiersSansConfiguration: number;
  }> {
    const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
    try {
      const echeancier = await Echeancier.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!echeancier) throw new ErreurEcheancier("Échéancier introuvable.", 404);
      if (echeancier.statut !== "actif") throw new ErreurEcheancier("Seul un échéancier actif peut être affecté.", 409);

      const lignes = await EcheancierLigne.findAll({
        where: { echeancierId: echeancier.id, version: echeancier.version },
        order: [["moisConcerne", "ASC"]],
        transaction,
      });
      const parNiveau = new Map<number, EcheancierLigne[]>();
      for (const ligne of lignes) {
        const niveauId = Number(ligne.niveauEtudeId);
        parNiveau.set(niveauId, [...(parNiveau.get(niveauId) || []), ligne]);
      }

      const cursus = await CursusApprenant.findAll({
        where: {
          anneeAcademiqueId: echeancier.anneeAcademiqueId,
          niveauEtudeId: { [Op.in]: Array.from(parNiveau.keys()) },
        },
        attributes: ["utilisateurId", "etablissementId", "niveauEtudeId"],
        transaction,
      });
      let affectationsCreees = 0;
      let echeancesActualisees = 0;
      let echeancesAjoutees = 0;
      let echeancesRetirees = 0;
      let dossiersSansConfiguration = 0;
      const dossiersTraites = new Set<number>();

      for (const cursusEtudiant of cursus) {
        const dossierWhere: Record<string, unknown> = {
          utilisateurId: cursusEtudiant.utilisateurId,
          statut: "actif",
        };
        if (cursusEtudiant.etablissementId) dossierWhere.etablissementId = cursusEtudiant.etablissementId;
        const dossier = await DossierEtudiant.findOne({
          where: dossierWhere,
          order: [["updatedAt", "DESC"]],
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!dossier || dossiersTraites.has(Number(dossier.id))) continue;
        dossiersTraites.add(Number(dossier.id));

        const lignesNiveau = parNiveau.get(Number(cursusEtudiant.niveauEtudeId));
        if (!lignesNiveau || lignesNiveau.length === 0) {
          dossiersSansConfiguration += 1;
          continue;
        }

        const affectationsExistantes = await EcheancierAffectation.findAll({
          where: { echeancierId: echeancier.id, dossierEtudiantId: dossier.id },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (affectationsExistantes.some(item => Number(item.version) === Number(echeancier.version))) continue;
        const affectation = await EcheancierAffectation.create({
          echeancierId: echeancier.id,
          dossierEtudiantId: dossier.id,
          version: Number(echeancier.version),
          seuilTresEnRetardJours: Number(echeancier.seuilTresEnRetardJours),
          affecteParId: acteurId,
        }, { transaction });
        affectationsCreees += 1;
        const echeancesExistantes = await Echeance.findAll({
          where: { dossierEtudiantId: dossier.id },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        const today = dateOnlyText(new Date());
        const monthsExistants = new Set(echeancesExistantes
          .filter(item => item.type === "scolarite")
          .map(moisEcheanceExistante));
        const lignesParMois = new Map(lignesNiveau.map((ligne, index) => [ligne.moisConcerne, { ligne, index }]));
        const inscriptionExiste = echeancesExistantes.some(item => item.type === "inscription");
        const dateInscription = dateOnlyDate(dossier.dateCreation || dossier.createdAt || echeancier.dateDebut);

        for (const ancienne of echeancesExistantes) {
          if (ancienne.type !== "inscription" && ancienne.type !== "scolarite") continue;
          const dateLimite = dateOnlyText(ancienne.dateLimite);
          const dateRecouvrement = dateOnlyText(ancienne.dateRecouvrement);
          if (ancienne.montantOriginal != null) continue;
          const historique = Number(ancienne.montantPaye || 0) > 0 ||
            dateLimite <= today || (dateRecouvrement && dateRecouvrement <= today);
          if (ancienne.type === "inscription") {
            if (Number(echeancier.montantInscription) <= 0) {
              if (!historique) {
                await ancienne.destroy({ transaction });
                echeancesRetirees += 1;
              }
            } else {
              const miseAJour: Record<string, unknown> = {
                montant: Number(echeancier.montantInscription),
                dateLimite: dateInscription,
                dateRecouvrement: null,
              };
              if (!historique) miseAJour.echeancierAffectationId = affectation.id;
              await ancienne.update(miseAJour, { transaction });
              echeancesActualisees += 1;
            }
            continue;
          }
          const moisAncien = moisEcheanceExistante(ancienne);
          const configuration = lignesParMois.get(moisAncien);
          if (!configuration) {
            if (historique) continue;
            await ancienne.destroy({ transaction });
            monthsExistants.delete(moisAncien);
            echeancesRetirees += 1;
            continue;
          }
          await ancienne.update({
            ...(!historique ? { echeancierAffectationId: affectation.id } : {}),
            numeroEcheance: configuration.index + 1,
            montant: Number(configuration.ligne.montant),
            moisConcerne: configuration.ligne.moisConcerne,
            dateLimite: dateOnlyDate(configuration.ligne.dateLimite),
            dateRecouvrement: configuration.ligne.dateRecouvrement
              ? dateOnlyDate(configuration.ligne.dateRecouvrement)
              : null,
          }, { transaction });
          echeancesActualisees += 1;
        }

        if (!inscriptionExiste && Number(echeancier.montantInscription) > 0) {
          await Echeance.create({
            dossierEtudiantId: dossier.id,
            echeancierAffectationId: affectation.id,
            type: "inscription",
            numeroEcheance: 1,
            montant: Number(echeancier.montantInscription),
            devise: "XAF",
            dateLimite: dateInscription,
            dateRecouvrement: null,
            statut: "impaye",
            moisConcerne: "inscription",
          }, { transaction });
          echeancesAjoutees += 1;
        }
        for (const ligne of lignesNiveau) {
          if (monthsExistants.has(ligne.moisConcerne)) continue;
          await Echeance.create({
            dossierEtudiantId: dossier.id,
            echeancierAffectationId: affectation.id,
            type: "scolarite",
            numeroEcheance: lignesNiveau.indexOf(ligne) + 1,
            montant: Number(ligne.montant),
            devise: "XAF",
            dateLimite: dateOnlyDate(ligne.dateLimite),
            dateRecouvrement: ligne.dateRecouvrement ? dateOnlyDate(ligne.dateRecouvrement) : null,
            statut: "impaye",
            moisConcerne: ligne.moisConcerne,
          }, { transaction });
          echeancesAjoutees += 1;
        }
      }
      await transaction.commit();
      return { affectationsCreees, echeancesActualisees, echeancesAjoutees, echeancesRetirees, dossiersSansConfiguration };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }
}
