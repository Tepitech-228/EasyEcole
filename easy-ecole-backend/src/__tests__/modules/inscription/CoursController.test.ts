import { mockRequest, mockResponse } from '../../helpers/express-mocks'
import { Op } from 'sequelize'

jest.mock('../../../modules/inscription/models/Cours', () => {
  const Cours: any = jest.fn()
  Cours.findAll = jest.fn()
  Cours.findOne = jest.fn()
  Cours.create = jest.fn()
  Cours.count = jest.fn()
  Cours.findAndCountAll = jest.fn()
  Cours.findByPk = jest.fn()
  Cours.associations = {
    classe: 'classe',
    enseignant: 'enseignant',
    parcours: 'parcours',
    chapitresCours: 'chapitresCours',
    seances: 'seances',
    ecues: 'ecues'
  }
  return { Cours }
})

jest.mock('../../../modules/inscription/models/Parcours', () => ({
  Parcours: {
    associations: {
      niveauEtude: 'niveauEtude'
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

jest.mock('../../../modules/inscription/models/Ecue', () => ({
  Ecue: {
    findAll: jest.fn(),
    associations: { cours: 'cours' }
  }
}))

jest.mock('../../../core/helpers/SurveillantSiteScope', () => ({
  getSurveillantSiteId: jest.fn(),
}))

const { Cours } = require('../../../modules/inscription/models/Cours')
const { Enseignant } = require('../../../modules/auth/models/Enseignant')
const { Ecue } = require('../../../modules/inscription/models/Ecue')
const { getSurveillantSiteId } = require('../../../core/helpers/SurveillantSiteScope')
import Ctrl from '../../../modules/inscription/controllers/CoursController'

beforeEach(() => {
  jest.clearAllMocks()
})

describe('getAllCours', () => {
  it('should return all cours with includes for AD role', async () => {
    const req = mockRequest({ utilisateurRole: 'admin' } as any)
    const res = mockResponse()
    const mockData = [{ id: 1 }]
    ;(Cours.findAll as jest.Mock).mockResolvedValue(mockData)

    await Ctrl.getAllCours(req, res)

    expect(Cours.findAll).toHaveBeenCalledWith(
      expect.objectContaining({
        include: [
          'classe',
          { association: 'enseignant', include: ['utilisateur'] },
          { association: 'parcours', include: ['niveauEtude'] },
          'ecues'
        ]
      })

    )
    expect(res.send).toHaveBeenCalledWith(mockData)
  })

  it('should filter by enseignant.utilisateurId for EN role', async () => {
    const req = mockRequest({ utilisateurRole: 'enseignant', utilisateurId: 5, etablissementId: 1 } as any)
    const res = mockResponse()
    ;(Cours.findAll as jest.Mock).mockResolvedValue([])

    await Ctrl.getAllCours(req, res)

    expect(Cours.findAll).toHaveBeenCalledWith(
      expect.objectContaining({
        include: [
          'classe',
          {
            association: 'enseignant',
            where: { utilisateurId: 5 }
          },
          { association: 'parcours', include: ['niveauEtude'] },
          'ecues'
        ]
      })
    )
  })

  it('scopes course lists to the authenticated site and suppresses copied global duplicates', async () => {
    const req = mockRequest({ utilisateurRole: 'institution', etablissementId: 7 } as any)
    const res = mockResponse()
    ;(Cours.findAll as jest.Mock).mockResolvedValue([])

    await Ctrl.getAllCours(req, res)

    const options = (Cours.findAll as jest.Mock).mock.calls[0][0]
    expect(options.where[Op.and][0]).toEqual({
      [Op.or]: [{ etablissementId: 7 }, { etablissementId: null }],
    })
    expect(options.where[Op.and][1].val).toContain('NOT EXISTS')
    expect(options.where[Op.and][1].val).toContain('etablissementId` = 7')
  })

  it('should return all cours for SUPERVISEUR_GENERAL', async () => {
    const req = mockRequest({ utilisateurRole: 'superviseur_general', etablissementId: 1 } as any)
    const res = mockResponse()
    const mockData = [{ id: 1 }]
    ;(Cours.findAll as jest.Mock).mockResolvedValue(mockData)

    await Ctrl.getAllCours(req, res)

    expect(Cours.findAll).toHaveBeenCalledWith(
      expect.objectContaining({
        include: [
          'classe',
          { association: 'enseignant', include: ['utilisateur'] },
          { association: 'parcours', include: ['niveauEtude'] },
          'ecues'
        ]
      })
    )
    expect(res.send).toHaveBeenCalledWith(mockData)
  })

  it('returns only courses for the active site to SURVEILLANT', async () => {
    const req = mockRequest({ utilisateurRole: 'surveillant', etablissementId: 3 } as any)
    const res = mockResponse()
    const mockData = [{ id: 1, etablissementId: 3 }]
    ;(getSurveillantSiteId as jest.Mock).mockResolvedValue(3)
    ;(Cours.findAll as jest.Mock).mockResolvedValue(mockData)

    await Ctrl.getAllCours(req, res)

    expect(Cours.findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        [Op.and]: expect.arrayContaining([
          { [Op.or]: [{ etablissementId: 3 }, { etablissementId: null }] },
          expect.any(Object),
        ]),
      }),
      include: [
        'classe',
        { association: 'enseignant', include: ['utilisateur'] },
        { association: 'parcours', include: ['niveauEtude'] },
        'ecues'
      ]
    }))
    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.send).toHaveBeenCalledWith(mockData)
  })

  it('should support parcoursId filter', async () => {
    const req = mockRequest({ query: { parcoursId: '3' }, utilisateurRole: 'admin' } as any)
    const res = mockResponse()
    ;(Cours.findAll as jest.Mock).mockResolvedValue([])

    await Ctrl.getAllCours(req, res)

    expect(Cours.findAll).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { parcoursId: '3' },
        include: [
          'classe',
          { association: 'enseignant', include: ['utilisateur'] },
          { association: 'parcours', include: ['niveauEtude'] },
          'ecues'
        ]
      })
    )
  })
})

describe('getCours', () => {
  it('should return cours with full includes for AP/IN role', async () => {
    const req = mockRequest({ params: { id: '1' }, utilisateurRole: 'apprenant', etablissementId: 1 } as any)
    const res = mockResponse()
    const mockData = { id: 1 }
    ;(Cours.findOne as jest.Mock).mockResolvedValue(mockData)

    await Ctrl.getCours(req, res)

    expect(Cours.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: '1', [Op.or]: [{ etablissementId: 1 }, { etablissementId: null }] },
        include: [
          'classe',
          'chapitresCours',
          'seances',
          'enseignant',
          'ecues',
          { association: 'parcours', include: ['niveauEtude'] }
        ]
      })
    )
    expect(res.send).toHaveBeenCalledWith(mockData)
  })

  it('should return course details for SUPERVISEUR_GENERAL', async () => {
    const req = mockRequest({ params: { id: '1' }, utilisateurRole: 'superviseur_general', etablissementId: 1 } as any)
    const res = mockResponse()
    const mockData = { id: 1 }
    ;(Cours.findOne as jest.Mock).mockResolvedValue(mockData)

    await Ctrl.getCours(req, res)

    expect(Cours.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: '1', [Op.or]: [{ etablissementId: 1 }, { etablissementId: null }] },
        include: [
          'classe',
          'chapitresCours',
          'seances',
          'enseignant',
          'ecues',
          { association: 'parcours', include: ['niveauEtude'] }
        ]
      })
    )
    expect(res.send).toHaveBeenCalledWith(mockData)
  })

  it('should return 404 if not found', async () => {
    const req = mockRequest({ params: { id: '999' }, utilisateurRole: 'admin' } as any)
    const res = mockResponse()
    ;(Cours.findOne as jest.Mock).mockResolvedValue(null)

    await Ctrl.getCours(req, res)

    expect(res.status).toHaveBeenCalledWith(404)
  })
})

describe('createCours', () => {
  it('should return 403 for AP role', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant' } as any)
    const res = mockResponse()

    await Ctrl.createCours(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
  })

  it('should return 400 if duplicate {code, parcoursId} exists', async () => {
    const req = mockRequest({ body: { code: 'C001', parcoursId: 1 }, utilisateurRole: 'admin', etablissementId: 1 } as any)
    const res = mockResponse()
    ;(Cours.findOne as jest.Mock).mockResolvedValue({ id: 1 })

    await Ctrl.createCours(req, res)

    expect(Cours.findOne).toHaveBeenCalledWith({ where: { code: 'C001', parcoursId: 1 } })
    expect(res.status).toHaveBeenCalledWith(400)
  })

  it('should return 200 on successful creation', async () => {
    const req = mockRequest({ body: { code: 'C002', parcoursId: 1 }, utilisateurRole: 'admin' } as any)
    const res = mockResponse()
    ;(Cours.findOne as jest.Mock).mockResolvedValue(null)
    ;(Cours.create as jest.Mock).mockResolvedValue({ id: 1 })

    await Ctrl.createCours(req, res)

    expect(Cours.create).toHaveBeenCalledWith(expect.objectContaining({ etablissementId: null }))
    expect(res.status).toHaveBeenCalledWith(201)
  })
})

describe('updateCours', () => {
  it('should return 403 for AP role', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant' } as any)
    const res = mockResponse()

    await Ctrl.updateCours(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
  })

  it('should return 404 if not found', async () => {
    const req = mockRequest({ params: { id: '999' }, body: {}, utilisateurRole: 'admin' } as any)
    const res = mockResponse()
    ;(Cours.findOne as jest.Mock).mockResolvedValue(null)

    await Ctrl.updateCours(req, res)

    expect(res.status).toHaveBeenCalledWith(404)
  })

  it('should return 200 on successful update', async () => {
    const mockUpdate = jest.fn().mockResolvedValue({})
    const existing = { id: 1, code: 'C001', update: mockUpdate }
    const req = mockRequest({ params: { id: '1' }, body: { code: 'C003' }, utilisateurRole: 'admin' } as any)
    const res = mockResponse()
    ;(Cours.findOne as jest.Mock).mockResolvedValueOnce(existing)
    ;(Cours.findOne as jest.Mock).mockResolvedValueOnce(null)

    await Ctrl.updateCours(req, res)

    expect(mockUpdate).toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(200)
  })

  it('allows a site administrator to update a shared course', async () => {
    const mockUpdate = jest.fn().mockResolvedValue({})
    const existing = { id: 1, code: 'C001', update: mockUpdate }
    const req = mockRequest({ params: { id: '1' }, body: { code: 'C001' }, utilisateurRole: 'institution', etablissementId: 3 } as any)
    const res = mockResponse()
    ;(Cours.findOne as jest.Mock).mockResolvedValue(existing)

    await Ctrl.updateCours(req, res)

    expect(Cours.findOne).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: '1', [Op.or]: [{ etablissementId: 3 }, { etablissementId: null }] },
    }))
    expect(mockUpdate).toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(200)
  })
})

describe('deleteCours', () => {
  it('should return 403 for AP role', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant' } as any)
    const res = mockResponse()

    await Ctrl.deleteCours(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
  })

  it('should return 404 if not found', async () => {
    const req = mockRequest({ params: { id: '999' }, utilisateurRole: 'admin' } as any)
    const res = mockResponse()
    ;(Cours.findOne as jest.Mock).mockResolvedValue(null)

    await Ctrl.deleteCours(req, res)

    expect(res.status).toHaveBeenCalledWith(404)
  })

  it('should return 200 on successful deletion', async () => {
    const mockCours = { id: 1, destroy: jest.fn().mockResolvedValue(undefined) }
    const req = mockRequest({ params: { id: '1' }, utilisateurRole: 'admin' } as any)
    const res = mockResponse()
    ;(Cours.findOne as jest.Mock).mockResolvedValue(mockCours)

    await Ctrl.deleteCours(req, res)

    expect(mockCours.destroy).toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(200)
  })

  it('allows a site administrator to delete a shared course', async () => {
    const mockCours = { id: 1, destroy: jest.fn().mockResolvedValue(undefined) }
    const req = mockRequest({ params: { id: '1' }, utilisateurRole: 'institution', etablissementId: 3 } as any)
    const res = mockResponse()
    ;(Cours.findOne as jest.Mock).mockResolvedValue(mockCours)

    await Ctrl.deleteCours(req, res)

    expect(Cours.findOne).toHaveBeenCalledWith({
      where: { id: '1', [Op.or]: [{ etablissementId: 3 }, { etablissementId: null }] },
    })
    expect(mockCours.destroy).toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(200)
  })
})

describe('getCount', () => {
  it('should return 403 for AP role', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant' } as any)
    const res = mockResponse()

    await Ctrl.getCount(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
  })

  it('should return count for authorized roles', async () => {
    const req = mockRequest({ utilisateurRole: 'admin' } as any)
    const res = mockResponse()
    ;(Cours.count as jest.Mock).mockResolvedValue(5)

    await Ctrl.getCount(req, res)

    expect(Cours.count).toHaveBeenCalled()
    expect(res.json).toHaveBeenCalledWith({ success: true, count: 5 })
  })
})

describe('getEcuesPourEvaluation', () => {
  it('returns only ECUEs assigned to the teacher in the active site', async () => {
    const req = mockRequest({
      utilisateurRole: 'enseignant',
      utilisateurId: 5,
      etablissementId: 7,
    } as any)
    const res = mockResponse()
    ;(Enseignant.findOne as jest.Mock).mockResolvedValue({ id: 12 })
    const assignedEcues = [{ id: 30, coursId: 20, enseignantId: 12 }]
    ;(Ecue.findAll as jest.Mock).mockResolvedValue(assignedEcues)

    await Ctrl.getEcuesPourEvaluation(req, res)

    expect(Ecue.findAll).toHaveBeenCalledWith({
      where: { enseignantId: 12 },
      include: [{
        association: 'cours',
        where: { etablissementId: 7 },
        required: true,
        attributes: [],
      }],
      order: [['libelle', 'ASC']],
    })
    expect(res.json).toHaveBeenCalledWith(assignedEcues)
  })

  it('returns an explicit site-selection error when the teacher has no active site', async () => {
    const req = mockRequest({ utilisateurRole: 'enseignant', utilisateurId: 5 } as any)
    const res = mockResponse()

    await Ctrl.getEcuesPourEvaluation(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(Enseignant.findOne).not.toHaveBeenCalled()
  })
})
