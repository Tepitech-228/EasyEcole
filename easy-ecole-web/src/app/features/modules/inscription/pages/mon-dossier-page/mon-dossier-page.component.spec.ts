import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';

import { MonDossierPageComponent } from './mon-dossier-page.component';
import { DossierEtudiantService } from 'src/app/data/modules/inscription/services/dossier-etudiant.service';
import { ApprenantService } from 'src/app/data/modules/auth/services/apprenant.service';
import { DemandeInscriptionService } from 'src/app/data/modules/inscription/services/demande-inscription.service';
import { DocGenDocumentService } from 'src/app/data/modules/docgen/services/docgen-document.service';
import { ToastService } from 'src/app/core/services/toast.service';

describe('MonDossierPageComponent', () => {
  let component: MonDossierPageComponent;
  let fixture: ComponentFixture<MonDossierPageComponent>;

  beforeEach(async () => {
    const dossierServiceSpy = jasmine.createSpyObj('DossierEtudiantService', ['getMonDossier', 'telechargerCarteUrl']);
    dossierServiceSpy.getMonDossier.and.returnValue(of({ id: '1', codeQR: 'QR-1' }));
    dossierServiceSpy.telechargerCarteUrl.and.returnValue('/cartes/1/download');

    const apprenantServiceSpy = jasmine.createSpyObj('ApprenantService', ['getMonQrCodeBlob']);
    apprenantServiceSpy.getMonQrCodeBlob.and.returnValue(of(new Blob(['qr'], { type: 'image/png' })));

    const demandeInscriptionServiceSpy = jasmine.createSpyObj('DemandeInscriptionService', ['getAll']);
    demandeInscriptionServiceSpy.getAll.and.returnValue(of({ data: [] }));

    const docgenServiceSpy = jasmine.createSpyObj('DocGenDocumentService', ['getMyDocuments', 'generateStudent', 'download']);
    docgenServiceSpy.getMyDocuments.and.returnValue(of({ success: true, data: [] }));
    docgenServiceSpy.generateStudent.and.returnValue(of({ success: true, data: [{ id: 'doc-1', reference: 'REF-1' }] }));
    docgenServiceSpy.download.and.returnValue(of(new Blob()));

    await TestBed.configureTestingModule({
      declarations: [ MonDossierPageComponent ],
      imports: [HttpClientTestingModule],
      providers: [
        { provide: DossierEtudiantService, useValue: dossierServiceSpy },
        { provide: ApprenantService, useValue: apprenantServiceSpy },
        { provide: DemandeInscriptionService, useValue: demandeInscriptionServiceSpy },
        { provide: DocGenDocumentService, useValue: docgenServiceSpy },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success', 'error']) },
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate']) }
      ]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(MonDossierPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('affiche le téléchargement du QR étudiant dans le dossier', () => {
    const downloadLink = fixture.nativeElement.querySelector('a[download="code-qr-etudiant.png"]');
    expect(downloadLink).toBeTruthy();
    expect(downloadLink.textContent).toContain('Télécharger mon QR code');
  });
});
