import { DossierEtudiant } from "../models/DossierEtudiant"
import { Echeance } from "../models/Echeance"
import { SnapshotService } from "./SnapshotService"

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

export interface SituationFinanciere {
    sommeGlobale: number
    montantPaye: number
    resteAPayer: number
    montantAttenduDate: number
    montantRetard: number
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

function dateHeureLocale(value: Date | string | null | undefined): Date | null {
    if (!value) return null
    const dateOnly = typeof value === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null
    const date = dateOnly
        ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
        : value instanceof Date ? value : new Date(value)
    if (Number.isNaN(date.getTime())) return null
    return new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate(),
        date.getHours(),
        date.getMinutes(),
        date.getSeconds(),
        date.getMilliseconds(),
    )
}

function montantPayeEcheance(echeance: Echeance): number {
    const montant = Math.max(0, Number(echeance.montant) || 0)
    if (echeance.statut === "paye") return montant
    const montantPaye = Number(echeance.montantPaye)
    return Math.min(montant, Math.max(0, Number.isFinite(montantPaye) ? montantPaye : 0))
}

function dateLimiteEffective(echeance: Echeance, dossier: DossierEtudiant): Date | null {
    const debutSession = dateLocale(dossier.demarrageParcours)
    const numero = Number(echeance.numeroEcheance)
    if (debutSession && Number.isSafeInteger(numero) && numero > 0) {
        const moisApresDebut = echeance.type === "inscription" ? 1 : numero + 1
        return new Date(debutSession.getFullYear(), debutSession.getMonth() + moisApresDebut, 5, 17)
    }

    const dateStockee = dateLocale(echeance.dateLimite)
    if (!dateStockee) return null
    if (echeance.type === "scolarite") {
        return new Date(dateStockee.getFullYear(), dateStockee.getMonth() + 1, 5, 17)
    }
    return new Date(dateStockee.getFullYear(), dateStockee.getMonth(), 5, 17)
}

export default class SituationFinanciereService {
    static calculer(dossier: DossierEtudiant, referenceDate: Date = new Date()): SituationFinanciere {
        const echeances = dossier.echeances || []
        const now = dateHeureLocale(referenceDate) || dateHeureLocale(new Date())!

        const echeancesInscription = echeances.filter(echeance => echeance.type === "inscription")
        const echeancesScolarite = echeances.filter(echeance => echeance.type === "scolarite")
        const snapshot = SnapshotService.deserialiser(dossier.fraisScolariteSnapshot)
        const fraisInscriptionSession = snapshot
            ? snapshot.montantInscription
            : echeancesInscription.reduce((sum, echeance) => sum + (echeance.montant || 0), 0)
        const fraisScolariteSession = snapshot
            ? snapshot.montantScolarite
            : dossier.fraisScolarite || echeancesScolarite.reduce((sum, echeance) => sum + (echeance.montant || 0), 0)
        const montantInscriptionPaye = echeancesInscription.reduce((sum, echeance) => sum + montantPayeEcheance(echeance), 0)
        const montantScolaritePaye = echeancesScolarite.reduce((sum, echeance) => sum + montantPayeEcheance(echeance), 0)
        const sommeInscription = echeancesInscription.length > 0
            ? echeancesInscription.reduce((sum, echeance) => sum + (echeance.montant || 0), 0)
            : fraisInscriptionSession
        const sommeScolarite = echeancesScolarite.length > 0
            ? echeancesScolarite.reduce((sum, echeance) => sum + (echeance.montant || 0), 0)
            : fraisScolariteSession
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
                    statut: echeance.statut,
                    estPaye,
                    enRetard
                }
            })

        const lignesInscription = toutesLesLignes.filter(ligne => ligne.type === "inscription")
        const lignesScolarite = toutesLesLignes.filter(ligne => ligne.type === "scolarite")
        const echeancesEnRetard = toutesLesLignes.filter(ligne => ligne.enRetard)
        const debutSession = dateLocale(dossier.demarrageParcours)
        const dateInscriptionSansLigne = debutSession
            ? new Date(debutSession.getFullYear(), debutSession.getMonth() + 1, 5, 17)
            : null
        const montantInscriptionExigibleSansLigne =
            echeancesInscription.length === 0 &&
            fraisInscriptionSession > 0 &&
            dateInscriptionSansLigne &&
            dateInscriptionSansLigne.getTime() <= now.getTime()
                ? fraisInscriptionSession
                : 0
        const montantScolariteExigibleSansLignes = echeancesScolarite.length === 0 && fraisScolariteSession > 0
            ? (() => {
                const nombre = Math.max(1, Number(snapshot?.nbMensualites || dossier.nbMensualites) || 10)
                const montantStandard = Math.round(fraisScolariteSession / nombre)
                if (!debutSession) return 0
                return Array.from({ length: nombre }, (_, index) => {
                    const dateLimite = new Date(
                        debutSession.getFullYear(),
                        debutSession.getMonth() + index + 2,
                        5,
                        17,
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
        const montantRetard = Math.max(0, montantAttenduDate - montantPaye)
        const estAJour = montantPaye >= montantAttenduDate
        const statutPointage: StatutFinancierPointage = sommeGlobale > 0 && montantPaye >= sommeGlobale
            ? "bleu"
            : estAJour ? "vert" : "rouge"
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
                        const nombre = Math.max(1, Number(snapshot?.nbMensualites || dossier.nbMensualites) || 10)
                        const montantStandard = Math.round(fraisScolariteSession / nombre)
                        const prochaine = Array.from({ length: nombre }, (_, index) => ({
                            type: "scolarite" as const,
                            numeroEcheance: index + 1,
                            montant: index === nombre - 1
                                ? fraisScolariteSession - montantStandard * (nombre - 1)
                                : montantStandard,
                            dateLimite: new Date(debutSession.getFullYear(), debutSession.getMonth() + index + 2, 5, 17),
                        })).find(echeance => echeance.dateLimite.getTime() > now.getTime())
                        return prochaine || null
                    })()
                    : null
        const messagePointage = statutPointage === "bleu"
            ? "Tu as tout soldé. Merci."
            : statutPointage === "vert"
                ? "Tu es à jour."
                : "Tu n'es pas à jour."
        const moisEnCours = lignesScolarite.find(ligne => !ligne.estPaye) || null

        return {
            sommeGlobale,
            montantPaye,
            resteAPayer,
            montantAttenduDate,
            montantRetard,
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
    niveau: string,
    heurePassage?: string,
    tentativeRefusee = false,
): string {
    const identite = `${nomComplet.trim() || "Étudiant"} - ${niveau.trim() || "Niveau non renseigné"}`
    const heure = heurePassage && !tentativeRefusee
        ? `\nPassage : ${heurePassage.replace(/^(\d{2}):(\d{2})(?::\d{2})?$/, "$1h$2")}`
        : ""

    if (situation.statutPointage === "bleu") {
        return `🔵 Félicitations ${identite}, vous avez tout soldé. Merci. Pour info, passer à la comptabilité pour récupérer votre quitus.${heure}`
    }

    if (situation.statutPointage === "vert") {
        const prochaine = situation.prochaineEcheance
        const moisFormate = prochaine
            ? new Intl.DateTimeFormat("fr-FR", { month: "long" }).format(prochaine.dateLimite)
            : ""
        const mois = moisFormate
            ? moisFormate.charAt(0).toLocaleUpperCase("fr-FR") + moisFormate.slice(1)
            : ""
        const libelle = prochaine?.type === "inscription"
            ? "Inscription"
            : prochaine ? `Échéance ${prochaine.numeroEcheance}` : ""
        const prochaineMessage = prochaine
            ? `\nProchaine échéance : ${libelle} - ${new Intl.NumberFormat("fr-FR").format(prochaine.montant)} F avant le 5 ${mois} à 17h.`
            : " Aucune prochaine échéance n'est prévue."
        return `🟢 Bravo ${identite}, vous êtes à jour.${prochaineMessage}${heure}`
    }

    return `🔴 ${identite}, vous n'êtes pas à jour, veuillez passer à la banque régularisez votre situation financière.\nPour info, passer à la surveillance.${heure}`
}
