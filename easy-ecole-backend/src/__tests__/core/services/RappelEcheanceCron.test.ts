jest.mock('node-cron', () => ({
  __esModule: true,
  default: { schedule: jest.fn() }
}))
jest.mock('../../../modules/inscription/models/CursusApprenant', () => ({}))
jest.mock('../../../modules/inscription/models/DossierEtudiant', () => ({}))
jest.mock('../../../modules/inscription/models/Echeance', () => ({}))
jest.mock('../../../modules/elearning/models/Notification', () => ({}))
jest.mock('../../../modules/inscription/services/SituationFinanciereService', () => ({
  __esModule: true,
  default: { calculer: jest.fn() }
}))
jest.mock('../../../core/helpers/NotificationHelper', () => ({
  NotificationHelper: { envoyerNotification: jest.fn() }
}))

import { formaterMessageRappelEcheance } from '../../../core/services/RappelEcheanceCron'

describe('formaterMessageRappelEcheance', () => {
  const echeance = {
    type: 'scolarite' as const,
    numeroEcheance: 2,
    montant: 25000,
    dateLimite: new Date(2026, 11, 5, 17)
  }

  it.each([
    ['j5', 'Prochaine échéance Échéance 2 dans 5 jours, le 5 Décembre à 17h.'],
    ['j1', 'Prochaine échéance Échéance 2 demain, le 5 Décembre à 17h.'],
    ['j0', "Rappel, prochaine échéance Échéance 2 aujourd'hui, le 5 Décembre à 17h."]
  ] as const)('formats the %s reminder with the next installment', (etape, texte) => {
    const message = formaterMessageRappelEcheance(etape, 'Ama MENSAH', '1ère année', echeance)

    expect(message).toBe(`🟢 Ama MENSAH - 1ère année, vous êtes à jour. ${texte}`)
    expect(message).not.toContain('25 000')
    expect(message).not.toContain('Passage')
  })

  it('formats the overdue reminder without payment amounts or a passage line', () => {
    const message = formaterMessageRappelEcheance('retard', 'Yao KOFFI', '3ème année')

    expect(message).toBe(
      "🔴 Yao KOFFI - 3ème année, vous n'êtes pas à jour, veuillez passer à la banque régularisez votre situation financière.\nPour info, passer à la surveillance."
    )
    expect(message).not.toContain('Passage')
  })
})
