import { Op } from "sequelize";
import { BordereauEcheance } from "../../comptabilite/models/BordereauEcheance";
import { Bordereau } from "../models/Bordereau";
import { CursusApprenant } from "../models/CursusApprenant";
import { DossierEtudiant } from "../models/DossierEtudiant";
import { RecouvrementConfigurationService } from "./RecouvrementConfigurationService";

export interface SituationRecouvrement {
  dateRecouvrement: string;
  montantCible: number;
  montantPaye: number;
  montantPayeJour: number;
  montantRestant: number;
  statut: "rouge" | "bleu";
  message: string;
}

function dateLocale(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function formatMontant(value: number): string {
  return `${new Intl.NumberFormat("fr-FR").format(Math.round(value))} FCFA`;
}

export class RecouvrementPaiementService {
  static async calculerDossier(
    dossier: DossierEtudiant,
    referenceDate: Date = new Date(),
  ): Promise<SituationRecouvrement | null> {
    const utilisateurId = Number(dossier.utilisateurId);
    if (!Number.isSafeInteger(utilisateurId) || utilisateurId <= 0) return null;

    const cursus = await CursusApprenant.findOne({
      where: { utilisateurId },
      order: [["updatedAt", "DESC"]],
    });
    const niveauEtudeId = Number(cursus?.niveauEtudeId);
    if (!Number.isSafeInteger(niveauEtudeId) || niveauEtudeId <= 0) return null;

    const today = dateLocale(referenceDate);
    const cible = await RecouvrementConfigurationService.cibleActivePourNiveau(niveauEtudeId, today);
    if (!cible) return null;

    const echeanceIds = (dossier.echeances || [])
      .map(echeance => Number(echeance.id))
      .filter(id => Number.isSafeInteger(id) && id > 0);
    let montantPaye = 0;
    let montantPayeJour = 0;
    if (echeanceIds.length > 0) {
      const imputations = await BordereauEcheance.findAll({
        where: { echeanceId: { [Op.in]: echeanceIds } },
        attributes: ["bordereauId", "montantImpute"],
      });
      const bordereauIds = [...new Set(imputations.map(item => Number(item.bordereauId))
        .filter(id => Number.isSafeInteger(id) && id > 0))];
      if (bordereauIds.length > 0) {
        const bordereaux = await Bordereau.findAll({
          where: {
            id: { [Op.in]: bordereauIds },
            statut: "traite",
            datePaiement: { [Op.between]: [cible.dateRecouvrement, today] },
          },
          attributes: ["id", "datePaiement"],
        });
        const bordereauxValides = new Set(bordereaux.map(bordereau => Number(bordereau.id)));
        const bordereauxPayesAujourdhui = new Set(bordereaux
          .filter(bordereau => String(bordereau.datePaiement).slice(0, 10) === today)
          .map(bordereau => Number(bordereau.id)));
        montantPaye = imputations.reduce((total, imputation) =>
          total + (bordereauxValides.has(Number(imputation.bordereauId))
            ? Number(imputation.montantImpute) || 0
            : 0), 0);
        montantPayeJour = imputations.reduce((total, imputation) =>
          total + (bordereauxPayesAujourdhui.has(Number(imputation.bordereauId))
            ? Number(imputation.montantImpute) || 0
            : 0), 0);
      }
    }

    const montantCible = Math.round(Number(cible.montant));
    montantPaye = Math.min(montantCible, Math.round(montantPaye));
    montantPayeJour = Math.min(montantCible, Math.round(montantPayeJour));
    const montantRestant = Math.max(0, montantCible - montantPaye);
    const statut = montantRestant === 0 ? "bleu" : "rouge";
    const message = montantRestant === 0
      ? `Le montant de recouvrement de ${formatMontant(montantCible)} est entièrement payé.`
      : `Recouvrement demandé : ${formatMontant(montantCible)}. Payé : ${formatMontant(montantPaye)}. Reste dû : ${formatMontant(montantRestant)}.`;

    return {
      dateRecouvrement: cible.dateRecouvrement,
      montantCible,
      montantPaye,
      montantPayeJour,
      montantRestant,
      statut,
      message,
    };
  }
}
