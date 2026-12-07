jest.mock('../../../modules/inscription/models/DemandeInscription', () => ({
  DemandeInscription: {
    findOne: jest.fn(),
    findByPk: jest.fn(),
    associations: {
      utilisateur: {},
      parcoursChoisis: {},
      session: {},
      cours: {},
      coursChoisis: {},
      paiementsInscription: {},
      reponseInscription: {},
      dossiersDemande: {},
      preInscription: {},
    },
  },
}))

jest.mock('../../../modules/inscription/models/Bordereau', () => ({
  Bordereau: { findByPk: jest.fn() },
}))

jest.mock('../../../modules/inscription/models/ParcoursChoisi', () => ({
  ParcoursChoisi: { associations: { parcours: {} } },
}))

jest.mock('../../../modules/inscription/models/Cours', () => ({
  Cours: { findAll: jest.fn(), associations: { classe: {} } },
}))

jest.mock('../../../modules/inscription/models/DemandeInscriptionCours', () => ({
  DemandeInscriptionCours: { findAll: jest.fn(), bulkCreate: jest.fn() },
}))

jest.mock('../../../modules/inscription/models/CoursParticipant', () => ({
  CoursParticipant: { findOrCreate: jest.fn() },
}))

jest.mock('../../../modules/inscription/models/DossierEtudiant', () => ({
  DossierEtudiant: { findOne: jest.fn(), findByPk: jest.fn() },
}))

jest.mock('../../../modules/inscription/models/CursusApprenant', () => ({
  CursusApprenant: { findOrCreate: jest.fn() },
}))

jest.mock('../../../modules/inscription/models/NiveauEtude', () => ({
  NiveauEtude: { findByPk: jest.fn() },
}))

jest.mock('../../../modules/etablissement/models/Etablissement', () => ({
  Etablissement: { findByPk: jest.fn() },
}))

jest.mock('../../../modules/inscription/models/Session', () => ({
  Session: { associations: { anneeAcademique: {} } },
}))

jest.mock('../../../modules/scolarite/models/TypeDocument', () => ({
  TypeDocument: { findOrCreate: jest.fn() },
}))

jest.mock('../../../modules/inscription/services/DossierStorageService', () => ({
  DossierStorageService: {
    creerDossierEtudiant: jest.fn(),
    copierFichier: jest.fn(),
    deplacerFichier: jest.fn(),
    cheminRelatif: jest.fn(),
  },
}))

jest.mock('../../../modules/inscription/services/GenerateurCarteService', () => ({
  GenerateurCarteService: { generer: jest.fn().mockResolvedValue('created/cartes/carte-test.pdf') },
}))

jest.mock('../../../modules/ged/services/FolderAutoService', () => ({
  FolderAutoService: { creerDossierMatricule: jest.fn() },
}))

const { DemandeInscription } = require('../../../modules/inscription/models/DemandeInscription')
const { Bordereau } = require('../../../modules/inscription/models/Bordereau')
const fs = require('fs')
const { Cours } = require('../../../modules/inscription/models/Cours')
const { DemandeInscriptionCours } = require('../../../modules/inscription/models/DemandeInscriptionCours')
const { CoursParticipant } = require('../../../modules/inscription/models/CoursParticipant')
const { DossierEtudiant } = require('../../../modules/inscription/models/DossierEtudiant')
const { CursusApprenant } = require('../../../modules/inscription/models/CursusApprenant')
const { NiveauEtude } = require('../../../modules/inscription/models/NiveauEtude')
const { Etablissement } = require('../../../modules/etablissement/models/Etablissement')
const { TypeDocument } = require('../../../modules/scolarite/models/TypeDocument')
const { EtatsCoursChoisi } = require('../../../core/enums/EtatsCoursChoisi')
const { GenerateurCarteService } = require('../../../modules/inscription/services/GenerateurCarteService')
const { DossierStorageService } = require('../../../modules/inscription/services/DossierStorageService')
const { FolderAutoService } = require('../../../modules/ged/services/FolderAutoService')
import {
  BordereauDossierService,
  documentsManquantsPremiereEtape,
} from '../../../modules/inscription/services/BordereauDossierService'

describe('documentsManquantsPremiereEtape', () => {
  it('requires the uploaded bordereau but not complementary session documents', () => {
    expect(documentsManquantsPremiereEtape(
      [
        { id: 1, titre: 'Bordereau de paiement' },
        { id: 2, titre: 'Copie du diplôme' },
        { id: 3, titre: 'Relevés de notes' },
      ],
      [{ dossierId: 1 }],
    )).toEqual([])
  })

  it('reports the bordereau as missing even if complementary documents are uploaded', () => {
    expect(documentsManquantsPremiereEtape(
      [
        { id: 1, titre: 'Bordereau de paiement' },
        { id: 2, titre: 'Copie du diplôme' },
      ],
      [{ dossierId: 2 }],
    )).toEqual([1])
  })
})

describe('BordereauDossierService.finaliserAffectationPedagogique', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    Cours.findAll.mockResolvedValue([])
    NiveauEtude.findByPk.mockResolvedValue({ id: 44, libelle: 'Licence 1' })
    CursusApprenant.findOrCreate.mockRejectedValue(new Error('Arrêt du test après la création du cursus'))
  })

  describe('BordereauDossierService.creerDossierEtudiantDepuisBordereau', () => {
    beforeEach(() => {
      jest.clearAllMocks()
      DemandeInscriptionCours.findAll.mockResolvedValue([])
      Cours.findAll.mockResolvedValue([{ id: 1 }, { id: 2 }])
      DossierEtudiant.findOne.mockImplementation(({ where }: { where: Record<string, unknown> }) => {
        if (where.utilisateurId) return Promise.resolve(null)
        return Promise.reject(new Error('Arrêt après le rattachement anticipé des UE'))
      })
      NiveauEtude.findByPk.mockResolvedValue({ id: 44, libelle: 'Licence 1' })
      Etablissement.findByPk.mockResolvedValue(null)
      CursusApprenant.findOrCreate.mockResolvedValue([
        { id: 77, etablissementId: null, update: jest.fn().mockResolvedValue(undefined) },
        true,
      ])
    })

    it('utilise le niveau de la session si le parcours ne le définit pas et rattache les UE dès le premier recouvrement', async () => {
      const demande = {
        id: 12,
        utilisateurId: 90,
        typeDemande: 'inscription',
        modeFormation: 'presentiel',
        matricule: 'TMP-12',
        matriculeEtudiant: 'TMP-12',
        createdAt: new Date('2026-01-01'),
        utilisateur: { apprenant: { periode: 'matin' } },
        preInscription: { statut: 'valide' },
        dossiersDemande: [],
        parcoursChoisis: [{
          parcoursId: 3,
          choixFinal: true,
          parcours: { id: 3, type: 'LICENCE', titre: 'Informatique', niveauEtudeId: null },
        }],
        coursChoisis: [],
        paiementsInscription: [],
        session: {
          niveauEtudeId: 44,
          anneeAcademiqueId: 22,
          anneeAcademique: { libelle: '2026-2027' },
          dossiersInscription: [],
          fraisInscription: [],
          fraisScolarite: [],
        },
      }
      DemandeInscription.findOne.mockResolvedValue(demande)

      await expect(BordereauDossierService.creerDossierEtudiantDepuisBordereau(
        { utilisateurId: 90, etablissementId: null, id: 34, modalite: '1x' } as any,
        { utilisateurId: 5 },
        {} as any,
        { ignorerVerifFrais: true, pedagogieDifferee: true, creerCursusAnticipe: true },
      )).rejects.toThrow('Arrêt après le rattachement anticipé des UE')

      expect(CursusApprenant.findOrCreate).toHaveBeenCalledWith(expect.objectContaining({
        where: { demandeInscriptionId: 12 },
        defaults: expect.objectContaining({
          utilisateurId: 90,
          parcoursId: 3,
          niveauEtudeId: 44,
          demandeInscriptionId: 12,
        }),
      }))
      expect(DemandeInscriptionCours.bulkCreate).toHaveBeenCalledWith(
        [
          { coursId: 1, demandeInscriptionId: 12, etat: EtatsCoursChoisi.VALIDE },
          { coursId: 2, demandeInscriptionId: 12, etat: EtatsCoursChoisi.VALIDE },
        ],
        { transaction: expect.anything() },
      )
      expect(CoursParticipant.findOrCreate).toHaveBeenCalledTimes(2)
      expect(CoursParticipant.findOrCreate).toHaveBeenCalledWith(expect.objectContaining({
        where: { utilisateurId: 90, coursId: 2 },
        defaults: { utilisateurId: 90, coursId: 2, cursusApprenantId: 77 },
        transaction: expect.anything(),
      }))
    })

    it("refuse de créer le cursus si aucun niveau ne peut être déterminé", async () => {
      DemandeInscription.findOne.mockResolvedValue({
        id: 12,
        utilisateurId: 90,
        typeDemande: "inscription",
        modeFormation: "presentiel",
        matricule: "TMP-12",
        matriculeEtudiant: "TMP-12",
        createdAt: new Date("2026-01-01"),
        utilisateur: { apprenant: { periode: "matin" } },
        preInscription: { statut: "valide" },
        dossiersDemande: [],
        parcoursChoisis: [{
          parcoursId: 3,
          choixFinal: true,
          parcours: { id: 3, type: "LICENCE", titre: "Informatique", niveauEtudeId: null },
        }],
        coursChoisis: [],
        paiementsInscription: [],
        session: {
          niveauEtudeId: null,
          anneeAcademiqueId: 22,
          anneeAcademique: { libelle: "2026-2027" },
          dossiersInscription: [],
          fraisInscription: [],
          fraisScolarite: [],
        },
      })

      await expect(BordereauDossierService.creerDossierEtudiantDepuisBordereau(
        { utilisateurId: 90, etablissementId: null, id: 34, modalite: "1x" } as any,
        { utilisateurId: 5 },
        {} as any,
        { ignorerVerifFrais: true, pedagogieDifferee: true, creerCursusAnticipe: true },
      )).rejects.toThrow("Le niveau d'étude est introuvable pour le parcours ou la session sélectionnée.")

      expect(CursusApprenant.findOrCreate).not.toHaveBeenCalled()
    })
  })

  it('refuse la validation si le parcours final ne contient aucune UE active', async () => {
    const demande = {
      id: 12,
      utilisateurId: 90,
      typeDemande: 'inscription',
      modeFormation: 'presentiel',
      utilisateur: { apprenant: { periode: 'matin' } },
      reponseInscription: {},
      parcoursChoisis: [{
        parcoursId: 3,
        choixFinal: true,
        parcours: { id: 3, type: 'LICENCE', titre: 'Banque-assurance', niveauEtudeId: 44 },
      }],
    }
    DemandeInscription.findOne.mockResolvedValue(demande)

    await expect(
      BordereauDossierService.finaliserAffectationPedagogique(90, { utilisateurId: 5 }, {} as any),
    ).rejects.toThrow("Aucune UE active n'est configurée pour le parcours")

    expect(Cours.findAll).toHaveBeenCalledWith({
      where: { parcoursId: 3 },
      include: [Cours.associations.classe],
    })
    expect(CursusApprenant.findOrCreate).not.toHaveBeenCalled()
    expect(DemandeInscriptionCours.bulkCreate).not.toHaveBeenCalled()
    expect(CoursParticipant.findOrCreate).not.toHaveBeenCalled()
  })

  it('utilise le niveau de la session si le parcours et la classe ne définissent pas de niveau', async () => {
    const demande = {
      id: 12,
      utilisateurId: 90,
      typeDemande: 'inscription',
      modeFormation: 'presentiel',
      matricule: '2025-L1-J-26-TEST',
      matriculeEtudiant: '2025-L1-J-26-TEST',
      createdAt: new Date('2025-01-01'),
      update: jest.fn().mockResolvedValue(undefined),
      utilisateur: { apprenant: { periode: 'matin' } },
      reponseInscription: {},
      parcoursChoisis: [{
        parcoursId: 3,
        choixFinal: true,
        parcours: { id: 3, type: 'LICENCE', titre: 'Licence', niveauEtudeId: null },
      }],
      coursChoisis: [],
      paiementsInscription: [],
      session: {
        niveauEtudeId: 44,
        anneeAcademiqueId: 22,
        anneeAcademique: { libelle: '2025-2026' },
      },
    }
    const dossier = {
      id: 55,
      matricule: demande.matricule,
      etablissementId: null,
      update: jest.fn().mockResolvedValue(undefined),
    }
    DemandeInscription.findOne.mockResolvedValue(demande)
    Cours.findAll.mockResolvedValue([{ id: 1, estObligatoire: true }])
    DossierEtudiant.findOne.mockImplementation(({ where }: { where: { matricule?: string } }) =>
      Promise.resolve(where.matricule ? null : dossier),
    )

    await expect(
      BordereauDossierService.finaliserAffectationPedagogique(90, { utilisateurId: 5 }, {} as any),
    ).rejects.toThrow('Arrêt du test après la création du cursus')

    expect(NiveauEtude.findByPk).toHaveBeenCalledWith(44, { transaction: expect.anything() })
    expect(DossierStorageService.creerDossierEtudiant).not.toHaveBeenCalled()
    expect(FolderAutoService.creerDossierMatricule).not.toHaveBeenCalled()
    expect(CursusApprenant.findOrCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { demandeInscriptionId: 12 },
        defaults: expect.objectContaining({ niveauEtudeId: 44 }),
        transaction: expect.anything(),
      }),
    )
  })

  it('rattache toutes les UE actives au dossier et au cursus, y compris les UE facultatives', async () => {
    const demande = {
      id: 12,
      utilisateurId: 90,
      typeDemande: 'inscription',
      matriculeEtudiant: '2026-L1-J-26-ESA',
      matricule: '2026-L1-J-26-ESA',
      update: jest.fn().mockResolvedValue(undefined),
      utilisateur: { apprenant: { periode: 'matin' } },
      reponseInscription: {},
      parcoursChoisis: [{
        parcoursId: 3,
        choixFinal: true,
        parcours: { id: 3, type: 'LICENCE', titre: 'Licence', niveauEtudeId: 44 },
      }],
      coursChoisis: [],
      paiementsInscription: [],
      session: {
        niveauEtudeId: 44,
        anneeAcademiqueId: 22,
        anneeAcademique: { libelle: '2025-2026' },
      },
    }
    const dossier = {
      id: 55,
      matricule: demande.matricule,
      etablissementId: null,
      update: jest.fn().mockResolvedValue(undefined),
    }
    const choixRejete = {
      coursId: 2,
      etat: EtatsCoursChoisi.REJETE,
      update: jest.fn().mockResolvedValue(undefined),
    }
    const cursus = { id: 77, etablissementId: null, update: jest.fn().mockResolvedValue(undefined) }
    DemandeInscription.findOne.mockResolvedValue(demande)
    DossierEtudiant.findOne.mockImplementation(({ where }: { where: { matricule?: string } }) =>
      Promise.resolve(where.matricule ? null : dossier),
    )
    Cours.findAll.mockResolvedValue([
      { id: 1, estObligatoire: true },
      { id: 2, estObligatoire: false },
      { id: 3, estObligatoire: false },
    ])
    DemandeInscriptionCours.findAll.mockResolvedValue([
      { coursId: 1, etat: EtatsCoursChoisi.VALIDE },
      choixRejete,
    ])
    CursusApprenant.findOrCreate.mockResolvedValue([cursus, false])
    TypeDocument.findOrCreate.mockRejectedValue(new Error('Arrêt du test après le rattachement des UE'))

    await expect(
      BordereauDossierService.finaliserAffectationPedagogique(90, { utilisateurId: 5 }, {} as any),
    ).rejects.toThrow('Arrêt du test après le rattachement des UE')

    expect(choixRejete.update).toHaveBeenCalledWith(
      { etat: EtatsCoursChoisi.VALIDE },
      { transaction: expect.anything() },
    )
    expect(DemandeInscriptionCours.bulkCreate).toHaveBeenCalledWith(
      [{ coursId: 3, demandeInscriptionId: 12, etat: EtatsCoursChoisi.VALIDE }],
      { transaction: expect.anything() },
    )
    expect(CoursParticipant.findOrCreate).toHaveBeenCalledTimes(3)
    expect(CoursParticipant.findOrCreate).toHaveBeenCalledWith(expect.objectContaining({
      where: { utilisateurId: 90, coursId: 3 },
      defaults: { utilisateurId: 90, coursId: 3, cursusApprenantId: 77 },
      transaction: expect.anything(),
    }))
  })

  it('génère et enregistre la carte après la finalisation sans transaction ouverte', async () => {
    const dossier = { update: jest.fn().mockResolvedValue(undefined) }
    DossierEtudiant.findByPk.mockResolvedValue(dossier)

    await BordereauDossierService.genererCarteEtudiantDifferee({
      dossierId: 55,
      data: {
        nom: 'Kouassi',
        prenom: 'Aya',
        matricule: '2026-L1-J-26-ESA',
        dateNaissance: '01/01/2005',
        classe: 'Licence 1',
        filiere: 'Informatique',
        anneeAcademique: '2026-2027',
        email: 'aya@example.test',
        utilisateurId: 90,
      },
    })

    expect(GenerateurCarteService.generer).toHaveBeenCalledWith(expect.objectContaining({
      utilisateurId: 90,
      matricule: '2026-L1-J-26-ESA',
    }))
    expect(DossierEtudiant.findByPk).toHaveBeenCalledWith(55)
    expect(dossier.update).toHaveBeenCalledWith({
      cartePath: 'created/cartes/carte-test.pdf',
      carteGeneree: true,
    })
  })

  describe('BordereauDossierService.preparerDossierEtudiantDiffere', () => {
    it('crée les dossiers locaux et GED après la finalisation', async () => {
      const dossier = {
        anneeAcademique: '2025-2026',
        parcours: 'LICENCE',
        classe: 'À affecter',
        niveau: 'Licence 1',
        matricule: '2025-L1-J-26-TEST',
        anneeAcademiqueId: 22,
        utilisateurId: 5,
      }

      await BordereauDossierService.preparerDossierEtudiantDiffere(dossier)

      expect(DossierStorageService.creerDossierEtudiant).toHaveBeenCalledWith(
        dossier.anneeAcademique,
        dossier.parcours,
        dossier.classe,
        dossier.niveau,
        dossier.matricule,
      )
      expect(FolderAutoService.creerDossierMatricule).toHaveBeenCalledWith({
        anneeAcademiqueId: dossier.anneeAcademiqueId,
        parcoursNom: dossier.parcours,
        classeNom: dossier.classe,
        niveauNom: dossier.niveau,
        matricule: dossier.matricule,
        utilisateurId: dossier.utilisateurId,
      })
    })
  })

  describe('BordereauDossierService.deplacerFichiersDossierDiffere', () => {
    afterEach(() => {
      jest.restoreAllMocks()
    })

    it('keeps an authorization already stored in the student tree', async () => {
      const preInscription = {
        autorisationPDF: 'public/dossiers/2025-2026/Site/LICENCE/L1/Informatique/Etudiants/Etudiant/Dossiers/INSCRIPTION/DEMANDE_12/AUTORISATIONS/Version_01/API001.pdf',
        save: jest.fn().mockResolvedValue(undefined),
      }
      const bordereau = { fichier: 'public/dossiers/2025-2026/Etudiants/Etudiant/Bordereaux/bordereau.pdf' }
      DemandeInscription.findByPk.mockResolvedValue({ dossiersDemande: [], preInscription })
      Bordereau.findByPk.mockResolvedValue(bordereau)
      jest.spyOn(fs, 'existsSync').mockReturnValue(true)

      await BordereauDossierService.deplacerFichiersDossierDiffere({
        demandeId: 12,
        bordereauId: 34,
        baseChemin: {
          annee: '2025-2026',
          parcours: 'LICENCE',
          classe: 'À affecter',
          niveau: 'Licence 1',
          matricule: '2025-L1-J-26-TEST',
        },
      })

      expect(DossierStorageService.deplacerFichier).not.toHaveBeenCalled()
      expect(preInscription.save).not.toHaveBeenCalled()
    })

    it('met à jour le chemin du bordereau après chargement hors transaction', async () => {
      const bordereau = { fichier: 'bordereau.pdf', save: jest.fn().mockResolvedValue(undefined) }
      DemandeInscription.findByPk.mockResolvedValue({ dossiersDemande: [], preInscription: null })
      Bordereau.findByPk.mockResolvedValue(bordereau)
      DossierStorageService.deplacerFichier.mockReturnValue('destination/bordereau.pdf')
      DossierStorageService.cheminRelatif.mockReturnValue('destination/bordereau.pdf')
      jest.spyOn(fs, 'existsSync').mockReturnValue(true)

      await BordereauDossierService.deplacerFichiersDossierDiffere({
        demandeId: 12,
        bordereauId: 34,
        baseChemin: {
          annee: '2025-2026',
          parcours: 'LICENCE',
          classe: 'À affecter',
          niveau: 'Licence 1',
          matricule: '2025-L1-J-26-TEST',
        },
      })

      expect(DemandeInscription.findByPk).toHaveBeenCalledWith(12, {
        include: [
          DemandeInscription.associations.dossiersDemande,
          DemandeInscription.associations.preInscription,
        ],
      })
      expect(Bordereau.findByPk).toHaveBeenCalledWith(34)
      expect(bordereau.save).toHaveBeenCalledWith(undefined)
      expect(bordereau.fichier).toBe('destination/bordereau.pdf')
    })
  })
})
