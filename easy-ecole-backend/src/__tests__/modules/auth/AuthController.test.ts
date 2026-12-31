import { mockRequest, mockResponse } from '../../helpers/express-mocks'
import AuthController from '../../../modules/auth/controllers/AuthController'
import { RolesUtilisateur } from '../../../core/enums/RolesUtilisateur'

jest.mock('jsonwebtoken', () => ({
  sign: jest.fn(),
  verify: jest.fn(),
}))

jest.mock('bcrypt', () => ({
  compareSync: jest.fn(),
  hash: jest.fn(),
  hashSync: jest.fn(),
}))

jest.mock('qrcode', () => ({
  __esModule: true,
  default: { toFile: jest.fn().mockResolvedValue(undefined) },
}))

const mockUtilSave = jest.fn()
const mockUtilUpdate = jest.fn()

jest.mock('../../../modules/auth/models/Utilisateur', () => {
  const MockUtilisateur: any = jest.fn(() => ({
    save: mockUtilSave,
    update: mockUtilUpdate,
  }))
  MockUtilisateur.findOne = jest.fn()
  MockUtilisateur.findAll = jest.fn()
  return { Utilisateur: MockUtilisateur }
})

jest.mock('../../../modules/auth/models/Enseignant', () => ({
  Enseignant: { create: jest.fn(), count: jest.fn() },
}))

jest.mock('../../../modules/auth/services/PersonnelMatriculeService', () => ({
  PersonnelMatriculeService: {
    generer: jest.fn().mockResolvedValue('ESA-GEN-SIE-0001'),
    reserver: jest.fn().mockResolvedValue(undefined),
  },
}))

jest.mock('../../../modules/etablissement/models/Etablissement', () => ({
  Etablissement: { findByPk: jest.fn(), findOne: jest.fn() },
}))

jest.mock('../../../modules/auth/models/SiteUtilisateur', () => ({
  SiteUtilisateur: { findOrCreate: jest.fn(), findOne: jest.fn() },
}))

jest.mock('../../../modules/inscription/services/EtudiantUploadStorageService', () => ({
  EtudiantUploadStorageService: {
    renameUploadedStudentPhoto: jest.fn((file: Express.Multer.File) => {
      const previousFilename = file.filename
      const previousPath = file.path
      file.filename = 'PHOTO_NOM_PRENOM_MATRICULE.jpg'
      file.path = '/uploads/PHOTO_NOM_PRENOM_MATRICULE.jpg'
      return { filename: file.filename, previousFilename, previousPath }
    }),
    restoreUploadedStudentPhoto: jest.fn(),
    resolveTreeFolders: jest.fn().mockResolvedValue(['2026-2027', 'Site']),
    copyLegacyStudentPhoto: jest.fn().mockReturnValue('uploads/student-photo.jpg'),
  },
}))

jest.mock('../../../core/helpers/EmailSender', () => ({
  EmailSender: {
    getInstance: jest.fn().mockReturnValue({
      sendMessageInscriptionEnseignant: jest.fn(),
      sendEmailConfirmLink: jest.fn().mockResolvedValue(undefined),
      sendPasswordResetLink: jest.fn().mockResolvedValue(undefined),
    }),
  },
}))

jest.mock('../../../core/helpers/IDGenerator', () => ({
  IDGenerator: {
    getInstance: jest.fn().mockReturnValue({
      generateMotDePasseUtilisateur: jest.fn().mockReturnValue('TempPass123!'),
    }),
    deriveEtablissementCode: jest.fn().mockReturnValue('ESA'),
    deriveSiteCode: jest.fn().mockReturnValue('SIE'),
    deriveMatiereCode: jest.fn().mockReturnValue('GEN'),
    generateMatricule: jest.fn().mockReturnValue('ESA-GEN-SIE-0001'),
  },
}))

const jwt = require('jsonwebtoken')
const bcrypt = require('bcrypt')
const { Utilisateur } = require('../../../modules/auth/models/Utilisateur')
const { Enseignant } = require('../../../modules/auth/models/Enseignant')
const { SiteUtilisateur } = require('../../../modules/auth/models/SiteUtilisateur')
const { Etablissement } = require('../../../modules/etablissement/models/Etablissement')
const { EtudiantUploadStorageService } = require('../../../modules/inscription/services/EtudiantUploadStorageService')
beforeEach(() => {
  jest.clearAllMocks()
  ;(Utilisateur.findAll as jest.Mock).mockResolvedValue([])
})

describe('AuthController.getEmailConfirmationToken', () => {
  it('génère un token JWT avec id et email', () => {
    ;(jwt.sign as jest.Mock).mockReturnValue('mocked-token')

    const token = AuthController.getEmailConfirmationToken('123', 'test@test.com')

    expect(jwt.sign).toHaveBeenCalledWith(
      expect.objectContaining({
        exp: expect.any(Number),
        data: { id: '123', email: 'test@test.com' },
      }),
      expect.any(String)
    )
    expect(token).toBe('mocked-token')
  })
})

describe('AuthController.login', () => {
  it('retourne 404 si utilisateur introuvable', async () => {
    const req = mockRequest({ body: { email: 'inconnu@test.com', motDePasse: 'pass' } })
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue(null)

    await AuthController.login(req, res)

    expect(res.status).toHaveBeenCalledWith(404)
    expect(res.json).toHaveBeenCalledWith({ message: 'Utilisateur non trouvé' })
  })

  it('refuse la connexion par mot de passe si le compte est désactivé', async () => {
    const req = mockRequest({ body: { email: 'test@test.com', motDePasse: 'correct' } })
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue({
      id: 1,
      motDePasse: 'hashed',
      email: 'test@test.com',
      identifiant: 'user1',
      role: 'apprenant',
      compteActif: false,
    })

    await AuthController.login(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(bcrypt.compareSync).not.toHaveBeenCalled()
    expect(jwt.sign).not.toHaveBeenCalled()
  })

  it('retourne 400 si mot de passe incorrect', async () => {
    const req = mockRequest({ body: { email: 'test@test.com', motDePasse: 'wrong' } })
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue({ id: 1, motDePasse: 'hashed', email: 'test@test.com', identifiant: 'user1', role: 'apprenant' })
    ;(bcrypt.compareSync as jest.Mock).mockReturnValue(false)

    await AuthController.login(req, res)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ message: 'Identifiants incorrects' })
  })

  it('retourne 200 avec un jeton si identifiants valides', async () => {
    const req = mockRequest({ body: { email: 'test@test.com', motDePasse: 'correct' } })
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue({ id: 1, motDePasse: 'hashed', email: 'test@test.com', identifiant: 'user1', role: 'apprenant' })
    ;(bcrypt.compareSync as jest.Mock).mockReturnValue(true)
    const jwt = require('jsonwebtoken')
    ;(jwt.sign as jest.Mock).mockReturnValue('mocked-token')

    await AuthController.login(req, res)

    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.json).toHaveBeenCalledWith({
      otpRequired: false,
      token: 'mocked-token',
    })
  })

  it('retourne 500 en cas d\'erreur', async () => {
    const req = mockRequest({ body: { email: 'test@test.com', motDePasse: 'pass' } })
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockRejectedValue(new Error('DB error'))

    await AuthController.login(req, res)

    expect(res.status).toHaveBeenCalledWith(500)
  })
})

describe('AuthController.register', () => {
  it('propose des identifiants normalisés et ajoute un chiffre en cas de doublon', async () => {
    const req = mockRequest({ body: { nom: 'Dœ', prenoms: 'Élodie' } })
    const res = mockResponse()
    ;(Utilisateur.findAll as jest.Mock).mockResolvedValue([{ identifiant: 'elodie.doe' }])

    await AuthController.getIdentifiantSuggestions(req, res)

    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.json).toHaveBeenCalledWith({
      suggestions: ['elodie.doe1', 'elodie.doe2', 'elodie.doe3']
    })
  })

  it('retourne 400 si identifiant ou email manquant', async () => {
    const req = mockRequest({ body: { nom: 'Test' } })
    const res = mockResponse()

    await AuthController.register(req, res)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ emptyField: true })
  })

  it('retourne 400 si email déjà utilisé', async () => {
    const req = mockRequest({ body: { identifiant: 'newuser', email: 'existing@test.com', nom: 'Test', prenoms: 'User', motDePasse: 'pass123' } })
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue({ id: 1 })

    await AuthController.register(req, res)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ emailAlreadyUsed: true }))
  })

  it('crée un utilisateur et retourne 201', async () => {
    const req = mockRequest({ body: { identifiant: 'user.test', email: 'new@test.com', nom: 'Test', prenoms: 'User', motDePasse: 'pass123', contact: '123456' } })
    const res = mockResponse()
    ;(jwt.sign as jest.Mock).mockReturnValue('mocked-token')
    ;(Utilisateur.findOne as jest.Mock).mockImplementation(({ where }: any) => {
      return Reflect.ownKeys(where).some((key) => typeof key === 'symbol') ? { id: 2 } : null
    })
    ;(bcrypt.hash as jest.Mock).mockResolvedValue('hashed-temp-pass')
    mockUtilSave.mockResolvedValue({ id: 1, identifiant: 'newuser', email: 'new@test.com' })

    await AuthController.register(req, res)

    expect(bcrypt.hash).toHaveBeenCalledWith('pass123', 12)
    expect(mockUtilSave).toHaveBeenCalled()
    expect(Utilisateur.findOne).toHaveBeenCalledTimes(2)
    expect(res.status).toHaveBeenCalledWith(201)
    expect(res.json).toHaveBeenCalledWith({
      otpRequired: false,
      token: 'mocked-token',
    })
  })

  it('refuse un identifiant saisi librement qui ne fait pas partie des propositions', async () => {
    const req = mockRequest({ body: { identifiant: 'custom-user', email: 'new@test.com', nom: 'Test', prenoms: 'User', motDePasse: 'pass123' } })
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue(null)

    await AuthController.register(req, res)

    expect(mockUtilSave).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({
      identifiantSuggestionRequired: true,
      identifiantSuggestions: ['user.test', 'user.test1', 'user.test2']
    })
  })

  it('retourne 400 si la sauvegarde échoue', async () => {
    const req = mockRequest({ body: { identifiant: 'user.test', email: 'new@test.com', nom: 'Test', prenoms: 'User', motDePasse: 'pass123' } })
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue(null)
    mockUtilSave.mockRejectedValue(new Error('Save error'))

    await AuthController.register(req, res)

    expect(res.status).toHaveBeenCalledWith(400)
  })
})

describe('AuthController.registerEnseignant', () => {
  it('retourne 400 si champs requis manquants', async () => {
    const req = mockRequest({ body: { utilisateur: { nom: 'Test' } } })
    const res = mockResponse()

    await AuthController.registerEnseignant(req, res)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ emptyField: true })
  })

  it('crée un enseignant et retourne 201', async () => {
    const req = mockRequest({
      etablissementId: 4,
      utilisateurRole: RolesUtilisateur.ADMIN,
      body: {
        utilisateur: { identifiant: 'teacher1', email: 'teacher@test.com', nom: 'Jean', prenoms: 'Dupont', contact: '123456' },
        numeroCompteBancaire: '001234567890',
      },
    })
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue(null)
    ;(Enseignant.count as jest.Mock).mockResolvedValue(0)
    ;(Enseignant.create as jest.Mock).mockResolvedValue({ id: 1, utilisateurId: 1, matricule: 'ESA-GEN-SIE-0001', update: jest.fn().mockResolvedValue(undefined) })
    ;(Etablissement.findOne as jest.Mock).mockResolvedValue({ id: 4 })
    ;(bcrypt.hashSync as jest.Mock).mockReturnValue('hashed-temp-pass')
    mockUtilSave.mockResolvedValue({ id: 1 })

    await AuthController.registerEnseignant(req, res)

    expect(mockUtilSave).toHaveBeenCalled()
    expect(Enseignant.create).toHaveBeenCalledWith(expect.objectContaining({
      utilisateurId: 1,
      matricule: 'ESA-GEN-SIE-0001',
      numeroCompteBancaire: '001234567890',
    }))
    expect(SiteUtilisateur.findOrCreate).toHaveBeenCalledWith(expect.objectContaining({
      where: { utilisateurId: 1, etablissementId: 4 },
    }))
    expect(res.status).toHaveBeenCalledWith(201)
    expect(res.send).toHaveBeenCalledWith(expect.objectContaining({ success: true, matricule: 'ESA-GEN-SIE-0001' }))
  })

  it('refuse la création d’un enseignant sans site actif', async () => {
    const req = mockRequest({
      body: {
        utilisateur: { identifiant: 'teacher2', email: 'teacher2@test.com', nom: 'Jean', prenoms: 'Martin' },
      },
    })
    const res = mockResponse()

    await AuthController.registerEnseignant(req, res)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(mockUtilSave).not.toHaveBeenCalled()
  })

  it('accepts a selected site assigned to an institution even when no active site is in the token', async () => {
    const req = mockRequest({
      utilisateurId: 9,
      utilisateurRole: RolesUtilisateur.INSTITUTION,
      body: {
        etablissementId: 5,
        utilisateur: { identifiant: 'teacher3', email: 'teacher3@test.com', nom: 'Jean', prenoms: 'Martin', contact: '123456' },
      },
    })
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue(null)
    ;(Enseignant.count as jest.Mock).mockResolvedValue(0)
    ;(Enseignant.create as jest.Mock).mockResolvedValue({ id: 2, utilisateurId: 2, matricule: 'ESA-GEN-SIE-0002', update: jest.fn().mockResolvedValue(undefined) })
    ;(Etablissement.findOne as jest.Mock).mockResolvedValue({ id: 5 })
    ;(SiteUtilisateur.findOne as jest.Mock).mockResolvedValue({ id: 3 })
    ;(bcrypt.hashSync as jest.Mock).mockReturnValue('hashed-temp-pass')
    mockUtilSave.mockResolvedValue({ id: 2 })

    await AuthController.registerEnseignant(req, res)

    expect(SiteUtilisateur.findOne).toHaveBeenCalledWith(expect.objectContaining({
      where: { utilisateurId: 9, etablissementId: 5 },
    }))
    expect(SiteUtilisateur.findOrCreate).toHaveBeenCalledWith(expect.objectContaining({
      where: { utilisateurId: 2, etablissementId: 5 },
    }))
    expect(res.status).toHaveBeenCalledWith(201)
  })

  it('rejects a selected site not assigned to the institution', async () => {
    const req = mockRequest({
      utilisateurId: 9,
      utilisateurRole: RolesUtilisateur.INSTITUTION,
      body: {
        etablissementId: 5,
        utilisateur: { identifiant: 'teacher4', email: 'teacher4@test.com', nom: 'Jean', prenoms: 'Martin' },
      },
    })
    const res = mockResponse()
    ;(Etablissement.findOne as jest.Mock).mockResolvedValue({ id: 5 })
    ;(SiteUtilisateur.findOne as jest.Mock).mockResolvedValue(null)

    await AuthController.registerEnseignant(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(mockUtilSave).not.toHaveBeenCalled()
  })
})

describe('AuthController.emailConfirm', () => {
  it('retourne 400 si token invalide', async () => {
    const req = mockRequest({ query: { token: 'bad-token' } })
    const res = mockResponse()
    ;(jwt.verify as jest.Mock).mockImplementation(() => { throw new Error('invalid') })

    await AuthController.emailConfirm(req, res)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ success: false, message: 'Token invalide ou expiré' })
  })

  it('confirme l\'email si token valide', async () => {
    const req = mockRequest({ query: { token: 'valid-token' } })
    const res = mockResponse()
    ;(jwt.verify as jest.Mock).mockReturnValue({ data: { id: '1', email: 'test@test.com' } })
    mockUtilUpdate.mockResolvedValue({})
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue({ id: 1, dateVerificationEmail: undefined, update: mockUtilUpdate })

    await AuthController.emailConfirm(req, res)

    expect(mockUtilUpdate).toHaveBeenCalledWith({ dateVerificationEmail: expect.any(Date) })
    expect(res.sendStatus).toHaveBeenCalledWith(200)
  })
})

describe('AuthController.sendPasswordResetLink', () => {
  it('retourne 400 si email ou redirectTo manquant', async () => {
    const req = mockRequest({ query: {} })
    const res = mockResponse()

    await AuthController.sendPasswordResetLink(req, res)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ success: false })
  })

  it('retourne 404 si utilisateur introuvable', async () => {
    const req = mockRequest({ query: { email: 'inconnu@test.com', redirectTo: 'http://example.com' } })
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue(null)

    await AuthController.sendPasswordResetLink(req, res)

    expect(res.status).toHaveBeenCalledWith(404)
  })

  it('retourne 400 si email non vérifié', async () => {
    const req = mockRequest({ query: { email: 'test@test.com', redirectTo: 'http://example.com' } })
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue({ id: 1, email: 'test@test.com', identifiant: 'user1', dateVerificationEmail: undefined })

    await AuthController.sendPasswordResetLink(req, res)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ success: false, message: 'Email non vérifié' })
  })

  it('envoie le lien si email vérifié', async () => {
    const req = mockRequest({ query: { email: 'test@test.com', redirectTo: 'http://example.com' } })
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue({ id: 1, email: 'test@test.com', identifiant: 'user1', dateVerificationEmail: new Date() })
    ;(jwt.sign as jest.Mock).mockReturnValue('reset-token')

    await AuthController.sendPasswordResetLink(req, res)

    expect(res.sendStatus).toHaveBeenCalledWith(200)
  })
})

describe('AuthController.passwordReset', () => {
  it('retourne 400 si ancien mot de passe incorrect', async () => {
    const req = mockRequest({ body: { oldPassword: 'wrong', password: 'newpass' } })
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue({ id: 1, motDePasse: 'hashed-old' })
    ;(bcrypt.compareSync as jest.Mock).mockReturnValue(false)

    await AuthController.passwordReset(req, res)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ passwordWrong: true })
  })

  it('met à jour le mot de passe si ancien correct', async () => {
    const req = mockRequest({ body: { oldPassword: 'correct', password: 'newpass' } })
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue({ id: 1, motDePasse: 'hashed-old', update: mockUtilUpdate })
    ;(bcrypt.compareSync as jest.Mock).mockReturnValue(true)
    ;(bcrypt.hashSync as jest.Mock).mockReturnValue('hashed-new')
    mockUtilUpdate.mockResolvedValue({})

    await AuthController.passwordReset(req, res)

    expect(mockUtilUpdate).toHaveBeenCalledWith({ motDePasse: 'hashed-new' })
    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.json).toHaveBeenCalledWith({ success: true })
  })

  it('retourne 404 si utilisateur introuvable', async () => {
    const req = mockRequest({ body: { oldPassword: 'correct', password: 'newpass' } })
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue(null)

    await AuthController.passwordReset(req, res)

    expect(res.status).toHaveBeenCalledWith(404)
  })
})

describe('AuthController.passwordResetWithToken', () => {
  it('retourne 400 si token ou motDePasse manquant', async () => {
    const req = mockRequest({ body: {} })
    const res = mockResponse()

    await AuthController.passwordResetWithToken(req, res)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ success: false, message: 'Token et mot de passe requis' })
  })

  it('retourne 400 si token invalide', async () => {
    const req = mockRequest({ body: { token: 'bad', motDePasse: 'newpass' } })
    const res = mockResponse()
    ;(jwt.verify as jest.Mock).mockImplementation(() => { throw new Error('invalid') })

    await AuthController.passwordResetWithToken(req, res)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ success: false, message: 'Token invalide ou expiré' })
  })

  it('réinitialise le mot de passe avec token valide', async () => {
    const req = mockRequest({ body: { token: 'valid', motDePasse: 'newpass' } })
    const res = mockResponse()
    ;(jwt.verify as jest.Mock).mockReturnValue({ data: { email: 'test@test.com' } })
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue({ id: 1, update: mockUtilUpdate })
    ;(bcrypt.hashSync as jest.Mock).mockReturnValue('hashed-new')
    mockUtilUpdate.mockResolvedValue({})

    await AuthController.passwordResetWithToken(req, res)

    expect(mockUtilUpdate).toHaveBeenCalledWith({ motDePasse: 'hashed-new' })
    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.json).toHaveBeenCalledWith({ success: true, message: 'Mot de passe réinitialisé' })
  })
})

describe('AuthController.updateProfile', () => {
  it('retourne 403 si ADMIN', async () => {
    const req = mockRequest({ utilisateurRole: 'admin' } as any)
    const res = mockResponse()

    await AuthController.updateProfile(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
  })

  it('retourne 400 si aucun fichier fourni', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant', utilisateurId: 1, files: {} } as any)
    const res = mockResponse()

    await AuthController.updateProfile(req, res)

    expect(res.status).toHaveBeenCalledWith(400)
  })

  it('retourne 404 si utilisateur introuvable', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant', utilisateurId: 1, files: { profile: [{ filename: 'photo.jpg' }] } } as any)
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue(null)

    await AuthController.updateProfile(req, res)

    expect(res.status).toHaveBeenCalledWith(404)
  })

  it('met à jour la photo de profil', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant', utilisateurId: 1, files: { profile: [{ filename: 'photo.jpg' }] } } as any)
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue({ id: 1, update: mockUtilUpdate })
    mockUtilUpdate.mockResolvedValue({})

    await AuthController.updateProfile(req, res)

    expect(mockUtilUpdate).toHaveBeenCalledWith({ photoDeProfil: 'photo.jpg' })
    expect(res.status).toHaveBeenCalledWith(200)
  })

  it('renomme la photo de profil d’un apprenant avant de l’enregistrer', async () => {
    const profile = {
      filename: 'a1b2c3.jpg',
      path: '/uploads/a1b2c3.jpg',
      originalname: 'photo.jpg',
    } as Express.Multer.File
    const utilisateur = {
      id: 1,
      nom: 'Nom',
      prenoms: 'Prenom',
      identifiant: 'MATRICULE',
      role: RolesUtilisateur.APPRENANT,
      etablissementId: 2,
      update: mockUtilUpdate,
    }
    const req = mockRequest({
      utilisateurRole: 'apprenant',
      utilisateurId: 1,
      files: { profile: [profile] },
    } as any)
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue(utilisateur)
    mockUtilUpdate.mockResolvedValue({})

    await AuthController.updateProfile(req, res)

    expect(EtudiantUploadStorageService.renameUploadedStudentPhoto).toHaveBeenCalledWith(
      profile,
      { id: 1, nom: 'Nom', prenoms: 'Prenom', matricule: 'MATRICULE' },
    )
    expect(mockUtilUpdate).toHaveBeenCalledWith({
      photoDeProfil: 'PHOTO_NOM_PRENOM_MATRICULE.jpg',
    })
    expect(EtudiantUploadStorageService.copyLegacyStudentPhoto).toHaveBeenCalled()
    expect(res.json).toHaveBeenCalledWith({ success: true })
  })
})

describe('AuthController.sendEmailConfirmLink', () => {
  it('retourne 403 si rôle non autorisé', async () => {
    const req = mockRequest({ utilisateurRole: 'institution' } as any)
    const res = mockResponse()

    await AuthController.sendEmailConfirmLink(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
  })

  it('retourne 404 si utilisateur introuvable', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant', utilisateurId: 1 } as any)
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue(null)

    await AuthController.sendEmailConfirmLink(req, res)

    expect(res.status).toHaveBeenCalledWith(404)
  })

  it('retourne 300 si email déjà vérifié', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant', utilisateurId: 1 } as any)
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue({ id: 1, dateVerificationEmail: new Date() })

    await AuthController.sendEmailConfirmLink(req, res)

    expect(res.status).toHaveBeenCalledWith(300)
  })

  it('envoie le lien de confirmation', async () => {
    const req = mockRequest({ utilisateurRole: 'apprenant', utilisateurId: 1, query: { redirectTo: 'http://example.com' } } as any)
    const res = mockResponse()
    ;(Utilisateur.findOne as jest.Mock).mockResolvedValue({ id: 1, email: 'test@test.com', identifiant: 'user1', dateVerificationEmail: undefined })

    await AuthController.sendEmailConfirmLink(req, res)

    expect(res.sendStatus).toHaveBeenCalledWith(200)
  })
})
