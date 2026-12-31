import { Op } from 'sequelize'
import { mockRequest, mockResponse } from '../../helpers/express-mocks'
import UtilisateurController from '../../../modules/auth/controllers/UtilisateurController'

jest.mock('../../../core/helpers/DatabaseConnection', () => ({
  DatabaseConnection: {
    getInstance: jest.fn().mockReturnValue({
      sequelize: {
        query: jest.fn().mockResolvedValue([{}, []]),
        transaction: jest.fn().mockImplementation((fn?: any) => {
          const transaction = {
            commit: jest.fn().mockResolvedValue(undefined),
            rollback: jest.fn().mockResolvedValue(undefined),
          }
          return typeof fn === 'function' ? fn(transaction) : Promise.resolve(transaction)
        }),
      },
    }),
  },
}))

jest.mock('../../../modules/auth/models/Utilisateur', () => {
  const mockFindOne = jest.fn()
  const mockFindAll = jest.fn()
  const mockFindByPk = jest.fn()
  const mockCount = jest.fn()
  const mockCreate = jest.fn()
  const MockUtilisateur: any = jest.fn()
  MockUtilisateur.findOne = mockFindOne
  MockUtilisateur.findAll = mockFindAll
  MockUtilisateur.findByPk = mockFindByPk
  MockUtilisateur.count = mockCount
  MockUtilisateur.create = mockCreate

  MockUtilisateur.associations = {
    apprenant: 'apprenant',
    institution: 'institution',
    caissierBanque: 'caissierBanque',
  }

  return { Utilisateur: MockUtilisateur }
})

jest.mock('../../../modules/auth/models/Enseignant', () => ({
  Enseignant: { create: jest.fn() },
}))

jest.mock('../../../modules/auth/services/EnseignantBadgeService', () => ({
  EnseignantBadgeService: { ensureIdentity: jest.fn() },
}))

jest.mock('../../../modules/inscription/services/HikvisionEnrollmentService', () => ({
  __esModule: true,
  default: {
    enqueueStaffProfile: jest.fn().mockResolvedValue(0),
    processPending: jest.fn().mockResolvedValue(undefined),
  },
}))

jest.mock('../../../modules/auth/models/Apprenant', () => ({
  Apprenant: { create: jest.fn() },
}))

jest.mock('../../../modules/auth/models/PersonnelAdministratif', () => ({
  PersonnelAdministratif: { create: jest.fn() },
}))

jest.mock('../../../modules/auth/models/ComiteOrientation', () => ({
  ComiteOrientation: { create: jest.fn() },
}))

jest.mock('../../../modules/auth/models/Institution', () => ({
  Institution: { create: jest.fn() },
}))

jest.mock('../../../modules/auth/models/CaissierBanque', () => ({
  CaissierBanque: { create: jest.fn() },
}))

jest.mock('../../../modules/etablissement/models/Etablissement', () => ({
  Etablissement: { findByPk: jest.fn(), findOne: jest.fn(), findAll: jest.fn(), count: jest.fn() },
}))

jest.mock('../../../modules/auth/models/SiteUtilisateur', () => ({
  SiteUtilisateur: { findAll: jest.fn(), findOne: jest.fn(), findOrCreate: jest.fn(), bulkCreate: jest.fn(), destroy: jest.fn() },
}))

const { Utilisateur } = require('../../../modules/auth/models/Utilisateur')
const { PersonnelAdministratif } = require('../../../modules/auth/models/PersonnelAdministratif')
const { Enseignant } = require('../../../modules/auth/models/Enseignant')
const { EnseignantBadgeService } = require('../../../modules/auth/services/EnseignantBadgeService')
const { Etablissement } = require('../../../modules/etablissement/models/Etablissement')
const { SiteUtilisateur } = require('../../../modules/auth/models/SiteUtilisateur')
const { DatabaseConnection } = require('../../../core/helpers/DatabaseConnection')

beforeEach(() => {
  jest.clearAllMocks()
})

describe('UtilisateurController.getAllUtilisateurs', () => {
  it('retourne 403 pour APPRENANT', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant' } as any)
    const res = mockResponse()

    await UtilisateurController.getAllUtilisateurs(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
  })

  it('retourne 200 avec la liste des utilisateurs', async () => {
    const req = mockRequest({ utilisateurRole: 'admin' } as any)
    const res = mockResponse()
    const fakeUsers = [{ nom: 'Test', prenoms: 'User', email: 'test@test.com' }]
    ;(Utilisateur.findAll as jest.Mock).mockResolvedValue(fakeUsers)

    await UtilisateurController.getAllUtilisateurs(req, res)

    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.send).toHaveBeenCalledWith(fakeUsers)
  })

  it('filtre les utilisateurs administrateur par site, y compris les rattachements directs', async () => {
    const req = mockRequest({
      utilisateurRole: 'admin',
      query: { etablissementId: '4' },
    } as any)
    const res = mockResponse()
    const fakeUsers = [{ id: 21, nom: 'Site 4' }]
    ;(Etablissement.findOne as jest.Mock).mockResolvedValue({ id: 4, actif: true })
    ;(SiteUtilisateur.findAll as jest.Mock).mockResolvedValue([{ utilisateurId: 21 }])
    ;(Utilisateur.findAll as jest.Mock)
      .mockResolvedValueOnce([{ id: 22 }])
      .mockResolvedValueOnce(fakeUsers)

    await UtilisateurController.getAllUtilisateurs(req, res)

    expect(Utilisateur.findAll).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { id: { [Op.in]: [21, 22] } },
    }))
    expect(res.send).toHaveBeenCalledWith(fakeUsers)
  })

  it('refuse à une institution de filtrer sur un site non affecté', async () => {
    const req = mockRequest({
      utilisateurRole: 'institution',
      utilisateurId: 3,
      etablissementId: 1,
      query: { etablissementId: '2' },
    } as any)
    const res = mockResponse()
    ;(SiteUtilisateur.findAll as jest.Mock).mockResolvedValue([{ etablissementId: 1 }])
    ;(Etablissement.findAll as jest.Mock).mockResolvedValue([{ id: 1 }])

    await UtilisateurController.getAllUtilisateurs(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(Utilisateur.findAll).not.toHaveBeenCalled()
  })

  it('retourne uniquement les comptes créés par le surveillant connecté', async () => {
    const req = mockRequest({ utilisateurRole: 'surveillant', utilisateurId: 12 } as any)
    const res = mockResponse()
    const fakeUsers = [{ id: 21, nom: 'Test', prenoms: 'User', email: 'test@test.com' }]
    ;(SiteUtilisateur.findAll as jest.Mock).mockResolvedValue([
      { utilisateurId: 21 },
      { utilisateurId: 21 },
    ])
    ;(Utilisateur.findAll as jest.Mock).mockResolvedValue(fakeUsers)

    await UtilisateurController.getAllUtilisateurs(req, res)

    expect(SiteUtilisateur.findAll).toHaveBeenCalledWith({
      where: { affectePar: 12 },
      attributes: ['utilisateurId'],
    })
    expect(Utilisateur.findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { [Op.in]: [21] } },
    }))
    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.send).toHaveBeenCalledWith(fakeUsers)
  })

  it('ne retourne aucun compte au surveillant si aucun rattachement ne porte son identifiant', async () => {
    const req = mockRequest({ utilisateurRole: 'surveillant', utilisateurId: 12 } as any)
    const res = mockResponse()
    ;(SiteUtilisateur.findAll as jest.Mock).mockResolvedValue([])

    await UtilisateurController.getAllUtilisateurs(req, res)

    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.send).toHaveBeenCalledWith([])
    expect(Utilisateur.findAll).not.toHaveBeenCalled()
  })

  it('retourne 500 en cas d\'erreur', async () => {
    const req = mockRequest({ utilisateurRole: 'admin' } as any)
    const res = mockResponse()
    ;(Utilisateur.findAll as jest.Mock).mockRejectedValue(new Error('DB error'))

    await UtilisateurController.getAllUtilisateurs(req, res)

    expect(res.status).toHaveBeenCalledWith(500)
  })
})

describe('UtilisateurController.modifierActivationCompte', () => {
  it('désactive le compte et invalide ses sessions actives', async () => {
    const utilisateur = {
      id: 21,
      role: 'apprenant',
      compteActif: true,
      tokenVersion: 4,
      update: jest.fn().mockResolvedValue(undefined),
    }
    const req = mockRequest({
      utilisateurRole: 'admin',
      utilisateurId: 1,
      params: { id: '21' },
      body: { compteActif: false },
    } as any)
    const res = mockResponse()
    ;(Utilisateur.findByPk as jest.Mock).mockResolvedValue(utilisateur)

    await UtilisateurController.modifierActivationCompte(req, res)

    expect(utilisateur.update).toHaveBeenCalledWith({ compteActif: false, tokenVersion: 5 })
    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.json).toHaveBeenCalledWith({ success: true, data: { compteActif: false } })
  })

  it('refuse à une institution de désactiver un compte administrateur', async () => {
    const req = mockRequest({
      utilisateurRole: 'institution',
      utilisateurId: 2,
      params: { id: '21' },
      body: { compteActif: false },
    } as any)
    const res = mockResponse()
    ;(Utilisateur.findByPk as jest.Mock).mockResolvedValue({ id: 21, role: 'admin' })

    await UtilisateurController.modifierActivationCompte(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(SiteUtilisateur.findAll).not.toHaveBeenCalled()
  })
})

describe('UtilisateurController.getUtilisateur', () => {
  it('retourne 200 avec l\'utilisateur connecté', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant', utilisateurId: 1 } as any)
    const res = mockResponse()
    const fakeUser = { id: 1, nom: 'Test', email: 'test@test.com' }
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue(fakeUser)

    await UtilisateurController.getUtilisateur(req, res)

    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.send).toHaveBeenCalledWith(fakeUser)
  })

  it('retourne 404 si introuvable', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant', utilisateurId: 1 } as any)
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue(null)

    await UtilisateurController.getUtilisateur(req, res)

    expect(res.status).toHaveBeenCalledWith(404)
  })

  it('retourne 500 en cas d\'erreur', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant', utilisateurId: 1 } as any)
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockRejectedValue(new Error('DB error'))

    await UtilisateurController.getUtilisateur(req, res)

    expect(res.status).toHaveBeenCalledWith(500)
  })
})

describe('UtilisateurController.adminCreateUtilisateur site scope', () => {
  it('autorise un surveillant à créer un enseignant sur plusieurs sites actifs', async () => {
    const req = mockRequest({
      utilisateurRole: 'surveillant',
      utilisateurId: 12,
      etablissementId: 1,
      body: {
        nom: 'Enseignant',
        prenoms: 'Test',
        email: 'enseignant@example.com',
        identifiant: 'enseignant-test',
        motDePasse: 'secret123',
        role: 'enseignant',
        siteIds: [1, 2],
        matricule: 'ENS-001',
      },
      file: { filename: 'photo.jpg', path: 'public/auth/profiles/photo.jpg' },
    } as any)
    const res = mockResponse()
    const enseignant = { id: 33, utilisateurId: 50, matricule: 'ENS-001' }
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue(null)
    ;(Etablissement.findAll as jest.Mock)
      .mockResolvedValueOnce([{ id: 1 }, { id: 2 }])
      .mockResolvedValueOnce([{ id: 1 }, { id: 2 }])
    ;(Utilisateur.create as jest.Mock).mockResolvedValue({ id: 50, nom: 'Enseignant' })
    ;(Enseignant.create as jest.Mock).mockResolvedValue(enseignant)
    ;(EnseignantBadgeService.ensureIdentity as jest.Mock).mockResolvedValue({
      matricule: 'ENS-001',
      qrCode: '50.png',
    })

    await UtilisateurController.adminCreateUtilisateur(req, res)

    expect(res.status).toHaveBeenCalledWith(201)
    expect(SiteUtilisateur.bulkCreate).toHaveBeenCalledWith([
      { utilisateurId: 50, etablissementId: 1, affectePar: 12 },
      { utilisateurId: 50, etablissementId: 2, affectePar: 12 },
    ], expect.anything())
    expect(EnseignantBadgeService.ensureIdentity).toHaveBeenCalledWith(enseignant, 1)
  })

  it('garde la restriction des sites affectés pour les autres comptes créés par un surveillant', async () => {
    const req = mockRequest({
      utilisateurRole: 'surveillant',
      utilisateurId: 12,
      etablissementId: 1,
      body: {
        nom: 'Personnel',
        prenoms: 'Test',
        email: 'personnel@example.com',
        identifiant: 'personnel-test',
        motDePasse: 'secret123',
        role: 'personnel_administratif',
        siteIds: [2],
      },
    } as any)
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue(null)
    ;(Etablissement.findAll as jest.Mock)
      .mockResolvedValueOnce([{ id: 2 }])
      .mockResolvedValueOnce([{ id: 1 }])
    ;(SiteUtilisateur.findAll as jest.Mock).mockResolvedValue([{ etablissementId: 1 }])

    await UtilisateurController.adminCreateUtilisateur(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(Utilisateur.create).not.toHaveBeenCalled()
  })

  it('refuse à une institution de créer un utilisateur sur un site non affecté', async () => {
    const req = mockRequest({
      utilisateurRole: 'institution',
      utilisateurId: 12,
      etablissementId: 3,
      body: {
        nom: 'Test',
        prenoms: 'Utilisateur',
        email: 'test@example.com',
        identifiant: 'test-user',
        motDePasse: 'secret123',
        role: 'apprenant',
        siteIds: [8],
      },
    } as any)
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue(null)
    ;(Etablissement.findAll as jest.Mock)
      .mockResolvedValueOnce([{ id: 8 }])
      .mockResolvedValueOnce([{ id: 3 }])
    ;(SiteUtilisateur.findAll as jest.Mock).mockResolvedValue([{ etablissementId: 3 }])

    await UtilisateurController.adminCreateUtilisateur(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Vous ne pouvez créer un utilisateur que sur les sites qui vous sont affectés.',
    }))
  })

  it('empêche une institution de créer un compte administrateur', async () => {
    const req = mockRequest({
      utilisateurRole: 'institution',
      utilisateurId: 12,
      body: {
        email: 'admin@example.com',
        identifiant: 'new-admin',
        motDePasse: 'secret123',
        role: 'admin',
      },
    } as any)
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue(null)

    await UtilisateurController.adminCreateUtilisateur(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(Etablissement.findAll).not.toHaveBeenCalled()
  })

  it('empêche un surveillant de créer un compte administrateur', async () => {
    const req = mockRequest({
      utilisateurRole: 'surveillant',
      utilisateurId: 12,
      body: {
        email: 'admin@example.com',
        identifiant: 'new-admin',
        motDePasse: 'secret123',
        role: 'admin',
      },
    } as any)
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue(null)

    await UtilisateurController.adminCreateUtilisateur(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Un surveillant ne peut créer que des comptes apprenants, enseignants ou personnels non-administrateurs.',
    }))
    expect(Etablissement.findAll).not.toHaveBeenCalled()
  })

  it('autorise un rôle central sans site de rattachement', async () => {
    const req = mockRequest({
      utilisateurRole: 'admin',
      utilisateurId: 12,
      body: {
        nom: 'Central',
        prenoms: 'User',
        email: 'central@example.com',
        identifiant: 'central-user',
        motDePasse: 'secret123',
        role: 'admin',
        siteIds: [],
      },
      file: { filename: 'photo.jpg', path: 'public/auth/profiles/photo.jpg' },
    } as any)
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue(null)
    ;(Utilisateur.create as jest.Mock).mockResolvedValueOnce({ id: 50, nom: 'Central' })

    await UtilisateurController.adminCreateUtilisateur(req, res)

    expect(res.status).toHaveBeenCalledWith(201)
    expect(SiteUtilisateur.bulkCreate).not.toHaveBeenCalled()
  })

  it('annule la création du compte quand le profil personnel est en conflit CNI', async () => {
    const req = mockRequest({
      utilisateurRole: 'admin',
      utilisateurId: 12,
      body: {
        nom: 'Agent',
        prenoms: 'Test',
        email: 'agent@example.com',
        identifiant: 'agent-test',
        motDePasse: 'secret123',
        role: 'personnel_administratif',
        siteIds: [3],
        matricule: 'ETB-ADM-ST-0001',
      },
      file: { filename: 'photo.jpg', path: 'public/auth/profiles/photo.jpg' },
    } as any)
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue(null)
    ;(Etablissement.findAll as jest.Mock).mockResolvedValue([{ id: 3 }])
    ;(Utilisateur.create as jest.Mock).mockResolvedValueOnce({ id: 51, nom: 'Agent' })
    ;(PersonnelAdministratif.create as jest.Mock).mockRejectedValueOnce({
      name: 'SequelizeUniqueConstraintError',
      errors: [{ path: 'cni' }],
      parent: { code: 'ER_DUP_ENTRY' },
    })

    await UtilisateurController.adminCreateUtilisateur(req, res)

    expect(res.status).toHaveBeenCalledWith(409)
    expect(PersonnelAdministratif.create).toHaveBeenCalledTimes(1)
    const transaction = await (DatabaseConnection.getInstance().sequelize.transaction as jest.Mock).mock.results[0].value
    expect(transaction.rollback).toHaveBeenCalled()
    expect(transaction.commit).not.toHaveBeenCalled()
  })
})

describe('UtilisateurController.updateUtilisateur', () => {
  it('autorise ADMIN à modifier ses propres champs de profil', async () => {
    const req = mockRequest({
      utilisateurRole: 'admin',
      utilisateurId: 7,
      body: { nom: 'Admin', prenoms: 'Test', contact: '12345678' },
    } as any)
    const res = mockResponse()
    const update = jest.fn().mockResolvedValue(undefined)
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue({
      nom: 'Admin',
      prenoms: 'Test',
      update,
    })

    await UtilisateurController.updateUtilisateur(req, res)

    expect(update).toHaveBeenCalledWith({
      nom: 'Admin',
      prenoms: 'Test',
      contact: '12345678',
    })
    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.json).toHaveBeenCalledWith({ success: true })
  })

  it('retourne 404 si utilisateur introuvable', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant', utilisateurId: 1, body: { nom: 'Test' } } as any)
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue(null)

    await UtilisateurController.updateUtilisateur(req, res)

    expect(res.status).toHaveBeenCalledWith(404)
  })

  it('met à jour et retourne 200', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant', utilisateurId: 1, body: { nom: 'Nouveau', prenoms: 'Nom', contact: '123' } } as any)
    const res = mockResponse()
    const localUpdate = jest.fn().mockResolvedValue({})

    ;(Utilisateur.findOne as jest.Mock)
      .mockResolvedValueOnce({ id: 1, nom: 'Ancien', prenoms: 'Ancien', update: localUpdate })
      .mockResolvedValue(null)

    await UtilisateurController.updateUtilisateur(req, res)

    const statusCodes = (res.status as jest.Mock).mock.calls.map((c: any) => c[0])
    expect(statusCodes[statusCodes.length - 1]).toBe(200)
    expect(localUpdate).toHaveBeenCalledWith({ nom: 'Nouveau', prenoms: 'Nom', contact: '123' })
  })

  it('retourne 400 si nom+prenoms déjà utilisé', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant', utilisateurId: 1, body: { nom: 'Existant', prenoms: 'User', contact: '123' } } as any)
    const res = mockResponse()
    const localUpdate = jest.fn()
    ;(Utilisateur.findOne as jest.Mock)
      .mockResolvedValueOnce({ id: 1, nom: 'Ancien', prenoms: 'Ancien', update: localUpdate })
      .mockResolvedValueOnce({ id: 2 } as any)

    await UtilisateurController.updateUtilisateur(req, res)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ nomPrenomsAlreadyUsed: true })
  })
})

describe('UtilisateurController.deleteUtilisateur', () => {
  it('retourne 403 si APPRENANT', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant', params: { id: '1' } } as any)
    const res = mockResponse()

    await UtilisateurController.deleteUtilisateur(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
  })

  it('retourne 404 si utilisateur introuvable', async () => {
    const req = mockRequest({ utilisateurRole: 'institution', params: { id: '999' } } as any)
    const res = mockResponse()
    ;(Utilisateur.findByPk as jest.Mock).mockResolvedValue(null)

    await UtilisateurController.deleteUtilisateur(req, res)

    expect(res.status).toHaveBeenCalledWith(404)
  })

  it('supprime et retourne 200', async () => {
    const req = mockRequest({ utilisateurRole: 'institution', params: { id: '1' } } as any)
    const res = mockResponse()
    ;(Utilisateur.findByPk as jest.Mock).mockResolvedValue({ id: 1 })

    await UtilisateurController.deleteUtilisateur(req, res)

    expect(Utilisateur.findByPk).toHaveBeenCalledWith(1)
    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.json).toHaveBeenCalledWith({ success: true, message: 'Utilisateur définitivement supprimé' })
  })

  it('utilise le bon nom de colonne pour vérifier les clôtures de caisse', async () => {
    const req = mockRequest({ utilisateurRole: 'institution', params: { id: '42' }, utilisateurId: 99 } as any)
    const res = mockResponse()
    const sequelizeQuery = jest.fn()
      .mockResolvedValueOnce([[{ parents: 0, attributions: 0, reductions: 0, bulletins: 0, clotures: 0 }], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce([[], []])
    ;(Utilisateur.findByPk as jest.Mock).mockResolvedValue({ id: 42 })

    const { DatabaseConnection } = require('../../../core/helpers/DatabaseConnection')
    const original = DatabaseConnection.getInstance().sequelize.query
    DatabaseConnection.getInstance().sequelize.query = sequelizeQuery

    await UtilisateurController.deleteUtilisateur(req, res)

    expect(sequelizeQuery).toHaveBeenCalledWith(expect.stringContaining('scol_clotures_caisse WHERE caissierId = :id'), expect.any(Object))
    expect(res.status).toHaveBeenCalledWith(200)

    DatabaseConnection.getInstance().sequelize.query = original
  })
})

describe('UtilisateurController.getCount', () => {
  it('retourne 403 si APPRENANT', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant' } as any)
    const res = mockResponse()

    await UtilisateurController.getCount(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
  })

  it('retourne le nombre d\'utilisateurs', async () => {
    const req = mockRequest({ utilisateurRole: 'admin' } as any)
    const res = mockResponse()
    ;(Utilisateur.count as jest.Mock).mockResolvedValue(42)

    await UtilisateurController.getCount(req, res)

    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.json).toHaveBeenCalledWith({ success: true, count: 42 })
  })
})

describe('UtilisateurController.definirSiteActif for applicants', () => {
  it('persists the selected site and its assignment', async () => {
    const req = mockRequest({
      utilisateurId: 7,
      utilisateurRole: 'apprenant',
      body: { etablissementId: 4 },
    } as any)
    const res = mockResponse()
    const update = jest.fn().mockResolvedValue({})
    ;(Etablissement.findOne as jest.Mock).mockResolvedValue({ id: 4 })
    ;(Utilisateur.findByPk as jest.Mock).mockResolvedValue({ id: 7, etablissementId: null, update })
    ;(SiteUtilisateur.findOne as jest.Mock).mockResolvedValue(null)
    ;(SiteUtilisateur.findOrCreate as jest.Mock).mockResolvedValue([{ id: 1 }, true])

    await UtilisateurController.definirSiteActif(req, res)

    expect(SiteUtilisateur.findOrCreate).toHaveBeenCalledWith({
      where: { utilisateurId: 7, etablissementId: 4 },
      defaults: { utilisateurId: 7, etablissementId: 4 },
    })
    expect(update).toHaveBeenCalledWith({ etablissementId: 4 })
    expect(res.status).toHaveBeenCalledWith(200)
  })

  it('lets an applicant change an already selected site', async () => {
    const req = mockRequest({
      utilisateurId: 7,
      utilisateurRole: 'apprenant',
      body: { etablissementId: 5 },
    } as any)
    const res = mockResponse()
    const update = jest.fn().mockResolvedValue({})
    ;(Etablissement.findOne as jest.Mock).mockResolvedValue({ id: 5 })
    ;(Utilisateur.findByPk as jest.Mock).mockResolvedValue({ id: 7, etablissementId: 4, update })
    ;(SiteUtilisateur.findOne as jest.Mock).mockResolvedValue(null)
    ;(SiteUtilisateur.destroy as jest.Mock).mockResolvedValue(1)
    ;(SiteUtilisateur.findOrCreate as jest.Mock).mockResolvedValue([{ id: 2 }, true])

    await UtilisateurController.definirSiteActif(req, res)

    expect(SiteUtilisateur.destroy).toHaveBeenCalledWith({
      where: { utilisateurId: 7, etablissementId: { [Op.ne]: 5 } },
    })
    expect(SiteUtilisateur.findOrCreate).toHaveBeenCalledWith({
      where: { utilisateurId: 7, etablissementId: 5 },
      defaults: { utilisateurId: 7, etablissementId: 5 },
    })
    expect(update).toHaveBeenCalledWith({ etablissementId: 5 })
    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      etablissementId: 5,
      accessToken: expect.any(String),
    }))
  })
})

describe('UtilisateurController.getSitesMoi for applicants', () => {
  it('returns only the persisted site after it has been chosen', async () => {
    const req = mockRequest({ utilisateurId: 7, utilisateurRole: 'apprenant' } as any)
    const res = mockResponse()
    const sites = [{ id: 4, nom: 'Site choisi' }]
    ;(SiteUtilisateur.findAll as jest.Mock).mockResolvedValue([])
    ;(Utilisateur.findByPk as jest.Mock).mockResolvedValue({ etablissementId: 4 })
    ;(Etablissement.findAll as jest.Mock).mockResolvedValue(sites)

    await UtilisateurController.getSitesMoi(req, res)

    expect(Etablissement.findAll).toHaveBeenCalledWith({
      where: { id: 4, actif: true },
      order: [['nom', 'ASC']],
    })
    expect(res.json).toHaveBeenCalledWith(sites)
  })
})

describe('UtilisateurController.getSitesMoi for surveillants', () => {
  it('returns all active sites only when the target role is enseignant', async () => {
    const req = mockRequest({
      utilisateurId: 12,
      utilisateurRole: 'surveillant',
      query: { role: 'enseignant' },
    } as any)
    const res = mockResponse()
    const sites = [{ id: 1, nom: 'Site 1' }, { id: 2, nom: 'Site 2' }]
    ;(Etablissement.findAll as jest.Mock).mockResolvedValue(sites)

    await UtilisateurController.getSitesMoi(req, res)

    expect(Etablissement.findAll).toHaveBeenCalledWith({
      where: { actif: true },
      order: [['nom', 'ASC']],
    })
    expect(res.json).toHaveBeenCalledWith(sites)
    expect(SiteUtilisateur.findAll).not.toHaveBeenCalled()
  })

  it('keeps the assigned-site list for other target roles', async () => {
    const req = mockRequest({
      utilisateurId: 12,
      utilisateurRole: 'surveillant',
      etablissementId: 1,
      query: { role: 'personnel_administratif' },
    } as any)
    const res = mockResponse()
    ;(SiteUtilisateur.findAll as jest.Mock).mockResolvedValue([{ etablissementId: 1 }])
    ;(Etablissement.findAll as jest.Mock).mockResolvedValue([{ id: 1, nom: 'Site 1' }])

    await UtilisateurController.getSitesMoi(req, res)

    expect(Etablissement.findAll).toHaveBeenCalledWith({
      where: { id: { [Op.in]: [1] }, actif: true },
      order: [['nom', 'ASC']],
    })
  })
})
