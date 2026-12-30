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
import { Classe } from 'src/app/data/modules/inscription/models/Classe.model';
import { Cours } from 'src/app/data/modules/inscription/models/Cours.model';
import { NiveauEtude } from 'src/app/data/modules/inscription/models/NiveauEtude.model';
import { Parcours } from 'src/app/data/modules/inscription/models/Parcours.model';
import { ConflitSeance, PlanningEvent, Seance } from 'src/app/data/modules/inscription/models/Seance.model';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { JwtTokenService } from 'src/app/core/services/jwt-token.service';
import { LocalStorageService } from 'src/app/core/services/local-storage.service';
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

  it('shows the latest approval status for the selected site', () => {
    component.rolesValue.isSuperviseurGeneral = true;
    component.filterSiteId = '3';
    const seanceService = TestBed.inject(SeanceService);
    spyOn(seanceService, 'getApprobations').and.returnValue(of({
      success: true,
      data: [{
        id: 12,
        etablissementId: 3,
        statut: 'publie' as const,
        soumisPar: 10,
        soumisLe: '2026-12-30T10:00:00.000Z',
        traitePar: 2,
        traiteLe: '2026-12-30T11:00:00.000Z',
        commentaire: null,
        publieLe: '2026-12-30T11:00:00.000Z',
      }],
      apercu: [],
    }));

    component.chargerStatutPublication();

    expect(component.statutPublicationLabel).toBe('Publié');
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

  it('stacks overlapping sessions and keeps short sessions compact', () => {
    const seanceService = TestBed.inject(SeanceService);
    spyOn(seanceService, 'getPlanning').and.returnValue(of([
      {
        id: 'short-event',
        seanceId: 'short-session',
        titre: 'Communication et Expression Française',
        date: '2026-12-30',
        jourSemaine: '3',
        heureDebut: new Date(1970, 0, 1, 13, 40),
        heureFin: new Date(1970, 0, 1, 13, 50),
        salle: null,
        etablissementId: 3,
      },
      {
        id: 'long-event-a',
        seanceId: 'long-session-a',
        titre: 'Mathématiques A',
        date: '2026-12-30',
        jourSemaine: '3',
        heureDebut: new Date(1970, 0, 1, 14, 0),
        heureFin: new Date(1970, 0, 1, 15, 0),
        salle: null,
        etablissementId: 3,
      },
      {
        id: 'long-event-b',
        seanceId: 'long-session-b',
        titre: 'Mathématiques B',
        date: '2026-12-30',
        jourSemaine: '3',
        heureDebut: new Date(1970, 0, 1, 14, 0),
        heureFin: new Date(1970, 0, 1, 15, 0),
        salle: null,
        etablissementId: 3,
      },
    ] as PlanningEvent[]));

    component.loadPlanning('2026-12-28', '2027-01-03');

    const events = component.calendarOptions?.events as any[];
    expect(events.length).toBe(2);
    expect(events.find(event => event.id === 'short-event').extendedProps.compact).toBe(true);
    const groupe = events.find(event => event.extendedProps.stackedSessions);
    expect(groupe.extendedProps.stackedSessions.map((session: any) => session.seanceId))
      .toEqual(['long-session-a', 'long-session-b']);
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

  it('uses the current token site for programming when the planning filter is all sites', () => {
    const localStorageService = TestBed.inject(LocalStorageService);
    const jwtTokenService = TestBed.inject(JwtTokenService);
    spyOn(localStorageService, 'get').and.returnValue('current-token');
    spyOn(jwtTokenService, 'getDecodeToken').and.returnValue({ etablissementId: 1 });
    BaseComponentClass.utilisateur.etablissementId = 9;
    component.sitesDisponibles = [
      { id: 1, nom: 'ESA-AGOE' },
      { id: 9, nom: 'ESA-SUPER-TACO' },
    ];

    expect(component.siteActifPlanning?.nom).toBe('ESA-AGOE');
    expect(component.siteCiblePlanningId).toBe(1);

    component.filterSiteId = '9';
    expect(component.siteCiblePlanningId).toBe(9);
  });

  it('widens a day column to fit simultaneous sessions without dropping events', () => {
    const seanceService = TestBed.inject(SeanceService);
    spyOn(seanceService, 'getPlanning').and.returnValue(of([
      {
        id: 'event-1',
        seanceId: 'seance-1',
        titre: 'Electronique',
        coursId: 'course-1',
        date: '2026-11-20',
        jourSemaine: '5',
        heureDebut: new Date('2026-11-20T08:00:00'),
        heureFin: new Date('2026-11-20T10:00:00'),
        salle: 'B12',
        enseignantId: 'teacher-1',
        classeGroupe: Object.assign(new Classe(), { id: 'class-1', libelle: 'LIC-SEC' }),
        etablissementId: 3,
      },
      {
        id: 'event-2',
        seanceId: 'seance-2',
        titre: 'Electronique',
        coursId: 'course-1',
        date: '2026-11-20',
        jourSemaine: '5',
        heureDebut: new Date('2026-11-20T08:00:00'),
        heureFin: new Date('2026-11-20T10:00:00'),
        salle: 'B12',
        enseignantId: 'teacher-1',
        classeGroupe: Object.assign(new Classe(), { id: 'class-2', libelle: 'LIC-GL' }),
        etablissementId: 3,
      },
      {
        id: 'event-3',
        seanceId: 'seance-3',
        titre: 'Electronique',
        coursId: 'course-1',
        date: '2026-11-20',
        jourSemaine: '5',
        heureDebut: new Date('2026-11-20T10:00:00'),
        heureFin: new Date('2026-11-20T12:00:00'),
        salle: 'B12',
        enseignantId: 'teacher-1',
        classeGroupe: Object.assign(new Classe(), { id: 'class-1', libelle: 'LIC-SEC' }),
        etablissementId: 3,
      },
    ]));

    component.loadPlanning('2026-11-16', '2026-11-22');

    expect(component.calendarOptions?.events).toEqual([
      jasmine.objectContaining({ id: 'event-1' }),
      jasmine.objectContaining({ id: 'event-2' }),
      jasmine.objectContaining({ id: 'event-3' }),
    ]);
    expect((component as any).dayColumnMinWidths['2026-11-20']).toBe(420);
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

  it('does not repeat the parcours and level when they are already in the class label', () => {
    const classe = new Classe();
    classe.libelle = 'PRP - Protocole et relations publiques (MASTER) - Master 1 - JOUR';
    classe.parcours = Object.assign(new Parcours(), { titre: 'Protocole et relations publiques (MASTER)' });
    classe.niveauEtude = Object.assign(new NiveauEtude(), { id: '4', libelle: 'Master 1' });

    expect(component.getClasseOptionLabel(classe)).toBe(classe.libelle);
  });

  it('adds the parcours and level for a compact class label', () => {
    const classe = new Classe();
    classe.libelle = 'L1 GL';
    classe.parcours = Object.assign(new Parcours(), { titre: 'Génie logiciel' });
    classe.niveauEtude = Object.assign(new NiveauEtude(), { id: '1', libelle: 'Licence 1' });

    expect(component.getClasseOptionLabel(classe)).toBe('L1 GL — Génie logiciel — Licence 1');
  });

  it('includes the concerned class in exported schedule rows', () => {
    const classe = Object.assign(new Classe(), {
      id: 'class-1',
      libelle: 'ESA-AGOE - L1-GL - JOUR',
      option: 'JOUR',
      niveauEtude: Object.assign(new NiveauEtude(), { id: '1', libelle: 'Licence 1' }),
      etablissement: { id: 3, nom: 'ESA-AGOE' },
    });
    component.classes = [];
    component.planningEvents = [{
      id: 'event-1',
      seanceId: 'session-1',
      titre: 'Algorithmique',
      date: '2026-11-23',
      jourSemaine: '1',
      heureDebut: new Date('2026-11-23T08:00:00'),
      heureFin: new Date('2026-11-23T10:00:00'),
      salle: 'A1',
      classeGroupeId: 'class-1',
      classeGroupe: classe,
    }];

    const rows = (component as any).getExportRows();
    const groups = (component as any).getExportGroups();
    const workbook = (component as any).buildExcelWorkbook(groups);
    const wordDocument = (component as any).buildWordDocument(groups);

    expect(rows[0].classe).toBe('LICENCE-1-GL-JOUR-ESA-AGOE');
    expect(workbook).toContain('EMPLOI DU TEMPS — LICENCE-1-GL-JOUR-ESA-AGOE');
    expect(wordDocument).toContain('EMPLOI DU TEMPS — LICENCE-1-GL-JOUR-ESA-AGOE');
  });

  it('formats known class details without inventing a missing option', () => {
    const classe = Object.assign(new Classe(), {
      id: 'class-1',
      libelle: 'L1-HOT',
      niveauEtude: Object.assign(new NiveauEtude(), { id: '1', libelle: 'Licence 1' }),
      etablissement: { id: 3, nom: 'ESA-AGOE' },
    });
    component.planningEvents = [{
      id: 'event-1',
      seanceId: 'session-1',
      titre: 'Comptabilité',
      date: '2026-11-23',
      jourSemaine: '1',
      heureDebut: new Date('2026-11-23T08:00:00'),
      heureFin: new Date('2026-11-23T10:00:00'),
      salle: '',
      classeGroupeId: 'class-1',
      classeGroupe: classe,
    }];

    const rows = (component as any).getExportRows();

    expect(rows[0].classe).toBe('LICENCE-1-HOT-ESA-AGOE');
  });

  it('requires at least one class when creating or editing a schedule session', () => {
    expect(component.nouvelleSeanceForm.get('classeGroupeIds')!.invalid).toBe(true);
    expect(component.modificationSeanceForm.get('classeGroupeId')!.invalid).toBe(true);
  });

  it('uses the selected course class as the default class in a grouped schedule', () => {
    const cours = Object.assign(new Cours(), {
      code: 'L1-AG',
      intitule: 'Introduction au droit',
      enseignantId: 'teacher-1',
      classeId: 'class-1',
    });

    component.onCoursChange(cours);

    expect(component.nouvelleSeanceForm.get('classeGroupeIds')!.value).toEqual(['class-1']);
  });

  it('selects and deselects a class immediately when its checkbox is clicked', () => {
    component.onClasseSelectionChange('class-1', { target: { checked: true } } as unknown as Event);
    component.onClasseSelectionChange('class-2', { target: { checked: true } } as unknown as Event);

    expect(component.nouvelleSeanceForm.get('classeGroupeIds')!.value).toEqual(['class-1', 'class-2']);

    component.onClasseSelectionChange('class-1', { target: { checked: false } } as unknown as Event);

    expect(component.nouvelleSeanceForm.get('classeGroupeIds')!.value).toEqual(['class-2']);
  });

  it('creates one Excel worksheet and one Word page for each class group', () => {
    const classe1 = Object.assign(new Classe(), { id: 'class-1', libelle: 'L1 AG' });
    const classe2 = Object.assign(new Classe(), { id: 'class-2', libelle: 'L2 AG' });
    component.classes = [classe1, classe2];
    component.planningEvents = [
      {
        id: 'event-1',
        seanceId: 'session-1',
        titre: 'Droit',
        date: '2026-11-23',
        jourSemaine: '1',
        heureDebut: new Date('2026-11-23T08:00:00'),
        heureFin: new Date('2026-11-23T10:00:00'),
        salle: 'A1',
        classeGroupeId: 'class-1',
      },
      {
        id: 'event-2',
        seanceId: 'session-2',
        titre: 'Comptabilité',
        date: '2026-11-23',
        jourSemaine: '1',
        heureDebut: new Date('2026-11-23T10:00:00'),
        heureFin: new Date('2026-11-23T12:00:00'),
        salle: 'A2',
        classeGroupeId: 'class-2',
      },
      {
        id: 'event-3',
        seanceId: 'session-3',
        titre: 'Réunion',
        date: '2026-11-23',
        jourSemaine: '1',
        heureDebut: new Date('2026-11-23T12:00:00'),
        heureFin: new Date('2026-11-23T13:00:00'),
        salle: 'A3',
      },
    ];

    const groups = (component as any).getExportGroups();
    const workbook = (component as any).buildExcelWorkbook(groups);
    const wordDocument = (component as any).buildWordDocument(groups);

    expect(groups.map((group: any) => group.classe)).toEqual(['L1 AG', 'L2 AG', 'Sans classe']);
    expect((workbook.match(/<Worksheet /g) || []).length).toBe(3);
    expect(workbook).toContain('ss:Name="L1 AG"');
    expect((wordDocument.match(/page-break-before:always/g) || []).length).toBe(2);
    expect(wordDocument).toContain('EMPLOI DU TEMPS — L1 AG');
    expect(wordDocument).toContain('EMPLOI DU TEMPS — Sans classe');
  });

  it('resolves an imported class label to its class group id', () => {
    const classe = Object.assign(new Classe(), {
      id: 'class-1',
      libelle: 'L1 GL',
      parcours: Object.assign(new Parcours(), { titre: 'Génie logiciel' }),
      niveauEtude: Object.assign(new NiveauEtude(), { id: '1', libelle: 'Licence 1' }),
    });
    component.classes = [classe];

    const candidates = (component as any).buildImportCandidates([
      ['Jour', 'Date', 'Début', 'Fin', 'Cours', 'Enseignant', 'Classe', 'Salle', 'Description'],
      ['Lundi', '23/11/2026', '08:00', '10:00', '', '', 'L1 GL — Génie logiciel — Licence 1', 'A1', ''],
    ]);

    expect(candidates[0].classeGroupeId).toBe('class-1');
    expect(candidates[0].valide).toBe(true);
  });

  it('rejects imported sessions without a class or a course-linked class', () => {
    const candidates = (component as any).buildImportCandidates([
      ['Jour', 'Date', 'Début', 'Fin', 'Cours', 'Enseignant', 'Classe', 'Salle', 'Description'],
      ['Lundi', '23/11/2026', '08:00', '10:00', '', '', '', 'A1', ''],
    ]);

    expect(candidates[0].valide).toBe(false);
    expect(candidates[0].warnings).toContain('Classe manquante');
  });

  it('sends the imported class group id when creating a session', () => {
    const seanceService = TestBed.inject(SeanceService);
    const create = spyOn(seanceService, 'create').and.returnValue(of(new Seance()));
    spyOn(component, 'loadPlanning');
    component.importCandidates = [{
      valide: true,
      titre: 'Algorithmique',
      jourSemaine: '1',
      salle: 'A1',
      isoDate: '2026-11-23',
      debut: '08:00',
      fin: '10:00',
      classeGroupeId: 'class-1',
    }];

    component.importer();

    expect(create).toHaveBeenCalled();
    expect(create.calls.mostRecent().args[0].classeGroupeId).toBe('class-1');
  });

  it('filters planning classes by option, parcours, and level', () => {
    const classeJour = Object.assign(new Classe(), {
      id: 'jour',
      libelle: 'L1-AG - Licence 1',
      option: null,
      parcours: Object.assign(new Parcours(), { type: 'LICENCE' }),
      niveauEtude: Object.assign(new NiveauEtude(), { id: '1', libelle: 'Licence 1' }),
    });
    const classeSoir = Object.assign(new Classe(), {
      id: 'soir',
      libelle: 'L1-AG - Licence 1 - SOIR',
      option: 'SOIR' as const,
      parcours: Object.assign(new Parcours(), { type: 'LICENCE' }),
      niveauEtude: Object.assign(new NiveauEtude(), { id: '1', libelle: 'Licence 1' }),
    });
    const classeMaster = Object.assign(new Classe(), {
      id: 'master',
      libelle: 'M1-GE - Master 1',
      option: 'JOUR' as const,
      parcours: Object.assign(new Parcours(), { type: 'MASTER' }),
      niveauEtude: Object.assign(new NiveauEtude(), { id: '4', libelle: 'Master 1' }),
    });
    const classeMba = Object.assign(new Classe(), {
      id: 'mba',
      libelle: 'MBA1-GDE - Gestion des entreprises',
      option: 'JOUR' as const,
    });
    const classeMba2 = Object.assign(new Classe(), {
      id: 'mba2',
      libelle: 'MBA2-LGPE - Leadership et gestion de projets',
      option: 'JOUR' as const,
    });
    component.classes = [classeJour, classeSoir, classeMaster, classeMba, classeMba2];
    component.filterClasseOption = 'JOUR';
    component.filterClasseParcours = 'LICENCE';
    component.filterClasseNiveau = 'LICENCE1';

    expect(component.classesFiltreesPlanning.map((classe) => classe.id)).toEqual(['jour']);

    component.filterClasseOption = 'SOIR';
    expect(component.classesFiltreesPlanning.map((classe) => classe.id)).toEqual(['soir']);

    component.filterClasseOption = '';
    component.filterClasseParcours = 'MBA';
    component.filterClasseNiveau = '';
    expect(component.classesFiltreesPlanning.map((classe) => classe.id)).toEqual(['mba', 'mba2']);

    component.filterClasseNiveau = 'MBA1';
    expect(component.classesFiltreesPlanning.map((classe) => classe.id)).toEqual(['mba']);
  });

  it('keeps parcours and level filters compatible in both directions', () => {
    component.filterClasseParcours = 'LICENCE';
    expect(component.niveauxFiltreClassePlanning.map((niveau) => niveau.value))
      .toEqual(['LICENCE1', 'LICENCE2', 'LICENCE3']);

    component.filterClasseNiveau = 'MASTER1';
    component.onPlanningNiveauChange();
    expect(component.filterClasseParcours).toBe('MASTER');
    expect(component.parcoursFiltreClassePlanning.map((parcours) => parcours.value)).toEqual(['MASTER']);
    expect(component.niveauxFiltreClassePlanning.map((niveau) => niveau.value)).toEqual(['MASTER1', 'MASTER2']);

    component.filterClasseParcours = 'MBA';
    component.onPlanningParcoursChange();
    expect(component.filterClasseNiveau).toBe('');
    expect(component.niveauxFiltreClassePlanning.map((niveau) => niveau.value)).toEqual(['MBA1', 'MBA2']);

    component.filterClasseNiveau = 'MBA1';
    component.onPlanningNiveauChange();
    expect(component.filterClasseParcours).toBe('MBA');
    expect(component.parcoursFiltreClassePlanning.map((parcours) => parcours.value)).toEqual(['MBA']);

    component.filterFormClasseParcours = 'LICENCE';
    component.filterFormClasseNiveau = 'MASTER1';
    component.onFormClasseParcoursChange();
    expect(component.filterFormClasseNiveau).toBe('');

    component.filterFormClasseNiveau = 'MASTER2';
    component.onFormClasseNiveauChange();
    expect(component.filterFormClasseParcours).toBe('MASTER');
    expect(component.niveauxFiltreClasseFormulaire.map((niveau) => niveau.value)).toEqual(['MASTER1', 'MASTER2']);

    component.filterFormClasseNiveau = 'MBA2';
    component.onFormClasseNiveauChange();
    expect(component.filterFormClasseParcours).toBe('MBA');
    expect(component.parcoursFiltreClasseFormulaire.map((parcours) => parcours.value)).toEqual(['MBA']);
    expect(component.niveauxFiltreClasseFormulaire.map((niveau) => niveau.value)).toEqual(['MBA1', 'MBA2']);
  });

  it('clears a selected planning class when it no longer matches the filters', () => {
    const classe = Object.assign(new Classe(), {
      id: 'soir',
      libelle: 'L1-AG - Licence 1 - SOIR',
      option: 'SOIR' as const,
      parcours: Object.assign(new Parcours(), { type: 'LICENCE' }),
      niveauEtude: Object.assign(new NiveauEtude(), { id: '1', libelle: 'Licence 1' }),
    });
    component.classes = [classe];
    component.filterClasseId = 'soir';
    component.filterClasseOption = 'JOUR';
    component.currentWeekStart = '2026-12-21';
    component.currentWeekEnd = '2026-12-27';
    const loadPlanning = spyOn(component, 'loadPlanning');

    component.onClassesPlanningFilterChange();

    expect(component.filterClasseId).toBe('');
    expect(loadPlanning).toHaveBeenCalledOnceWith('2026-12-21', '2026-12-27');
  });

  it('filters the class choices in the schedule forms without hiding their current selection', () => {
    const classeJour = Object.assign(new Classe(), { id: 'jour', option: 'JOUR' as const });
    const classeSoir = Object.assign(new Classe(), { id: 'soir', option: 'SOIR' as const });
    component.classes = [classeJour, classeSoir];
    component.filterClasseOption = 'JOUR';
    component.filterFormClasseOption = 'SOIR';
    component.nouvelleSeanceForm.get('classeGroupeIds')!.setValue(['jour']);

    expect(component.classesFiltreesFormulaire.map((classe) => classe.id)).toEqual(['jour', 'soir']);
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
      classeGroupeIds: ['12', '13'],
      salleDeClasseId: '5',
      salle: 'A1',
    });

    const payload = (component as any).collectFormData(component.nouvelleSeanceForm);

    expect(payload.classeGroupeId).toBe('12');
    expect(payload.classeGroupeIds).toEqual(['12', '13']);
  });

  it('creates a shared course session for all selected classes', () => {
    const seanceService = TestBed.inject(SeanceService);
    const createForClasses = spyOn(seanceService, 'createForClasses').and.returnValue(of([]));
    spyOn(component, 'loadPlanning');
    component.nouvelleSeanceForm.patchValue({
      titre: 'Comptabilité',
      jourSemaine: '1',
      classeGroupeIds: ['class-1', 'class-2'],
      dateDebut: '2026-12-01',
      dateFin: '2027-06-30',
      heureDebut: '08:00',
      heureFin: '10:00',
      cours: 'course-1',
      enseignant: 'teacher-1',
    });

    component.ajouterSeance();

    expect(createForClasses).toHaveBeenCalledWith(
      jasmine.objectContaining({ coursId: 'course-1', enseignantId: 'teacher-1' }),
      ['class-1', 'class-2'],
    );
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
      classeGroupeIds: ['class-1'],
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
