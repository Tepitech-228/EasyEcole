import { DossierEtudiant } from "../models/DossierEtudiant"
import { Echeance } from "../models/Echeance"
import { SnapshotService } from "./SnapshotService"
import { NOMBRE_ECHEANCES_SCOLARITE } from "./GenerateurEcheancierSessionService"

export interface EcheanceSituationFinanciere {
    id?: number
    numeroEcheance: number
    type: "inscription" | "scolarite"
    mois: string
    montant: number
    montantPaye: number
    resteAPayer: number
    devise: string
    dateLimite: Date
    statut: "impaye" | "paye" | "en_retard" | "partiel"
    estPaye: boolean
    enRetard: boolean
}

export interface ProchaineEcheanceSituationFinanciere {
    type: "inscription" | "scolarite"
    numeroEcheance: number
    montant: number
    dateLimite: Date
}

export type StatutFinancierPointage = "rouge" | "vert" | "bleu"
export type StatutDetailFinancier =
    | "situation_non_configuree"
    | "a_jour"
    | "aucun_paiement"
    | "paiement_partiel"
    | "en_retard"
    | "tres_en_retard"
    | "frais_inscription_impayes"

export interface SituationFinanciere {
    sommeGlobale: number
    montantProgramme: number
    montantNonProgramme: number
    montantPaye: number
    resteAPayer: number
    montantAttenduDate: number
    montantExigibleImpayé: number
    montantRetard: number
    statutDetail: StatutDetailFinancier
    statutPointage: StatutFinancierPointage
    messagePointage: string
    prochaineEcheance: ProchaineEcheanceSituationFinanciere | null
    fraisInscriptionSession: number
    fraisScolariteSession: number
    montantInscriptionPaye: number
    montantScolaritePaye: number
    resteInscriptionSession: number
    resteScolariteSession: number
    estAJour: boolean
    echeancesEnRetard: number
    echeancesPayees: number
    echeancesTotales: number
    moisEnCours: EcheanceSituationFinanciere | null
    echeancesInscription: EcheanceSituationFinanciere[]
    echeances: EcheanceSituationFinanciere[]
    modeCalcul?: "echeancier" | "recouvrement"
    dateRecouvrement?: string
}

interface ResultatVerificationPaiement {
    statut: StatutFinancierPointage
    message: string
    montantCible?: number
    montantRestant?: number
    dateRecouvrement?: string
}

function dateLocale(value: Date | string | null | undefined): Date | null {
    if (!value) return null
    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) return null
        return new Date(value.getFullYear(), value.getMonth(), value.getDate())
    }

    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
    const date = dateOnly
        ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
        : new Date(value)
    return Number.isNaN(date.getTime())
        ? null
        : new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function montantPayeEcheance(echeance: Echeance): number {
    const montant = Math.max(0, Number(echeance.montant) || 0)
    const montantPaye = Number(echeance.montantPaye)
    if (Number.isFinite(montantPaye) && montantPaye > 0) {
        return Math.min(montant, montantPaye)
    }
    return echeance.statut === "paye" ? montant : 0
}

function dateLimiteEffective(echeance: Echeance, dossier: DossierEtudiant): Date | null {
    if (echeance.type === "inscription") {
        return dateLocale(echeance.dateLimite)
            || dateLocale(dossier.demarrageParcours)
            || dateLocale(dossier.dateCreation)
    }

    const debutSession = dateLocale(dossier.demarrageParcours)
    const numero = Number(echeance.numeroEcheance)
    const moisConcerne = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(echeance.moisConcerne || ""))
    if (echeance.echeancierAffectationId && moisConcerne) {
        return new Date(Number(moisConcerne[1]), Number(moisConcerne[2]), 4)
    }

    const dateStockee = dateLocale(echeance.dateLimite)
    if (dateStockee) {
        return new Date(dateStockee.getFullYear(), dateStockee.getMonth(), 4)
    }

    if (moisConcerne) {
        return new Date(Number(moisConcerne[1]), Number(moisConcerne[2]), 4)
    }

    if (debutSession && Number.isSafeInteger(numero) && numero > 0 && echeance.type === "scolarite") {
        return new Date(debutSession.getFullYear(), debutSession.getMonth() + numero, 4)
    }

    return null
}

export default class SituationFinanciereService {
    static appliquerResultatVerification(
        situation: SituationFinanciere,
        resultat: ResultatVerificationPaiement,
    ): SituationFinanciere {
        const situationAvecStatut = {
            ...situation,
            statutPointage: resultat.statut,
            messagePointage: resultat.message,
            estAJour: resultat.statut !== "rouge",
        }

        if (
            !resultat.dateRecouvrement ||
            !Number.isFinite(Number(resultat.montantCible)) ||
            !Number.isFinite(Number(resultat.montantRestant))
        ) {
            return situationAvecStatut
        }

        const sommeGlobale = Math.max(0, Math.round(Number(resultat.montantCible)))
        const resteAPayer = Math.min(
            sommeGlobale,
            Math.max(0, Math.round(Number(resultat.montantRestant))),
        )
        const montantPaye = sommeGlobale - resteAPayer
        const dateParts = resultat.dateRecouvrement.split("-").map(Number)
        const dateLimite = new Date(dateParts[0], dateParts[1] - 1, dateParts[2])
        const ligneRecouvrement: EcheanceSituationFinanciere = {
            numeroEcheance: 1,
            type: "scolarite",
            mois: resultat.dateRecouvrement.slice(0, 7),
            montant: sommeGlobale,
            montantPaye,
            resteAPayer,
            devise: "XAF",
            dateLimite,
            statut: resteAPayer === 0 ? "paye" : montantPaye > 0 ? "partiel" : "en_retard",
            estPaye: resteAPayer === 0,
            enRetard: resteAPayer > 0,
        }

        return {
            ...situationAvecStatut,
            modeCalcul: "recouvrement",
            dateRecouvrement: resultat.dateRecouvrement,
            sommeGlobale,
            montantProgramme: sommeGlobale,
            montantNonProgramme: 0,
            montantPaye,
            resteAPayer,
            montantAttenduDate: sommeGlobale,
            montantExigibleImpayé: resteAPayer,
            montantRetard: resteAPayer,
            statutDetail: resteAPayer === 0
                ? "a_jour"
                : montantPaye > 0 ? "paiement_partiel" : "en_retard",
            prochaineEcheance: resteAPayer > 0
                ? { type: "scolarite", numeroEcheance: 1, montant: resteAPayer, dateLimite }
                : null,
            fraisInscriptionSession: 0,
            fraisScolariteSession: sommeGlobale,
            montantInscriptionPaye: 0,
            montantScolaritePaye: montantPaye,
            resteInscriptionSession: 0,
            resteScolariteSession: resteAPayer,
            echeancesEnRetard: resteAPayer > 0 ? 1 : 0,
            echeancesPayees: resteAPayer === 0 ? 1 : 0,
            echeancesTotales: 1,
            moisEnCours: null,
            echeancesInscription: [],
            echeances: [ligneRecouvrement],
        }
    }

    static calculer(dossier: DossierEtudiant, referenceDate: Date = new Date()): SituationFinanciere {
        const echeances = dossier.echeances || []
        const now = dateLocale(referenceDate) || dateLocale(new Date())!

        const echeancesInscription = echeances.filter(echeance => echeance.type === "inscription")
        const echeancesScolarite = echeances.filter(echeance => echeance.type === "scolarite")
        const snapshot = SnapshotService.deserialiser(dossier.fraisScolariteSnapshot)
        const echeancierAffecte = echeances.some(echeance => Boolean(echeance.echeancierAffectationId))
        const fraisInscriptionSession = echeancierAffecte && echeancesInscription.length > 0
            ? echeancesInscription.reduce((sum, echeance) => sum + (Number(echeance.montant) || 0), 0)
            : snapshot
                ? snapshot.montantInscription
            : echeancesInscription.reduce((sum, echeance) => sum + (echeance.montant || 0), 0)
        const fraisScolariteSession = echeancierAffecte && echeancesScolarite.length > 0
            ? echeancesScolarite.reduce((sum, echeance) => sum + (Number(echeance.montant) || 0), 0)
            : snapshot
                ? snapshot.montantScolarite
            : dossier.fraisScolarite || echeancesScolarite.reduce((sum, echeance) => sum + (echeance.montant || 0), 0)
        const montantInscriptionPaye = echeancesInscription.reduce((sum, echeance) => sum + montantPayeEcheance(echeance), 0)
        const montantScolaritePaye = echeancesScolarite.reduce((sum, echeance) => sum + montantPayeEcheance(echeance), 0)
        const sommeInscription = echeancesInscription.length > 0
            ? echeancesInscription.reduce((sum, echeance) => sum + (echeance.montant || 0), 0)
            : fraisInscriptionSession
        const sommeScolarite = fraisScolariteSession > 0
            ? fraisScolariteSession
            : echeancesScolarite.reduce((sum, echeance) => sum + (echeance.montant || 0), 0)
        const montantProgramme = echeances.reduce((sum, echeance) => sum + (Number(echeance.montant) || 0), 0)
        const sommeGlobale = sommeInscription + sommeScolarite
        const montantPaye = echeances.reduce((sum, echeance) => sum + montantPayeEcheance(echeance), 0)
        const resteAPayer = Math.max(0, sommeGlobale - montantPaye)

        const moisDe = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`

        const toutesLesLignes: EcheanceSituationFinanciere[] = [...echeances]
            .sort((a, b) =>
                (dateLimiteEffective(a, dossier)?.getTime() || 0) -
                (dateLimiteEffective(b, dossier)?.getTime() || 0))
            .map(echeance => {
                const montant = echeance.montant || 0
                const paye = montantPayeEcheance(echeance)
                const reste = Math.max(0, montant - paye)
                const dateLimite = dateLimiteEffective(echeance, dossier)
                const estPaye = reste <= 0
                const enRetard = !estPaye && !!dateLimite && dateLimite.getTime() <= now.getTime()
                const statut: EcheanceSituationFinanciere["statut"] = estPaye
                    ? "paye"
                    : enRetard
                        ? "en_retard"
                        : paye > 0 ? "partiel" : "impaye"
                const mois = dateLimite
                    ? moisDe(dateLimite)
                    : (echeance.moisConcerne && String(echeance.moisConcerne)) || ""
                return {
                    id: echeance.id,
                    numeroEcheance: echeance.numeroEcheance,
                    type: echeance.type,
                    mois,
                    montant,
                    montantPaye: paye,
                    resteAPayer: reste,
                    devise: echeance.devise,
                    dateLimite: dateLimite || new Date(echeance.dateLimite),
                    statut,
                    estPaye,
                    enRetard
                }
            })

        const lignesInscription = toutesLesLignes.filter(ligne => ligne.type === "inscription")
        const lignesScolarite = toutesLesLignes.filter(ligne => ligne.type === "scolarite")
        const echeancesEnRetard = toutesLesLignes.filter(ligne => ligne.enRetard)
        const debutSession = dateLocale(dossier.demarrageParcours)
        const dateInscriptionSansLigne = debutSession || dateLocale(dossier.dateCreation)
        const montantInscriptionExigibleSansLigne =
            echeancesInscription.length === 0 &&
            fraisInscriptionSession > 0 &&
            dateInscriptionSansLigne &&
            dateInscriptionSansLigne.getTime() <= now.getTime()
                ? fraisInscriptionSession
                : 0
        const montantScolariteExigibleSansLignes = echeancesScolarite.length === 0 && fraisScolariteSession > 0
            ? (() => {
                const nombre = NOMBRE_ECHEANCES_SCOLARITE
                const montantStandard = Math.round(fraisScolariteSession / nombre)
                if (!debutSession) return 0
                return Array.from({ length: nombre }, (_, index) => {
                    const dateLimite = new Date(
                        debutSession.getFullYear(),
                        debutSession.getMonth() + index + 1,
                        4,
                    )
                    return dateLimite.getTime() <= now.getTime()
                        ? (index === nombre - 1
                            ? fraisScolariteSession - montantStandard * (nombre - 1)
                            : montantStandard)
                        : 0
                }).reduce((sum, montant) => sum + montant, 0)
            })()
            : 0
        const montantAttenduDate = toutesLesLignes
            .filter(ligne => ligne.dateLimite.getTime() <= now.getTime())
            .reduce((sum, ligne) => sum + ligne.montant, 0)
            + montantInscriptionExigibleSansLigne
            + montantScolariteExigibleSansLignes
        const montantExigibleSurLignes = toutesLesLignes
            .filter(ligne => ligne.dateLimite.getTime() <= now.getTime())
            .reduce((sum, ligne) => sum + ligne.resteAPayer, 0)
        const montantInscriptionRestantSansLigne = montantInscriptionExigibleSansLigne > 0
            ? Math.max(0, fraisInscriptionSession - montantInscriptionPaye)
            : 0
        const montantScolariteRestantSansLigne = echeancesScolarite.length === 0
            ? Math.max(0, montantScolariteExigibleSansLignes - montantScolaritePaye)
            : 0
        const montantExigibleImpayé = montantExigibleSurLignes
            + montantInscriptionRestantSansLigne
            + montantScolariteRestantSansLigne
        const montantRetard = montantExigibleImpayé
        const situationFinanciereConfiguree = sommeGlobale > 0
        const estAJour = situationFinanciereConfiguree && montantExigibleImpayé <= 0
        const statutPointage: StatutFinancierPointage = !situationFinanciereConfiguree
            ? "rouge"
            : resteAPayer <= 0
                ? "bleu"
                : estAJour ? "vert" : "rouge"
        const estTresEnRetard = montantExigibleImpayé > 0 && echeances.some(echeance => {
            const ligne = toutesLesLignes.find(item => item.id === echeance.id)
            if (!ligne?.enRetard) return false
            const retardEnJours = Math.floor((now.getTime() - ligne.dateLimite.getTime()) / 86400000)
            const seuil = Number(echeance.echeancierAffectation?.seuilTresEnRetardJours) || 30
            return retardEnJours > seuil
        })
        const paiementPartiel = toutesLesLignes.some(ligne => ligne.montantPaye > 0 && ligne.resteAPayer > 0)
        const statutDetail: StatutDetailFinancier = !situationFinanciereConfiguree
            ? "situation_non_configuree"
            : estTresEnRetard
                ? "tres_en_retard"
                : montantPaye === 0 && montantExigibleImpayé > 0
                    ? "aucun_paiement"
                    : Math.max(0, fraisInscriptionSession - montantInscriptionPaye) > 0 && montantExigibleImpayé > 0
                        ? "frais_inscription_impayes"
                        : montantExigibleImpayé > 0 && echeancesEnRetard.length > 0
                            ? "en_retard"
                            : paiementPartiel
                                ? "paiement_partiel"
                                : "a_jour"
        const echeancesImpayees = toutesLesLignes
            .filter(ligne => !ligne.estPaye)
            .sort((a, b) => a.dateLimite.getTime() - b.dateLimite.getTime())
        const prochaineEcheanceLigne = echeancesImpayees[0]
        const prochaineEcheance = prochaineEcheanceLigne
            ? {
                type: prochaineEcheanceLigne.type,
                numeroEcheance: prochaineEcheanceLigne.numeroEcheance,
                montant: prochaineEcheanceLigne.resteAPayer,
                dateLimite: prochaineEcheanceLigne.dateLimite,
            }
            : echeancesInscription.length === 0 && montantInscriptionPaye < fraisInscriptionSession && dateInscriptionSansLigne
                ? {
                    type: "inscription" as const,
                    numeroEcheance: 1,
                    montant: fraisInscriptionSession - montantInscriptionPaye,
                    dateLimite: dateInscriptionSansLigne,
                }
                : echeancesScolarite.length === 0 && debutSession && fraisScolariteSession > montantScolaritePaye
                    ? (() => {
                        const nombre = NOMBRE_ECHEANCES_SCOLARITE
                        const montantStandard = Math.round(fraisScolariteSession / nombre)
                        const prochaine = Array.from({ length: nombre }, (_, index) => ({
                            type: "scolarite" as const,
                            numeroEcheance: index + 1,
                            montant: index === nombre - 1
                                ? fraisScolariteSession - montantStandard * (nombre - 1)
                                : montantStandard,
                            dateLimite: new Date(debutSession.getFullYear(), debutSession.getMonth() + index + 1, 4),
                        })).find(echeance => echeance.dateLimite.getTime() > now.getTime())
                        return prochaine || null
                    })()
                    : null
        const formatMontant = (montant: number) => `${new Intl.NumberFormat("fr-FR").format(Math.round(montant))} FCFA`
        const messagePointage = statutDetail === "situation_non_configuree"
            ? "Aucun frais ni échéancier n’est renseigné pour ce dossier. Veuillez vérifier la situation auprès de l’administration."
            : statutDetail === "tres_en_retard"
                ? `Très en retard : ${formatMontant(montantRetard)} restent dus.`
                : statutDetail === "en_retard"
                    ? `Échéance(s) en retard : ${formatMontant(montantRetard)} restent dus.`
                    : statutDetail === "frais_inscription_impayes"
                        ? `Frais d’inscription impayés : ${formatMontant(Math.max(0, fraisInscriptionSession - montantInscriptionPaye))}.`
                        : statutDetail === "paiement_partiel"
                            ? `Paiement partiel enregistré. Solde total : ${formatMontant(resteAPayer)}.`
                            : statutDetail === "aucun_paiement"
                                ? `Aucun paiement enregistré. Montant exigible : ${formatMontant(montantExigibleImpayé)}.`
                                : statutPointage === "bleu"
                                    ? "Tu as tout soldé. Merci."
                                    : "Tu es à jour."
        const moisEnCours = lignesScolarite.find(ligne => !ligne.estPaye) || null

        return {
            sommeGlobale,
            montantProgramme,
            montantNonProgramme: Math.max(0, sommeGlobale - montantProgramme),
            montantPaye,
            resteAPayer,
            montantAttenduDate,
            montantExigibleImpayé,
            montantRetard,
            statutDetail,
            statutPointage,
            messagePointage,
            prochaineEcheance,
            fraisInscriptionSession,
            fraisScolariteSession,
            montantInscriptionPaye,
            montantScolaritePaye,
            resteInscriptionSession: Math.max(0, fraisInscriptionSession - montantInscriptionPaye),
            resteScolariteSession: Math.max(0, fraisScolariteSession - montantScolaritePaye),
            estAJour,
            echeancesEnRetard: echeancesEnRetard.length,
            echeancesPayees: lignesScolarite.filter(ligne => ligne.estPaye).length,
            echeancesTotales: lignesScolarite.length,
            moisEnCours,
            echeancesInscription: lignesInscription,
            echeances: lignesScolarite
        }
    }
}

export function formaterMessagePointage(
    situation: SituationFinanciere,
    nomComplet: string,
    _niveau: string,
    heurePassage?: string,
    tentativeRefusee = false,
    numeroPassage?: number,
): string {
    const nom = nomComplet.trim() || "Étudiant"
    const heure = heurePassage && !tentativeRefusee
        ? heurePassage.replace(/^(\d{1,2}):(\d{2})(?::\d{2})?$/, (_match, heureLocale: string, minute: string) =>
            `${heureLocale.padStart(2, "0")} heures ${minute}`)
        : ""
    const entete = [
        nom,
        !tentativeRefusee && Number.isSafeInteger(numeroPassage) && Number(numeroPassage) > 0
            ? `Passage N°${numeroPassage}`
            : "",
        heure ? `il est ${heure}` : "",
    ].filter(Boolean).join(", ")
    const corps = situation.statutDetail === "situation_non_configuree"
        ? "Aucun frais ni échéancier n’est renseigné pour ce dossier. Veuillez vérifier la situation auprès de l’administration."
        : situation.statutPointage === "bleu"
            ? `Vous avez payé au total ${new Intl.NumberFormat("fr-FR").format(Math.round(situation.sommeGlobale))} FCFA, vous êtes soldé, merci, il ne vous reste plus rien à payer.`
            : situation.statutPointage === "vert"
                ? `Vous avez payé au total ${new Intl.NumberFormat("fr-FR").format(Math.round(situation.montantPaye))} FCFA, vous êtes à jour, merci pour votre paiement.`
                : `Vous devez avoir payé au total ${new Intl.NumberFormat("fr-FR").format(Math.round(situation.montantAttenduDate))} FCFA pour être à jour. Vous n'êtes pas à jour, veuillez passer à la banque pour régulariser votre situation.`
    return `${entete}. ${corps}`
}
