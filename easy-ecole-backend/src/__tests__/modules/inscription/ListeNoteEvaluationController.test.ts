import { mockRequest, mockResponse } from '../../helpers/express-mocks';
import { RolesUtilisateur } from '../../../core/enums/RolesUtilisateur';
import ListeNoteEvaluationController from '../../../modules/inscription/controllers/ListeNoteEvaluationController';

jest.mock('../../../modules/inscription/models/ListeNoteEvaluation', () => {
  const ListeNoteEvaluation: any = jest.fn().mockImplementation(() => ({ save: jest.fn() }));
  ListeNoteEvaluation.findOne = jest.fn();
  ListeNoteEvaluation.findAll = jest.fn();
  ListeNoteEvaluation.associations = {
    typeNoteEvaluation: {},
    anneeAcademique: {},
    cours: {},
    ecue: {},
  };
  return { ListeNoteEvaluation };
});

jest.mock('../../../modules/inscription/models/TypeNoteEvaluation', () => ({
  TypeNoteEvaluation: { findByPk: jest.fn() },
}));

jest.mock('../../../modules/inscription/models/Cours', () => ({
  Cours: {
    findByPk: jest.fn(),
    associations: { classe: {}, enseignant: {}, parcours: {} },
  },
}));

jest.mock('../../../modules/auth/models/Enseignant', () => ({
  Enseignant: { findOne: jest.fn(), associations: { utilisateur: {} } },
}));

jest.mock('../../../modules/inscription/models/Parcours', () => ({
  Parcours: { associations: { niveauEtude: {} } },
}));

jest.mock('../../../modules/inscription/models/NoteEvaluation', () => ({
  NoteEvaluation: { findAll: jest.fn() },
}));

jest.mock('../../../modules/inscription/models/Ecue', () => ({
  Ecue: { findAll: jest.fn(), findOne: jest.fn(), findByPk: jest.fn() },
}));

jest.mock('../../../modules/bulletins/services/BulletinNoteRefreshService', () => ({
  BulletinNoteRefreshService: { actualiserBulletinsBrouillon: jest.fn() }
}));

const { ListeNoteEvaluation } = require('../../../modules/inscription/models/ListeNoteEvaluation');
const { TypeNoteEvaluation } = require('../../../modules/inscription/models/TypeNoteEvaluation');
const { Cours } = require('../../../modules/inscription/models/Cours');
const { Enseignant } = require('../../../modules/auth/models/Enseignant');
const { Ecue } = require('../../../modules/inscription/models/Ecue');
const { NoteEvaluation } = require('../../../modules/inscription/models/NoteEvaluation');

describe('ListeNoteEvaluationController.getPvSummary', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns evaluation rows with grouped note counts instead of loading every note', async () => {
    const evaluation = {
      id: 17,
      get: jest.fn().mockReturnValue({ id: 17, cours: { code: 'UE101' } }),
    };
    const noteCount = {
      listeNoteEvaluationId: 17,
      get: jest.fn().mockReturnValue('3'),
    };
    ListeNoteEvaluation.findAll.mockResolvedValue([evaluation]);
    NoteEvaluation.findAll.mockResolvedValue([noteCount]);
    const res = mockResponse();

    await ListeNoteEvaluationController.getPvSummary(mockRequest({
      utilisateurRole: RolesUtilisateur.ADMIN,
    }), res);

    expect(NoteEvaluation.findAll).toHaveBeenCalledWith(expect.objectContaining({
      group: ['listeNoteEvaluationId'],
      where: expect.objectContaining({ listeNoteEvaluationId: expect.any(Object) }),
    }));
    expect(res.send).toHaveBeenCalledWith([
      expect.objectContaining({ id: 17, notesSaisiesCount: 3 }),
    ]);
  });
});

describe('ListeNoteEvaluationController.createListeNoteEvaluation', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renvoie une erreur explicite si la lecture du type échoue', async () => {
    ListeNoteEvaluation.findOne.mockResolvedValue(null);
    TypeNoteEvaluation.findByPk.mockRejectedValue(new Error('database unavailable'));
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = mockResponse();

    await ListeNoteEvaluationController.createListeNoteEvaluation(mockRequest({
      utilisateurRole: RolesUtilisateur.INSTITUTION,
      body: {
        typeNoteEvaluationId: 1,
        coursId: 2,
        ecueId: 4,
        anneeAcademiqueId: 3,
        date: '2026-10-03',
      },
    }), res);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Erreur lors de la création de l'évaluation",
    });
    expect(ListeNoteEvaluation.mock.results[0].value.save).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it('refuse une date invalide pour un examen au lieu de l’avaler', async () => {
    ListeNoteEvaluation.findOne.mockResolvedValue(null);
    TypeNoteEvaluation.findByPk.mockResolvedValue({ categorie: 'examen', libelle: 'Examen' });
    const res = mockResponse();

    await ListeNoteEvaluationController.createListeNoteEvaluation(mockRequest({
      utilisateurRole: RolesUtilisateur.INSTITUTION,
      body: {
        typeNoteEvaluationId: 1,
        coursId: 2,
        ecueId: 4,
        anneeAcademiqueId: 3,
        date: 'not-a-date',
      },
    }), res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Date d'examen invalide",
    });
    expect(ListeNoteEvaluation.mock.results[0].value.save).not.toHaveBeenCalled();
  });

  it('refuse un ECUE qui ne dépend pas du cours choisi', async () => {
    ListeNoteEvaluation.findOne.mockResolvedValue(null);
    TypeNoteEvaluation.findByPk.mockResolvedValue({ categorie: 'devoir', libelle: 'Devoir' });
    Cours.findByPk.mockResolvedValue({ id: 2, etablissementId: 3 });
    Ecue.findByPk.mockResolvedValue({ id: 4, coursId: 9 });
    const res = mockResponse();

    await ListeNoteEvaluationController.createListeNoteEvaluation(mockRequest({
      utilisateurRole: RolesUtilisateur.INSTITUTION,
      etablissementId: 3,
      body: {
        typeNoteEvaluationId: 1,
        coursId: 2,
        ecueId: 4,
        anneeAcademiqueId: 3,
        date: '2026-10-03',
      },
    }), res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "L’ECUE sélectionné n’appartient pas au cours choisi",
    });
    expect(ListeNoteEvaluation.mock.results[0].value.save).not.toHaveBeenCalled();
  });

  it('enregistre l’évaluation sous l’ECUE sélectionné', async () => {
    ListeNoteEvaluation.findOne.mockResolvedValue(null);
    TypeNoteEvaluation.findByPk.mockResolvedValue({ categorie: 'devoir', libelle: 'Devoir' });
    Cours.findByPk.mockResolvedValue({ id: 2, etablissementId: 3, enseignantId: 8 });
    Ecue.findByPk.mockResolvedValue({ id: 4, coursId: 2, enseignantId: 9 });
    const res = mockResponse();

    await ListeNoteEvaluationController.createListeNoteEvaluation(mockRequest({
      utilisateurRole: RolesUtilisateur.INSTITUTION,
      etablissementId: 3,
      body: {
        typeNoteEvaluationId: 1,
        coursId: 2,
        ecueId: 4,
        anneeAcademiqueId: 3,
        date: '2026-10-03',
      },
    }), res);

    const evaluation = ListeNoteEvaluation.mock.results[0].value;
    expect(evaluation.ecueId).toBe(4);
    expect(evaluation.enseignantId).toBe(9);
    expect(evaluation.save).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it('permet à un administrateur de créer une évaluation', async () => {
    ListeNoteEvaluation.findOne.mockResolvedValue(null);
    TypeNoteEvaluation.findByPk.mockResolvedValue({ categorie: 'examen', libelle: 'Examen' });
    Cours.findByPk.mockResolvedValue({ id: 2, etablissementId: 3, enseignantId: 8 });
    Ecue.findByPk.mockResolvedValue({ id: 4, coursId: 2, enseignantId: 9 });
    const res = mockResponse();

    await ListeNoteEvaluationController.createListeNoteEvaluation(mockRequest({
      utilisateurRole: RolesUtilisateur.ADMIN,
      etablissementId: 3,
      body: {
        typeNoteEvaluationId: 1,
        coursId: 2,
        ecueId: 4,
        anneeAcademiqueId: 3,
        date: '2026-10-03',
      },
    }), res);

    const evaluation = ListeNoteEvaluation.mock.results[0].value;
    expect(evaluation.ecueId).toBe(4);
    expect(evaluation.statutGestion).toBe('brouillon');
    expect(evaluation.datePublication).toBeNull();
    expect(evaluation.save).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it('permet à un enseignant affecté de créer et saisir un devoir ECUE', async () => {
    ListeNoteEvaluation.findOne.mockResolvedValue(null);
    TypeNoteEvaluation.findByPk.mockResolvedValue({ categorie: 'devoir', libelle: 'Devoir' });
    Cours.findByPk.mockResolvedValue({ id: 2, etablissementId: 3, enseignantId: null });
    Ecue.findByPk.mockResolvedValue({ id: 4, coursId: 2, enseignantId: 9 });
    Enseignant.findOne.mockResolvedValue({ id: 9 });
    const res = mockResponse();

    await ListeNoteEvaluationController.createListeNoteEvaluation(mockRequest({
      utilisateurRole: RolesUtilisateur.ENSEIGNANT,
      utilisateurId: 12,
      etablissementId: 3,
      body: {
        typeNoteEvaluationId: 1,
        coursId: 2,
        ecueId: 4,
        anneeAcademiqueId: 3,
        date: '2026-10-03',
      },
    }), res);

    const evaluation = ListeNoteEvaluation.mock.results[0].value;
    expect(evaluation.ecueId).toBe(4);
    expect(evaluation.enseignantId).toBe(9);
    expect(evaluation.statutGestion).toBe('publie');
    expect(evaluation.save).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it('refuse la création d’un examen par un enseignant', async () => {
    ListeNoteEvaluation.findOne.mockResolvedValue(null);
    TypeNoteEvaluation.findByPk.mockResolvedValue({ categorie: 'examen', libelle: 'Examen' });
    Cours.findByPk.mockResolvedValue({ id: 2, etablissementId: 3, enseignantId: null });
    Ecue.findByPk.mockResolvedValue({ id: 4, coursId: 2, enseignantId: 9 });
    Enseignant.findOne.mockResolvedValue({ id: 9 });
    const res = mockResponse();

    await ListeNoteEvaluationController.createListeNoteEvaluation(mockRequest({
      utilisateurRole: RolesUtilisateur.ENSEIGNANT,
      utilisateurId: 12,
      etablissementId: 3,
      body: {
        typeNoteEvaluationId: 1,
        coursId: 2,
        ecueId: 4,
        anneeAcademiqueId: 3,
        date: '2026-10-03',
      },
    }), res);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Un enseignant peut créer un devoir, mais pas un examen",
    });
    expect(ListeNoteEvaluation.mock.results[0].value.save).not.toHaveBeenCalled();
  });
});
