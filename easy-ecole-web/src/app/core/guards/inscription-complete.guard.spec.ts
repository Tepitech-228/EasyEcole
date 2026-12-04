import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, Route } from '@angular/router';
import { Observable } from 'rxjs';
import { LocalStorageService } from '../services/local-storage.service';
import { ToastService } from '../services/toast.service';
import { InscriptionCompleteGuard } from './inscription-complete.guard';

describe('InscriptionCompleteGuard', () => {
  let guard: InscriptionCompleteGuard;
  let httpMock: HttpTestingController;
  let toastService: jasmine.SpyObj<ToastService>;

  beforeEach(() => {
    const localStorageService = jasmine.createSpyObj('LocalStorageService', ['get']);
    const router = jasmine.createSpyObj('Router', ['navigate', 'parseUrl']);
    toastService = jasmine.createSpyObj('ToastService', ['error']);

    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        InscriptionCompleteGuard,
        { provide: LocalStorageService, useValue: localStorageService },
        { provide: Router, useValue: router },
        { provide: ToastService, useValue: toastService },
      ],
    });

    guard = TestBed.inject(InscriptionCompleteGuard);
    httpMock = TestBed.inject(HttpTestingController);
    localStorageService.get.and.returnValue(`header.${btoa(JSON.stringify({ role: 'apprenant' }))}.signature`);
  });

  afterEach(() => httpMock.verify());

  it('bloque le pôle E-learning pour un étudiant en présentiel', () => {
    let access: boolean | undefined;
    (guard.canLoad({ path: 'pole-elearning' } as Route, []) as Observable<boolean>)
      .subscribe(result => access = result);

    httpMock.expectOne(request => request.url.endsWith('/dossiers/mon-dossier'))
      .flush({ statut: 'actif', modeFormation: 'presentiel' });

    expect(access).toBe(false);
    expect(toastService.error).toHaveBeenCalledWith(
      'Le pôle E-learning est réservé aux étudiants inscrits en ligne.',
    );
  });

  it('autorise le pôle E-learning pour un étudiant inscrit en ligne', () => {
    let access: boolean | undefined;
    (guard.canLoad({ path: 'pole-elearning' } as Route, []) as Observable<boolean>)
      .subscribe(result => access = result);

    httpMock.expectOne(request => request.url.endsWith('/dossiers/mon-dossier'))
      .flush({ statut: 'actif', modeFormation: 'en_ligne' });

    expect(access).toBe(true);
    expect(toastService.error).not.toHaveBeenCalled();
  });
});
