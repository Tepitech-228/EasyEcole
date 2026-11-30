import { mockRequest, mockResponse } from '../../helpers/express-mocks'
import { RolesUtilisateur } from '../../../core/enums/RolesUtilisateur'
import ComiteOrientationController from '../../../modules/auth/controllers/ComiteOrientationController'

jest.mock('../../../modules/auth/models/ComiteOrientation', () => ({
  ComiteOrientation: { findOne: jest.fn(), create: jest.fn() },
}))

jest.mock('../../../modules/auth/models/Utilisateur', () => ({
  Utilisateur: { findByPk: jest.fn() },
}))

jest.mock('../../../modules/inscription/models/CoursParticipant', () => ({
  CoursParticipant: {
    findAll: jest.fn(),
    findOrCreate: jest.fn(),
    associations: { cours: 'cours' },
  },
}))

jest.mock('../../../modules/inscription/models/Cours', () => ({
  Cours: { findAll: jest.fn() },
}))

jest.mock('../../../modules/inscription/models/CursusApprenant', () => ({
  CursusApprenant: {
    findOne: jest.fn(),
    create: jest.fn(),
  },
}))

jest.mock('../../../modules/inscription/models/Parcours', () => ({
  Parcours: { findByPk: jest.fn() },
}))

const { ComiteOrientation } = require('../../../modules/auth/models/ComiteOrientation')
const { Utilisateur } = require('../../../modules/auth/models/Utilisateur')
const { CoursParticipant } = require('../../../modules/inscription/models/CoursParticipant')
const { Cours } = require('../../../modules/inscription/models/Cours')
const { CursusApprenant } = require('../../../modules/inscription/models/CursusApprenant')
const { Parcours } = require('../../../modules/inscription/models/Parcours')

describe('ComiteOrientationController prescription UE', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('refuses UE prescription by a committee member without prescriber permission', async () => {
    ComiteOrientation.findOne.mockResolvedValue({ estPrescripteur: false })
    const req = mockRequest({
      utilisateurId: 7,
      utilisateurRole: RolesUtilisateur.COMITE_ORIENTATION,
      body: { utilisateurId: 12, parcoursId: 3, ueIds: [9] },
    })
    const res = mockResponse()

    await ComiteOrientationController.ajouterUeEtudiant(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(Utilisateur.findByPk).not.toHaveBeenCalled()
    expect(CoursParticipant.findOrCreate).not.toHaveBeenCalled()
  })

  it('adds prescribed UE to the selected student cursus for an authorized prescriber', async () => {
    ComiteOrientation.findOne.mockResolvedValue({ estPrescripteur: true })
    Utilisateur.findByPk.mockResolvedValue({ id: 12, role: RolesUtilisateur.APPRENANT })
    Parcours.findByPk.mockResolvedValue({
      id: 3,
      titre: 'Parcours test',
      niveauEtudeId: 2,
      etablissementId: 4,
    })
    Cours.findAll.mockResolvedValue([{ id: 9 }])
    CursusApprenant.findOne.mockResolvedValue({ id: 18, anneeAcademiqueId: 2026 })
    CoursParticipant.findOrCreate.mockResolvedValue([{ id: 21 }, true])
    CoursParticipant.findAll.mockResolvedValue([{ id: 21, cours: { id: 9 } }])
    const req = mockRequest({
      utilisateurId: 7,
      utilisateurRole: RolesUtilisateur.COMITE_ORIENTATION,
      body: { utilisateurId: '12', parcoursId: 3, ueIds: ['9'] },
    })
    const res = mockResponse()

    await ComiteOrientationController.ajouterUeEtudiant(req, res)

    expect(CoursParticipant.findOrCreate).toHaveBeenCalledWith(expect.objectContaining({
      where: { utilisateurId: 12, coursId: 9 },
      defaults: { utilisateurId: 12, coursId: 9, cursusApprenantId: 18 },
    }))
    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      message: "1 UE ajoutée(s) à l'étudiant",
    }))
  })

  it('returns the student assigned UE list only to a prescriber', async () => {
    ComiteOrientation.findOne.mockResolvedValue({ estPrescripteur: true })
    Utilisateur.findByPk.mockResolvedValue({ id: 12, role: RolesUtilisateur.APPRENANT })
    const ues = [{ id: 21, cours: { id: 9, intitule: 'UE test' } }]
    CoursParticipant.findAll.mockResolvedValue(ues)
    const req = mockRequest({
      params: { utilisateurId: '12' },
      utilisateurId: 7,
      utilisateurRole: RolesUtilisateur.COMITE_ORIENTATION,
    })
    const res = mockResponse()

    await ComiteOrientationController.getUeEtudiant(req, res)

    expect(CoursParticipant.findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: { utilisateurId: 12 },
    }))
    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.send).toHaveBeenCalledWith(ues)
  })

  it('does not allow a committee member to grant themselves prescriber permission', async () => {
    const update = jest.fn().mockResolvedValue(undefined)
    ComiteOrientation.findOne.mockResolvedValue({ update })
    const req = mockRequest({
      utilisateurId: 7,
      body: { fonction: 'Membre', estPrescripteur: true },
    })
    const res = mockResponse()

    await ComiteOrientationController.updateProfile(req, res)

    expect(update).toHaveBeenCalledWith({ fonction: 'Membre' })
    expect(res.status).toHaveBeenCalledWith(200)
  })
})
