import { of } from 'rxjs';
import { AnneeAcademiqueService } from 'src/app/data/modules/inscription/services/annee-academique.service';
import { ClasseService } from 'src/app/data/modules/inscription/services/classe.service';
import { Cours } from 'src/app/data/modules/inscription/models/Cours.model';
import { Ecue } from 'src/app/data/modules/inscription/models/Ecue.model';
import { CoursService, PaginatedResponse } from 'src/app/data/modules/inscription/services/cours.service';
import { ListeNoteEvaluationService } from 'src/app/data/modules/inscription/services/liste-note-evaluation.service';
import { TypeNoteEvaluationService } from 'src/app/data/modules/inscription/services/type-note-evaluation.service';
import { ToastService } from 'src/app/core/services/toast.service';
import { CreationPvPageComponent } from './creation-pv-page.component';

describe('CreationPvPageComponent', () => {
  it('loads matière ECUEs from the selected course without the teacher-only endpoint', () => {
    const anneeService = jasmine.createSpyObj<AnneeAcademiqueService>('AnneeAcademiqueService', ['getAll']);
    const classeService = jasmine.createSpyObj<ClasseService>('ClasseService', ['getAll']);
    const coursService = jasmine.createSpyObj<CoursService>(
      'CoursService',
      ['getAllPaginated', 'getEcuesPourEvaluation'],
    );
    const typeService = jasmine.createSpyObj<TypeNoteEvaluationService>('TypeNoteEvaluationService', ['getAll']);
    const pvService = jasmine.createSpyObj<ListeNoteEvaluationService>(
      'ListeNoteEvaluationService',
      ['getPvSummary', 'verifierDoublon', 'create', 'creerEnLot'],
    );
    const toastService = jasmine.createSpyObj<ToastService>('ToastService', ['error', 'success']);

    const ecue = Object.assign(new Ecue(), {
      id: '1337',
      code: 'IAG241',
      libelle: 'Analyse Informatique (MERISE) - MCD',
      coursId: '2309',
    });
    const cours = Object.assign(new Cours(), {
      id: '2309',
      code: 'IAG24',
      intitule: 'Informatique Appliquée à la Gestion',
      ecues: [ecue],
    });
    const response: PaginatedResponse<Cours> = {
      data: [cours],
      pagination: { page: 1, limit: 500, total: 1, totalPages: 1 },
    };
    coursService.getAllPaginated.and.returnValue(of(response));

    const component = new CreationPvPageComponent(
      anneeService,
      classeService,
      coursService,
      typeService,
      pvService,
      toastService,
    );
    component.classeId = 1090;
    component.semestre = 'semestre4';

    component.onClasseChange();
    component.ecueId = 1337;
    component.onEcueChange();

    expect(component.coursDisponibles).toEqual([cours]);
    expect(component.ecues).toEqual([ecue]);
    expect(component.ecuesMessage).toBe('');
    expect(component.coursId).toBe(2309);
    expect(coursService.getEcuesPourEvaluation).not.toHaveBeenCalled();
  });
});
