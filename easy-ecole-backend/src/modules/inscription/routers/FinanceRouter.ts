import express from "express"
import { NextFunction, Request, Response } from "express";
import path from "path";
import { FindOptions, InferAttributes, Op, Transaction } from "sequelize";
import { BORDEREAU_BANK_REFERENCES, Bordereau, banqueDepuisReferenceBancaire } from "../models/Bordereau";
import { Quitus } from "../models/Quitus";
import { MODULE_MODEL_PREFIX } from "../InscriptionModule";
import { Echeance } from "../models/Echeance";
import { DossierEtudiant } from "../models/DossierEtudiant";
import { DemandeInscription } from "../models/DemandeInscription";
import { Utilisateur } from "../../auth/models/Utilisateur";
import { Apprenant } from "../../auth/models/Apprenant";
import { Etablissement } from "../../etablissement/models/Etablissement";
import { TypeOperationBordereau } from "../models/TypeOperationBordereau";
import { PaiementInscription } from "../models/PaiementInscription";
import { TypesPaiement } from "../../../core/enums/TypesPaiement";
import { RolesUtilisateur } from "../../../core/enums/RolesUtilisateur";
import { AuthSuperviseurGeneralOuAdmin } from "../../../core/middlewares/AuthSuperviseurGeneralOuAdmin";
import { AuthEsacompta } from "../../../core/middlewares/AuthEsacompta";
import {
  construireSuiviRecouvrements,
  GranulariteRecouvrement,
  LigneRecouvrementAgregee,
} from "../services/SuiviRecouvrementService";
import CheckPermission from "../../../core/middlewares/CheckPermission";
import Authenticate from "../../../core/middlewares/Authenticate";
import { ImputationService, ResultatImputation } from "../services/ImputationService";
import { GenererNotificationImputation } from "../services/NotificationImputationService";
import { EtatPreInscription, PreInscription } from "../models/PreInscription";
import { Session } from "../models/Session";
import { AnneeAcademique } from "../models/AnneeAcademique";
import { NiveauEtude } from "../models/NiveauEtude";
import { Parcours } from "../models/Parcours";
import { ParcoursChoisi } from "../models/ParcoursChoisi";
import { BordereauDossierService } from "../services/BordereauDossierService";
import { SnapshotService } from "../services/SnapshotService";
import { BordereauAffectationService } from "../services/BordereauAffectationService";
import { attribuerNumeroSequenceBordereaux } from "../services/BordereauSequenceService";
import {
  creerConflitNumeroBordereau,
  enrichirConflitNumeroBordereau,
  trouverBordereauAvecNumero,
} from "../services/BordereauNumeroUniciteService";
import { creerHandlersAffectationBordereau } from "../controllers/BordereauAffectationController";
import HikvisionEnrollmentService from "../services/HikvisionEnrollmentService";
import { DatabaseConnection } from "../../../core/helpers/DatabaseConnection";
import { EmailSender } from "../../../core/helpers/EmailSender";
import { DocGenGeneratorService } from "../../docgen/services/DocGenGeneratorService";
import { creerEcritureComptable } from "../../comptabilite/helpers/ComptabiliteHelper";
import { nanoid } from "nanoid";
import FinanceEcheanceController from "../controllers/FinanceEcheanceController";
import SituationFinanciereController from "../controllers/SituationFinanciereController";
import { AnalyseBancaireController } from "../controllers/AnalyseBancaireController";
import { BordereauEcheance } from "../../comptabilite/models/BordereauEcheance";
import { PortefeuilleCredit } from "../../comptabilite/models/PortefeuilleCredit";
import { EcritureComptable } from "../../comptabilite/models/EcritureComptable";
import { Compte } from "../../comptabilite/models/Compte";
import {
  canAccessFinanceWithoutSite,
  canSelectFinanceSite,
  getFinanceBordereauAccessSiteScopeId,
  getFinanceSiteScopeId,
} from "../services/FinanceSiteScope";

/**
 * Router dédié aux opérations financières ESA-COMPTA.
 * Monté sous /inscription/finance dans InscriptionRoutes.ts.
 */
const router = express.Router();
const bordereauBankReferenceSet = new Set<string>(BORDEREAU_BANK_REFERENCES);

class BordereauTraiteOperationError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "BordereauTraiteOperationError";
  }
}

function statutEcheanceApresCorrection(echeance: Echeance, montantPaye: number): Echeance['statut'] {
  const montant = Number(echeance.montant || 0);
  if (montantPaye >= montant) return 'paye';
  if (montantPaye > 0) return 'partiel';

  const limite = new Date(echeance.dateLimite);
  limite.setHours(0, 0, 0, 0);
  const aujourdHui = new Date();
  aujourdHui.setHours(0, 0, 0, 0);
  return limite < aujourdHui ? 'en_retard' : 'impaye';
}

async function verifierBordereauTraiteModifiable(
  bordereau: Bordereau,
  transaction: Transaction,
): Promise<number[]> {
  if (!bordereau.dateSaisieComptable) {
    throw new BordereauTraiteOperationError(409, "La date de traitement est absente; cette opération doit être vérifiée par un administrateur.");
  }

  const dossiers = await DossierEtudiant.findAll({
    where: { utilisateurId: bordereau.utilisateurId },
    attributes: ['id'],
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  const dossierIds = dossiers.map(dossier => Number(dossier.id));
  const dateTraitement = new Date(bordereau.dateSaisieComptable);
  const memeInstantOuApres = {
    [Op.or]: [
      { dateSaisieComptable: { [Op.gt]: dateTraitement } },
      { dateSaisieComptable: dateTraitement, id: { [Op.gt]: bordereau.id } },
    ],
  };

  const paiementSuivant = await Bordereau.findOne({
    where: {
      utilisateurId: bordereau.utilisateurId,
      statut: 'traite',
      id: { [Op.ne]: bordereau.id },
      ...memeInstantOuApres,
    },
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  if (paiementSuivant) {
    throw new BordereauTraiteOperationError(
      409,
      "Ce bordereau ne peut pas être modifié ou supprimé car un paiement plus récent existe pour cet étudiant.",
    );
  }

  const paiementDirectSuivant = await PaiementInscription.findOne({
    where: {
      utilisateurId: bordereau.utilisateurId,
      createdAt: { [Op.gt]: dateTraitement },
      [Op.or]: [
        { description: null },
        { description: { [Op.notLike]: `%bordereau #${bordereau.id} (%` } },
      ],
    },
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  if (paiementDirectSuivant) {
    throw new BordereauTraiteOperationError(
      409,
      "Ce bordereau ne peut pas être modifié ou supprimé car un autre paiement a été enregistré depuis.",
    );
  }

  if (dossierIds.length > 0) {
    const mouvementSuivant = await PortefeuilleCredit.findOne({
      where: {
        dossierEtudiantId: { [Op.in]: dossierIds },
        createdAt: { [Op.gt]: dateTraitement },
        [Op.or]: [
          { bordereauId: { [Op.ne]: bordereau.id } },
          { bordereauId: null },
        ],
      },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (mouvementSuivant) {
      throw new BordereauTraiteOperationError(
        409,
        "Ce bordereau ne peut pas être modifié ou supprimé car le portefeuille de l'étudiant a été utilisé depuis.",
      );
    }

    const debutTraitement = new Date(dateTraitement.getTime() - 15000);
    const finTraitement = new Date(dateTraitement.getTime() + 15000);
    const consommationHistoriqueNonRattachee = await PortefeuilleCredit.findOne({
      where: {
        dossierEtudiantId: { [Op.in]: dossierIds },
        type: 'consommation',
        bordereauId: null,
        createdAt: { [Op.between]: [debutTraitement, finTraitement] },
      },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (consommationHistoriqueNonRattachee) {
      throw new BordereauTraiteOperationError(
        409,
        "L'imputation historique du portefeuille n'est pas rattachée à ce bordereau. Une vérification comptable est nécessaire avant correction.",
      );
    }
  }

  return dossierIds;
}

async function retirerImputationBordereau(
  bordereau: Bordereau,
  dossierIds: number[],
  transaction: Transaction,
): Promise<void> {
  const lettrages = await BordereauEcheance.findAll({
    where: { bordereauId: bordereau.id },
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  const mouvements = await PortefeuilleCredit.findAll({
    where: { bordereauId: bordereau.id },
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  const variationParEcheance = new Map<number, number>();

  for (const lettrage of lettrages) {
    const echeanceId = Number(lettrage.echeanceId);
    variationParEcheance.set(
      echeanceId,
      (variationParEcheance.get(echeanceId) || 0) - Number(lettrage.montantImpute || 0),
    );
  }
  for (const mouvement of mouvements) {
    if (mouvement.type !== 'consommation' || !mouvement.echeanceId) continue;
    const echeanceId = Number(mouvement.echeanceId);
    variationParEcheance.set(
      echeanceId,
      (variationParEcheance.get(echeanceId) || 0) + Number(mouvement.montant || 0),
    );
  }
  if (bordereau.echeanceId) {
    const echeanceId = Number(bordereau.echeanceId);
    if (!variationParEcheance.has(echeanceId)) variationParEcheance.set(echeanceId, 0);
  }

  for (const [echeanceId, variation] of variationParEcheance) {
    const echeance = await Echeance.findByPk(echeanceId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!echeance) {
      throw new BordereauTraiteOperationError(409, `L'échéance #${echeanceId} liée au bordereau est introuvable.`);
    }
    const montantPaye = Math.round((Number(echeance.montantPaye || 0) + variation) * 100) / 100;
    if (montantPaye < 0) {
      throw new BordereauTraiteOperationError(
        409,
        `Le solde payé de l'échéance #${echeanceId} ne permet pas de retirer ce bordereau.`,
      );
    }
    echeance.montantPaye = montantPaye;
    echeance.statut = statutEcheanceApresCorrection(echeance, montantPaye);
    if (echeance.statut !== 'paye') echeance.datePaiement = null;
    await echeance.save({ transaction });
  }

  if (lettrages.length > 0) {
    await BordereauEcheance.destroy({
      where: { bordereauId: bordereau.id },
      transaction,
      force: true,
    });
  }
  if (mouvements.length > 0) {
    await PortefeuilleCredit.destroy({
      where: { bordereauId: bordereau.id },
      transaction,
    });
  }
}

async function contrepasserDerniereEcritureBordereau(
  req: Request,
  bordereau: Bordereau,
  transaction: Transaction,
): Promise<void> {
  const ecritures = await EcritureComptable.findAll({
    where: {
      moduleSource: 'inscription',
      referenceModuleId: String(bordereau.id),
      libelle: { [Op.like]: `Paiement bordereau #${bordereau.id}%` },
    },
    order: [['id', 'DESC']],
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  const ecriture = ecritures[0];
  if (!ecriture) return;

  const referenceContrepassation = `bordereau-reversal-${ecriture.id}`;
  const dejaContrepasssee = await EcritureComptable.findOne({
    where: { referenceModuleId: referenceContrepassation },
    transaction,
  });
  if (dejaContrepasssee) return;

  const [compteDebit, compteCredit] = await Promise.all([
    Compte.findByPk(ecriture.compteDebitId, { transaction }),
    Compte.findByPk(ecriture.compteCreditId, { transaction }),
  ]);
  if (!compteDebit || !compteCredit) {
    throw new BordereauTraiteOperationError(409, "Les comptes de l'écriture comptable d'origine sont introuvables.");
  }

  await creerEcritureComptable({
    req,
    journalCode: 'VEN',
    compteDebitNumero: compteCredit.numero,
    compteCreditNumero: compteDebit.numero,
    montant: Number(ecriture.montant),
    libelle: `Contrepassation bordereau #${bordereau.id} - écriture ${ecriture.numeroEcriture}`,
    reference: `REV-${bordereau.id}-${ecriture.id}`,
    moduleSource: 'inscription',
    referenceModuleId: referenceContrepassation,
    transaction,
  });
}

const chargerDemandeAvecFraisSession = (utilisateurId: number, etablissementId?: number, transaction?: Transaction) =>
  DemandeInscription.findOne({
    where: { utilisateurId, ...(etablissementId ? { etablissementId } : {}) },
    include: [{
      association: DemandeInscription.associations.session,
      include: [Session.associations.fraisInscription, Session.associations.fraisScolarite],
    }],
    order: [['createdAt', 'DESC']],
    transaction,
  });

const obtenirFraisSession = (demande: DemandeInscription | null) => {
  const fraisInscription = (demande?.session?.fraisInscription || [])
    .reduce((sum, frais) => sum + Number(frais.montant || 0), 0);
  const fraisScolarite = (demande?.session?.fraisScolarite || []).find(frais => frais.actif) ?? null;
  return {
    fraisInscription,
    fraisScolarite: Number(fraisScolarite?.montant || 0),
    modaliteScolarite: fraisScolarite?.modalite ?? null,
  };
};

const chargerContexteFraisSession = async (
  utilisateurId: number,
  etablissementId?: number,
  transaction?: Transaction,
) => {
  const demande = await chargerDemandeAvecFraisSession(utilisateurId, etablissementId, transaction);
  const dossiers = await DossierEtudiant.findAll({
    where: { utilisateurId, ...(etablissementId ? { etablissementId } : {}) },
    order: [['id', 'DESC']],
    transaction,
  });
  const dossierCible = dossiers.find(dossier => dossier.statut === 'actif') ?? dossiers[0];
  const snapshot = dossierCible
    ? SnapshotService.deserialiser(dossierCible.fraisScolariteSnapshot)
    : null;
  const fraisSession = obtenirFraisSession(demande);
  const echeances = dossierCible
    ? await Echeance.findAll({
      where: { dossierEtudiantId: dossierCible.id, type: ['inscription', 'scolarite'] },
      transaction,
    })
    : [];
  const echeancesInscription = echeances.filter(echeance => echeance.type === 'inscription');
  const echeancesScolarite = echeances.filter(echeance => echeance.type === 'scolarite');
  const totalInscriptionEcheances = Math.round(
    echeancesInscription.reduce((sum, echeance) => sum + Number(echeance.montant || 0), 0)
  );
  const totalScolariteEcheances = Math.round(
    echeancesScolarite.reduce((sum, echeance) => sum + Number(echeance.montant || 0), 0)
  );
  // Les échéances réellement générées (barème facturé) priment sur le snapshot
  // et la session : elles seules reflètent ce que l'étudiant doit payer.
  // Sans cela, un snapshot à 0 en inscription faisait démarrer la cascade
  // directement sur la scolarité (inscription jamais imputée).
  const frais = {
    fraisInscription: totalInscriptionEcheances > 0
      ? totalInscriptionEcheances
      : Math.round(Number(snapshot ? snapshot.montantInscription : fraisSession.fraisInscription || 0)),
    fraisScolarite: totalScolariteEcheances > 0
      ? totalScolariteEcheances
      : Math.round(Number(snapshot ? snapshot.montantScolarite : fraisSession.fraisScolarite || 0)),
    modaliteScolarite: snapshot?.modaliteScolarite ?? fraisSession.modaliteScolarite,
  };
  const dejaPayeInscription = Math.round(echeancesInscription
    .reduce((sum, echeance) => sum + Number(echeance.montantPaye || 0), 0));
  const dejaPayeScolarite = Math.round(echeancesScolarite
    .reduce((sum, echeance) => sum + Number(echeance.montantPaye || 0), 0));

  return {
    frais,
    dossiers,
    dossierCible,
    dejaPayeInscription,
    resteInscription: Math.max(0, Math.round(frais.fraisInscription - dejaPayeInscription)),
    dejaPayeScolarite,
    resteScolarite: Math.max(0, Math.round(frais.fraisScolarite - dejaPayeScolarite)),
  };
};

const exigerSiteFinance = (req: Request, res: Response, next: NextFunction) => {
  if (!getFinanceSiteScopeId(req) && !canAccessFinanceWithoutSite(req)) {
    return res.status(403).json({ success: false, message: "Sélectionnez un site actif pour accéder aux bordereaux." });
  }
  return next();
};

const affectationRecouvrementHandlers = creerHandlersAffectationBordereau(
  "recouvrement",
  req => getFinanceSiteScopeId(req),
);

const dateOnlyUtc = (date: Date): string => date.toISOString().slice(0, 10);

const parseDateOnlyUtc = (value: string): Date | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || dateOnlyUtc(date) !== value ? null : date;
};

router.get('/analyse-bancaire', [AuthSuperviseurGeneralOuAdmin], AnalyseBancaireController.getStatistiquesBancaires);

router.get('/suivi-recouvrements', [AuthSuperviseurGeneralOuAdmin], async (req: Request, res: Response) => {
  try {
    const dateFinQuery = req.query.dateFin;
    const dateDebutQuery = req.query.dateDebut;
    const granulariteQuery = req.query.granularite;
    if (
      (dateDebutQuery !== undefined && typeof dateDebutQuery !== 'string')
      || (dateFinQuery !== undefined && typeof dateFinQuery !== 'string')
      || (granulariteQuery !== undefined && typeof granulariteQuery !== 'string')
    ) {
      return res.status(400).json({ success: false, message: "Filtres de suivi invalides" });
    }

    const dateFin = parseDateOnlyUtc(
      dateFinQuery as string | undefined || dateOnlyUtc(new Date())
    );
    const dateFinPourDebut = dateFin ? new Date(dateFin) : null;
    dateFinPourDebut?.setUTCDate(dateFinPourDebut.getUTCDate() - 29);
    const dateDebut = parseDateOnlyUtc(
      dateDebutQuery as string | undefined || (dateFinPourDebut ? dateOnlyUtc(dateFinPourDebut) : '')
    );
    const granularite = ((granulariteQuery as string | undefined) || 'jour') as GranulariteRecouvrement;

    if (!dateDebut || !dateFin || dateDebut > dateFin) {
      return res.status(400).json({ success: false, message: "La période sélectionnée est invalide" });
    }
    if (!['jour', 'semaine'].includes(granularite)) {
      return res.status(400).json({ success: false, message: "La fréquence doit être jour ou semaine" });
    }

    const nombreJours = Math.floor((dateFin.getTime() - dateDebut.getTime()) / 86400000) + 1;
    if (nombreJours > 366) {
      return res.status(400).json({ success: false, message: "La période ne peut pas dépasser 366 jours" });
    }

    const dateFinExclusive = new Date(dateFin);
    dateFinExclusive.setUTCDate(dateFinExclusive.getUTCDate() + 1);
    const sequelize = DatabaseConnection.getInstance().sequelize;
    const bordereauAlias = `${MODULE_MODEL_PREFIX}Bordereau`;
    const lignes = await Bordereau.findAll({
      attributes: [
        'saisiParId',
        [sequelize.fn('DATE', sequelize.col(`${bordereauAlias}.dateSaisieComptable`)), 'date'],
        [sequelize.fn('COUNT', sequelize.col(`${bordereauAlias}.id`)), 'nombre'],
        [sequelize.fn('COALESCE', sequelize.fn('SUM', sequelize.col(`${bordereauAlias}.montant`)), 0), 'montantTotal'],
      ],
      include: [{
        association: Bordereau.associations.saisiPar,
        attributes: ['id', 'nom', 'prenoms'],
        required: false,
      }],
      where: {
        saisiParId: { [Op.ne]: null },
        dateSaisieComptable: { [Op.gte]: dateDebut, [Op.lt]: dateFinExclusive },
      },
      group: [
        sequelize.col(`${bordereauAlias}.saisiParId`),
        sequelize.fn('DATE', sequelize.col(`${bordereauAlias}.dateSaisieComptable`)),
        sequelize.col('saisiPar.id'),
        sequelize.col('saisiPar.nom'),
        sequelize.col('saisiPar.prenoms'),
      ],
      order: [[sequelize.fn('DATE', sequelize.col(`${bordereauAlias}.dateSaisieComptable`)), 'ASC']],
    });

    const suivi = construireSuiviRecouvrements(
      lignes.map(ligne => ligne.get({ plain: true }) as Bordereau & LigneRecouvrementAgregee),
      dateDebut,
      dateFin,
      granularite
    );

    return res.status(200).json({
      success: true,
      data: {
        periode: { dateDebut: dateOnlyUtc(dateDebut), dateFin: dateOnlyUtc(dateFin), granularite },
        ...suivi,
      },
    });
  } catch (error) {
    console.error("Erreur chargement suivi des recouvrements:", error);
    return res.status(500).json({ success: false, message: "Impossible de charger le suivi des recouvrements" });
  }
});

/**
 * @openapi
 * /inscription/finance/bordereaux-a-traiter:
 *   get:
 *     tags: [Finance]
 *     summary: Liste des bordereaux validés par l'Audit, en attente de saisie comptable
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: query
 *         name: statut
 *         description: Filtrer par statut, valeurs multiples séparées par des virgules
 *         schema:
 *           type: string
 *           enum: [en_attente, valide, en_saisie_comptable, traite, rejete]
 *       - in: query
 *         name: etablissementId
 *         description: Site actif du compte ESA-COMPTA; un administrateur peut choisir un site
 *         schema:
 *           type: integer
 *       - in: query
 *         name: anneeAcademiqueId
 *         schema:
 *           type: integer
 *       - in: query
 *         name: niveauEtudeId
 *         schema:
 *           type: integer
 *       - in: query
 *         name: parcoursId
 *         schema:
 *           type: integer
 *       - in: query
 *         name: typeOperationId
 *         schema:
 *           type: integer
 *       - in: query
 *         name: saisiParId
 *         description: Filtrer par l'identifiant du recouvreur ayant saisi le paiement
 *         schema:
 *           type: integer
 *       - in: query
 *         name: valideParId
 *         description: Filtrer par l'identifiant de l'auditeur ayant validé le bordereau
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Liste des bordereaux, avec les recouvreurs disponibles pour le statut traite
 */
router.get('/bordereaux-a-traiter', [AuthEsacompta, CheckPermission('action.finance.bordereau.voir')], async (req: Request, res: Response) => {
  try {
    const sequelize = DatabaseConnection.getInstance().sequelize;
    let siteScopeId = getFinanceBordereauAccessSiteScopeId(req);
    const etablissementIdQuery = req.query.etablissementId;
    if (etablissementIdQuery !== undefined) {
      const requestedSiteId = Number(etablissementIdQuery);
      if (
        typeof etablissementIdQuery !== 'string'
        || !/^\d+$/.test(etablissementIdQuery)
        || !Number.isSafeInteger(requestedSiteId)
        || requestedSiteId <= 0
      ) {
        return res.status(400).json({ success: false, message: "Identifiant du site invalide" });
      }

      const siteActif = await Etablissement.findOne({
        where: { id: requestedSiteId, actif: true },
        attributes: ['id'],
      });
      if (!siteActif) {
        return res.status(404).json({ success: false, message: "Site inexistant ou inactif" });
      }

      if ((req as any).utilisateurRole === RolesUtilisateur.ESA_COMPTA) {
        if (!canSelectFinanceSite(req, requestedSiteId)) {
          return res.status(403).json({ success: false, message: "Vous ne pouvez consulter que le site actif de votre compte." });
        }
      }
      siteScopeId = requestedSiteId;
    }
    if (!siteScopeId && !canAccessFinanceWithoutSite(req)) {
      return res.status(403).json({ success: false, message: "Aucun site actif sélectionné" });
    }

    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(500, Math.max(1, parseInt(req.query.limit as string) || 500));
    const offset = (page - 1) * limit;

    let options: FindOptions<InferAttributes<Bordereau>> = {
      include: [
        { association: Bordereau.associations.echeance, include: [Echeance.associations.dossierEtudiant] },
        Bordereau.associations.utilisateur,
        Bordereau.associations.validePar,
        Bordereau.associations.saisiPar,
        Bordereau.associations.typeOperation
      ],
      order: [['dateValidation', 'ASC']]
    }

    let statutsRecherches: string[];
    const statutQuery = req.query.statut as string | string[] | undefined;
    if (!statutQuery) {
      statutsRecherches = ['valide', 'en_saisie_comptable'];
    } else {
      const raw: string = Array.isArray(statutQuery) ? statutQuery.join(',') : statutQuery;
      const valides = ['en_attente', 'valide', 'en_saisie_comptable', 'traite', 'rejete'];
      statutsRecherches = raw.split(',').map((s: string) => s.trim()).filter((s: string) => valides.includes(s));
      if (statutsRecherches.length === 0) {
        return res.status(400).json({ success: false, message: "Statut(s) de bordereau invalide(s)" });
      }
    }
    if ((req as any).utilisateurRole === RolesUtilisateur.ESA_COMPTA) {
      statutsRecherches = statutsRecherches.filter(statut =>
        statut === 'valide' || statut === 'en_saisie_comptable' || statut === 'traite'
      );
      if (statutsRecherches.length === 0) {
        return res.status(200).json({ data: [], pagination: { page, limit, total: 0, totalPages: 0 } });
      }
    }
    options.where = {
      statut: statutsRecherches as any,
      ...(siteScopeId ? { etablissementId: siteScopeId } : {})
    }

    const recouvreursBordereaux = statutsRecherches.includes('traite')
      ? await Bordereau.findAll({
        attributes: ['saisiParId'],
        where: {
          statut: 'traite',
          saisiParId: { [Op.ne]: null },
          ...(siteScopeId ? { etablissementId: siteScopeId } : {}),
        },
        group: [sequelize.col(`${MODULE_MODEL_PREFIX}Bordereau.saisiParId`)],
      })
      : [];
    const recouvreurIds = [...new Set(
      recouvreursBordereaux
        .map(row => Number(row.saisiParId))
        .filter(id => Number.isSafeInteger(id) && id > 0)
    )];
    const recouvreurs = recouvreurIds.length > 0
      ? await Utilisateur.findAll({
        attributes: ['id', 'nom', 'prenoms'],
        where: { id: { [Op.in]: recouvreurIds } },
        order: [['nom', 'ASC'], ['prenoms', 'ASC']],
      })
      : [];
    const auditeursBordereaux = statutsRecherches.includes('traite')
      ? await Bordereau.findAll({
        attributes: ['valideParId'],
        where: {
          statut: 'traite',
          valideParId: { [Op.ne]: null },
          ...(siteScopeId ? { etablissementId: siteScopeId } : {}),
        },
        group: [sequelize.col(`${MODULE_MODEL_PREFIX}Bordereau.valideParId`)],
      })
      : [];
    const auditeurIds = [...new Set(
      auditeursBordereaux
        .map(row => Number(row.valideParId))
        .filter(id => Number.isSafeInteger(id) && id > 0)
    )];
    const auditeurs = auditeurIds.length > 0
      ? await Utilisateur.findAll({
        attributes: ['id', 'nom', 'prenoms'],
        where: { id: { [Op.in]: auditeurIds } },
        order: [['nom', 'ASC'], ['prenoms', 'ASC']],
      })
      : [];

    const saisiParIdQuery = req.query.saisiParId;
    if (saisiParIdQuery !== undefined) {
      const saisiParId = Number(saisiParIdQuery);
      if (
        typeof saisiParIdQuery !== 'string'
        || !/^\d+$/.test(saisiParIdQuery)
        || !Number.isSafeInteger(saisiParId)
        || saisiParId <= 0
      ) {
        return res.status(400).json({ success: false, message: "Identifiant du recouvreur invalide" });
      }
      options.where = { ...options.where, saisiParId } as any;
    }

    const valideParIdQuery = req.query.valideParId;
    if (valideParIdQuery !== undefined) {
      const valideParId = Number(valideParIdQuery);
      if (
        typeof valideParIdQuery !== 'string'
        || !/^\d+$/.test(valideParIdQuery)
        || !Number.isSafeInteger(valideParId)
        || valideParId <= 0
      ) {
        return res.status(400).json({ success: false, message: "Identifiant de l'auditeur invalide" });
      }
      options.where = { ...options.where, valideParId } as any;
    }

    const statutsComptablesActifs = statutsRecherches.filter(statut =>
      statut === 'valide' || statut === 'en_saisie_comptable'
    );
    if (
      statutsComptablesActifs.length > 0
      && (req as any).utilisateurRole === RolesUtilisateur.ESA_COMPTA
    ) {
      const utilisateurId = Number((req as any).utilisateurId);
      await BordereauAffectationService.actualiserPresenceEtRepartir(
        'recouvrement',
        utilisateurId,
        siteScopeId,
      );
      const statutsArchives = statutsRecherches.filter(statut =>
        statut !== 'valide' && statut !== 'en_saisie_comptable'
      );
      const filtresExistants = options.where as Record<string | symbol, unknown>;
      if (statutsArchives.length === 0) {
        options.where = { ...filtresExistants, recouvrementAssigneAId: utilisateurId } as any;
      } else {
        const { statut: _statut, ...autresFiltres } = filtresExistants as any;
        options.where = {
          ...autresFiltres,
          [Op.or]: [
            { statut: { [Op.in]: statutsArchives }, saisiParId: utilisateurId },
            {
              statut: { [Op.in]: statutsComptablesActifs },
              recouvrementAssigneAId: utilisateurId,
            },
          ],
        } as any;
      }
    }

    if (req.query.anneeAcademiqueId || req.query.niveauEtudeId || req.query.parcoursId) {
      const demandeWhere: any = { include: [] as any[] }
      const sessionWhere: any = {}

      if (req.query.anneeAcademiqueId) sessionWhere.anneeAcademiqueId = req.query.anneeAcademiqueId
      if (req.query.niveauEtudeId) sessionWhere.niveauEtudeId = req.query.niveauEtudeId

      if (Object.keys(sessionWhere).length > 0) {
        demandeWhere.include.push({
          association: (await import('../models/DemandeInscription')).DemandeInscription.associations.session,
          where: sessionWhere
        })
      }

      if (req.query.parcoursId) {
        demandeWhere.include.push({
          association: (await import('../models/DemandeInscription')).DemandeInscription.associations.parcoursChoisis,
          where: { choixFinal: true, parcoursId: req.query.parcoursId }
        })
      }

      const matchingDemandes = await (await import('../models/DemandeInscription')).DemandeInscription.findAll(demandeWhere)
      const utilisateurIds = [...new Set(matchingDemandes.map(d => d.utilisateurId))]

      if (utilisateurIds.length === 0) {
        return res.status(200).json({ data: [], pagination: { page, limit, total: 0, totalPages: 0 } });
      }

      options.where = { ...options.where, utilisateurId: utilisateurIds as any }
    }

    if (req.query.typeOperationId) {
      options.where = { ...options.where, typeOperationId: req.query.typeOperationId as string }
    }

    const { rows, count: total } = await Bordereau.findAndCountAll({ ...options, limit, offset });
    await attribuerNumeroSequenceBordereaux(rows)

    // Enrichissement : ajouter le contexte DemandeInscription pour chaque bordereau
    const utilisateurIds: number[] = [...new Set(rows.map(b => b.utilisateurId as number))];
    if (utilisateurIds.length > 0) {
      const demandes = await DemandeInscription.findAll({
        where: { utilisateurId: { [Op.in]: utilisateurIds } },
        order: [['createdAt', 'DESC']],
        include: [
          {
            association: DemandeInscription.associations.session,
            include: [
              { association: Session.associations.anneeAcademique },
              { association: Session.associations.niveauEtude }
            ]
          },
          {
            association: DemandeInscription.associations.parcoursChoisis,
            where: { choixFinal: true },
            include: [
              { association: ParcoursChoisi.associations.parcours }
            ]
          },
          {
            association: DemandeInscription.associations.utilisateur,
            include: [
              {
                association: Utilisateur.associations.apprenant
              }
            ]
          }
        ]
      });

      const demandeMap = new Map<number, DemandeInscription>();
      for (const d of demandes) {
        if (!demandeMap.has(d.utilisateurId!)) {
          demandeMap.set(d.utilisateurId!, d);
        }
      }

      for (const bordereau of rows) {
        (bordereau as any).dataValues.demandeInscription = demandeMap.get(bordereau.utilisateurId!) || null;
      }
    }

    return res.status(200).json({
      data: rows,
      recouvreurs,
      auditeurs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Erreur', error);
    return res.status(500).json({ success: false, message: 'Erreur interne' });
  }
})

/**
 * @openapi
 * /inscription/finance/bordereaux/verifier-unicite:
 *   get:
 *     summary: Vérifie qu'un numéro de bordereau n'est pas déjà utilisé par un autre bordereau
 *     tags: [Finance]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: query
 *         name: numeroBordereau
 *         schema: { type: string }
 *       - in: query
 *         name: excludeId
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: { success, unique, conflit? }
 *       400:
 *         description: Paramètre manquant
 */
router.get('/bordereaux/verifier-unicite', [AuthEsacompta, CheckPermission('action.finance.bordereau.saisir')], async (req: Request, res: Response) => {
  try {
    const numeroBordereau = typeof req.query.numeroBordereau === 'string' ? req.query.numeroBordereau.trim() : ''
    const excludeId = req.query.excludeId ? Number(req.query.excludeId) : null
    const etudiantId = req.query.etudiantId ? Number(req.query.etudiantId) : undefined

    if (!numeroBordereau) {
      return res.status(400).json({ success: false, message: 'Renseignez un numéro de bordereau.' })
    }

    const existant = await trouverBordereauAvecNumero(numeroBordereau, {
      ...(excludeId && !isNaN(excludeId) ? { excludeId } : {}),
    })
    if (!existant) {
      return res.json({ success: true, unique: true })
    }

    const conflit = await enrichirConflitNumeroBordereau(
      existant,
      numeroBordereau,
      etudiantId,
    )
    return res.json({
      success: true,
      unique: false,
      conflit: {
        champ: 'numeroBordereau',
        valeur: existant.numeroBordereau,
        code: conflit.code,
        message: conflit.message,
        etudiant: conflit.details.etudiant,
        matricule: conflit.details.matricule,
        filiere: conflit.details.filiere,
        niveau: conflit.details.niveau,
      },
    })
  } catch (error: any) {
    console.error('[Finance] verifier-unicite ERREUR:', error?.message)
    return res.status(500).json({ success: false, message: "Erreur de vérification d'unicité." })
  }
})

/**
 * @openapi
 * /inscription/finance/bordereaux/{id}/imputation-preview:
 *   post:
 *     tags: [Finance]
 *     summary: Calcule l'aperçu de l'imputation sans écrire en base
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Aperçu de l'imputation
 */
router.post('/bordereaux/:id/imputation-preview', [AuthEsacompta, CheckPermission('action.finance.bordereau.imputer')], async (req: Request, res: Response) => {
  try {
    const siteScopeId = getFinanceBordereauAccessSiteScopeId(req);
    if (!siteScopeId && !canAccessFinanceWithoutSite(req)) {
      return res.status(403).json({ success: false, message: "Aucun site actif sélectionné" });
    }
    const bordereau = await Bordereau.findOne({
      where: { id: req.params.id, ...(siteScopeId ? { etablissementId: siteScopeId } : {}) },
      include: [
        { association: Bordereau.associations.echeance, include: [Echeance.associations.dossierEtudiant] },
        Bordereau.associations.utilisateur
      ]
    })

    if (!bordereau) {
      return res.status(404).json({ success: false, message: "Bordereau non trouvé" })
    }
    const bordereauSiteScopeId = getFinanceSiteScopeId(req, bordereau.etablissementId);

    const montant = Math.round(Number(req.body.montantPaiement || bordereau.montant || 0))
    if (!Number.isFinite(montant) || montant <= 0) {
      return res.status(400).json({ success: false, message: "Montant de paiement invalide" })
    }

    // Type simple demandé (optionnel) : l'aperçu restreint l'imputation aux
    // échéances de cette nature, comme le fera la saisie réelle.
    const typeRequested = String(req.body.type || '').toLowerCase()
    const imputationType: 'inscription' | 'scolarite' | undefined =
      typeRequested === 'inscription' || typeRequested === 'frais d\'inscription' ? 'inscription'
      : typeRequested === 'scolarite' || typeRequested === 'frais de scolarité' ? 'scolarite'
      : undefined

    const contexteFrais = await chargerContexteFraisSession(
      bordereau.utilisateurId,
      bordereauSiteScopeId,
    )
    let montantInscriptionSession = imputationType === 'scolarite'
      ? 0
      : Math.min(montant, contexteFrais.resteInscription)
    let montantScolariteSession = imputationType === 'inscription'
      ? 0
      : Math.max(0, montant - montantInscriptionSession)
    let resultat
    if (bordereau.statut === 'traite') {
      resultat = await ImputationService.lireImputationBordereauTraite(
        Number(bordereau.id),
        contexteFrais.dossierCible?.id,
        montant,
      )
      montantInscriptionSession = resultat.lignes
        .filter(ligne => ligne.type === 'inscription')
        .reduce((total, ligne) => total + ligne.montantImpute, 0)
      montantScolariteSession = resultat.lignes
        .filter(ligne => ligne.type === 'scolarite')
        .reduce((total, ligne) => total + ligne.montantImpute, 0)
    } else if (imputationType) {
      resultat = await ImputationService.simulerPourUtilisateur(
        bordereau.utilisateurId,
        montant,
        undefined,
        imputationType,
        bordereauSiteScopeId,
        contexteFrais.dossierCible?.id
      )
    } else {
      const [inscriptionPreview, scolaritePreview] = await Promise.all([
        montantInscriptionSession > 0
          ? ImputationService.simulerPourUtilisateur(
              bordereau.utilisateurId,
              montantInscriptionSession,
              undefined,
              'inscription',
              bordereauSiteScopeId,
              contexteFrais.dossierCible?.id
            )
          : Promise.resolve({ lignes: [], surplus: 0 }),
        montantScolariteSession > 0
          ? ImputationService.simulerPourUtilisateur(
              bordereau.utilisateurId,
              montantScolariteSession,
              undefined,
              'scolarite',
              bordereauSiteScopeId,
              contexteFrais.dossierCible?.id
            )
          : Promise.resolve({ lignes: [], surplus: 0 }),
      ])
      resultat = {
        bordereauId: 0,
        montantDisponible: montant,
        lignes: [...inscriptionPreview.lignes, ...scolaritePreview.lignes],
        surplus: inscriptionPreview.surplus + scolaritePreview.surplus,
      }
    }
    const montantPayeCumul = resultat.montantPayeCumul ?? Math.round(
      contexteFrais.dejaPayeInscription + contexteFrais.dejaPayeScolarite + montant
    )
    const montantGlobal = Math.round(
      contexteFrais.frais.fraisInscription + contexteFrais.frais.fraisScolarite
    )
    const inscriptionDejaPayee = bordereau.statut === 'traite'
      ? Math.max(0, contexteFrais.dejaPayeInscription - montantInscriptionSession)
      : contexteFrais.dejaPayeInscription
    const scolariteDejaPayee = bordereau.statut === 'traite'
      ? Math.max(0, contexteFrais.dejaPayeScolarite - montantScolariteSession)
      : contexteFrais.dejaPayeScolarite
    resultat = {
      ...resultat,
      montantDisponible: montant,
      surplus: Math.max(0, montantPayeCumul - montantGlobal),
    }

    return res.status(200).json({
      success: true,
      preview: {
        ...resultat,
        repartitionSession: {
          fraisInscription: contexteFrais.frais.fraisInscription,
          inscriptionDejaPayee,
          inscriptionRestante: contexteFrais.resteInscription,
          montantInscriptionImpute: montantInscriptionSession,
          fraisScolarite: contexteFrais.frais.fraisScolarite,
          modaliteScolarite: contexteFrais.frais.modaliteScolarite,
          scolariteDejaPayee,
          scolariteRestante: contexteFrais.resteScolarite,
          montantScolariteImpute: montantScolariteSession,
        },
        montantPayeCumul,
      },
    })
  } catch (error: any) {
    console.error('Erreur preview imputation:', error)
    return res.status(500).json({ success: false, message: error.message || 'Erreur interne' })
  }
})

/**
 * POST /bordereaux/:id/composition-preview
 * Retourne la répartition automatique (inscription d'abord, reste scolarité)
 * + info bourse de l'étudiant si applicable.
 * Utile pour afficher un aperçu au comptable AVANT la saisie.
 */
router.post('/bordereaux/:id/composition-preview', [AuthEsacompta, CheckPermission('action.finance.bordereau.imputer')], async (req: Request, res: Response) => {
  try {
    const siteScopeId = getFinanceBordereauAccessSiteScopeId(req);
    if (!siteScopeId && !canAccessFinanceWithoutSite(req)) {
      return res.status(403).json({ success: false, message: "Aucun site actif sélectionné" });
    }
    const bordereau = await Bordereau.findOne({
      where: { id: req.params.id, ...(siteScopeId ? { etablissementId: siteScopeId } : {}) },
      include: [
        { association: Bordereau.associations.echeance, include: [Echeance.associations.dossierEtudiant] },
        Bordereau.associations.utilisateur
      ]
    })

    if (!bordereau) {
      return res.status(404).json({ success: false, message: "Bordereau non trouvé" })
    }
    const bordereauSiteScopeId = getFinanceSiteScopeId(req, bordereau.etablissementId);

    const montant = Number(req.body.montantPaiement || bordereau.montant || 0)
    if (!Number.isFinite(montant) || montant <= 0) {
      return res.status(400).json({ success: false, message: "Montant de paiement invalide" })
    }

    const contexteFrais = await chargerContexteFraisSession(bordereau.utilisateurId, bordereauSiteScopeId);
    const montantInscription = Math.min(montant, contexteFrais.resteInscription)
    const montantScolarite = Math.round((montant - montantInscription) * 100) / 100

    // Bourse de l'étudiant
    let bourse: any = null
    if (contexteFrais.dossiers.length > 0) {
      try {
        const { BourseAttribution } = await import('../../bourse/models/BourseAttribution')
        const { BourseConfiguration } = await import('../../bourse/models/BourseConfiguration')
        const attribution = await BourseAttribution.findOne({
          where: { dossierEtudiantId: contexteFrais.dossiers.map(d => d.id), statut: 'ACTIVE' },
          include: [{ model: BourseConfiguration, as: 'configuration' }],
        })
        if (attribution) {
          bourse = {
            type: attribution.type,
            taux: Number(attribution.taux),
            nom: (attribution as any).configuration?.nom || 'Bourse',
            reductionScolarite: Math.round(montantScolarite * Number(attribution.taux) / 100 * 100) / 100,
          }
        }
      } catch (e) {
        // Module bourse non disponible — pas bloquant
      }
    }

    // Montant scolarité après réduction bourse (pour info)
    let montantScolariteApresBourse = montantScolarite
    if (bourse && bourse.reductionScolarite > 0) {
      montantScolariteApresBourse = Math.max(0, Math.round((montantScolarite - bourse.reductionScolarite) * 100) / 100)
    }

    return res.status(200).json({
      success: true,
      composition: {
        inscription: Math.round(montantInscription * 100) / 100,
        scolarite: montantScolarite,
        scolariteApresBourse: montantScolariteApresBourse,
      },
      fraisSession: {
        inscription: contexteFrais.frais.fraisInscription,
        scolarite: contexteFrais.frais.fraisScolarite,
        modaliteScolarite: contexteFrais.frais.modaliteScolarite,
      },
      dejaPayeInscription: contexteFrais.dejaPayeInscription,
      resteInscription: contexteFrais.resteInscription,
      dejaPayeScolarite: contexteFrais.dejaPayeScolarite,
      resteScolariteSession: contexteFrais.resteScolarite,
      fraisInscriptionSession: contexteFrais.frais.fraisInscription,
      bourse,
    })
  } catch (error: any) {
    console.error('Erreur composition-preview:', error)
    return res.status(500).json({ success: false, message: error.message || 'Erreur interne' })
  }
})

router.post(
  '/bordereaux/:id/prise-en-charge',
  [AuthEsacompta, CheckPermission('action.finance.bordereau.saisir'), exigerSiteFinance],
  affectationRecouvrementHandlers.prendreEnCharge,
);

router.post(
  '/bordereaux/:id/liberer',
  [AuthEsacompta, CheckPermission('action.finance.bordereau.saisir'), exigerSiteFinance],
  affectationRecouvrementHandlers.liberer,
);

/**
 * @openapi
 * /inscription/finance/bordereaux/{id}/rejeter:
 *   put:
 *     tags: [Finance]
 *     summary: Rejeter un bordereau en attente d'imputation avec son motif
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [commentaire]
 *             properties:
 *               commentaire:
 *                 type: string
 *     responses:
 *       200:
 *         description: Bordereau rejeté et étudiant notifié
 */
router.put(
  '/bordereaux/:id/rejeter',
  [AuthEsacompta, CheckPermission('action.finance.bordereau.saisir'), exigerSiteFinance],
  async (req: Request, res: Response) => {
    const motif = typeof req.body?.commentaire === 'string' ? req.body.commentaire.trim() : '';
    if (!motif) {
      return res.status(400).json({ success: false, message: 'Le motif du rejet est obligatoire.' });
    }

    const siteScopeId = getFinanceBordereauAccessSiteScopeId(req);
    const transaction = await DatabaseConnection.getInstance().sequelize.transaction();

    try {
      const bordereau = await Bordereau.findOne({
        where: { id: req.params.id, ...(siteScopeId ? { etablissementId: siteScopeId } : {}) },
        transaction,
        lock: transaction.LOCK.UPDATE,
        include: [Bordereau.associations.utilisateur],
      });

      if (!bordereau) {
        await transaction.rollback();
        return res.status(404).json({ success: false, message: 'Bordereau non trouvé.' });
      }

      if (!['valide', 'en_saisie_comptable'].includes(bordereau.statut)) {
        await transaction.rollback();
        return res.status(409).json({ success: false, message: 'Ce bordereau ne peut plus être rejeté depuis cette file.' });
      }

      if ((req as any).utilisateurRole !== RolesUtilisateur.ADMIN && !BordereauAffectationService.estAffecteA(
        bordereau,
        'recouvrement',
        Number((req as any).utilisateurId),
      )) {
        await transaction.rollback();
        return res.status(409).json({
          success: false,
          message: "Ce bordereau ne vous est pas attribué. Actualisez la file avant de le rejeter.",
        });
      }

      bordereau.statut = 'rejete';
      bordereau.commentaire = motif;
      BordereauAffectationService.effacerAffectation(bordereau, 'recouvrement');
      await bordereau.save({ transaction });

      const demande = await DemandeInscription.findOne({
        where: {
          utilisateurId: bordereau.utilisateurId,
          ...(bordereau.etablissementId ? { etablissementId: bordereau.etablissementId } : {}),
        },
        order: [['createdAt', 'DESC']],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (demande && (!demande.statutPipeline || ['soumis', 'authentifie'].includes(demande.statutPipeline))) {
        demande.statutPipeline = 'rejete';
        demande.motifPipeline = motif;
        demande.soumissionComite = false;
        await demande.save({ transaction });
      }

      await transaction.commit();

      const utilisateur = bordereau.utilisateur as any;
      if (utilisateur?.email) {
        EmailSender.getInstance().sendBordereauRejete(
          utilisateur.identifiant || utilisateur.email,
          utilisateur.email,
          motif,
        ).catch((error) => {
          console.error('[FINANCE][rejet-bordereau] Échec envoi e-mail étudiant:', error);
        });
      }

      return res.status(200).json({ success: true, data: bordereau });
    } catch (error) {
      await transaction.rollback().catch(rollbackError => {
        console.error('[FINANCE][rejet-bordereau] Échec du rollback:', rollbackError);
      });
      console.error('Erreur lors du rejet du bordereau depuis ESA-COMPTA:', error);
      return res.status(500).json({ success: false, message: 'Impossible de rejeter le bordereau.' });
    }
  },
);

router.put(
  '/bordereaux/:id/modifier-traite',
  [AuthEsacompta, CheckPermission('action.finance.bordereau.saisir')],
  async (req: Request, res: Response) => {
    const siteScopeId = getFinanceBordereauAccessSiteScopeId(req);
    if (!siteScopeId && !canAccessFinanceWithoutSite(req)) {
      return res.status(403).json({ success: false, message: "Aucun site actif sélectionné" });
    }

    const bordereauId = Number(req.params.id);
    const montant = Number(req.body?.montantPaiement);
    const numeroBordereau = typeof req.body?.numeroBordereau === 'string'
      ? req.body.numeroBordereau.trim()
      : '';
    const datePaiement = typeof req.body?.datePaiement === 'string'
      ? req.body.datePaiement.trim()
      : '';
    const referenceBancaire = typeof req.body?.referenceBancaire === 'string'
      ? req.body.referenceBancaire.trim()
      : '';
    const moyenPaiement = typeof req.body?.moyenPaiement === 'string'
      ? req.body.moyenPaiement.trim() || null
      : null;
    const banqueSaisie = typeof req.body?.banque === 'string'
      ? req.body.banque.trim()
      : '';
    const typeOperationId = Number(req.body?.typeOperationId);
    const commentaire = typeof req.body?.commentaire === 'string'
      ? req.body.commentaire.trim() || null
      : null;

    if (!Number.isSafeInteger(bordereauId) || bordereauId <= 0) {
      return res.status(400).json({ success: false, message: "Identifiant de bordereau invalide." });
    }
    if (!Number.isFinite(montant) || montant <= 0) {
      return res.status(400).json({ success: false, message: "Le montant doit être supérieur à zéro." });
    }
    if (!numeroBordereau || numeroBordereau.length > 100) {
      return res.status(400).json({ success: false, message: "Le numéro de bordereau est obligatoire (100 caractères maximum)." });
    }
    const datePaiementVerifiee = new Date(`${datePaiement}T00:00:00.000Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datePaiement)
      || Number.isNaN(datePaiementVerifiee.getTime())
      || datePaiementVerifiee.toISOString().slice(0, 10) !== datePaiement) {
      return res.status(400).json({ success: false, message: "La date de paiement est invalide." });
    }
    if (!bordereauBankReferenceSet.has(referenceBancaire)) {
      return res.status(400).json({ success: false, message: "Choisissez une référence bancaire valide." });
    }
    const moyensAutorises = ['virement', 'especes', 'mobile_money', 'cheque', 'autre', 'depot_banque'];
    if (moyenPaiement && !moyensAutorises.includes(moyenPaiement)) {
      return res.status(400).json({ success: false, message: "Le moyen de paiement est invalide." });
    }
    const banqueAttendue = banqueDepuisReferenceBancaire(referenceBancaire);
    if (banqueSaisie && banqueSaisie !== banqueAttendue) {
      return res.status(400).json({ success: false, message: "La référence bancaire ne correspond pas à la banque choisie." });
    }
    if (!Number.isSafeInteger(typeOperationId) || typeOperationId <= 0) {
      return res.status(400).json({ success: false, message: "Sélectionnez un type d'opération." });
    }

    const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
    let bordereauModifie: Bordereau | null = null;
    let resultatImputation: ResultatImputation | null = null;
    let portefeuille: { consomme: number; soldeRestant: number; lignes: any[] } | null = null;

    try {
      const bordereau = await Bordereau.findOne({
        where: { id: bordereauId, ...(siteScopeId ? { etablissementId: siteScopeId } : {}) },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!bordereau) throw new BordereauTraiteOperationError(404, "Bordereau non trouvé.");
      if (bordereau.statut !== 'traite') {
        throw new BordereauTraiteOperationError(409, "Seuls les bordereaux traités peuvent être modifiés ici.");
      }
      if (bordereau.type === 'rattrapage') {
        throw new BordereauTraiteOperationError(409, "Les paiements de rattrapage se corrigent depuis leur workflow dédié.");
      }

      const typeOperation = await TypeOperationBordereau.findByPk(typeOperationId, { transaction });
      const codeOperation = String(typeOperation?.code || '').toUpperCase();
      const typeEffectif: 'inscription' | 'scolarite' | 'mixte' | null =
        codeOperation === 'INSCRIPTION' ? 'inscription'
          : codeOperation === 'SCOLARITE' ? 'scolarite'
            : codeOperation === 'MIXTE' ? 'mixte'
              : null;
      if (!typeOperation || !typeOperation.actif || !typeEffectif) {
        throw new BordereauTraiteOperationError(400, "Le type d'opération sélectionné n'est pas compatible avec un bordereau traité.");
      }

      const doublon = await trouverBordereauAvecNumero(numeroBordereau, {
        excludeId: bordereauId,
        transaction,
      });
      if (doublon) {
        throw new BordereauTraiteOperationError(409, "Ce numéro de bordereau est déjà utilisé.");
      }

      const dossierIds = await verifierBordereauTraiteModifiable(bordereau, transaction);
      const ancienMontant = Number(bordereau.montant || 0);
      const ancienType = bordereau.type;
      await contrepasserDerniereEcritureBordereau(req, bordereau, transaction);
      await retirerImputationBordereau(bordereau, dossierIds, transaction);

      const bordereauSiteScopeId = getFinanceSiteScopeId(req, bordereau.etablissementId);
      const hasBordereauSiteScope = bordereauSiteScopeId !== undefined;
      let composition: { type: 'inscription' | 'scolarite'; montant: number }[] | null = null;
      if (typeEffectif === 'mixte') {
        const contexte = await chargerContexteFraisSession(
          bordereau.utilisateurId,
          hasBordereauSiteScope ? bordereauSiteScopeId : undefined,
          transaction,
        );
        const montantInscription = Math.min(montant, contexte.resteInscription);
        const montantScolarite = Math.round((montant - montantInscription) * 100) / 100;
        composition = [];
        if (montantInscription > 0) composition.push({ type: 'inscription', montant: montantInscription });
        if (montantScolarite > 0) composition.push({ type: 'scolarite', montant: montantScolarite });
      }

      bordereau.montant = montant;
      bordereau.referenceBancaire = referenceBancaire;
      bordereau.banque = (banqueSaisie || banqueAttendue) as any;
      bordereau.numeroBordereau = numeroBordereau;
      bordereau.moyenPaiement = moyenPaiement as any;
      bordereau.typeOperationId = typeOperationId;
      bordereau.type = typeEffectif;
      bordereau.composition = composition ? JSON.stringify(composition) : null;
      bordereau.datePaiement = new Date(`${datePaiement}T00:00:00`);
      bordereau.commentaire = commentaire;
      bordereau.saisiParId = Number((req as any).utilisateurId);
      bordereau.dateSaisieComptable = new Date();
      await bordereau.save({ transaction });

      const contexteImputation = await chargerContexteFraisSession(
        bordereau.utilisateurId,
        hasBordereauSiteScope ? bordereauSiteScopeId : undefined,
        transaction,
      );
      const imputationType: 'inscription' | 'scolarite' | undefined =
        typeEffectif === 'inscription' ? 'inscription'
          : typeEffectif === 'scolarite' ? 'scolarite'
            : undefined;
      resultatImputation = typeEffectif === 'mixte' && composition
        ? await ImputationService.imputerPourUtilisateurParComposition(
          bordereau.id,
          bordereau.utilisateurId,
          composition,
          transaction,
          bordereauSiteScopeId,
          contexteImputation.dossierCible?.id,
        )
        : await ImputationService.imputerPourUtilisateur(
          bordereau.id,
          bordereau.utilisateurId,
          montant,
          transaction,
          imputationType,
          bordereauSiteScopeId,
          contexteImputation.dossierCible?.id,
        );
      portefeuille = await ImputationService.consommerPortefeuilleUtilisateur(
        bordereau.utilisateurId,
        transaction,
        bordereauSiteScopeId,
        bordereau.id,
      );

      const paiements = await PaiementInscription.findAll({
        where: {
          utilisateurId: bordereau.utilisateurId,
          description: { [Op.like]: `%bordereau #${bordereau.id} (%` },
        },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (paiements.length > 1) {
        throw new BordereauTraiteOperationError(409, "Plusieurs paiements sont liés à ce bordereau; une vérification comptable est nécessaire.");
      }
      const description = `Paiement par bordereau #${bordereau.id} (${typeEffectif})`;
      if (paiements[0]) {
        await paiements[0].update({
          datePaiement: bordereau.datePaiement || new Date(),
          montant,
          description,
        }, { transaction });
      } else {
        const dossier = await DossierEtudiant.findOne({
          where: { utilisateurId: bordereau.utilisateurId },
          transaction,
        });
        const paiement = new PaiementInscription();
        paiement.numero = 'PAY-' + nanoid(10);
        paiement.datePaiement = bordereau.datePaiement || new Date();
        paiement.montant = montant;
        paiement.utilisateurId = bordereau.utilisateurId;
        paiement.matriculeInscription = dossier?.matricule ?? `TEMP-${bordereau.utilisateurId}`;
        paiement.description = description;
        paiement.type = TypesPaiement.EN_LIGNE;
        await paiement.save({ transaction });
      }

      const compteCreditNumero = typeEffectif === 'scolarite' ? '701' : '702';
      await creerEcritureComptable({
        req,
        journalCode: 'VEN',
        compteDebitNumero: '512',
        compteCreditNumero,
        montant,
        libelle: `Paiement bordereau #${bordereau.id} - ${typeEffectif}`,
        reference: referenceBancaire,
        moduleSource: 'inscription',
        referenceModuleId: String(bordereau.id),
        transaction,
      });

      if (ancienMontant !== montant || ancienType !== typeEffectif) {
        const quitusAnciens = await Quitus.findAll({
          where: { bordereauId: bordereau.id },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        for (const quitus of quitusAnciens) {
          quitus.statut = 'annule';
          await quitus.save({ transaction });
          await quitus.destroy({ transaction });
        }
        if (typeEffectif === 'scolarite') {
          await BordereauDossierService.genererQuitusScolarite(bordereau, transaction);
        }
      }

      const demande = await DemandeInscription.findOne({
        where: { utilisateurId: bordereau.utilisateurId },
        order: [['createdAt', 'DESC']],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (demande && demande.statutPipeline === 'saisie_validee') {
        const autrePaiementInscription = await Bordereau.findOne({
          where: {
            utilisateurId: bordereau.utilisateurId,
            statut: 'traite',
            id: { [Op.ne]: bordereau.id },
            type: { [Op.in]: ['inscription', 'mixte'] },
          },
          transaction,
        });
        if (typeEffectif === 'inscription' || typeEffectif === 'mixte') {
          demande.statutPipeline = 'saisie_validee';
        } else if (!autrePaiementInscription) {
          demande.statutPipeline = 'authentifie';
          demande.soumissionComite = false;
        }
        await demande.save({ transaction });
      }

      bordereauModifie = bordereau;
      await transaction.commit();
    } catch (error: any) {
      await transaction.rollback();
      if (error instanceof BordereauTraiteOperationError) {
        return res.status(error.status).json({ success: false, message: error.message });
      }
      console.error('[modifierBordereauTraite]', error);
      return res.status(500).json({ success: false, message: error?.message || "Impossible de modifier le bordereau traité." });
    }

    return res.status(200).json({
      success: true,
      message: "Bordereau modifié et imputations recalculées.",
      data: bordereauModifie,
      lettrage: resultatImputation,
      portefeuille,
    });
  },
);

router.delete(
  '/bordereaux/:id/traites',
  [AuthEsacompta, CheckPermission('action.finance.bordereau.saisir')],
  async (req: Request, res: Response) => {
    const siteScopeId = getFinanceBordereauAccessSiteScopeId(req);
    if (!siteScopeId && !canAccessFinanceWithoutSite(req)) {
      return res.status(403).json({ success: false, message: "Aucun site actif sélectionné" });
    }

    const bordereauId = Number(req.params.id);
    if (!Number.isSafeInteger(bordereauId) || bordereauId <= 0) {
      return res.status(400).json({ success: false, message: "Identifiant de bordereau invalide." });
    }

    const transaction = await DatabaseConnection.getInstance().sequelize.transaction();
    try {
      const bordereau = await Bordereau.findOne({
        where: { id: bordereauId, ...(siteScopeId ? { etablissementId: siteScopeId } : {}) },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!bordereau) throw new BordereauTraiteOperationError(404, "Bordereau non trouvé.");
      if (bordereau.statut !== 'traite') {
        throw new BordereauTraiteOperationError(409, "Seuls les bordereaux traités peuvent être supprimés ici.");
      }
      if (bordereau.type === 'rattrapage') {
        throw new BordereauTraiteOperationError(409, "Les paiements de rattrapage se suppriment depuis leur workflow dédié.");
      }

      const dossierIds = await verifierBordereauTraiteModifiable(bordereau, transaction);
      await contrepasserDerniereEcritureBordereau(req, bordereau, transaction);
      await retirerImputationBordereau(bordereau, dossierIds, transaction);

      const paiements = await PaiementInscription.findAll({
        where: {
          utilisateurId: bordereau.utilisateurId,
          description: { [Op.like]: `%bordereau #${bordereau.id} (%` },
        },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      for (const paiement of paiements) {
        await paiement.destroy({ transaction });
      }

      const quitus = await Quitus.findAll({
        where: { bordereauId: bordereau.id },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      for (const document of quitus) {
        document.statut = 'annule';
        await document.save({ transaction });
      }

      const demande = await DemandeInscription.findOne({
        where: { utilisateurId: bordereau.utilisateurId },
        order: [['createdAt', 'DESC']],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (demande && demande.statutPipeline === 'saisie_validee'
        && ['inscription', 'mixte'].includes(String(bordereau.type || '').toLowerCase())) {
        const autrePaiementInscription = await Bordereau.findOne({
          where: {
            utilisateurId: bordereau.utilisateurId,
            statut: 'traite',
            id: { [Op.ne]: bordereau.id },
            type: { [Op.in]: ['inscription', 'mixte'] },
          },
          transaction,
        });
        if (!autrePaiementInscription) {
          demande.statutPipeline = 'authentifie';
          demande.soumissionComite = false;
          await demande.save({ transaction });
        }
      }

      const montantSupprime = Number(bordereau.montant || 0);
      await bordereau.destroy({ transaction });
      await transaction.commit();

      return res.status(200).json({
        success: true,
        message: "Bordereau supprimé; le paiement a été retiré et les sommes dues ont été rétablies.",
        data: { id: bordereauId, montantSupprime },
      });
    } catch (error: any) {
      await transaction.rollback();
      if (error instanceof BordereauTraiteOperationError) {
        return res.status(error.status).json({ success: false, message: error.message });
      }
      console.error('[supprimerBordereauTraite]', error);
      return res.status(500).json({ success: false, message: error?.message || "Impossible de supprimer le bordereau traité." });
    }
  },
);

/**
 * @openapi
 * /inscription/finance/bordereaux/{id}/saisir:
 *   put:
 *     tags: [Finance]
 *     summary: Saisie comptable du bordereau + imputation automatique + notification
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - montantPaiement
 *               - referenceBancaire
 *             properties:
 *               montantPaiement:
 *                 type: number
 *               referenceBancaire:
 *                 type: string
 *                 enum: [ORABANK-TG116, "IB BANK -TG024", "ECOBANK TG055"]
 *               numeroBordereau:
 *                 type: string
 *               moyenPaiement:
 *                 type: string
 *                 enum: [virement, especes, mobile_money, cheque]
  *               typeOperationId:
  *                 type: integer
  *               composition:
  *                 type: array
  *                 description: Répartition obligatoire pour un type d'opération MIXTE (somme = montantPaiement)
  *                 items:
  *                   type: object
  *                   properties:
  *                     type:
  *                       type: string
  *                       enum: [inscription, scolarite]
  *                     montant:
  *                       type: number
 *               datePaiement:
 *                 type: string
 *                 format: date
 *               commentaire:
 *                 type: string
 *     responses:
 *       200:
 *         description: Bordereau traité avec imputation
 */
router.put('/bordereaux/:id/saisir', [AuthEsacompta, CheckPermission('action.finance.bordereau.saisir')], async (req: Request, res: Response) => {
  const siteScopeId = getFinanceBordereauAccessSiteScopeId(req);
  if (!siteScopeId && !canAccessFinanceWithoutSite(req)) {
    return res.status(403).json({ success: false, message: "Aucun site actif sélectionné" });
  }
  const transaction = await DatabaseConnection.getInstance().sequelize.transaction()
  const _rid = `[SAISIR#${req.params.id}]`

  try {
    console.log(_rid, 'Début saisie — body:', JSON.stringify({
      montantPaiement: req.body.montantPaiement,
      referenceBancaire: req.body.referenceBancaire,
      numeroBordereau: req.body.numeroBordereau,
      moyenPaiement: req.body.moyenPaiement,
      typeOperationId: req.body.typeOperationId,
      datePaiement: req.body.datePaiement,
      commentaire: req.body.commentaire,
    }))

    let bordereau = await Bordereau.findOne({
      where: { id: req.params.id, ...(siteScopeId ? { etablissementId: siteScopeId } : {}) },
      transaction,
      lock: transaction.LOCK.UPDATE,
      include: [
        { association: Bordereau.associations.echeance, include: [Echeance.associations.dossierEtudiant] },
        Bordereau.associations.utilisateur,
        Bordereau.associations.typeOperation
      ]
    })

    if (!bordereau) {
      await transaction.rollback()
      console.log(_rid, 'ERREUR 404: Bordereau non trouvé')
      return res.status(404).json({ success: false, message: "Bordereau non trouvé" })
    }
    const bordereauSiteScopeId = getFinanceSiteScopeId(req, bordereau.etablissementId);
    const hasBordereauSiteScope = bordereauSiteScopeId !== undefined;

    console.log(_rid, 'Bordereau trouvé — statut:', bordereau.statut, 'type:', bordereau.type, 'utilisateurId:', bordereau.utilisateurId, 'typeOperationId:', bordereau.typeOperationId)

    if (bordereau.statut === 'traite') {
      await transaction.rollback()
      console.log(_rid, 'ERREUR 400: Bordereau déjà traité')
      return res.status(400).json({ success: false, message: "Bordereau déjà traité", details: { statut: bordereau.statut } })
    }
    if ((req as any).utilisateurRole !== RolesUtilisateur.ADMIN && !BordereauAffectationService.estPrisEnChargePar(
      bordereau,
      'recouvrement',
      Number((req as any).utilisateurId),
    )) {
      await transaction.rollback();
      return res.status(409).json({
        success: false,
        message: "Prenez en charge ce bordereau depuis la file avant de le traiter.",
      });
    }

    const montantRecu = req.body?.montantPaiement
    const montantPaiement = typeof montantRecu === 'number'
      ? montantRecu
      : typeof montantRecu === 'string' && montantRecu.trim() !== ''
        ? Number(montantRecu)
        : Number.NaN
    if (!Number.isFinite(montantPaiement) || montantPaiement <= 0) {
      await transaction.rollback()
      console.log(_rid, 'ERREUR 400: Montant invalide — reçu:', req.body.montantPaiement, '→ Number:', montantPaiement)
      return res.status(400).json({
        success: false,
        message: "Montant de paiement invalide",
        details: { recu: montantRecu, parsed: Number.isFinite(montantPaiement) ? montantPaiement : null },
      })
    }

    // ── Règle du PREMIER bordereau de l'étudiant ──
    // Aucun dossier étudiant existant → ce bordereau est automatiquement rattaché
    // aux frais d'inscription : création complète du dossier (matricule, cursus,
    // cours, échéanciers), puis imputation FIFO qui solde d'abord les frais
    // d'inscription, le reste constituant le premier versement de scolarité.
    const { DossierEtudiant } = require('../models/DossierEtudiant')
    const dossierExistant = await DossierEtudiant.findOne({
      where: {
        utilisateurId: bordereau.utilisateurId,
        ...(hasBordereauSiteScope ? { etablissementId: bordereauSiteScopeId } : {})
      },
      transaction,
    })
    if (hasBordereauSiteScope && !dossierExistant) {
      const dossierSansSite = await DossierEtudiant.findOne({
        where: { utilisateurId: bordereau.utilisateurId, etablissementId: null },
        transaction,
      })
      if (dossierSansSite) {
        await transaction.rollback()
        return res.status(409).json({
          success: false,
          message: "Le dossier étudiant n'est pas rattaché à un site. Faites vérifier son affectation avant la saisie."
        })
      }
    }
    const estPremierBordereau = !dossierExistant

    let typeOperationIdEffectif: number | null = req.body.typeOperationId ? Number(req.body.typeOperationId) : (bordereau.typeOperationId ?? null)
    let typeEffectif: any = bordereau.type

    // Résolution du code d'opération choisi (bordereau.type peut encore être NULL
    // avant la première saisie : le choix réel est le typeOperationId du formulaire).
    let typeOperationCode: string | null = bordereau.typeOperation?.code?.toUpperCase() ?? null
    if (!typeOperationCode && typeOperationIdEffectif) {
      const to = await TypeOperationBordereau.findByPk(typeOperationIdEffectif, { transaction })
      typeOperationCode = to?.code?.toUpperCase() ?? null
    }
    const estMixte = typeEffectif === 'mixte' || typeOperationCode === 'MIXTE'
    const estScolarite = typeEffectif === 'scolarite' || typeOperationCode === 'SCOLARITE'

    if (estPremierBordereau && !estMixte && !estScolarite) {
      typeEffectif = 'inscription'
      if (!typeOperationIdEffectif) {
        const typeInscription = await TypeOperationBordereau.findOne({ where: { code: 'INSCRIPTION' }, transaction })
        if (typeInscription) typeOperationIdEffectif = typeInscription.id
      }
    }
    if (estMixte) {
      typeEffectif = 'mixte'
      if (!typeOperationIdEffectif) {
        const typeMixte = await TypeOperationBordereau.findOne({ where: { code: 'MIXTE' }, transaction })
        if (typeMixte) typeOperationIdEffectif = typeMixte.id
      }
    }
    if (estScolarite) {
      typeEffectif = 'scolarite'
      if (!typeOperationIdEffectif) {
        const typeScolarite = await TypeOperationBordereau.findOne({ where: { code: 'SCOLARITE' }, transaction })
        if (typeScolarite) typeOperationIdEffectif = typeScolarite.id
      }
    }

    if (hasBordereauSiteScope && estScolarite && !dossierExistant) {
      await transaction.rollback()
      return res.status(409).json({
        success: false,
        message: "Aucun dossier étudiant n'est rattaché au site actif pour ce paiement de scolarité."
      })
    }

    console.log(_rid, 'Contexte:', { estPremierBordereau, estMixte, typeEffectif, typeOperationIdEffectif, typeOperationCode })

    // ── Validation de la composition (type MIXTE) ──
    // Si le comptable fournit une composition explicite, on la valide.
    // Sinon, on calcule automatiquement : inscription d'abord (= frais inscription de
    // la session), puis scolarité pour le reste. Plus besoin de saisie manuelle.
    let composition: { type: 'inscription' | 'scolarite'; montant: number }[] | null = null
    if (estMixte) {
      const raw = req.body.composition

      if (Array.isArray(raw) && raw.length > 0) {
        // Composition explicite fournie par l'utilisateur → validation classique
        composition = []
        for (const c of raw) {
          const t = String(c?.type || '').toLowerCase()
          const m = Number(c?.montant)
          if (!['inscription', 'scolarite'].includes(t)) {
            await transaction.rollback()
            console.log(_rid, 'ERREUR 400: Type Mixte — nature inconnue:', t)
            return res.status(400).json({ success: false, message: `Type Mixte : nature « ${t} » inconnue (autorisées : inscription, scolarite).` })
          }
          if (!Number.isFinite(m) || m <= 0) {
            await transaction.rollback()
            console.log(_rid, 'ERREUR 400: Type Mixte — montant invalide pour', t, ':', m)
            return res.status(400).json({ success: false, message: "Type Mixte : chaque composante doit avoir un montant positif." })
          }
          composition.push({ type: t as 'inscription' | 'scolarite', montant: Math.round(m * 100) / 100 })
        }
        const sommeComposition = Math.round(composition.reduce((s, c) => s + c.montant, 0) * 100) / 100
        if (Math.abs(sommeComposition - montantPaiement) > 0.01) {
          await transaction.rollback()
          console.log(_rid, 'ERREUR 400: Type Mixte — somme composition', sommeComposition, '!== montant', montantPaiement)
          return res.status(400).json({ success: false, message: `Type Mixte : la somme de la répartition (${sommeComposition}) doit être égale au montant constaté (${montantPaiement}).` })
        }
      } else {
        // ── AUTO-COMPOSITION : inscription d'abord, puis scolarité ──
        // Récupérer les frais d'inscription de la session
        const contexteFrais = await chargerContexteFraisSession(
          bordereau.utilisateurId,
          hasBordereauSiteScope ? bordereauSiteScopeId : undefined,
          transaction,
        )
        const montantInscription = Math.min(montantPaiement, contexteFrais.resteInscription)
        const montantScolarite = Math.round((montantPaiement - montantInscription) * 100) / 100

        composition = []
        if (montantInscription > 0) {
          composition.push({ type: 'inscription', montant: Math.round(montantInscription * 100) / 100 })
        }
        if (montantScolarite > 0) {
          composition.push({ type: 'scolarite', montant: montantScolarite })
        }
      }
    }

    // Un paiement d'inscription peut être partiel. Pour une première opération
    // mixte ou scolarité, le montant doit toutefois couvrir les frais d'inscription.
    if (estPremierBordereau && (estMixte || estScolarite)) {
      const contexteGuard = await chargerContexteFraisSession(
        bordereau.utilisateurId,
        hasBordereauSiteScope ? bordereauSiteScopeId : undefined,
        transaction,
      )
      const fraisInscriptionSessionGuard = contexteGuard.frais.fraisInscription
      if (montantPaiement < fraisInscriptionSessionGuard) {
        await transaction.rollback()
        console.log(_rid, 'ERREUR 400: Montant du premier paiement', montantPaiement, '< frais inscription session', fraisInscriptionSessionGuard)
        return res.status(400).json({
          success: false,
          code: 'FRAIS_INSCRIPTION_INSUFFISANTS',
          message: `Les frais saisis ne sont pas conformes. Veuillez saisir une somme au moins égale aux frais d'inscription (${fraisInscriptionSessionGuard} FCFA).`
        })
      }
    }

    // Sécurité : pré-inscription posée/validée AVANT toute création de socle
    // financier — BordereauDossierService exige une pré-inscription VALIDE au
    // moment de créer le dossier étudiant (idempotent).
    const demandePipeline = await DemandeInscription.findOne({
      where: { utilisateurId: bordereau.utilisateurId },
      order: [['createdAt', 'DESC']],
      transaction,
      lock: transaction.LOCK.UPDATE,
    })
    if (demandePipeline && estPremierBordereau) {
      const preInscriptionExistante = await PreInscription.findOne({
        where: { demandeInscriptionId: demandePipeline.id },
        transaction,
      })
      if (!preInscriptionExistante) {
        await PreInscription.create({
          demandeInscriptionId: demandePipeline.id,
          statut: EtatPreInscription.VALIDE,
          commentaire: "Pré-inscription validée automatiquement lors de la saisie ESA du premier bordereau",
        }, { transaction })
      } else if (preInscriptionExistante.statut !== EtatPreInscription.VALIDE) {
        preInscriptionExistante.statut = EtatPreInscription.VALIDE
        await preInscriptionExistante.save({ transaction })
      }
    }

    // Mise à jour des informations financières
    // Sanitiser les chaînes vides → null (évite les erreurs ENUM et FK)
    // Si ESA n'envoie pas de valeur mais que Cabinet a déjà renseigné
    // referenceBancaire/numeroBordereau, on conserve la valeur existante
    // (pré-remplissage automatique côté ESA-COMPTA après validation Cabinet).
    const matriculeSaisi = typeof req.body?.matriculeEtudiant === 'string'
      ? req.body.matriculeEtudiant.trim()
      : ''
    const matriculeRequis = !!demandePipeline
      && demandePipeline.typeDemande !== 'reinscription'
      && !demandePipeline.matriculeEtudiant
    if (matriculeRequis && !matriculeSaisi) {
      await transaction.rollback()
      return res.status(400).json({
        success: false,
        message: "Le matricule Ǹtudiant est obligatoire pour valider la premi��re inscription.",
      })
    }
    if (matriculeSaisi) {
      if (matriculeSaisi.length > 64 || /[\u0000-\u001f\u007f]/.test(matriculeSaisi)) {
        await transaction.rollback()
        return res.status(400).json({
          success: false,
          message: "Le matricule Ǹtudiant est invalide (64 caract��res maximum).",
        })
      }
      const dossierAvecMatricule = await DossierEtudiant.findOne({
        where: {
          matricule: matriculeSaisi,
          utilisateurId: { [Op.ne]: bordereau.utilisateurId },
        },
        paranoid: false,
        transaction,
      })
      if (dossierAvecMatricule) {
        await transaction.rollback()
        return res.status(409).json({
          success: false,
          message: "Ce matricule Ǹtudiant est dǸj�� attribuǸ.",
        })
      }
      const autreDemande = await DemandeInscription.findOne({
        where: {
          matriculeEtudiant: matriculeSaisi,
          utilisateurId: { [Op.ne]: bordereau.utilisateurId },
          ...(demandePipeline ? { id: { [Op.ne]: demandePipeline.id } } : {}),
        },
        transaction,
      })
      if (autreDemande) {
        await transaction.rollback()
        return res.status(409).json({
          success: false,
          message: "Ce matricule Ǹtudiant est dǸj�� utilisǸ par une autre demande.",
        })
      }
      if (demandePipeline) {
        demandePipeline.matriculeEtudiant = matriculeSaisi
      }
    }
    if (demandePipeline && !demandePipeline.matriculeEtudiant && dossierExistant?.matricule) {
      demandePipeline.matriculeEtudiant = dossierExistant.matricule
    }

    const referenceBancaireSaisie = typeof req.body.referenceBancaire === 'string'
      ? req.body.referenceBancaire.trim()
      : '';
    const refBancaire = referenceBancaireSaisie || bordereau.referenceBancaire || null;
    const numBordereau = (req.body.numeroBordereau || '').trim() || bordereau.numeroBordereau || null;
    const moyPaiement = (req.body.moyenPaiement || '').trim() || null;
    const datePaiement = req.body.datePaiement ? new Date(req.body.datePaiement) : bordereau.datePaiement

    console.log(_rid, 'Sanitization:', { refBancaire, numBordereau, moyPaiement, datePaiement, typeOperationIdEffectif, typeEffectif })

    if (!refBancaire || !bordereauBankReferenceSet.has(refBancaire)) {
      await transaction.rollback()
      return res.status(400).json({
        success: false,
        message: 'Choisissez une référence bancaire valide parmi les comptes proposés.',
      })
    }

    // La banque doit correspondre à la référence bancaire choisie.
    const banqueSaisie = typeof req.body.banque === 'string' ? req.body.banque.trim() : ''
    const banqueAttendue = banqueDepuisReferenceBancaire(refBancaire)
    if (banqueSaisie && banqueSaisie !== banqueAttendue) {
      await transaction.rollback()
      console.log(_rid, 'ERREUR 400: Référence bancaire et banque incohérentes —', { refBancaire, banqueSaisie, banqueAttendue })
      return res.status(400).json({
        success: false,
        message: 'La référence bancaire choisie ne correspond pas à cette banque.',
      })
    }

    // Les références bancaires sont réutilisables ; seul le numéro de bordereau reste unique.
    if (numBordereau !== null) {
      const doublon = await trouverBordereauAvecNumero(numBordereau, {
        excludeId: Number(bordereau.id),
        transaction,
      });
      if (doublon) {
        await transaction.rollback();
        console.log(_rid, 'ERREUR 400: Numéro de bordereau déjà utilisé');
        return res.status(409).json(await enrichirConflitNumeroBordereau(
          doublon,
          numBordereau,
          Number(bordereau.utilisateurId),
        ));
      }
    }

    bordereau.montant = montantPaiement
    bordereau.referenceBancaire = refBancaire
    bordereau.banque = (banqueSaisie || banqueAttendue) as any
    bordereau.numeroBordereau = numBordereau
    bordereau.moyenPaiement = moyPaiement as any
    bordereau.typeOperationId = typeOperationIdEffectif
    bordereau.type = typeEffectif ?? null
    bordereau.composition = estMixte && composition ? JSON.stringify(composition) : null
    bordereau.datePaiement = datePaiement
    bordereau.commentaire = (req.body.commentaire || '').trim() || null
    bordereau.statut = 'traite'
    BordereauAffectationService.effacerAffectation(bordereau, 'recouvrement')
    bordereau.dateValidation = bordereau.dateValidation || new Date()
    bordereau.valideParId = bordereau.valideParId || (req as any).utilisateurId

    try {
      await bordereau.save({ transaction })
      console.log(_rid, 'Bordereau sauvegardé avec succès')
    } catch (saveError: any) {
      await transaction.rollback()
      console.log(_rid, 'ERREUR 500: Échec save bordereau:', saveError.message, saveError?.parent?.code)
      return res.status(500).json({ success: false, message: `Erreur de sauvegarde du bordereau: ${saveError.message}` })
    }

    const typeOperation = bordereau.typeOperation
    const bordereauType = bordereau.type || typeOperation?.code?.toLowerCase() || 'scolarite'

    // Création du dossier étudiant AVANT l'imputation FIFO : pour un nouvel
    // étudiant, les échéances (inscription + scolarité) doivent exister au
    // moment de la cascade, sinon tout le montant partirait en portefeuille.
    if (bordereauType === 'inscription' || (bordereauType === 'mixte' && estPremierBordereau)) {
      try {
        await BordereauDossierService.creerDossierEtudiantDepuisBordereau(
          bordereau,
          req,
          transaction,
          {
            ignorerVerifFrais: estPremierBordereau,
            // Règle métier : l'étudiant n'est "créé" (matricule définitif, cursus,
            // cours, carte) qu'après la validation FINALE du comité. À ce stade on
            // prépare uniquement le socle financier (dossier, échéanciers, snapshot).
            pedagogieDifferee: estPremierBordereau
          }
        )
      } catch (dossierError: any) {
        await transaction.rollback()
        console.log(_rid, 'ERREUR 400: Dossier creation failed:', dossierError.message || dossierError)
        return res.status(400).json({ success: false, message: dossierError.message || 'Erreur lors de la création du dossier étudiant' })
      }
    }

    // Imputation : FIFO classique, ou par composition pour un bordereau MIXTE
    // (chaque nature déclarée est imputée sur ses propres échéances, plafonnée
    // à son montant — l'excédent éventuel part au portefeuille de crédit).
    // Pour un type SIMPLE, on restreint l'imputation à la nature choisie :
    //   - "inscription" → uniquement les échéances d'inscription (FIFO)
    //   - "scolarite"   → uniquement les échéances de scolarité (FIFO)
    // Une nature déjà soldée → le montant part au portefeuille, consommé ensuite
    // FIFO sur les autres natures (consommerPortefeuille ci-dessous).
    const imputationType: 'inscription' | 'scolarite' | undefined =
      bordereauType === 'inscription' ? 'inscription'
      : bordereauType === 'scolarite' ? 'scolarite'
      : undefined

    const contexteImputation = await chargerContexteFraisSession(
      bordereau.utilisateurId,
      bordereauSiteScopeId,
      transaction,
    )
    const dossierIdCibleImputation = contexteImputation.dossierCible
      ? Number(contexteImputation.dossierCible.id)
      : undefined

    const resultatImputation = (bordereauType === 'mixte' && composition)
      ? await ImputationService.imputerPourUtilisateurParComposition(
          bordereau.id,
          bordereau.utilisateurId,
          composition!,
          transaction,
          bordereauSiteScopeId,
          dossierIdCibleImputation
        )
      : await ImputationService.imputerPourUtilisateur(
          bordereau.id,
          bordereau.utilisateurId,
          montantPaiement,
          transaction,
          imputationType,
          bordereauSiteScopeId,
          dossierIdCibleImputation
        )

    // Consommation automatique du crédit de portefeuille : le solde soldera
    // autant d'échéances entières que possible (FIFO), puis le reliquat paie
    // partiellement l'échéance suivante — le portefeuille repart à zéro.
    let consommationPortefeuille: { consomme: number; soldeRestant: number } | null = null
    try {
      consommationPortefeuille = await ImputationService.consommerPortefeuilleUtilisateur(
        bordereau.utilisateurId,
        transaction,
        bordereauSiteScopeId,
        bordereau.id
      )
    } catch (consoError: any) {
      console.error("Consommation portefeuille (non bloquante):", consoError?.message || consoError)
    }

    // ── Création de l'écriture de paiement (TOUS les bordereaux) ──
    // Garantit la traçabilité : chaque bordereau traité génère un PaiementInscription,
    // même si le type est null ou si le dossier existe déjà.
    try {
      const paiementExistant = await PaiementInscription.findOne({
        where: { description: { [Op.like]: `%bordereau #${bordereau.id}%` } },
        transaction,
      })
      if (!paiementExistant) {
        const dossierEtudiant = await DossierEtudiant.findOne({
          where: { utilisateurId: bordereau.utilisateurId },
          transaction,
        })
        const matricule = dossierEtudiant?.matricule ?? `TEMP-${bordereau.utilisateurId}`
        const paiement = new PaiementInscription()
        paiement.numero = 'PAY-' + nanoid(10)
        paiement.datePaiement = bordereau.datePaiement || new Date()
        paiement.montant = montantPaiement
        paiement.utilisateurId = bordereau.utilisateurId
        paiement.matriculeInscription = matricule
        paiement.description = `Paiement par bordereau #${bordereau.id} (${bordereau.type || 'mixte'})`
        paiement.type = TypesPaiement.EN_LIGNE
        await paiement.save({ transaction })
        console.log(_rid, `Paiement #${paiement.id} créé pour bordereau #${bordereau.id}`)
      }
    } catch (paiementError: any) {
      console.error("Erreur création paiement (non bloquante):", paiementError?.message || paiementError)
    }

    if ((bordereauType === 'scolarite' || bordereauType === 'inscription') && bordereau.echeanceId) {
      const echeance = await Echeance.findByPk(bordereau.echeanceId, { transaction })
      if (echeance && echeance.statut !== 'paye') {
        echeance.statut = 'paye'
        echeance.datePaiement = bordereau.datePaiement || new Date()
        await echeance.save({ transaction })
      }
    }

    // Quitus de scolarité (PDF + GED + email étudiant), idempotent
    if (bordereauType === 'scolarite') {
      try {
        await BordereauDossierService.genererQuitusScolarite(bordereau, transaction)
      } catch (quitusError: any) {
        console.error("Erreur quitus scolarité (non bloquante):", quitusError)
      }
    }

    // ── Première étape du pipeline d'inscription ──
    // La saisie du paiement d'inscription valide la première étape, mais ne
    // transmet pas encore le dossier au comité : l'étudiant devra d'abord
    // déposer les documents complémentaires depuis son espace.

    // La première étape se valide dès que le recouvrement traite le paiement
    // d'inscription, sans attendre d'éventuels autres bordereaux de l'étudiant.
    const typeEffectifNormalise = String(typeEffectif || '').toLowerCase()
    const contientPaiementInscription = typeEffectifNormalise === 'inscription'
      || typeOperationCode === 'INSCRIPTION'
      || (typeEffectifNormalise === 'mixte' && (composition || []).some(part => part.type === 'inscription'))
    let premiereEtapeValidee = false
    if (demandePipeline
      && demandePipeline.typeDemande !== 'reinscription'
      && contientPaiementInscription
      && (!demandePipeline.statutPipeline || ['soumis', 'authentifie'].includes(demandePipeline.statutPipeline))) {
      demandePipeline.statutPipeline = 'saisie_validee'
      demandePipeline.soumissionComite = false
      demandePipeline.motifPipeline = null
      await demandePipeline.save({ transaction })
      premiereEtapeValidee = true
    }

    // Marquer la saisie ESA comme effectuée (AVANT le commit, dans la transaction)
    bordereau.statutPaiement = 'saisi'
    bordereau.saisiParId = (req as any).utilisateurId
    bordereau.dateSaisieComptable = new Date()
    await bordereau.save({ transaction })

    // ── Alerte « double mixte » dans la même session académique ──
    // Un bordereau « mixte » répartit inscription + scolarité. Si un autre
    // bordereau mixte a déjà été TRAITÉ pour ce même étudiant dans la même
    // session, on remonte une alerte au comptable (non bloquante) pour signaler
    // un éventuel doublon. Un type simple (inscription/scolarité) ne déclenche
    // pas cette alerte : seule la saisie « mixte » est concernée.
    const avertissements: string[] = []
    if (estMixte) {
      try {
        const demandeMixte = await DemandeInscription.findOne({
          where: { utilisateurId: bordereau.utilisateurId },
          order: [['createdAt', 'DESC']],
          transaction,
        })
        if (demandeMixte?.sessionId) {
          const autresDemandes = await DemandeInscription.findAll({
            where: { sessionId: demandeMixte.sessionId },
            attributes: ['utilisateurId'],
            transaction,
          })
          const autresUtilisateurIds = [...new Set(autresDemandes.map(d => d.utilisateurId))]
          const mixteDejaTraités = await Bordereau.count({
            where: {
              utilisateurId: { [Op.in]: autresUtilisateurIds as number[] },
              type: 'mixte',
              statut: 'traite',
              id: { [Op.ne]: bordereau.id },
            },
            transaction,
          })
          if (mixteDejaTraités > 0) {
            avertissements.push('Un bordereau de type « mixte » a déjà été traité pour cet étudiant dans la même session académique. Vérifiez qu\'il ne s\'agit pas d\'un doublon avant de valider.')
          }
        }
      } catch (mixteError) {
        console.error('Détection double mixte (non bloquante):', mixteError)
      }
    }

    await transaction.commit()

    // Notification étudiant (hors transaction)
    try {
      if (bordereau.utilisateur?.email) {
        await GenererNotificationImputation.envoyer(
          bordereau.utilisateur,
          bordereau,
          resultatImputation
        )
      }
    } catch (notifError) {
      console.error("Erreur notification étudiant (non bloquante):", notifError)
    }

    // ── Email N°2 : transmission du dossier au comité de validation ──
    if (premiereEtapeValidee && demandePipeline) {
      if (demandePipeline.matriculeEtudiant) {
        const etablissementId = Number(demandePipeline.etablissementId ?? bordereau.etablissementId)
        if (Number.isSafeInteger(etablissementId) && etablissementId > 0) {
          try {
            const queuedCount = await HikvisionEnrollmentService.enqueueStudent(
              Number(bordereau.utilisateurId),
              etablissementId,
              demandePipeline.matriculeEtudiant,
              demandePipeline.consentementHikvisionAt ?? null
            )
            if (queuedCount > 0) {
              void HikvisionEnrollmentService.processPending().catch(error => {
                console.error("[Hikvision] Traitement de l'enrôlement impossible:", error)
              })
            }
          } catch (hikvisionError) {
            console.error("Erreur enrôlement Hikvision (non bloquante):", hikvisionError)
          }
        }
      }
      try {
        const u: any = bordereau.utilisateur
        if (u?.email) {
          const nomComplet = `${u.prenoms || ''} ${u.nom || ''}`.trim() || 'étudiant(e)'
          await EmailSender.getInstance().sendValidationPremiereEtape(
            u.email,
            nomComplet,
            Number(demandePipeline.id)
          )
        }
      } catch (emailTransError) {
        console.error("Erreur envoi email validation première étape (non bloquante):", emailTransError)
      }
    }

    // Reçu de scolarité docgen REC001 (non bloquant)
    if (bordereauType === 'scolarite') {
      try {
        const recu = await DocGenGeneratorService.generer(
          {
            typeCode: 'REC001',
            sourceType: 'bordereau',
            sourceId: bordereau.id,
            utilisateurId: (req as any).utilisateurId,
          },
          req
        );
        const etudiant = bordereau.utilisateur;
        if (etudiant?.email) {
          await EmailSender.getInstance().sendPdf(
            etudiant.email,
            `${etudiant.prenoms || ''} ${etudiant.nom || ''}`.trim() || 'étudiant(e)',
            `Easy Ecole: Reçu de scolarité ${recu.reference}`,
            `<p>Bonjour ${etudiant.prenoms || ''},</p><p>Veuillez trouver ci-joint votre <b>reçu de scolarité</b> (référence ${recu.reference}).</p><p>Cordialement,<br>Easy Ecole</p>`,
            recu.filePath,
            path.basename(recu.filePath)
          );
        }
      } catch (recuError) {
        console.error("Erreur génération du reçu de scolarité (non bloquante):", recuError)
      }
    }

    // Écriture comptable (non bloquant)
    try {
      const compteCreditNumero = bordereauType === 'scolarite' ? '701' : '702'
      await creerEcritureComptable({
        req,
        journalCode: 'VEN',
        compteDebitNumero: '512',
        compteCreditNumero,
        montant: bordereau.montant ?? 0,
        libelle: `Paiement bordereau #${bordereau.id} - ${bordereauType}`,
        reference: bordereau.referenceBancaire ?? `bordereau-${bordereau.id}`,
        moduleSource: 'inscription',
        referenceModuleId: String(bordereau.id)
      })
    } catch (comptaError) {
      console.error("Erreur écriture comptable (non bloquante):", comptaError)
    }

    return res.status(200).json({
      success: true,
      data: bordereau,
      lettrage: resultatImputation,
      portefeuille: consommationPortefeuille,
      avertissements
    })
  } catch (error: any) {
    await transaction.rollback()
    console.error(_rid, 'ERREUR 500 FATALE:', error.message || error, error.stack?.split('\n').slice(0, 3).join(' | '))
    return res.status(500).json({ success: false, message: error.message || 'Erreur interne du serveur' })
  }
})

/**
 * @openapi
 * /inscription/finance/irreguliers:
 *   get:
 *     tags: [Finance]
 *     summary: Étudiants en situation irrégulière (échéances non soldées)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: query
 *         name: anneeAcademiqueId
 *         schema: { type: integer }
 *       - in: query
 *         name: cycle
 *         schema: { type: string, enum: [LICENCE, MASTER, DOCTORAT, BTS, MBA] }
 *       - in: query
 *         name: parcoursId
 *         schema: { type: integer }
 *       - in: query
 *         name: niveauEtudeId
 *         schema: { type: integer }
 *       - in: query
 *         name: semestreId
 *         schema: { type: integer }
 *       - in: query
 *         name: classeId
 *         schema: { type: integer }
 *       - in: query
 *         name: mois
 *         schema: { type: integer, minimum: 1, maximum: 12 }
 *         description: Filtrer par mois non soldé (moisConcerne)
 *       - in: query
 *         name: search
 *         schema: { type: string }
 *         description: Recherche par nom ou matricule
 *       - in: query
 *         name: page
 *         schema: { type: integer }
 *       - in: query
 *         name: limit
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Liste des étudiants en situation irrégulière
 */
     .get('/irreguliers', [Authenticate, CheckPermission('menu.finances.impayes')], FinanceEcheanceController.getEtudiantsIrreguliers)

    /**
     * GET /inscription/finance/situation-financiere
     * Liste paginée des étudiants avec leur situation financière.
     * Access: ESA_COMPTA, CABINET_COMPTABLE, INSTITUTION, ADMIN
     */
    .get('/situation-financiere', [Authenticate, CheckPermission('menu.finances.situation-financiere')], SituationFinanciereController.getSituation)

    /**
     * GET /inscription/finance/situation-financiere/:utilisateurId
     * Détail de la situation financière d'un étudiant.
     * Access: ESA_COMPTA, CABINET_COMPTABLE, INSTITUTION, ADMIN
     */
    .get('/situation-financiere/:utilisateurId', [Authenticate, CheckPermission('menu.finances.situation-financiere')], SituationFinanciereController.getSituationDetail)

export default router
