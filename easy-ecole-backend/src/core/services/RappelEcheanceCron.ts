import cron from 'node-cron'
import { Op } from 'sequelize'
import { CursusApprenant } from '../../modules/inscription/models/CursusApprenant'
import { DossierEtudiant } from '../../modules/inscription/models/DossierEtudiant'
import { Echeance } from '../../modules/inscription/models/Echeance'
import { Notification } from '../../modules/elearning/models/Notification'
import SituationFinanciereService, {
  ProchaineEcheanceSituationFinanciere
} from '../../modules/inscription/services/SituationFinanciereService'
import { NotificationHelper } from '../helpers/NotificationHelper'

export type EtapeRappelEcheance = 'j5' | 'j1' | 'j0' | 'retard'

function dateDuJour(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function decalageJours(dateA: Date, dateB: Date): number {
  return Math.round((dateDuJour(dateB).getTime() - dateDuJour(dateA).getTime()) / 86400000)
}

export function formaterMessageRappelEcheance(
  etape: EtapeRappelEcheance,
  nomComplet: string,
  niveau: string,
  echeance?: ProchaineEcheanceSituationFinanciere
): string {
  const identite = `${nomComplet.trim() || 'Étudiant'} - ${niveau.trim() || 'Niveau non renseigné'}`
  if (etape === 'retard') {
    return `🔴 ${identite}, vous n'êtes pas à jour, veuillez passer à la banque régularisez votre situation financière.\nPour info, passer à la surveillance.`
  }

  if (!echeance) {
    throw new Error(`Impossible de formater le rappel ${etape} sans prochaine échéance.`)
  }

  const mois = new Intl.DateTimeFormat('fr-FR', { month: 'long' })
    .format(echeance.dateLimite)
  const moisFormate = mois.charAt(0).toLocaleUpperCase('fr-FR') + mois.slice(1)
  const libelle = echeance.type === 'inscription'
    ? 'Inscription'
    : `Échéance ${echeance.numeroEcheance}`
  const suffixe = etape === 'j5'
    ? 'dans 5 jours'
    : etape === 'j1'
      ? 'demain'
      : "aujourd'hui"
  const messageEcheance = etape === 'j0'
    ? `Rappel, prochaine échéance ${libelle} ${suffixe}, le 5 ${moisFormate} à 17h.`
    : `Prochaine échéance ${libelle} ${suffixe}, le 5 ${moisFormate} à 17h.`

  return `🟢 ${identite}, vous êtes à jour. ${messageEcheance}`
}

async function notificationDejaEnvoyee(utilisateurId: number, type: string, maintenant: Date): Promise<boolean> {
  const debut = dateDuJour(maintenant)
  const fin = new Date(debut.getFullYear(), debut.getMonth(), debut.getDate() + 1)
  const notification = await Notification.findOne({
    where: {
      utilisateurId,
      type,
      date: { [Op.gte]: debut, [Op.lt]: fin }
    },
    attributes: ['id']
  })
  return !!notification
}

async function notifierUneFois(
  utilisateurId: number,
  etape: EtapeRappelEcheance,
  message: string,
  maintenant: Date
): Promise<boolean> {
  const type = `echeance_${etape}`
  if (await notificationDejaEnvoyee(utilisateurId, type, maintenant)) return false

  await NotificationHelper.envoyerNotification(
    utilisateurId,
    type,
    etape === 'retard' ? 'Situation financière en retard' : 'Rappel d’échéance',
    message,
    undefined,
    false
  )
  return true
}

async function traiterRappels(moment: 'matin' | 'soir', referenceDate = new Date()): Promise<void> {
  const BATCH_SIZE = 500
  const maintenant = new Date(referenceDate)
  let dernierId = 0
  let totalNotifications = 0

  do {
    const dossiers = await DossierEtudiant.findAll({
      where: { id: { [Op.gt]: dernierId }, statut: 'actif' },
      include: [
        { association: DossierEtudiant.associations.echeances },
        {
          association: DossierEtudiant.associations.utilisateur,
          attributes: ['id', 'nom', 'prenoms'],
          required: true
        }
      ],
      order: [['id', 'ASC']],
      limit: BATCH_SIZE
    })
    if (dossiers.length === 0) break
    dernierId = Number(dossiers[dossiers.length - 1].id)

    const utilisateurIds = [...new Set(dossiers.map(dossier => Number(dossier.utilisateurId)))]
    const cursus = await CursusApprenant.findAll({
      where: { utilisateurId: { [Op.in]: utilisateurIds } },
      include: [{
        association: CursusApprenant.associations.niveauEtude,
        attributes: ['libelle'],
        required: false
      }],
      order: [['updatedAt', 'DESC']]
    })
    const niveaux = new Map<number, string>()
    for (const ligne of cursus) {
      const utilisateurId = Number(ligne.utilisateurId)
      if (!niveaux.has(utilisateurId)) {
        niveaux.set(utilisateurId, ligne.niveauEtude?.libelle || ligne.intituleParcours || 'Niveau non renseigné')
      }
    }

    for (const dossier of dossiers) {
      const utilisateur = dossier.utilisateur
      if (!utilisateur) continue

      const situation = SituationFinanciereService.calculer(dossier, maintenant)
      const lignes = [...situation.echeancesInscription, ...situation.echeances]
      const lignesEnRetard = lignes.filter(ligne =>
        !ligne.estPaye && ligne.dateLimite.getTime() <= maintenant.getTime()
      )
      const nouveauxRetards = lignesEnRetard.filter(ligne => ligne.statut !== 'en_retard')
      const echeanceIdsEnRetard = lignesEnRetard
        .map(ligne => ligne.id)
        .filter((id): id is number => id !== undefined)
      if (echeanceIdsEnRetard.length > 0) {
        await Echeance.update(
          { statut: 'en_retard' },
          {
            where: {
              id: { [Op.in]: echeanceIdsEnRetard },
              statut: { [Op.ne]: 'paye' }
            }
          }
        )
      }

      const utilisateurId = Number(dossier.utilisateurId)
      const nomComplet = `${utilisateur.prenoms || ''} ${utilisateur.nom || ''}`.trim()
      const niveau = niveaux.get(utilisateurId) || 'Niveau non renseigné'
      if (nouveauxRetards.length > 0) {
        const message = formaterMessageRappelEcheance('retard', nomComplet, niveau)
        if (await notifierUneFois(utilisateurId, 'retard', message, maintenant)) totalNotifications++
      }

      if (moment !== 'matin' || situation.statutPointage !== 'vert' || !situation.prochaineEcheance) continue
      const joursRestants = decalageJours(maintenant, situation.prochaineEcheance.dateLimite)
      const etape: EtapeRappelEcheance | null = joursRestants === 5
        ? 'j5'
        : joursRestants === 1
          ? 'j1'
          : joursRestants === 0
            ? 'j0'
            : null
      if (!etape) continue

      const message = formaterMessageRappelEcheance(etape, nomComplet, niveau, situation.prochaineEcheance)
      if (await notifierUneFois(utilisateurId, etape, message, maintenant)) totalNotifications++
    }
  } while (true)

  console.log(`[RappelEcheanceCron] ${moment}: ${totalNotifications} notification(s) envoyée(s)`)
}

export class RappelEcheanceCron {
  static start(): void {
    cron.schedule('0 8 * * *', () => {
      void traiterRappels('matin')
    }, { timezone: 'Africa/Lome' })
    cron.schedule('0 17 * * *', () => {
      void traiterRappels('soir')
    }, { timezone: 'Africa/Lome' })

    console.log("[RappelEcheanceCron] Rappels d'échéances démarrés (08h00 et 17h00, Africa/Lome)")
  }
}
