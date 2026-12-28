import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { of } from 'rxjs';
import { AuthService } from 'src/app/data/modules/auth/services/auth.service';
import { EnseignantService } from 'src/app/data/modules/auth/services/enseignant.service';
import { CoursService } from 'src/app/data/modules/inscription/services/cours.service';
import { SeanceService } from 'src/app/data/modules/inscription/services/seance.service';
import { ClasseService } from 'src/app/data/modules/inscription/services/classe.service';
import { SalleDeClasseService } from 'src/app/data/modules/inscription/services/salle-de-classe.service';
import { ConflitSeance, PlanningEvent, Seance } from 'src/app/data/modules/inscription/models/Seance.model';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { RolesUtilisateur } from 'src/app/data/enums/RolesUtilisateur';

import { ListeEmploisDuTempsPageComponent } from './liste-emplois-du-temps-page.component';

describe('ListeEmploisDuTempsPageComponent', () => {
  let component: ListeEmploisDuTempsPageComponent;
  let fixture: ComponentFixture<ListeEmploisDuTempsPageComponent>;
  const authServiceMock = {
    getSitesMoi: () => of([{ id: 3, nom: 'Campus principal' }])
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ ListeEmploisDuTempsPageComponent ],
      imports: [ HttpClientTestingModule, RouterTestingModule ],
      providers: [{ provide: AuthService, useValue: authServiceMock }]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(ListeEmploisDuTempsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('allows the general supervisor to manage the schedule', () => {
    component.rolesValue.isSuperviseurGeneral = true;

    expect(component.peutGererPlanning).toBe(true);
  });

  it('allows administrators to manage the schedule', () => {
    component.rolesValue.isAdmin = true;

    expect(component.peutGererPlanning).toBe(true);
  });

  it('loads authorized sites even when the displayed week has no schedule events', () => {
    expect(component.planningEvents).toEqual([]);
    expect(component.sitesPlanning).toEqual([{ id: 3, nom: 'Campus principal' }]);
  });

  it('keeps the selected site and displays only its schedule events', () => {
    const seanceService = TestBed.inject(SeanceService);
    spyOn(seanceService, 'getPlanning').and.returnValue(of([
      {
        id: 'event-3',
        seanceId: 'seance-3',
        titre: 'Séance du site sélectionné',
        date: '2026-11-20',
        jourSemaine: '5',
        heureDebut: new Date('2026-11-20T08:00:00'),
        heureFin: new Date('2026-11-20T09:00:00'),
        salle: 'A1',
        etablissementId: 3,
      },
      {
        id: 'event-4',
        seanceId: 'seance-4',
        titre: 'Séance d’un autre site',
        date: '2026-11-20',
        jourSemaine: '5',
        heureDebut: new Date('2026-11-20T09:00:00'),
        heureFin: new Date('2026-11-20T10:00:00'),
        salle: 'B1',
        etablissementId: 4,
      },
    ]));

    component.onPlanningSiteChange('3');

    expect(component.filterSiteId).toBe('3');
    expect(component.calendarOptions?.events).toEqual([
      jasmine.objectContaining({ title: 'Séance du site sélectionné' }),
    ]);
  });

  it('keeps the selected planning site when the site options are recomputed', () => {
    component.rolesValue.isAdmin = true;
    component.sitesDisponibles = [
      { id: 1, nom: 'ESA-AGOE' },
      { id: 9, nom: 'ESA-SUPER-TACO' },
    ];
    fixture.detectChanges();

    const select = fixture.nativeElement.querySelector('#planningSiteFilter') as HTMLSelectElement;
    const agoeOption = select.querySelector('option[value="1"]');
    select.value = '1';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    component.planningEvents = [{
      id: 'event-9',
      titre: 'Séance de Taco',
      date: '2026-11-20',
      jourSemaine: '5',
      heureDebut: new Date('2026-11-20T08:00:00'),
      heureFin: new Date('2026-11-20T09:00:00'),
      etablissementId: 9,
      etablissement: { id: 9, nom: 'ESA-SUPER-TACO' },
    } as PlanningEvent];
    fixture.detectChanges();

    expect(component.filterSiteId).toBe('1');
    expect(select.value).toBe('1');
    expect(select.querySelector('option[value="1"]')).toBe(agoeOption);
  });
  it('loads classes and rooms for the active site', () => {
    BaseComponentClass.utilisateur.etablissementId = 3;
    component.sitesDisponibles = [{ id: 3, nom: 'Campus principal' }];
    const classeService = TestBed.inject(ClasseService);
    const salleService = TestBed.inject(SalleDeClasseService);
    const loadClasses = spyOn(classeService, 'getAll').and.returnValue(of([]));
    const loadSalles = spyOn(salleService, 'getAll').and.returnValue(of([]));

    component.getClasses();
    component.getSalles();

    expect(loadClasses).toHaveBeenCalledOnceWith(undefined, '3');
    expect(loadSalles).toHaveBeenCalledOnceWith(undefined, undefined, '3', undefined, undefined, 'DISPONIBLE');
  });

  it('loads classes and rooms for the site selected in the planning filter', () => {
    BaseComponentClass.utilisateur.etablissementId = 3;
    component.sitesDisponibles = [
      { id: 3, nom: 'Campus principal' },
      { id: 4, nom: 'Second campus' },
    ];
    component.filterSiteId = '4';
    const classeService = TestBed.inject(ClasseService);
    const salleService = TestBed.inject(SalleDeClasseService);
    const loadClasses = spyOn(classeService, 'getAll').and.returnValue(of([]));
    const loadSalles = spyOn(salleService, 'getAll').and.returnValue(of([]));

    component.getClasses();
    component.getSalles();

    expect(loadClasses).toHaveBeenCalledOnceWith(undefined, '4');
    expect(loadSalles).toHaveBeenCalledOnceWith(undefined, undefined, '4', undefined, undefined, 'DISPONIBLE');
  });

  it('reloads teachers, courses, classes, and rooms for the selected site', () => {
    BaseComponentClass.utilisateur.etablissementId = 3;
    component.sitesDisponibles = [
      { id: 3, nom: 'Campus principal' },
      { id: 4, nom: 'Second campus' },
    ];
    const coursService = TestBed.inject(CoursService);
    const enseignantService = TestBed.inject(EnseignantService);
    const classeService = TestBed.inject(ClasseService);
    const salleService = TestBed.inject(SalleDeClasseService);
    const seanceService = TestBed.inject(SeanceService);
    const loadCours = spyOn(coursService, 'getAll').and.returnValue(of([]));
    const loadEnseignants = spyOn(enseignantService, 'getAll').and.returnValue(of([]));
    spyOn(classeService, 'getAll').and.returnValue(of([]));
    spyOn(salleService, 'getAll').and.returnValue(of([]));
    spyOn(seanceService, 'getPlanning').and.returnValue(of([]));

    component.onPlanningSiteChange('4');

    expect(loadCours).toHaveBeenCalledWith(undefined, '4');
    expect(loadEnseignants).toHaveBeenCalledWith('4');
  });

  it('only shows accounts whose profile is an instructor in the instructor dropdown', () => {
    const enseignants = TestBed.inject(EnseignantService);
    spyOn(enseignants, 'getAll').and.returnValue(of([
      { id: '1', utilisateur: { role: RolesUtilisateur.ENSEIGNANT } },
      { id: '2', utilisateur: { role: RolesUtilisateur.ADMIN } },
      { id: '3', utilisateur: { role: RolesUtilisateur.INSTITUTION } },
    ]));

    component.getEnseignants();

    expect(component.enseignants.map(enseignant => enseignant.id)).toEqual(['1']);
  });

  it('includes the selected class in the session payload', () => {
    component.nouvelleSeanceForm.patchValue({
      classeGroupeId: '12',
      salleDeClasseId: '5',
      salle: 'A1',
    });

    const payload = (component as any).collectFormData(component.nouvelleSeanceForm);

    expect(payload.classeGroupeId).toBe('12');
  });

  it('allows creating a session without assigning a room', () => {
    component.nouvelleSeanceForm.patchValue({
      salle: null,
      salleDeClasseId: null,
    });

    expect(component.nouvelleSeanceForm.get('salle')!.valid).toBe(true);
    expect(component.nouvelleSeanceForm.get('salleDeClasseId')!.valid).toBe(true);

    const payload = (component as any).collectFormData(component.nouvelleSeanceForm);
    expect(payload.salle).toBeNull();
    expect(payload.salleDeClasseId).toBeNull();
  });

  it('creates weekday sessions only for days without conflicts and reports skipped days', () => {
    const seanceService = TestBed.inject(SeanceService);
    const conflitMardi: ConflitSeance = {
      type: 'enseignant',
      message: 'Enseignant déjà occupé',
      seance: new Seance(),
    };
    spyOn(seanceService, 'checkConflits').and.callFake((data) =>
      of(data.jourSemaine === '2' ? [conflitMardi] : []),
    );
    const create = spyOn(seanceService, 'create').and.returnValue(of(new Seance()));
    spyOn(component, 'loadPlanning');
    component.nouvelleSeanceForm.patchValue({
      titre: 'Cours de mission',
      jourSemaine: component.optionJoursOuvrables,
      dateDebut: '2026-12-01',
      dateFin: '2026-12-31',
      heureDebut: '08:00',
      heureFin: '10:00',
    });

    component.verifierConflitsAvantCreation();

    expect(seanceService.checkConflits).toHaveBeenCalledTimes(5);
    expect(create).toHaveBeenCalledTimes(4);
    expect(create.calls.allArgs().map(([seance]) => seance.jourSemaine)).toEqual(['1', '3', '4', '5']);
    expect(component.actionResultMessage).toContain('4 séance(s) créée(s) sur 5.');
    expect(component.actionResultMessage).toContain('Conflit Mardi');
  });

  it('asks for a reason before submitting an early course end', () => {
    const seanceService = TestBed.inject(SeanceService);
    const pointerFin = spyOn(seanceService, 'pointerFin').and.returnValue(of({ message: 'Fin enregistrée' }));
    const today = new Date().toISOString().slice(0, 10);
    const event: PlanningEvent = {
      id: 'event-1',
      seanceId: '7',
      titre: 'Algorithmique',
      date: today,
      jourSemaine: '2',
      heureDebut: new Date(),
      heureFin: new Date(`${today}T23:59:59.000Z`),
      salle: 'A1',
    };

    component.pointerSeance(event, 'fin');

    expect(component.finAnticipeeEnAttente).toBe(event);
    expect(pointerFin).not.toHaveBeenCalled();

    component.motifDepart = 'Raison de service';
    component.confirmerFinAnticipee();

    expect(pointerFin).toHaveBeenCalledOnceWith('7', event.date, 'Raison de service');
    expect(component.finAnticipeeEnAttente).toBeNull();
  });
});
