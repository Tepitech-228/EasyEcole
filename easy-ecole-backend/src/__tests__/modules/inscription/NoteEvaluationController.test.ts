import { mockRequest, mockResponse } from '../../helpers/express-mocks'

jest.mock('../../../modules/inscription/models/NoteEvaluation', () => ({
  NoteEvaluation: {
    findAll: jest.fn(),
    findOne: jest.fn(),
    findByPk: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    bulkCreate: jest.fn()
  }
}))

jest.mock('../../../modules/inscription/models/CoursParticipant', () => ({
  CoursParticipant: { findAll: jest.fn(), findByPk: jest.fn(), associations: { cours: 'cours' } }
}))

jest.mock('../../../modules/inscription/models/ListeNoteEvaluation', () => ({
  ListeNoteEvaluation: { findByPk: jest.fn(), associations: { cours: 'cours' } }
}))

jest.mock('../../../modules/auth/models/Enseignant', () => ({
  Enseignant: { findOne: jest.fn() }
}))

jest.mock('../../../modules/bulletins/models/AuditNote', () => ({
  AuditNote: { create: jest.fn() }
}))

jest.mock('../../../modules/inscription/models/SemestreAcademique', () => ({
  SemestreAcademique: { findOne: jest.fn() }
}))

jest.mock('../../../modules/inscription/models/Cours', () => ({
  Cours: { findByPk: jest.fn(), associations: { classe: 'classe' } }
}))

jest.mock('../../../modules/inscription/models/Ecue', () => ({
  Ecue: { findOne: jest.fn(), findAll: jest.fn() }
}))

jest.mock('../../../modules/inscription/services/SemestreAcademiqueService', () => ({
  SemestreAcademiqueService: { canWriteNotes: jest.fn(() => ({ allowed: true })) }
}))

jest.mock('../../../modules/bulletins/services/BulletinNoteRefreshService', () => ({
  BulletinNoteRefreshService: {
    actualiserBulletinsBrouillon: jest.fn().mockResolvedValue({
      brouillonsActualises: 0,
      bulletinsPubliesARegenerer: 0
    })
  }
}))

jest.mock('../../../core/helpers/DatabaseConnection', () => {
  const sequelize = { transaction: jest.fn() }
  return {
    DatabaseConnection: {
      getInstance: jest.fn(() => ({ sequelize }))
    }
  }
})

const { NoteEvaluation } = require('../../../modules/inscription/models/NoteEvaluation')
const { CoursParticipant } = require('../../../modules/inscription/models/CoursParticipant')
const { ListeNoteEvaluation } = require('../../../modules/inscription/models/ListeNoteEvaluation')
const { Enseignant } = require('../../../modules/auth/models/Enseignant')
const { AuditNote } = require('../../../modules/bulletins/models/AuditNote')
const { SemestreAcademique } = require('../../../modules/inscription/models/SemestreAcademique')
const { Cours } = require('../../../modules/inscription/models/Cours')
const { Ecue } = require('../../../modules/inscription/models/Ecue')
const { BulletinNoteRefreshService } = require('../../../modules/bulletins/services/BulletinNoteRefreshService')
const { DatabaseConnection } = require('../../../core/helpers/DatabaseConnection')
import Controller from '../../../modules/inscription/controllers/NoteEvaluationController'

const sequelize = DatabaseConnection.getInstance().sequelize

beforeEach(() => {
  jest.clearAllMocks()
})

describe('NoteEvaluationController bulk CRUD', () => {
  it('rejects invalid notes before querying or writing', async () => {
    const req = mockRequest({
      body: { listeNoteEvaluationId: 3, notes: [{ coursParticipantId: 8, note: 25 }] },
      utilisateurRole: 'enseignant',
      utilisateurId: 2
    } as any)
    const res = mockResponse()

    await Controller.bulkUpsert(req, res)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(ListeNoteEvaluation.findByPk).not.toHaveBeenCalled()
    expect(NoteEvaluation.create).not.toHaveBeenCalled()
  })

  it('refuses teachers who do not own the evaluation course', async () => {
    ListeNoteEvaluation.findByPk.mockResolvedValue({ id: 3, coursId: 5, statutGestion: 'publie' })
    Enseignant.findOne.mockResolvedValue({ id: 7 })
    Cours.findByPk.mockResolvedValue({ id: 5, enseignantId: 9 })
    Ecue.findOne.mockResolvedValue(null)
    const req = mockRequest({
      body: { listeNoteEvaluationId: 3, notes: [{ coursParticipantId: 8, note: 15 }] },
      utilisateurRole: 'enseignant',
      utilisateurId: 2,
      etablissementId: 1
    } as any)
    const res = mockResponse()

    await Controller.bulkUpsert(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(sequelize.transaction).not.toHaveBeenCalled()
  })

  it('allows a teacher assigned to an ECUE under the evaluated UE to enter notes', async () => {
    const transaction = { LOCK: { UPDATE: 'UPDATE' } }
    sequelize.transaction.mockImplementation(async (callback: (value: any) => Promise<any>) => callback(transaction))
    ListeNoteEvaluation.findByPk.mockResolvedValue({
      id: 3,
      coursId: 5,
      ecueId: 12,
      statutGestion: 'publie',
      anneeAcademiqueId: 2026,
      getCours: jest.fn().mockResolvedValue({ parcoursId: null })
    })
    Enseignant.findOne.mockResolvedValue({ id: 7 })
    Cours.findByPk.mockResolvedValue({ id: 5, enseignantId: null, etablissementId: 1 })
    Ecue.findOne.mockResolvedValue({ id: 12 })
    CoursParticipant.findByPk.mockResolvedValue({ id: 8, coursId: 5 })
    NoteEvaluation.findOne.mockResolvedValue(null)
    NoteEvaluation.create.mockResolvedValue({
      id: 11,
      note: 16,
      toJSON: () => ({ id: 11, note: 16 })
    })
    BulletinNoteRefreshService.actualiserBulletinsBrouillon.mockResolvedValue({
      brouillonsActualises: 0,
      bulletinsPubliesARegenerer: 0
    })
    const req = mockRequest({
      body: { listeNoteEvaluationId: 3, coursParticipantId: 8, note: 16 },
      utilisateurRole: 'enseignant',
      utilisateurId: 2,
      etablissementId: 1
    } as any)
    const res = mockResponse()

    await Controller.upsert(req, res)

    expect(Ecue.findOne).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 12, coursId: 5, enseignantId: 7 }
    }))
    expect(NoteEvaluation.create).toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(201)
  })

  it('allows an administrator to enter grades for a published evaluation', async () => {
    const transaction = { LOCK: { UPDATE: 'UPDATE' } }
    sequelize.transaction.mockImplementation(async (callback: (value: any) => Promise<any>) => callback(transaction))
    ListeNoteEvaluation.findByPk.mockResolvedValue({
      id: 3,
      coursId: 5,
      statutGestion: 'publie',
      anneeAcademiqueId: 2026,
      getCours: jest.fn().mockResolvedValue({ parcoursId: null })
    })
    CoursParticipant.findAll.mockResolvedValue([{ id: 8 }])
    NoteEvaluation.findAll.mockResolvedValue([])
    NoteEvaluation.create.mockResolvedValue({ id: 11, note: 16 })
    const req = mockRequest({
      body: { listeNoteEvaluationId: 3, notes: [{ coursParticipantId: 8, note: 16 }] },
      utilisateurRole: 'admin',
      utilisateurId: 2,
      etablissementId: 1
    } as any)
    const res = mockResponse()

    await Controller.bulkUpsert(req, res)

    expect(Enseignant.findOne).not.toHaveBeenCalled()
    expect(NoteEvaluation.create).toHaveBeenCalledWith(expect.objectContaining({
      listeNoteEvaluationId: 3,
      coursParticipantId: 8,
      note: 16
    }), { transaction })
    expect(res.status).toHaveBeenCalledWith(200)
  })

  it('refuses an ECUE teacher assigned to a different ECUE in the same UE', async () => {
    ListeNoteEvaluation.findByPk.mockResolvedValue({ id: 3, coursId: 5, ecueId: 12, statutGestion: 'publie' })
    Enseignant.findOne.mockResolvedValue({ id: 7 })
    Cours.findByPk.mockResolvedValue({ id: 5, enseignantId: null, etablissementId: 1 })
    Ecue.findOne.mockResolvedValue(null)
    const req = mockRequest({
      body: { listeNoteEvaluationId: 3, coursParticipantId: 8, note: 16 },
      utilisateurRole: 'enseignant',
      utilisateurId: 2,
      etablissementId: 1
    } as any)
    const res = mockResponse()

    await Controller.upsert(req, res)

    expect(Ecue.findOne).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 12, coursId: 5, enseignantId: 7 }
    }))
    expect(res.status).toHaveBeenCalledWith(403)
    expect(NoteEvaluation.create).not.toHaveBeenCalled()
  })

  it('updates existing notes instead of relying on a missing composite unique key', async () => {
    const transaction = { LOCK: { UPDATE: 'UPDATE' } }
    sequelize.transaction.mockImplementation(async (callback: (value: any) => Promise<any>) => callback(transaction))
    ListeNoteEvaluation.findByPk.mockResolvedValue({
      id: 3,
      coursId: 5,
      statutGestion: 'publie',
      anneeAcademiqueId: 2026,
      saisieBloquee: true,
      saisieBloqueeJusqua: new Date(Date.now() - 60_000),
      getCours: jest.fn().mockResolvedValue({ parcoursId: null })
    })

    Enseignant.findOne.mockResolvedValue({ id: 7 })
    Cours.findByPk.mockResolvedValue({ id: 5, enseignantId: 7, etablissementId: 1 })
    CoursParticipant.findAll.mockResolvedValue([{ id: 8 }])
    const existing = { id: 11, coursParticipantId: 8, note: 12, statut: 'brouillon', save: jest.fn().mockResolvedValue(undefined) }
    NoteEvaluation.findAll.mockResolvedValue([existing])
    AuditNote.create.mockResolvedValue({})
    const req = mockRequest({
      body: { listeNoteEvaluationId: 3, notes: [{ coursParticipantId: 8, note: 16.5 }] },
      utilisateurRole: 'enseignant',
      utilisateurId: 2,
      etablissementId: 1
    } as any)
    const res = mockResponse()

    await Controller.bulkUpsert(req, res)

    expect(existing.note).toBe(16.5)
    expect(existing.save).toHaveBeenCalledWith({ transaction })
    expect(NoteEvaluation.create).not.toHaveBeenCalled()
    expect(NoteEvaluation.bulkCreate).not.toHaveBeenCalled()
    expect(AuditNote.create).toHaveBeenCalledWith(expect.objectContaining({
      noteEvaluationId: 11,
      ancienneNote: 12,
      nouvelleNote: 16.5
    }), { transaction })
    expect(res.status).toHaveBeenCalledWith(200)
  })

  it('returns a server error rather than allowing writes when semester state cannot be read', async () => {
    ListeNoteEvaluation.findByPk.mockResolvedValue({
      id: 3,
      coursId: 5,
      statutGestion: 'publie',
      anneeAcademiqueId: 2026,
      getCours: jest.fn().mockResolvedValue({ parcoursId: 4, semestre: 'semestre1' })
    })
    Enseignant.findOne.mockResolvedValue({ id: 7 })
    Cours.findByPk.mockResolvedValue({ id: 5, enseignantId: 7, etablissementId: 1 })
    SemestreAcademique.findOne.mockRejectedValue(new Error('database unavailable'))
    const req = mockRequest({
      body: { listeNoteEvaluationId: 3, notes: [{ coursParticipantId: 8, note: 16 }] },
      utilisateurRole: 'enseignant',
      utilisateurId: 2,
      etablissementId: 1
    } as any)
    const res = mockResponse()

    await Controller.bulkUpsert(req, res)

    expect(res.status).toHaveBeenCalledWith(500)
    expect(sequelize.transaction).not.toHaveBeenCalled()
  })

  it('prevents a teacher from deleting another teacher’s draft note', async () => {
    NoteEvaluation.findByPk.mockResolvedValue({
      id: 11,
      listeNoteEvaluationId: 3,
      coursParticipantId: 8,
      note: 14,
      statut: 'brouillon',
      destroy: jest.fn()
    })
    ListeNoteEvaluation.findByPk.mockResolvedValue({ id: 3, coursId: 5, statutGestion: 'publie' })
    CoursParticipant.findByPk.mockResolvedValue({ id: 8, coursId: 5 })
    Enseignant.findOne.mockResolvedValue({ id: 7 })
    Cours.findByPk.mockResolvedValue({ id: 5, enseignantId: 9 })
    const req = mockRequest({
      params: { id: '11' },
      body: {},
      utilisateurRole: 'enseignant',
      utilisateurId: 2,
      etablissementId: 1
    } as any)
    const res = mockResponse()

    await Controller.delete(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(sequelize.transaction).not.toHaveBeenCalled()
  })
})
