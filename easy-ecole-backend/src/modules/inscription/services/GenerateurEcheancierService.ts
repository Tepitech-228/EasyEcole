import { Transaction } from "sequelize";
import { DossierEtudiant } from "../models/DossierEtudiant";
import { Echeance } from "../models/Echeance";

/**
 * Modalités de paiement supportées pour l'échéancier d'inscription.
 */
export type ModalitePaiement = '1x' | '3x' | '10x';

export const MODALITES_PAIEMENT: readonly ModalitePaiement[] = ['1x', '3x', '10x'] as const;

/**
 * Vérifie qu'une valeur brute (body / query) est une modalité valide.
 */
export const estModalitePaiement = (value: unknown): value is ModalitePaiement =>
    typeof value === 'string' && (MODALITES_PAIEMENT as readonly string[]).includes(value);

/**
 * Conversion d'une valeur brute en modalité (retourne '1x' par défaut si invalide).
 * À n'utiliser que lorsqu'une valeur par défaut est acceptable (ex: ancien
 * bordereau sans modalité).
 */
export const normaliserModalite = (value: unknown): ModalitePaiement =>
    estModalitePaiement(value) ? value : '1x';

/**
 * Génère l'unique échéance d'inscription, due le jour de début du calendrier.
 *
 * Chaque échéance est de type 'inscription', statut 'impaye', devise 'XAF'.
 *
 * Le montant total est prioritairement lu sur le champ `montant` du dossier
 * (s'il existe — pas de champ dédié sur DossierEtudiant à ce jour), sinon il
 * doit être fourni via `montantTotal`. Si aucun montant exploitable n'est
 * trouvé, une erreur est levée (l'appelant la traduit en HTTP 400).
 *
 * NOTE (idempotence) : ce service ne supprime jamais les échéances existantes.
 * La suppression sélective (échéances 'inscription' impayées uniquement) et la
 * purge éventuelle relèvent de la responsabilité de l'appelant, qui doit garantir
 * qu'on ne duplique jamais un échéancier en cours de paiement.
 */
export class GenerateurEcheancierService {

    static async generer(
        dossier: DossierEtudiant,
        _modalite: ModalitePaiement,
        transaction?: Transaction,
        montantTotalParam?: number,
        dateInscription?: Date | string,
    ): Promise<Echeance[]> {
        const montantDossier = Number((dossier as any).montant);
        const montantTotal = Number.isFinite(montantDossier) && montantDossier > 0
            ? montantDossier
            : Number(montantTotalParam);

        if (!Number.isFinite(montantTotal) || montantTotal <= 0) {
            throw new Error("Montant total introuvable pour générer l'échéancier d'inscription");
        }

        const reference = new Date(dateInscription ?? dossier.demarrageParcours ?? new Date());
        if (Number.isNaN(reference.getTime())) {
            throw new Error("Date d'inscription invalide pour générer l'échéance");
        }

        const echeance = new Echeance();
        echeance.dossierEtudiantId = dossier.id;
        echeance.type = 'inscription';
        echeance.numeroEcheance = 1;
        echeance.montant = montantTotal;
        echeance.devise = 'XAF';
        echeance.dateLimite = new Date(reference.getFullYear(), reference.getMonth(), reference.getDate());
        echeance.statut = 'impaye';
        echeance.moisConcerne = null as any;

        await echeance.save({ transaction });
        return [echeance];
    }
}