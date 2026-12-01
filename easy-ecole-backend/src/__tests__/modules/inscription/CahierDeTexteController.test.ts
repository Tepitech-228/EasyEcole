import { mockRequest, mockResponse } from '../../helpers/express-mocks'

jest.mock('../../../modules/inscription/models/CahierDeTexte', () => {
  const CahierDeTexte: any = jest.fn()
  CahierDeTexte.findAll = jest.fn()
  CahierDeTexte.findOne = jest.fn()
  CahierDeTexte.create = jest.fn()
  CahierDeTexte.count = jest.fn()
  CahierDeTexte.findAndCountAll = jest.fn()
  CahierDeTexte.findByPk = jest.fn()
  CahierDeTexte.associations = { cours: 'cours', enseignant: 'enseignant', blocsCahierDeTexte: 'blocsCahierDeTexte' }
  CahierDeTexte.associations.parcours = 'parcours'
  CahierDeTexte.associations.niveauEtude = 'niveauEtude'
  CahierDeTexte.associations.classe = 'classe'
  CahierDeTexte.associations.etablissement = 'etablissement'
  return { CahierDeTexte }
})

jest.mock('../../../modules/inscription/models/Cours', () => ({
  Cours: {
    findAll: jest.fn().mockResolvedValue([]),
    associations: {
      classe: 'classe',
      enseignant: 'enseignant',
      parcours: 'parcours'
    }
  }
}))

jest.mock('../../../modules/auth/models/Enseignant', () => ({
  Enseignant: {
    findOne: jest.fn(),
    associations: {
      utilisateur: 'utilisateur'
    }
  }
}))

jest.mock('../../../modules/inscription/services/CahierCohorteService', () => ({
  __esModule: true,
  default: {
    trouverCohortes: jest.fn(),
    conditionsPourCohortes: jest.fn((cohortes: any[]) => cohortes.map(({ parcoursId, niveauEtudeId, etablissementId }) => ({
      parcoursId,
      niveauEtudeId,
      etablissementId,
    }))),
    enseignantAssocieAuCahier: jest.fn(),
  },
}))

jest.mock('../../../modules/inscription/models/Parcours', () => ({
  Parcours: {
    associations: {
      niveauEtude: 'niveauEtude'
    }
  }
}))

jest.mock('../../../modules/inscription/models/CoursParticipant', () => ({
  CoursParticipant: {
    findAll: jest.fn()
  }
}))
jest.mock('../../../modules/inscription/models/CursusApprenant', () => ({
  CursusApprenant: {
    findAll: jest.fn()
  }
}))
jest.mock('../../../core/helpers/SurveillantSiteScope', () => ({
  getSurveillantSiteId: jest.fn(),
}))

const { CahierDeTexte } = require('../../../modules/inscription/models/CahierDeTexte')
const { Enseignant } = require('../../../modules/auth/models/Enseignant')
const { CoursParticipant } = require('../../../modules/inscription/models/CoursParticipant')
const { CursusApprenant } = require('../../../modules/inscription/models/CursusApprenant')
const CahierCohorteService = require('../../../modules/inscription/services/CahierCohorteService').default
const { getSurveillantSiteId } = require('../../../core/helpers/SurveillantSiteScope')
import Ctrl from '../../../modules/inscription/controllers/CahierDeTexteController'

beforeEach(() => {
  jest.clearAllMocks()
  CoursParticipant.findAll.mockResolvedValue([])
  CursusApprenant.findAll.mockResolvedValue([])
})

describe('getAllCahiersDeTexte', () => {
  it('should return all cahiers de texte with nested includes', async () => {
    const req = mockRequest({} as any)
    const res = mockResponse()
    const mockData = [{ id: 1 }]
    ;(CahierDeTexte.findAll as jest.Mock).mockResolvedValue(mockData)

    await Ctrl.getAllCahiersDeTexte(req, res)

    expect(CahierDeTexte.findAll).toHaveBeenCalledWith(
      expect.objectContaining({
        include: [
          {
            association: 'cours',
            include: [
              'classe',
              { association: 'enseignant', include: ['utilisateur'] },
              { association: 'parcours', include: ['niveauEtude'] }
            ]
          },
          { association: 'enseignant', include: ['utilisateur'] },
          { association: 'parcours', include: ['niveauEtude'] },
          'niveauEtude',
          'classe',
          'etablissement',
        ]
      })
    )
    expect(res.send).toHaveBeenCalledWith(mockData)
  })

  it('limite le surveillant aux cahiers des cours de son site affecté', async () => {
    getSurveillantSiteId.mockResolvedValue(3)
    ;(CahierDeTexte.findAll as jest.Mock).mockResolvedValue([])
    const req = mockRequest({
      utilisateurRole: 'surveillant',
      utilisateurId: 8,
      etablissementId: 3,
    } as any)
    const res = mockResponse()

    await Ctrl.getAllCahiersDeTexte(req, res)

    expect(CahierDeTexte.findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        [require('sequelize').Op.or]: [
          { etablissementId: 3 },
          { coursId: { [require('sequelize').Op.in]: [] } },
        ],
      }),
    }))
  })

  it('inclut les cahiers partagés des cohortes enseignées', async () => {
    Enseignant.findOne.mockResolvedValue({ id: 9 })
    CahierCohorteService.trouverCohortes.mockResolvedValue([
      { parcoursId: 4, niveauEtudeId: 2, etablissementId: 3 },
    ])
    ;(CahierDeTexte.findAll as jest.Mock).mockResolvedValue([])
    const req = mockRequest({ utilisateurRole: 'enseignant', utilisateurId: 100 } as any)
    const res = mockResponse()

    await Ctrl.getAllCahiersDeTexte(req, res)

    expect(CahierDeTexte.findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        [require('sequelize').Op.or]: [
          { enseignantId: 9 },
          { parcoursId: 4, niveauEtudeId: 2, etablissementId: 3 },
        ],
      },
    }))
  })

  it('liste les cahiers de la classe et des cours suivis par l’apprenant', async () => {
    CoursParticipant.findAll.mockResolvedValue([{ coursId: 7 }])
    CursusApprenant.findAll.mockResolvedValue([{ classeId: 4 }])
    const req = mockRequest({ utilisateurRole: 'apprenant', utilisateurId: 20 } as any)
    const res = mockResponse()
    ;(CahierDeTexte.findAll as jest.Mock).mockResolvedValue([])

    await Ctrl.getAllCahiersDeTexte(req, res)

    expect(CahierDeTexte.findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        [require('sequelize').Op.or]: [
          { coursId: { [require('sequelize').Op.in]: [7] } },
          { classeId: { [require('sequelize').Op.in]: [4] } },
        ],
      },
    }))
  })
})

describe('getCahierDeTexte', () => {
  it('should return one cahier de texte by id', async () => {
    const req = mockRequest({ params: { id: '1' } } as any)
    const res = mockResponse()
    const mockData = { id: 1 }
    ;(CahierDeTexte.findOne as jest.Mock).mockResolvedValue(mockData)

    await Ctrl.getCahierDeTexte(req, res)

    expect(CahierDeTexte.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: '1' },
        include: [
          {
            association: 'cours',
            include: [
              'classe',
              { association: 'enseignant', include: ['utilisateur'] },
              { association: 'parcours', include: ['niveauEtude'] }
            ]
          },
          { association: 'blocsCahierDeTexte', required: false },
          { association: 'parcours', include: ['niveauEtude'] },
          'niveauEtude',
          'classe',
          'etablissement',
        ]
      })
    )
    expect(res.send).toHaveBeenCalledWith(mockData)
  })

  it('should return 404 if not found', async () => {
    const req = mockRequest({ params: { id: '999' } } as any)
    const res = mockResponse()
    ;(CahierDeTexte.findOne as jest.Mock).mockResolvedValue(null)

    await Ctrl.getCahierDeTexte(req, res)

    expect(res.status).toHaveBeenCalledWith(404)
  })

  it('autorise un apprenant de la classe à consulter son cahier de texte', async () => {
    ;(CahierDeTexte.findOne as jest.Mock).mockResolvedValue({ id: 1, classeId: 4 })
    CursusApprenant.findAll.mockResolvedValue([{ classeId: 4 }])
    const req = mockRequest({ params: { id: '1' }, utilisateurRole: 'apprenant', utilisateurId: 20 } as any)
    const res = mockResponse()

    await Ctrl.getCahierDeTexte(req, res)

    expect(res.status).toHaveBeenCalledWith(200)
  })

  it('refuses a surveillant access to a cahier from another site', async () => {
    getSurveillantSiteId.mockResolvedValue(3)
    ;(CahierDeTexte.findOne as jest.Mock).mockResolvedValue({
      id: 1,
      cours: { etablissementId: 4 },
    })
    const req = mockRequest({
      params: { id: '1' },
      utilisateurRole: 'surveillant',
      utilisateurId: 8,
      etablissementId: 3,
    } as any)
    const res = mockResponse()

    await Ctrl.getCahierDeTexte(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
  })

  it('autorise un enseignant associé à consulter un cahier de texte partagé', async () => {
    ;(CahierDeTexte.findOne as jest.Mock).mockResolvedValue({
      id: 12,
      parcoursId: 4,
      niveauEtudeId: 2,
      etablissementId: 3,
    })
    Enseignant.findOne.mockResolvedValue({ id: 9 })
    CahierCohorteService.enseignantAssocieAuCahier.mockResolvedValue(true)
    const req = mockRequest({ params: { id: '12' }, utilisateurRole: 'enseignant', utilisateurId: 100 } as any)
    const res = mockResponse()

    await Ctrl.getCahierDeTexte(req, res)

    expect(CahierCohorteService.enseignantAssocieAuCahier).toHaveBeenCalledWith(9, {
      id: 12,
      parcoursId: 4,
      niveauEtudeId: 2,
      etablissementId: 3,
    })
    expect(res.status).toHaveBeenCalledWith(200)
  })
})

describe('createCahierDeTexte', () => {
  it('should return 403 if role is not IN or EN', async () => {
    const req = mockRequest({ body: {}, utilisateurRole: 'apprenant' } as any)
    const res = mockResponse()

    await Ctrl.createCahierDeTexte(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
  })

  it('should return 400 with alreadyExists if duplicate titre', async () => {
    const req = mockRequest({ body: { titre: 'Cahier 1' }, utilisateurRole: 'institution' } as any)
    const res = mockResponse()
    ;(CahierDeTexte.findOne as jest.Mock).mockResolvedValue({ id: 1 })

    await Ctrl.createCahierDeTexte(req, res)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ success: false, alreadyExists: true })
  })

  it('should return 201 on success for IN role', async () => {
    const saved = { id: 1, titre: 'Nouveau Cahier' }
    const mockSave = jest.fn().mockResolvedValue(saved)
    const req = mockRequest({ body: { titre: 'Nouveau Cahier' }, utilisateurRole: 'institution' } as any)
    const res = mockResponse()
    ;(CahierDeTexte.findOne as jest.Mock).mockResolvedValue(null)
    ;(CahierDeTexte as jest.Mock).mockReturnValue({ save: mockSave })

    await Ctrl.createCahierDeTexte(req, res)

    expect(mockSave).toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(201)
    expect(res.send).toHaveBeenCalledWith(saved)
  })

  it('should allow an administrator to create a cahier de texte', async () => {
    const saved = { id: 2, titre: 'Nouveau Cahier Admin' }
    const mockSave = jest.fn().mockResolvedValue(saved)
    const req = mockRequest({ body: { titre: 'Nouveau Cahier Admin' }, utilisateurRole: 'admin' } as any)
    const res = mockResponse()
    ;(CahierDeTexte.findOne as jest.Mock).mockResolvedValue(null)
    ;(CahierDeTexte as jest.Mock).mockReturnValue({ save: mockSave })

    await Ctrl.createCahierDeTexte(req, res)

    expect(mockSave).toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(201)
    expect(res.send).toHaveBeenCalledWith(saved)
  })

  it('refuses individual cahier creation by a teacher', async () => {
    const req = mockRequest({ body: { titre: 'Nouveau Cahier' }, utilisateurRole: 'enseignant' } as any)
    const res = mockResponse()

    await Ctrl.createCahierDeTexte(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
  })
})

describe('updateCahierDeTexte', () => {
  it('should return 403 if role is not IN or EN', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant' } as any)
    const res = mockResponse()

    await Ctrl.updateCahierDeTexte(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
  })

  it('should return 404 if not found', async () => {
    const req = mockRequest({ params: { id: '999' }, body: {}, utilisateurRole: 'institution' } as any)
    const res = mockResponse()
    ;(CahierDeTexte.findOne as jest.Mock).mockResolvedValue(null)

    await Ctrl.updateCahierDeTexte(req, res)

    expect(res.status).toHaveBeenCalledWith(404)
  })

  it('should return 200 on successful update', async () => {
    const mockUpdate = jest.fn().mockResolvedValue({})
    const existing = { id: 1, titre: 'Ancien', update: mockUpdate }
    const req = mockRequest({ params: { id: '1' }, body: { titre: 'Updated' }, utilisateurRole: 'institution' } as any)
    const res = mockResponse()
    ;(CahierDeTexte.findOne as jest.Mock).mockResolvedValueOnce(existing)
    ;(CahierDeTexte.findOne as jest.Mock).mockResolvedValueOnce(null)

    await Ctrl.updateCahierDeTexte(req, res)

    expect(mockUpdate).toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(200)
  })
})

describe('deleteCahierDeTexte', () => {
  it('should return 403 if role is not IN or EN', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant' } as any)
    const res = mockResponse()

    await Ctrl.deleteCahierDeTexte(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
  })

  it('should return 404 if not found', async () => {
    const req = mockRequest({ params: { id: '999' }, utilisateurRole: 'institution' } as any)
    const res = mockResponse()
    ;(CahierDeTexte.findOne as jest.Mock).mockResolvedValue(null)

    await Ctrl.deleteCahierDeTexte(req, res)

    expect(res.status).toHaveBeenCalledWith(404)
  })

  it('should return 200 on successful deletion', async () => {
    const mockItem = { id: 1, destroy: jest.fn().mockResolvedValue(undefined) }
    const req = mockRequest({ params: { id: '1' }, utilisateurRole: 'institution' } as any)
    const res = mockResponse()
    ;(CahierDeTexte.findOne as jest.Mock).mockResolvedValue(mockItem)

    await Ctrl.deleteCahierDeTexte(req, res)

    expect(mockItem.destroy).toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(200)
  })
})

describe('getCount', () => {
  it('should return 403 if role is not IN or EN', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant' } as any)
    const res = mockResponse()

    await Ctrl.getCount(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
  })

  it('should return count for IN role', async () => {
    const req = mockRequest({ utilisateurRole: 'institution' } as any)
    const res = mockResponse()
    ;(CahierDeTexte.count as jest.Mock).mockResolvedValue(3)

    await Ctrl.getCount(req, res)

    expect(CahierDeTexte.count).toHaveBeenCalled()
    expect(res.json).toHaveBeenCalledWith({ success: true, count: 3 })
  })
})