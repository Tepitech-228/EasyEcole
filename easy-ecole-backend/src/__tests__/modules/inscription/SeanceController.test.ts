import { createHash } from 'crypto'
import { mockRequest, mockResponse } from '../../helpers/express-mocks'

jest.mock('../../../core/helpers/DatabaseConnection')

jest.mock('../../../modules/inscription/models/Cours', () => {
  const Mock: any = jest.fn()
  Mock.findAll = jest.fn()
  Mock.findOne = jest.fn()
  Mock.create = jest.fn()
  Mock.findByPk = jest.fn()
  Mock.associations = { classe: 'classe', enseignant: 'enseignant', parcours: 'parcours', etablissement: 'etablissement' }
  return { Cours: Mock }
})

jest.mock('../../../modules/inscription/models/Classe', () => ({
  Classe: { findOne: jest.fn() },
}))

jest.mock('../../../modules/auth/models/Enseignant', () => ({
  Enseignant: {
    findOne: jest.fn(),
    findByPk: jest.fn(),
    associations: { utilisateur: 'utilisateur' },
  },
}))

jest.mock('../../../modules/auth/models/Apprenant', () => ({
  Apprenant: { findAll: jest.fn().mockResolvedValue([]) },
}))

jest.mock('../../../modules/inscription/models/CursusApprenant', () => ({
  CursusApprenant: {
    findAll: jest.fn(),
    associations: { utilisateur: 'utilisateur' },
  },
}))

jest.mock('../../../modules/parent/models/ParentEnfant', () => ({
  ParentEnfant: { findAll: jest.fn() },
}))

jest.mock('../../../core/helpers/NotificationHelper', () => ({
  NotificationHelper: {
    envoyerNotification: jest.fn().mockResolvedValue(undefined),
    envoyerNotificationMultiples: jest.fn().mockResolvedValue(undefined),
  },
}))

jest.mock('../../../core/helpers/EmailSender', () => {
  const mockSender = {
    isConfigured: jest.fn().mockReturnValue(true),
    sendMail: jest.fn().mockResolvedValue(undefined),
  }
  return {
    mockSender,
    EmailSender: { getInstance: () => mockSender },
  }
})

jest.mock('../../../modules/auth/models/SiteUtilisateur', () => ({
  SiteUtilisateur: { findOne: jest.fn(), findAll: jest.fn().mockResolvedValue([]) },
}))
jest.mock('../../../modules/auth/models/Utilisateur', () => ({
  Utilisateur: { findAll: jest.fn().mockResolvedValue([]) },
}))
jest.mock('../../../modules/etablissement/models/Etablissement', () => ({
  Etablissement: { findOne: jest.fn() },
}))
jest.mock('../../../core/helpers/SurveillantSiteScope', () => ({
  getSurveillantSiteId: jest.fn(),
}))

jest.mock('../../../modules/inscription/models/Pointage', () => ({
  Pointage: { findAll: jest.fn(), findOne: jest.fn() },
}))

jest.mock('../../../modules/inscription/models/SeancePointage', () => ({
  SeancePointage: { findAll: jest.fn(), findOne: jest.fn() },
}))

jest.mock('../../../modules/inscription/models/ApprobationEmploiDuTemps', () => ({
  ApprobationEmploiDuTemps: {
    findAll: jest.fn(),
    findOne: jest.fn(),
    findByPk: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
}))

import SeanceController from '../../../modules/inscription/controllers/SeanceController'

jest.mock('../../../modules/inscription/models/Seance', () => {
  const Mock: any = jest.fn(function (this: any) {
    this.save = jest.fn().mockImplementation(() => Promise.resolve(this))
  })
  Mock.findAll = jest.fn()
  Mock.findOne = jest.fn()
  Mock.findByPk = jest.fn()
  Mock.create = jest.fn()
  Mock.bulkCreate = jest.fn()
  Mock.findAndCountAll = jest.fn()
  Mock.update = jest.fn().mockResolvedValue([1])
  Mock.associations = {
    etablissement: 'etablissement',
    cours: 'cours',
    enseignant: 'enseignant',
    salleDeClasse: 'salleDeClasse',
    classeGroupe: 'classeGroupe',
  }
  return { Seance: Mock }
})

const { Seance } = require('../../../modules/inscription/models/Seance')
const { Cours } = require('../../../modules/inscription/models/Cours')
const { Classe } = require('../../../modules/inscription/models/Classe')
const { Enseignant } = require('../../../modules/auth/models/Enseignant')
const { CursusApprenant } = require('../../../modules/inscription/models/CursusApprenant')
const { SiteUtilisateur } = require('../../../modules/auth/models/SiteUtilisateur')
const { Utilisateur } = require('../../../modules/auth/models/Utilisateur')
const { NotificationHelper } = require('../../../core/helpers/NotificationHelper')
const { mockSender } = require('../../../core/helpers/EmailSender')
const { Etablissement } = require('../../../modules/etablissement/models/Etablissement')
const { getSurveillantSiteId } = require('../../../core/helpers/SurveillantSiteScope')
const { Pointage } = require('../../../modules/inscription/models/Pointage')
const { SeancePointage } = require('../../../modules/inscription/models/SeancePointage')
const { ApprobationEmploiDuTemps } = require('../../../modules/inscription/models/ApprobationEmploiDuTemps')
const { DatabaseConnection } = require('../../../core/helpers/DatabaseConnection')
beforeEach(() => {
  jest.clearAllMocks()
  ;(Classe.findOne as jest.Mock).mockResolvedValue({ id: 31 })
})

describe('SeanceController.getAllSeances', () => {
  it('retourne 200', async () => {
    ;(Seance.findAll as jest.Mock).mockResolvedValue([{ id: 1 }])
    const res = mockResponse()
    await SeanceController.getAllSeances(mockRequest(), res)
    expect(res.status).toHaveBeenCalledWith(200)
  })
  it('limite les séances au site actif', async () => {
    ;(Seance.findAll as jest.Mock).mockResolvedValue([])
    const res = mockResponse()
    await SeanceController.getAllSeances(mockRequest({ etablissementId: 3 }), res)
    expect(Seance.findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        etablissementId: 3,
        publieeLe: expect.objectContaining({ [require('sequelize').Op.ne]: null }),
      }),
    }))
  })
  it('limits learner schedules to their enrolled courses and class groups', async () => {
    ;(CursusApprenant.findAll as jest.Mock).mockResolvedValue([{
      classeId: 31,
      demandeInscription: { cours: [{ id: 7 }, { id: 8 }] },
    }])
    ;(Seance.findAll as jest.Mock).mockResolvedValue([])
    const res = mockResponse()

    await SeanceController.getAllSeances(mockRequest({
      utilisateurRole: 'apprenant',
      utilisateurId: 101,
    } as any), res)

    expect(Seance.findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        coursId: { [require('sequelize').Op.in]: [7, 8] },
        [require('sequelize').Op.or]: [
          { classeGroupeId: null },
          { classeGroupeId: { [require('sequelize').Op.in]: [31] } },
        ],
      }),
    }))
  })
  it('lets administrators see unpublished schedules from all sites', async () => {
    ;(Seance.findAll as jest.Mock).mockResolvedValue([])
    const res = mockResponse()

    await SeanceController.getAllSeances(mockRequest({
      utilisateurRole: 'admin',
      etablissementId: 3,
    } as any), res)

    const query = (Seance.findAll as jest.Mock).mock.calls[0][0]
    expect(query.where.etablissementId).toBeUndefined()
    expect(query.where.publieeLe).toBeUndefined()
    expect(res.status).toHaveBeenCalledWith(200)
  })
  it('limite les séances du surveillant à son site actif affecté', async () => {
    getSurveillantSiteId.mockResolvedValue(3)
    ;(Seance.findAll as jest.Mock).mockResolvedValue([])
    const res = mockResponse()

    await SeanceController.getAllSeances(mockRequest({
      utilisateurRole: 'surveillant',
      utilisateurId: 8,
      etablissementId: 3,
    } as any), res)

    expect(Seance.findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        etablissementId: 3,
        publieeLe: expect.objectContaining({ [require('sequelize').Op.ne]: null }),
      }),
    }))
  })
  it('refuse les séances du surveillant sans site autorisé', async () => {
    getSurveillantSiteId.mockResolvedValue(null)
    const res = mockResponse()

    await SeanceController.getAllSeances(mockRequest({
      utilisateurRole: 'surveillant',
      utilisateurId: 8,
      etablissementId: 99,
    } as any), res)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(Seance.findAll).not.toHaveBeenCalled()
  })
  it('retourne 500 en cas d\'erreur', async () => {
    ;(Seance.findAll as jest.Mock).mockRejectedValue(new Error('err'))
    const res = mockResponse()
    await SeanceController.getAllSeances(mockRequest(), res)
    expect(res.status).toHaveBeenCalledWith(500)
  })
})

describe('SeanceController.getSeance', () => {
  it('retourne 200 si trouvé', async () => {
    ;(Seance.findOne as jest.Mock).mockResolvedValue({ id: 1 })
    const res = mockResponse()
    await SeanceController.getSeance(mockRequest({ params: { id: '1' } }), res)
    expect(res.status).toHaveBeenCalledWith(200)
  })
  it('retourne 404 si introuvable', async () => {
    ;(Seance.findOne as jest.Mock).mockResolvedValue(null)
    const res = mockResponse()
    await SeanceController.getSeance(mockRequest({ params: { id: '999' } }), res)
    expect(res.status).toHaveBeenCalledWith(404)
  })
})

describe('SeanceController.checkConflits', () => {
  it('allows parallel sessions for different teachers and classes in the same time slot', async () => {
    ;(Cours.findByPk as jest.Mock).mockResolvedValue({ classeId: 2 })
    ;(Cours.findAll as jest.Mock).mockResolvedValue([{ id: 20 }])
    ;(Seance.findAll as jest.Mock).mockImplementation((options: any) =>
      Promise.resolve(options.where.creneauId === 3 ? [{ id: 21, enseignantId: 9, coursId: 10 }] : [])
    )
    const res = mockResponse()

    await SeanceController.checkConflits(mockRequest({
      etablissementId: 3,
      body: {
        jourSemaine: 'LUNDI',
        heureDebut: '08:00:00',
        heureFin: '10:00:00',
        dateDebut: '2026-11-09',
        dateFin: '2026-12-31',
        enseignantId: 8,
        coursId: 20,
        creneauId: 3,
      },
    } as any), res)

    expect(Seance.findAll).not.toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ creneauId: 3 }),
    }))
    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.send).toHaveBeenCalledWith([])
  })
})

describe('SeanceController.createSeance', () => {
  it('retourne 403 si APPRENANT', async () => {
    const res = mockResponse()
    await SeanceController.createSeance(mockRequest({ utilisateurRole: 'apprenant' } as any), res)
    expect(res.status).toHaveBeenCalledWith(403)
  })

  describe('SeanceController.createGroupedSeances', () => {
    it('creates one session for each selected class with the shared course and teacher', async () => {
      const sequelize = DatabaseConnection.getInstance().sequelize as any
      sequelize.transaction = jest.fn(async (callback: (transaction: any) => Promise<any>) => callback({}))
      ;(Cours.findByPk as jest.Mock).mockResolvedValue({ id: 1, classeId: null })
      ;(Enseignant.findByPk as jest.Mock).mockResolvedValue({ utilisateurId: 11 })
      ;(SiteUtilisateur.findOne as jest.Mock).mockResolvedValue({ id: 9 })
      ;(Classe.findOne as jest.Mock).mockResolvedValue({ id: 31 })
      ;(Seance.findAll as jest.Mock).mockResolvedValue([])
      ;(Seance.bulkCreate as jest.Mock).mockResolvedValue([{ id: 1 }, { id: 2 }])
      const res = mockResponse()

      await SeanceController.createGroupedSeances(mockRequest({
        utilisateurRole: 'superviseur_general',
        etablissementId: 3,
        body: {
          titre: 'Comptabilité',
          coursId: 1,
          enseignantId: 9,
          classeGroupeIds: [31, 32],
          jourSemaine: '1',
          dateDebut: '2026-11-23',
          dateFin: '2027-06-30',
          heureDebut: '08:00',
          heureFin: '10:00',
        },
      } as any), res)

      expect(Seance.bulkCreate).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ coursId: 1, enseignantId: 9, classeGroupeId: 31 }),
          expect.objectContaining({ coursId: 1, enseignantId: 9, classeGroupeId: 32 }),
        ]),
        expect.objectContaining({ validate: true }),
      )
      expect(res.status).toHaveBeenCalledWith(201)
    })

    it('requires at least two unique class ids', async () => {
      const res = mockResponse()

      await SeanceController.createGroupedSeances(mockRequest({
        utilisateurRole: 'superviseur_general',
        body: { classeGroupeIds: [31] },
      } as any), res)

      expect(res.status).toHaveBeenCalledWith(400)
      expect(Seance.bulkCreate).not.toHaveBeenCalled()
    })
  })
  it('retourne 403 si ENSEIGNANT', async () => {
    const res = mockResponse()
    await SeanceController.createSeance(mockRequest({ utilisateurRole: 'enseignant' } as any), res)
    expect(res.status).toHaveBeenCalledWith(403)
  })
  it('crée une séance sans salle et retourne 201', async () => {
    ;(Cours.findByPk as jest.Mock).mockResolvedValue({ id: 1 })
    ;(Enseignant.findByPk as jest.Mock).mockResolvedValue({ utilisateurId: 8 })
    ;(SiteUtilisateur.findOne as jest.Mock).mockResolvedValue({ id: 9 })
    ;(Seance.findAll as jest.Mock).mockResolvedValue([])
    const res = mockResponse()
    await SeanceController.createSeance(mockRequest({
      utilisateurRole: 'superviseur_general',
      etablissementId: 3,
      body: { coursId: 1, enseignantId: 9, classeGroupeId: 31 }
    } as any), res)
    expect(res.status).toHaveBeenCalledWith(201)
    expect(res.send).toHaveBeenCalledWith(expect.objectContaining({ etablissementId: 3, salle: null, classeGroupeId: 31 }))
  })
  it('autorise un administrateur à créer une séance sur le site actif', async () => {
    ;(Cours.findByPk as jest.Mock).mockResolvedValue({ id: 1, etablissementId: null })
    ;(Enseignant.findByPk as jest.Mock).mockResolvedValue({ utilisateurId: 8 })
    ;(SiteUtilisateur.findOne as jest.Mock).mockResolvedValue({ id: 9 })
    ;(Seance.findAll as jest.Mock).mockResolvedValue([])
    const res = mockResponse()
    await SeanceController.createSeance(mockRequest({
      utilisateurRole: 'admin',
      etablissementId: 3,
      body: { coursId: 1, enseignantId: 9, classeGroupeId: 31 }
    } as any), res)
    expect(res.status).toHaveBeenCalledWith(201)
    expect(res.send).toHaveBeenCalledWith(expect.objectContaining({ etablissementId: 3 }))
  })
  it('accepte un cours partagé sans site propre et rattache la séance au site actif', async () => {
    ;(Cours.findByPk as jest.Mock).mockResolvedValue({ id: 1, etablissementId: null })
    ;(Enseignant.findByPk as jest.Mock).mockResolvedValue({ utilisateurId: 8 })
    ;(SiteUtilisateur.findOne as jest.Mock).mockResolvedValue({ id: 9 })
    ;(Seance.findAll as jest.Mock).mockResolvedValue([])
    const res = mockResponse()
    await SeanceController.createSeance(mockRequest({
      utilisateurRole: 'superviseur_general',
      etablissementId: 3,
      body: { coursId: 1, enseignantId: 9, classeGroupeId: 31 }
    } as any), res)
    expect(res.status).toHaveBeenCalledWith(201)
    expect(res.send).toHaveBeenCalledWith(expect.objectContaining({ etablissementId: 3 }))
  })
  it('accepts a course whose parcours belongs to another site', async () => {
    ;(Cours.findByPk as jest.Mock).mockResolvedValue({
      id: 1,
      etablissementId: null,
      parcours: { etablissementId: 4 }
    })
    ;(Enseignant.findByPk as jest.Mock).mockResolvedValue({ utilisateurId: 8 })
    ;(SiteUtilisateur.findOne as jest.Mock).mockResolvedValue({ id: 9 })
    ;(Seance.findAll as jest.Mock).mockResolvedValue([])
    const res = mockResponse()

    await SeanceController.createSeance(mockRequest({
      utilisateurRole: 'superviseur_general',
      etablissementId: 3,
      body: { coursId: 1, enseignantId: 9, classeGroupeId: 31 }
    } as any), res)

    expect(Cours.findByPk).toHaveBeenCalledWith(1, { attributes: ['id'] })
    expect(res.status).toHaveBeenCalledWith(201)
  })
  it('accepts a course assigned directly to another site', async () => {
    ;(Cours.findByPk as jest.Mock).mockResolvedValue({ id: 1, etablissementId: 4 })
    ;(Enseignant.findByPk as jest.Mock).mockResolvedValue({ utilisateurId: 8 })
    ;(SiteUtilisateur.findOne as jest.Mock).mockResolvedValue({ id: 9 })
    ;(Seance.findAll as jest.Mock).mockResolvedValue([])
    const res = mockResponse()

    await SeanceController.createSeance(mockRequest({
      utilisateurRole: 'superviseur_general',
      etablissementId: 3,
      body: { coursId: 1, enseignantId: 9, classeGroupeId: 31 }
    } as any), res)

    expect(res.status).toHaveBeenCalledWith(201)
    expect(res.send).toHaveBeenCalledWith(expect.objectContaining({ etablissementId: 3 }))
  })

  it('refuses to create a schedule session without a class', async () => {
    ;(Cours.findByPk as jest.Mock).mockResolvedValue({ id: 1 })
    ;(Enseignant.findByPk as jest.Mock).mockResolvedValue({ utilisateurId: 8 })
    ;(SiteUtilisateur.findOne as jest.Mock).mockResolvedValue({ id: 9 })
    const res = mockResponse()

    await SeanceController.createSeance(mockRequest({
      utilisateurRole: 'superviseur_general',
      etablissementId: 3,
      body: { coursId: 1, enseignantId: 9 }
    } as any), res)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Une classe doit être associée à chaque séance.',
    }))
  })

  it('uses the course class when no class group is submitted', async () => {
    ;(Cours.findByPk as jest.Mock).mockResolvedValue({ id: 1, classeId: 31 })
    ;(Enseignant.findByPk as jest.Mock).mockResolvedValue({ utilisateurId: 8 })
    ;(SiteUtilisateur.findOne as jest.Mock).mockResolvedValue({ id: 9 })
    ;(Seance.findAll as jest.Mock).mockResolvedValue([])
    const res = mockResponse()

    await SeanceController.createSeance(mockRequest({
      utilisateurRole: 'superviseur_general',
      etablissementId: 3,
      body: { coursId: 1, enseignantId: 9 }
    } as any), res)

    expect(res.status).toHaveBeenCalledWith(201)
    expect(res.send).toHaveBeenCalledWith(expect.objectContaining({ classeGroupeId: 31 }))
  })
})

describe('SeanceController.updateSeance', () => {
  it('retourne 403 si APPRENANT', async () => {
    const res = mockResponse()
    await SeanceController.updateSeance(mockRequest({ utilisateurRole: 'apprenant' } as any), res)
    expect(res.status).toHaveBeenCalledWith(403)
  })
  it('retourne 404 si introuvable', async () => {
    ;(Seance.findOne as jest.Mock).mockResolvedValue(null)
    const res = mockResponse()
    await SeanceController.updateSeance(mockRequest({ utilisateurRole: 'superviseur_general', etablissementId: 3, params: { id: '999' } } as any), res)
    expect(res.status).toHaveBeenCalledWith(404)
  })
  it('met à jour et retourne 200', async () => {
    const up = jest.fn().mockResolvedValue({})
    ;(Cours.findByPk as jest.Mock).mockResolvedValue({ id: 12, etablissementId: null })
    ;(Enseignant.findByPk as jest.Mock).mockResolvedValue({ utilisateurId: 8 })
    ;(SiteUtilisateur.findOne as jest.Mock).mockResolvedValue({ id: 9 })
    ;(Seance.findOne as jest.Mock).mockResolvedValue({ id: 1, etablissementId: 3, coursId: 12, enseignantId: 9, update: up })
    ;(Seance.findAll as jest.Mock).mockResolvedValue([])
    const res = mockResponse()
    await SeanceController.updateSeance(mockRequest({ utilisateurRole: 'superviseur_general', etablissementId: 3, params: { id: '1' }, body: { coursId: 12, enseignantId: 9, classeGroupeId: 31 } } as any), res)
    expect(up).toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(200)
  })
})

describe('SeanceController.deleteSeance', () => {
  it('retourne 403 si APPRENANT', async () => {
    const res = mockResponse()
    await SeanceController.deleteSeance(mockRequest({ utilisateurRole: 'apprenant' } as any), res)
    expect(res.status).toHaveBeenCalledWith(403)
  })
  it('retourne 404 si introuvable', async () => {
    ;(Seance.findOne as jest.Mock).mockResolvedValue(null)
    const res = mockResponse()
    await SeanceController.deleteSeance(mockRequest({ utilisateurRole: 'superviseur_general', etablissementId: 3, params: { id: '999' } } as any), res)
    expect(res.status).toHaveBeenCalledWith(404)
  })
  it('supprime et retourne 200', async () => {
    const d = jest.fn().mockResolvedValue(undefined)
    ;(Seance.findOne as jest.Mock).mockResolvedValue({ id: 1, destroy: d })
    const res = mockResponse()
    await SeanceController.deleteSeance(mockRequest({ utilisateurRole: 'superviseur_general', etablissementId: 3, params: { id: '1' } } as any), res)
    expect(d).toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(200)
  })
})

describe('SeanceController.getPlanning', () => {
  it('limits teacher agenda to the active site', async () => {
    ;(Enseignant.findOne as jest.Mock).mockResolvedValue({ id: 12 })
    ;(Seance.findAll as jest.Mock).mockResolvedValue([])
    const res = mockResponse()

    await SeanceController.getPlanning(mockRequest({
      utilisateurRole: 'enseignant',
      utilisateurId: 42,
      etablissementId: 3,
      query: { semaineDebut: '2026-03-02', semaineFin: '2026-03-08' },
    } as any), res)

    expect(Seance.findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        enseignantId: 12,
        etablissementId: 3,
        publieeLe: expect.objectContaining({ [require('sequelize').Op.ne]: null }),
      }),
    }))
  })

  it('loads the selected site agenda only for sites assigned to the supervisor', async () => {
    ;(Etablissement.findOne as jest.Mock).mockResolvedValue({ id: 4 })
    ;(SiteUtilisateur.findOne as jest.Mock).mockResolvedValue({ id: 12 })
    ;(Seance.findAll as jest.Mock).mockResolvedValue([])
    const res = mockResponse()

    await SeanceController.getPlanning(mockRequest({
      utilisateurRole: 'superviseur_general',
      utilisateurId: 42,
      etablissementId: 3,
      query: {
        semaineDebut: '2026-03-02',
        semaineFin: '2026-03-08',
        etablissementId: '4',
      },
    } as any), res)

    expect(Seance.findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ etablissementId: 4 }),
    }))
    expect(SiteUtilisateur.findOne).toHaveBeenCalledWith(expect.objectContaining({
      where: { utilisateurId: 42, etablissementId: 4 },
    }))
  })
})

describe('SeanceController.getRetardsEnseignants', () => {
  it('limite les alertes au site actif', async () => {
    ;(Seance.findAll as jest.Mock).mockResolvedValue([])
    ;(SeancePointage.findAll as jest.Mock).mockResolvedValue([])
    ;(Pointage.findAll as jest.Mock).mockResolvedValue([])
    const res = mockResponse()

    await SeanceController.getRetardsEnseignants(mockRequest({ etablissementId: 3 }), res)

    expect(Seance.findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ etablissementId: 3 }),
    }))
  })

  it('utilise le pointage de séance en priorité', async () => {
    ;(Seance.findAll as jest.Mock).mockResolvedValue([{
      id: 7,
      heureDebut: '09:00:00',
      heureFin: '10:00:00',
      cours: { intitule: 'Algorithmique' },
      enseignant: { utilisateur: { id: 42 } },
    }])
    ;(SeancePointage.findAll as jest.Mock).mockResolvedValue([
      { seanceId: 7, heureDebutReelle: '09:15:00' },
    ])
    ;(Pointage.findAll as jest.Mock).mockResolvedValue([])
    const res = mockResponse()

    await SeanceController.getRetardsEnseignants(mockRequest(), res)

    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.json).toHaveBeenCalledWith([
      expect.objectContaining({
        seanceId: 7,
        heureArrivee: '09:15:00',
        sourcePointage: 'seance',
        statut: 'en_retard',
      }),
    ])
  })

  it('retombe sur le pointage QR quand la séance n a pas été pointée', async () => {
    ;(Seance.findAll as jest.Mock).mockResolvedValue([{
      id: 8,
      heureDebut: '09:00:00',
      heureFin: '10:00:00',
      cours: { intitule: 'Physique' },
      enseignant: { utilisateur: { id: 43 } },
    }])
    ;(SeancePointage.findAll as jest.Mock).mockResolvedValue([])
    ;(Pointage.findAll as jest.Mock).mockResolvedValue([
      { utilisateurId: 43, heureArrivee: '08:50:00' },
    ])
    const res = mockResponse()

    await SeanceController.getRetardsEnseignants(mockRequest(), res)

    expect(res.json).toHaveBeenCalledWith([])
  })
})

describe('SeanceController.publierEmploiDuTemps', () => {
  it('does not allow direct publication before director approval', async () => {
    const res = mockResponse()

    await SeanceController.publierEmploiDuTemps(mockRequest({
      utilisateurRole: 'superviseur_general',
      etablissementId: 3,
    } as any), res)

    expect(res.status).toHaveBeenCalledWith(409)
    expect(Seance.findAll).not.toHaveBeenCalled()
    expect(Seance.update).not.toHaveBeenCalled()
  })

  it('submits the current site timetable for director approval', async () => {
    ;(Seance.findAll as jest.Mock).mockResolvedValue([{
      id: 3,
      titre: 'Mathématiques',
      jourSemaine: '1',
      salle: 'A101',
      dateDebut: '2026-12-14',
      dateFin: '2027-03-15',
      heureDebut: '08:00:00',
      heureFin: '10:00:00',
      coursId: 7,
      enseignantId: 8,
    }])
    ;(ApprobationEmploiDuTemps.findOne as jest.Mock).mockResolvedValue(null)
    ;(ApprobationEmploiDuTemps.create as jest.Mock).mockResolvedValue({ id: 12, statut: 'en_attente' })
    const res = mockResponse()

    await SeanceController.soumettreEmploiDuTemps(mockRequest({
      utilisateurRole: 'superviseur_general',
      utilisateurId: 10,
      etablissementId: 3,
    } as any), res)

    expect(ApprobationEmploiDuTemps.create).toHaveBeenCalledWith(expect.objectContaining({
      etablissementId: 3,
      statut: 'en_attente',
      soumisPar: 10,
    }))
    expect(res.status).toHaveBeenCalledWith(201)
  })

  it('refuses director approval if the timetable changed after submission', async () => {
    const transaction = { LOCK: { UPDATE: 'UPDATE' } }
    const sequelize = DatabaseConnection.getInstance().sequelize as any
    sequelize.transaction = jest.fn(async (callback: (value: any) => Promise<any>) => callback(transaction))
    const approval = {
      id: 12,
      etablissementId: 3,
      statut: 'en_attente',
      empreintePlanning: 'stale-fingerprint',
      update: jest.fn().mockResolvedValue(undefined),
    }
    ;(ApprobationEmploiDuTemps.findByPk as jest.Mock).mockResolvedValue(approval)
    ;(Seance.findAll as jest.Mock).mockResolvedValue([{
      id: 3,
      titre: 'Mathématiques',
      jourSemaine: '1',
      salle: 'A101',
      dateDebut: '2026-12-14',
      dateFin: '2027-03-15',
      heureDebut: '08:00:00',
      heureFin: '10:00:00',
      coursId: 7,
      enseignantId: 8,
    }])
    const res = mockResponse()

    await SeanceController.approuverEmploiDuTemps(mockRequest({
      params: { id: '12' },
      body: {},
      utilisateurRole: 'institution',
      utilisateurId: 2,
      etablissementId: 3,
    } as any), res)

    expect(approval.update).toHaveBeenCalledWith(expect.objectContaining({ statut: 'obsolet' }), { transaction })
    expect(Seance.update).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(409)
  })

  it.each([
    ['director', 'institution'],
    ['administrator', 'admin'],
  ])('publishes the timetable automatically when the %s approves the unchanged submission', async (_actor, utilisateurRole) => {
    const transaction = { LOCK: { UPDATE: 'UPDATE' } }
    const sequelize = DatabaseConnection.getInstance().sequelize as any
    sequelize.transaction = jest.fn(async (callback: (value: any) => Promise<any>) => callback(transaction))
    const seance = {
      id: 3,
      titre: 'Mathématiques',
      jourSemaine: '1',
      salle: 'A101',
      dateDebut: '2026-12-14',
      dateFin: '2027-03-15',
      heureDebut: '08:00:00',
      heureFin: '10:00:00',
      description: null,
      coursId: 7,
      enseignantId: 8,
      salleDeClasseId: null,
      regime: null,
      creneauId: null,
      classeGroupeId: null,
      niveauEtudeId: null,
      parcoursId: null,
      anneeAcademiqueId: null,
      semestreAcademiqueId: null,
    }
    const empreinte = createHash('sha256').update(JSON.stringify([seance])).digest('hex')
    const approval = {
      id: 12,
      etablissementId: 3,
      statut: 'en_attente',
      empreintePlanning: empreinte,
      update: jest.fn().mockResolvedValue(undefined),
    }
    ;(ApprobationEmploiDuTemps.findByPk as jest.Mock).mockResolvedValue(approval)
    ;(Seance.findAll as jest.Mock).mockImplementation((options: any) =>
      Promise.resolve(options.attributes ? [seance] : [])
    )
    const res = mockResponse()

    await SeanceController.approuverEmploiDuTemps(mockRequest({
      params: { id: '12' },
      body: {},
      utilisateurRole,
      utilisateurId: 2,
      etablissementId: 3,
    } as any), res)

    expect(Seance.update).toHaveBeenCalledWith(
      { publieeLe: expect.any(Date) },
      expect.objectContaining({ where: { etablissementId: 3 }, transaction }),
    )
    expect(approval.update).toHaveBeenCalledWith(expect.objectContaining({
      statut: 'publie',
      traitePar: 2,
    }), { transaction })
    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      message: "Emploi du temps approuvé et publié automatiquement.",
    }))
  })

  it('notifies the site scheduling supervisor in-app and by email after publication', async () => {
    const transaction = { LOCK: { UPDATE: 'UPDATE' } }
    const sequelize = DatabaseConnection.getInstance().sequelize as any
    sequelize.transaction = jest.fn(async (callback: (value: any) => Promise<any>) => callback(transaction))
    const seance = {
      id: 3,
      titre: 'Mathématiques',
      jourSemaine: '1',
      salle: 'A101',
      dateDebut: '2026-12-14',
      dateFin: '2027-03-15',
      heureDebut: '08:00:00',
      heureFin: '10:00:00',
      description: null,
      coursId: 7,
      enseignantId: 8,
      salleDeClasseId: null,
      regime: null,
      creneauId: null,
      classeGroupeId: null,
      niveauEtudeId: null,
      parcoursId: null,
      anneeAcademiqueId: null,
      semestreAcademiqueId: null,
    }
    const empreinte = createHash('sha256').update(JSON.stringify([seance])).digest('hex')
    const approval = {
      id: 12,
      etablissementId: 3,
      soumisPar: 10,
      statut: 'en_attente',
      empreintePlanning: empreinte,
      update: jest.fn().mockResolvedValue(undefined),
    }
    ;(ApprobationEmploiDuTemps.findByPk as jest.Mock).mockResolvedValue(approval)
    ;(Seance.findAll as jest.Mock).mockImplementation((options: any) =>
      Promise.resolve(options.attributes ? [seance] : [])
    )
    ;(SiteUtilisateur.findAll as jest.Mock).mockResolvedValue([{ utilisateurId: 10 }])
    ;(Utilisateur.findAll as jest.Mock).mockResolvedValue([{
      id: 10,
      prenoms: 'Seydou',
      nom: 'Diallo',
      email: 'sg@example.com',
    }])
    const res = mockResponse()

    await SeanceController.approuverEmploiDuTemps(mockRequest({
      params: { id: '12' },
      body: {},
      utilisateurRole: 'institution',
      utilisateurId: 2,
      etablissementId: 3,
    } as any), res)

    expect(NotificationHelper.envoyerNotification).toHaveBeenCalledWith(
      10,
      'edt_publie',
      'Emploi du temps publié',
      "L'emploi du temps de votre site a été approuvé et publié. Consultez le planning dans le pôle Direction.",
      '/direction/emplois-du-temps',
    )
    expect(mockSender.sendMail).toHaveBeenCalledWith(expect.objectContaining({
      to: 'sg@example.com',
      subject: 'ESA ECOLE : emploi du temps publié',
    }))
    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      notifications: expect.objectContaining({
        superviseursCibles: 1,
        superviseursNotifies: 1,
        emailsSuperviseursEnvoyes: 1,
      }),
    }))
  })

  it('allows an administrator to request corrections on a pending timetable', async () => {
    const transaction = { LOCK: { UPDATE: 'UPDATE' } }
    const sequelize = DatabaseConnection.getInstance().sequelize as any
    sequelize.transaction = jest.fn(async (callback: (value: any) => Promise<any>) => callback(transaction))
    const approval = {
      id: 12,
      etablissementId: 3,
      statut: 'en_attente',
      update: jest.fn().mockResolvedValue(undefined),
    }
    ;(ApprobationEmploiDuTemps.findByPk as jest.Mock).mockResolvedValue(approval)
    const res = mockResponse()

    await SeanceController.demanderCorrectionEmploiDuTemps(mockRequest({
      params: { id: '12' },
      body: { commentaire: 'Corriger les horaires du samedi.' },
      utilisateurRole: 'admin',
      utilisateurId: 7,
      etablissementId: 3,
    } as any), res)

    expect(approval.update).toHaveBeenCalledWith(expect.objectContaining({
      statut: 'a_corriger',
      traitePar: 7,
      commentaire: 'Corriger les horaires du samedi.',
    }), { transaction })
    expect(res.status).toHaveBeenCalledWith(200)
  })

  it('does not allow the scheduling supervisor to decide a pending timetable', async () => {
    const res = mockResponse()

    await SeanceController.approuverEmploiDuTemps(mockRequest({
      params: { id: '12' },
      body: {},
      utilisateurRole: 'superviseur_general',
      etablissementId: 3,
    } as any), res)

    expect(res.status).toHaveBeenCalledWith(403)
  })
})
