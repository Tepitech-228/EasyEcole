import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { of } from 'rxjs';
import { AuthService } from 'src/app/data/modules/auth/services/auth.service';
import { BordereauService } from 'src/app/data/modules/inscription/services/bordereau.service';
import { AnneeAcademiqueService } from 'src/app/data/modules/inscription/services/annee-academique.service';
import { NiveauEtudeService } from 'src/app/data/modules/inscription/services/niveau-etude.service';
import { ParcoursService } from 'src/app/data/modules/inscription/services/parcours.service';
import { SessionService } from 'src/app/data/modules/inscription/services/session.service';
import { ToastService } from 'src/app/core/services/toast.service';
import { ValidationBordereauxPageComponent } from './validation-bordereaux-page.component';

describe('ValidationBordereauxPageComponent', () => {
  let component: ValidationBordereauxPageComponent;
  let fixture: ComponentFixture<ValidationBordereauxPageComponent>;
  let bordereauService: jasmine.SpyObj<BordereauService>;

  beforeEach(async () => {
    bordereauService = jasmine.createSpyObj<BordereauService>('BordereauService', [
      'getAll',
      'verifierUniciteCabinet',
      'valider',
      'rejeter',
      'batchRejeter',
      'prendreEnChargeAudit',
      'libererAudit',
      'downloadBordereau',
    ]);
    bordereauService.getAll.and.returnValue(of({ data: [], pagination: { total: 0, totalPages: 0 } }));

    await TestBed.configureTestingModule({
      imports: [FormsModule, ReactiveFormsModule],
      declarations: [ValidationBordereauxPageComponent],
      providers: [
        { provide: BordereauService, useValue: bordereauService },
        { provide: AuthService, useValue: { getSitesMoi: () => of([]) } },
        { provide: AnneeAcademiqueService, useValue: { getAll: () => of([]) } },
        { provide: NiveauEtudeService, useValue: { getAll: () => of([]) } },
        { provide: ParcoursService, useValue: { getAll: () => of([]) } },
        { provide: SessionService, useValue: { getAll: () => of([]) } },
        { provide: ToastService, useValue: { success: jasmine.createSpy(), warning: jasmine.createSpy(), error: jasmine.createSpy() } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(ValidationBordereauxPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    bordereauService.getAll.calls.reset();
  });

  afterEach(() => fixture.destroy());

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('sends the selected site and type filters to the API', () => {
    component.selectedEtablissementId = '42';
    component.activeFilter = 'inscription';

    component.getBordereauxEnAttente();

    expect(bordereauService.getAll).toHaveBeenCalledWith(
      jasmine.objectContaining({
        etablissementId: '42',
        type: 'inscription',
      }),
    );
  });

  it('resets pagination and reloads when the site changes', () => {
    component.currentPage = 3;
    const reload = spyOn(component, 'getBordereauxEnAttente');

    component.onSiteChange();

    expect(component.currentPage).toBe(1);
    expect(reload).toHaveBeenCalled();
  });
});
