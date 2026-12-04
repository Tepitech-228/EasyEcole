jest.mock('../../../modules/inscription/models/DemandeInscription', () => ({
  DemandeInscription: { findOne: jest.fn() },
}))
jest.mock('../../../modules/elearning/models/CoursEnLigne', () => ({
  CoursEnLigne: { findByPk: jest.fn() },
}))
jest.mock('../../../modules/elearning/models/ModuleElearning', () => ({
  ModuleElearning: { findByPk: jest.fn() },
}))
jest.mock('../../../modules/elearning/models/SelectionCours', () => ({
  SelectionCours: { count: jest.fn() },
}))

import { RolesUtilisateur } from '../../../core/enums/RolesUtilisateur'
import { DemandeInscription } from '../../../modules/inscription/models/DemandeInscription'
import { SelectionCours } from '../../../modules/elearning/models/SelectionCours'
import ElearningAccessService from '../../../modules/elearning/services/ElearningAccessService'

describe('ElearningAccessService', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('refuse l’accès aux cours e-learning à un étudiant en présentiel', async () => {
    (DemandeInscription.findOne as jest.Mock).mockResolvedValue({ modeFormation: 'presentiel' })
    ;(SelectionCours.count as jest.Mock).mockResolvedValue(1)

    await expect(ElearningAccessService.canAccessCourse(
      24,
      RolesUtilisateur.APPRENANT,
      12,
    )).resolves.toBe(false)
    expect(SelectionCours.count).not.toHaveBeenCalled()
  })

  it('autorise un étudiant inscrit en ligne si son accès au cours est ouvert', async () => {
    (DemandeInscription.findOne as jest.Mock).mockResolvedValue({ modeFormation: 'en_ligne' })
    ;(SelectionCours.count as jest.Mock).mockResolvedValue(1)

    await expect(ElearningAccessService.canAccessCourse(
      24,
      RolesUtilisateur.APPRENANT,
      12,
    )).resolves.toBe(true)
    expect(SelectionCours.count).toHaveBeenCalledWith({
      where: { utilisateurId: 24, coursId: 12, statut: 'acces_ouvert' },
    })
  })
})
