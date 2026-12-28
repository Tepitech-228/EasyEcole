import { DossierEtudiant } from "../models/DossierEtudiant"
import SituationFinanciereService, { EcheanceSituationFinanciere } from "./SituationFinanciereService"

export interface VerificationPaiementResult {
    statut: 'vert' | 'rouge' | 'bleu'
    echeancesEnRetard: number
    echeancesRestantes: EcheanceSituationFinanciere[]
    message: string
    avertissementPaiement: string | null
    montantCible?: number
    montantRestant?: number
    dateRecouvrement?: string
}

/**
 * Résultat enrichi renvoyé par GET /inscription/paiement/statut :
 * ajoute le montant total restant dû et la prochaine échéance à régler.
 */
export interface StatutPaiementDetail extends VerificationPaiementResult {
    montantRestant: number
    prochaineEcheance: { dateLimite: string | Date, montant: number } | null
}

/**
 * Vérification de paiement partagée entre le scan de présence
 * (PresenceController.scanPresence) et le scan de pointage
 * (PointageController.verifierStatutByQR).
 * Le statut de pointage compare le montant payé au cumul exigible à la date du jour,
 * puis au total de la session pour distinguer "à jour" de "soldé".
 */
export class VerificationPaiementService {

    /**
     * Vérifie le statut de paiement d'un dossier étudiant déjà chargé (avec ses échéances).
     */
    static verifierDossier(dossier: DossierEtudiant, referenceDate: Date = new Date()): VerificationPaiementResult {
        if (dossier.statut == 'suspendu' || dossier.statut == 'archive') {
            return {
                statut: 'rouge',
                echeancesEnRetard: 0,
                echeancesRestantes: [],
                message: `Dossier ${dossier.statut}`,
                avertissementPaiement: null
            }
        }

        const situation = SituationFinanciereService.calculer(dossier, referenceDate)
        const echeancesRestantes = [
            ...situation.echeancesInscription,
            ...situation.echeances,
        ].filter(echeance => echeance.enRetard)

        const echeancesPartiellementPayees = (dossier.echeances || []).filter(
            echeance => echeance.type === 'scolarite' &&
                echeance.statut === 'partiel' &&
                (
                    !Number.isFinite(Number(echeance.montant)) ||
                    (echeance.montantPaye || 0) < echeance.montant
                )
        )
        const avertissementPaiement = echeancesPartiellementPayees.length === 1
            ? `Échéance mois ${echeancesPartiellementPayees[0].numeroEcheance} partiellement payée.`
            : echeancesPartiellementPayees.length > 1
                ? `${echeancesPartiellementPayees.length} échéances partiellement payées.`
                : null

        return {
            statut: situation.statutPointage,
            echeancesEnRetard: situation.echeancesEnRetard,
            echeancesRestantes,
            message: situation.messagePointage,
            avertissementPaiement
        }
    }

    static async verifierDossierAvecRecouvrement(
        dossier: DossierEtudiant,
        referenceDate: Date = new Date(),
    ): Promise<VerificationPaiementResult> {
        return VerificationPaiementService.verifierDossier(dossier, referenceDate)
    }

    /**
     * Charge le dossier de l'étudiant par utilisateurId puis applique la vérification.
     */
    static async verifierPaiement(utilisateurId: string | number): Promise<VerificationPaiementResult> {
        const include = DossierEtudiant.associations?.echeances
            ? [{ association: DossierEtudiant.associations.echeances }]
            : undefined

        const dossier = await DossierEtudiant.findOne({
            where: { utilisateurId: utilisateurId as any },
            include
        })

        if (!dossier) {
            return {
                statut: 'vert',
                echeancesEnRetard: 0,
                echeancesRestantes: [],
                message: 'Aucun dossier étudiant à vérifier — accès standard autorisé',
                avertissementPaiement: null
            }
        }

        return VerificationPaiementService.verifierDossierAvecRecouvrement(dossier)
    }

    /**
     * Variante pour l'endpoint public étudiant/parent GET /inscription/paiement/statut :
     * retourne le résultat de verification enrichi de `montantRestant`
     * (somme de TOUTES les échéances impayées, passées ou à venir) et de
     * `prochaineEcheance` (échéance impayée dont la date limite est la plus proche).
     */
    static async verifierEtEnrichir(utilisateurId: string | number): Promise<StatutPaiementDetail> {
        const include = DossierEtudiant.associations?.echeances
            ? [{ association: DossierEtudiant.associations.echeances }]
            : undefined

        const dossier = await DossierEtudiant.findOne({
            where: { utilisateurId: utilisateurId as any },
            include
        })

        if (!dossier) {
            return {
                statut: 'vert',
                echeancesEnRetard: 0,
                echeancesRestantes: [],
                message: 'Aucun dossier étudiant à vérifier — accès standard autorisé',
                avertissementPaiement: null,
                montantRestant: 0,
                prochaineEcheance: null,
            }
        }

        const resultat = await VerificationPaiementService.verifierDossierAvecRecouvrement(dossier)
        const situation = SituationFinanciereService.calculer(dossier)
        const montantRestant = situation.resteAPayer
        const prochaineEcheance = situation.prochaineEcheance
            ? {
                dateLimite: situation.prochaineEcheance.dateLimite,
                montant: situation.prochaineEcheance.montant,
            }
            : null

        return { ...resultat, montantRestant, prochaineEcheance }
    }
}
