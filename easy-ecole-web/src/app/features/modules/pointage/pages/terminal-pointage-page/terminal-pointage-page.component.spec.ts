import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { Observable, of, Subject, throwError } from 'rxjs';
import { PointageService } from 'src/app/data/modules/inscription/services/pointage.service';
import { AuthService } from 'src/app/data/modules/auth/services/auth.service';
import { SocketService, TerminalAttendanceEvent } from 'src/app/core/services/socket.service';
import { TerminalPointagePageComponent } from './terminal-pointage-page.component';

describe('TerminalPointagePageComponent', () => {
  let fixture: ComponentFixture<TerminalPointagePageComponent>;
  let pointageService: jasmine.SpyObj<PointageService>;
  let socketService: jasmine.SpyObj<SocketService>;
  let terminalAttendanceEvents: Subject<TerminalAttendanceEvent>;

  const dispatchKey = (key: string, target?: EventTarget): void => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true });
    (target ?? document).dispatchEvent(event);
  };

  const typeFast = (text: string, target?: EventTarget): void => {
    for (let i = 0; i < text.length; i++) {
      dispatchKey(text.charAt(i), target);
    }
  };

  const dispatchAltGraphKey = (key: string): void => {
    const event = new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      ctrlKey: true,
      altKey: true
    });
    Object.defineProperty(event, 'getModifierState', {
      value: (modifier: string) => modifier === 'AltGraph'
    });
    document.dispatchEvent(event);
  };

  beforeEach(async () => {
    localStorage.removeItem(TerminalPointagePageComponent.ATTENDANCE_STREAM_FILTER_STORAGE_KEY);
    terminalAttendanceEvents = new Subject<TerminalAttendanceEvent>();
    pointageService = jasmine.createSpyObj<PointageService>(
      'PointageService',
      [
        'getToday',
        'verifierStatutByQR',
        'pointerParQR',
        'pointerDepartByScan',
        'pointerFinCoursByScan',
        'getTerminauxHikvision',
        'creerTerminalHikvision',
        'testerTerminalHikvision',
        'modifierEtatTerminalHikvision'
      ]
    );
    pointageService.getToday.and.returnValue(throwError(() => new Error('network unavailable')));
    pointageService.getTerminauxHikvision.and.returnValue(of([]));
    socketService = jasmine.createSpyObj<SocketService>('SocketService', ['connect', 'onTerminalAttendance']);
    socketService.onTerminalAttendance.and.returnValue(terminalAttendanceEvents.asObservable());
    pointageService.verifierStatutByQR.and.returnValue(of({ statut: 'vert', utilisateurId: 'u1', nom: 'Test' }));
    pointageService.pointerParQR.and.returnValue(of({
      success: true,
      mode: 'arrivee',
      pointage: { heureArrivee: '08:00:00', heureDepart: null } as any
    }));
    pointageService.pointerDepartByScan.and.returnValue(of({
      success: true,
      requiresConfirmation: true,
      mode: 'depart',
      heureDepart: '17:00:00',
      confirmationToken: 'terminal-depart-token'
    } as any));
    pointageService.pointerFinCoursByScan.and.returnValue(of({
      heureArrivee: '08:15:00',
      heureDepart: '08:55:00'
    } as any));

    await TestBed.configureTestingModule({
      declarations: [TerminalPointagePageComponent],
      providers: [
        { provide: PointageService, useValue: pointageService },
        { provide: SocketService, useValue: socketService },
        { provide: AuthService, useValue: { getSitesMoi: () => of([]) } }
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(TerminalPointagePageComponent);
  });

  it('keeps a distinct status color on the attendance result', () => {
    const component = fixture.componentInstance;
    component.scanSuccess = 'Passage enregistré.';
    component.lastAttendanceName = 'Jane Doe';
    component.lastAttendanceRoleCode = 'apprenant';
    component.lastAttendanceSituationFinanciere = {
      sommeGlobale: 3000,
      montantPaye: 1000,
      resteAPayer: 2000,
      estAJour: false,
      echeancesEnRetard: 1,
      echeancesPayees: 1,
      echeancesTotales: 2,
      moisEnCours: null,
      echeances: []
    };
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.pointage-attendance-result--warning')).not.toBeNull();
    expect(window.getComputedStyle(fixture.nativeElement.querySelector('.pointage-attendance-result')).backgroundColor)
      .toBe('rgb(185, 28, 28)');
    expect(fixture.nativeElement.querySelector('.pointage-state-card--financial-warning')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.pointage-finance--result-warning')).not.toBeNull();

    component.lastAttendanceSituationFinanciere = {
      ...component.lastAttendanceSituationFinanciere!,
      estAJour: true,
      echeancesEnRetard: 0
    };
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.pointage-attendance-result--success')).not.toBeNull();
    expect(window.getComputedStyle(fixture.nativeElement.querySelector('.pointage-attendance-result')).backgroundColor)
      .toBe('rgb(4, 120, 87)');
    expect(fixture.nativeElement.querySelector('.pointage-state-card--success')).not.toBeNull();

    component.lastAttendanceSituationFinanciere = {
      ...component.lastAttendanceSituationFinanciere!,
      montantPaye: 3000,
      resteAPayer: 0
    };
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.pointage-attendance-result--settled')).not.toBeNull();
    expect(window.getComputedStyle(fixture.nativeElement.querySelector('.pointage-attendance-result')).backgroundColor)
      .toBe('rgb(29, 78, 216)');
    expect(fixture.nativeElement.querySelector('.pointage-state-card--solde')).not.toBeNull();
  });

  it('formats FCFA amounts without decimal fractions', () => {
    const formatted = fixture.componentInstance.formatCurrency(44999.9);

    expect(formatted.replace(/\D/g, '')).toBe('45000');
    expect(formatted).not.toMatch(/[.,]\d/);
  });

  it('fills the entire scanned student card with the financial status color', () => {
    const component = fixture.componentInstance as any;
    const cases = [
      { statut: 'rouge', background: 'rgb(255, 0, 0)', className: 'pointage-scanned-card--rouge' },
      { statut: 'vert', background: 'rgb(0, 255, 0)', className: 'pointage-scanned-card--vert' },
      { statut: 'bleu', background: 'rgb(0, 0, 255)', className: 'pointage-scanned-card--bleu' }
    ];

    for (const result of cases) {
      component.displayScannedResult({
        statut: result.statut,
        utilisateurId: 'u1',
        nom: 'Test',
        situationFinanciere: { statutPointage: result.statut }
      }, false);
      fixture.detectChanges();

      const card = fixture.nativeElement.querySelector('.pointage-scanned-card') as HTMLElement;
      expect(card.classList.contains(result.className)).toBeTrue();
      expect(getComputedStyle(card).backgroundColor).toBe(result.background);
      const layout = fixture.nativeElement.querySelector('.pointage-scanned-layout');
      expect(card.parentElement).toBe(layout);
      expect(layout.querySelector('.pointage-finance--result')?.parentElement).toBe(layout);
      expect(layout.querySelector('.pointage-finance-recap')?.parentElement).toBe(layout);
      const heading = card.querySelector('h4');
      const badge = card.querySelector('.pointage-scanned-badge');
      expect(heading).not.toBeNull();
      expect(badge).not.toBeNull();
      if (heading && badge) {
        expect(getComputedStyle(heading).color).toBe('rgb(255, 255, 255)');
        expect(getComputedStyle(badge).color).toBe('rgb(255, 255, 255)');
      }
      expect(fixture.nativeElement.querySelector('.pointage-scanned-actions button')?.textContent)
        .toContain('Enregistrer le passage');
    }
  });

  it('distinguishes paid, partial, overdue, and upcoming installments', () => {
    const component = fixture.componentInstance as any;
    const paid = { estPaye: true, montantPaye: 40000 };
    const partial = { estPaye: false, montantPaye: 40000 };
    const overdue = { estPaye: false, montantPaye: 0, enRetard: true };
    const upcoming = { estPaye: false, montantPaye: 0, enRetard: false };

    expect(component.styleLigneSituation(paid)).toEqual({ backgroundColor: '#E8F5E9' });
    expect(component.styleLigneSituation(partial)).toEqual({ backgroundColor: '#FFF3E0' });
    expect(component.styleLigneSituation(overdue)).toEqual({ backgroundColor: '#FFEBEE' });
    expect(component.styleLigneSituation(upcoming)).toEqual({ backgroundColor: '#FFFFFF' });
    expect(component.styleStatutLigneSituation(paid)).toEqual({ backgroundColor: '#15803D', color: '#FFFFFF' });
    expect(component.styleStatutLigneSituation(partial)).toEqual({ backgroundColor: '#FEF3C7', color: '#92400E' });
    expect(component.styleStatutLigneSituation(overdue)).toEqual({ backgroundColor: '#DC2626', color: '#FFFFFF' });
    expect(component.styleStatutLigneSituation(upcoming)).toEqual({ backgroundColor: '#E2E8F0', color: '#475569' });
    expect(component.libelleStatutLigneSituation(overdue)).toBe('NON PAYÉ');
    expect(component.libelleStatutLigneSituation(upcoming)).toBe('À VENIR');
    expect(component.libelleLigneSituation({
      type: 'scolarite',
      numeroEcheance: 1,
      dateLimite: '2026-10-04'
    })).toBe('Échéance 1 (04 Oct)');
  });

  it('shows the four financial totals from the pointage situation', () => {
    const component = fixture.componentInstance;
    component.scanSuccess = 'Passage enregistré.';
    component.lastAttendanceName = 'Jane Doe';
    component.lastAttendanceRoleCode = 'apprenant';
    component.lastAttendanceSituationFinanciere = {
      sommeGlobale: 709999,
      montantAttenduDate: 201000,
      montantPaye: 40000,
      montantExigibleImpayé: 161000,
      resteAPayer: 669999,
      estAJour: false,
      echeancesEnRetard: 1,
      echeancesPayees: 1,
      echeancesTotales: 10,
      moisEnCours: null,
      echeancesInscription: [],
      echeances: [{
        numeroEcheance: 1,
        type: 'scolarite',
        mois: '2026-09',
        montant: 67000,
        montantPaye: 0,
        resteAPayer: 67000,
        devise: 'XAF',
        dateLimite: '2026-10-04',
        statut: 'en_retard',
        estPaye: false,
        enRetard: true
      }]
    };
    fixture.detectChanges();

    const result = fixture.nativeElement.querySelector('.pointage-result-shell--student') as HTMLElement;
    expect(result.textContent).toContain('Montant exigé');
    const amounts = Array.from(result.querySelectorAll('.pointage-finance-summary--recap strong'))
      .map(element => (element.textContent || '').replace(/\D/g, ''));
    expect(amounts).toEqual(['201000', '40000', '161000', '669999']);
    expect(result.textContent).toContain('Échéance 1 (04 Oct)');
    expect(result.querySelectorAll('.pointage-finance-summary--recap .pointage-finance-summary-item').length).toBe(4);
  });

  it('prefers the full pointage message over the short financial summary', () => {
    const component = fixture.componentInstance as any;

    component.displayScannedResult({
      statut: 'vert',
      messagePointage: 'Nom, Passage N°1. Vous avez payé au total 175 000 FCFA, vous êtes à jour, merci pour votre paiement.',
      situationFinanciere: {
        statutPointage: 'vert',
        messagePointage: 'Tu es à jour.'
      }
    }, false);

    expect(component.scannedUser.message)
      .toBe('Nom, Passage N°1. Vous avez payé au total 175 000 FCFA, vous êtes à jour, merci pour votre paiement.');
  });

  it('records an overdue student scan and keeps its red financial result visible', () => {
    const component = fixture.componentInstance as any;
    const situationFinanciere = {
      sommeGlobale: 489999,
      montantPaye: 40000,
      resteAPayer: 449999,
      estAJour: false,
      statutPointage: 'rouge',
      echeancesEnRetard: 1,
      echeancesPayees: 1,
      echeancesTotales: 10,
      moisEnCours: null,
      echeances: []
    };
    pointageService.getToday.and.returnValue(of(null));
    pointageService.verifierStatutByQR.and.returnValue(of({
      statut: 'rouge',
      utilisateurId: 'u1',
      nom: 'Doe',
      prenoms: 'Jane',
      role: 'apprenant',
      situationFinanciere
    } as any));
    pointageService.pointerParQR.and.returnValue(of({
      success: true,
      mode: 'passage',
      heureEvenement: '10:35:00',
      pointage: { heureArrivee: '08:00:00', heureDepart: null } as any
    }));
    fixture.detectChanges();
    component.voiceAnnouncementsEnabled = false;
    spyOn(component, 'playBeepSucces');
    component.readerQueue.push({ codeQR: 'signed-qr', mode: 'arrivee' });
    component.processNextReaderScan();
    fixture.detectChanges();

    expect(pointageService.pointerParQR).toHaveBeenCalledWith('signed-qr');
    const result = fixture.nativeElement.querySelector('.pointage-result-shell--student');
    const attendanceCard = result.querySelector('.pointage-attendance-result--warning');
    const financeCard = result.querySelector('.pointage-finance--result');
    const recap = result.querySelector('.pointage-finance-recap');
    expect(attendanceCard).not.toBeNull();
    expect(financeCard).not.toBeNull();
    expect(financeCard.textContent).toContain('489 999');
    expect(attendanceCard.parentElement.classList.contains('pointage-attendance-column')).toBeTrue();
    expect(financeCard.parentElement).toBe(result);
    expect(recap.parentElement).toBe(result);
  });

  it('displays the actual QR scan time in the shared attendance result card', () => {
    pointageService.pointerParQR.and.returnValue(of({
      success: true,
      mode: 'passage',
      heureEvenement: '10:35:00',
      pointage: { heureArrivee: '08:00:00', heureDepart: null } as any
    } as any));
    fixture.detectChanges();
    fixture.componentInstance.scannedUser = {
      userId: '42',
      nom: 'Doe',
      prenoms: 'Jane',
      role: 'apprenant',
      statut: 'vert',
      matricule: 'APP042'
    };
    Object.assign(fixture.componentInstance, { scannedCodeQR: 'signed-qr' });

    fixture.componentInstance.pointerScannedUser('arrivee');
    fixture.detectChanges();

    expect(fixture.componentInstance.lastAttendanceEventTime).toBe('10:35');
    expect(fixture.nativeElement.querySelector('.pointage-success-person').textContent).toContain('Jane Doe');
    expect(fixture.nativeElement.querySelector('.pointage-attendance-time').textContent).toContain('10:35');
  });

  it('keeps a manually recorded result visible until the operator starts another scan', () => {
    const component = fixture.componentInstance;
    component.voiceAnnouncementsEnabled = false;
    component.autoAdvanceMode = false;
    component.scannedUser = { userId: '42', nom: 'Doe', prenoms: 'Jane', role: 'apprenant' };
    Object.assign(component, { scannedCodeQR: 'signed-qr' });

    jasmine.clock().install();
    try {
      component.pointerScannedUser('arrivee');
      jasmine.clock().tick(5000);
      expect(component.scanSuccess).toContain('Arrivée pointée');
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('automatically records camera QR scans and waits for the next scan without a continue action', () => {
    fixture.detectChanges();
    const component = fixture.componentInstance as any;
    component.voiceAnnouncementsEnabled = false;
    spyOn(component, 'playBeep');
    spyOn(component, 'playBeepSucces');

    component.onScanSuccess('signed-qr');
    fixture.detectChanges();

    expect(pointageService.verifierStatutByQR).toHaveBeenCalledWith('signed-qr');
    expect(pointageService.pointerParQR).toHaveBeenCalledWith('signed-qr');
    expect(fixture.nativeElement.querySelector('.pointage-scanned-actions')).toBeNull();
    expect(fixture.nativeElement.querySelector('.pointage-scanner-header button')).toBeNull();
  });

  it('announces scheduled teacher course starts and ends through the voice device', () => {
    const speak = spyOn(window.speechSynthesis, 'speak');
    pointageService.getToday.and.returnValue(of(null));
    fixture.detectChanges();

    terminalAttendanceEvents.next({
      utilisateurId: 31,
      nom: 'Doe',
      prenoms: 'Jane',
      role: 'enseignant',
      employeeNoString: 'ENS031',
      date: '2026-10-17',
      time: '08:15:30',
      mode: 'arrivee',
      etablissementId: 1,
      seancePointage: {
        action: 'debut',
        seanceId: 81,
        cours: 'Mathématiques',
        heureDebutPrevue: '08:00:00',
        heureFinPrevue: '09:00:00',
        heureDebutReelle: '08:15:30',
        heureFinReelle: null,
        heureReelle: '08:15:30'
      }
    });

    expect(speak.calls.mostRecent().args[0].text).toContain('Début du cours Mathématiques à 08:15');
    expect(fixture.componentInstance.scanSuccess).toContain('Début du cours');

    terminalAttendanceEvents.next({
      utilisateurId: 31,
      nom: 'Doe',
      prenoms: 'Jane',
      role: 'enseignant',
      employeeNoString: 'ENS031',
      date: '2026-10-17',
      time: '08:55:00',
      mode: 'passage',
      etablissementId: 1,
      seancePointage: {
        action: 'fin',
        seanceId: 81,
        cours: 'Mathématiques',
        heureDebutPrevue: '08:00:00',
        heureFinPrevue: '09:00:00',
        heureDebutReelle: '08:15:30',
        heureFinReelle: null,
        heureReelle: '08:55:00',
        confirmationToken: 'course-end-token'
      }
    });

    expect(speak.calls.mostRecent().args[0].text).toContain('Voulez-vous confirmer la fin du cours');
    fixture.componentInstance.departureReason = 'Raison de service';
    fixture.componentInstance.confirmerDepart();
    expect(speak.calls.mostRecent().args[0].text).toContain('Fin du cours Mathématiques à 08:55');
  });

  it('announces that an unscheduled teacher cannot point', () => {
    const speak = spyOn(window.speechSynthesis, 'speak');
    pointageService.getToday.and.returnValue(of(null));
    fixture.detectChanges();

    terminalAttendanceEvents.next({
      utilisateurId: 31,
      nom: 'Doe',
      prenoms: 'Jane',
      role: 'enseignant',
      employeeNoString: 'ENS031',
      date: '2026-10-17',
      time: '07:59:59',
      mode: 'refuse',
      etablissementId: 1,
      motifRefus: 'Vous n’êtes pas programmé à cette heure. Aucun pointage n’a été enregistré.',
      enseignantNonProgramme: true
    });

    expect(speak.calls.mostRecent().args[0].text)
      .toBe('Vous n’êtes pas programmé à cette heure. Aucun pointage n’a été enregistré.');
    expect(fixture.componentInstance.scanError).toContain('pas programmé à cette heure');
  });

  it('shows an actionable error instead of claiming there was no pointage', () => {
    fixture.detectChanges();

    expect(fixture.componentInstance.loading).toBeFalse();
    expect(fixture.componentInstance.loadError).toContain('Impossible de récupérer');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.pointage-self-empty')).toBeNull();
  });

  it('filters Hikvision events by the selected population without affecting QR scans', () => {
    const component = fixture.componentInstance;
    component.loading = false;
    component.loadError = '';
    component.persistAttendanceStreamFilter('etudiant');
    fixture.detectChanges();

    const staffEvent: TerminalAttendanceEvent = {
      utilisateurId: 31,
      nom: 'Doe',
      prenoms: 'Jane',
      role: 'enseignant',
      employeeNoString: 'ENS031',
      date: '2026-10-17',
      time: '08:15:30',
      mode: 'arrivee',
      etablissementId: 1
    };
    terminalAttendanceEvents.next(staffEvent);
    expect(component.lastAttendanceName).toBe('');
    expect(component.scanSuccess).toBe('');

    terminalAttendanceEvents.next({ ...staffEvent, role: 'apprenant', employeeNoString: 'ESA001' });
    expect(component.lastAttendanceName).toBe('Jane Doe');

    component.persistAttendanceStreamFilter('personnel');
    terminalAttendanceEvents.next({ ...staffEvent, role: 'apprenant', employeeNoString: 'ESA002' });
    expect(component.lastAttendanceName).toBe('Jane Doe');
    terminalAttendanceEvents.next(staffEvent);
    expect(component.lastAttendanceName).toBe('Jane Doe');
    expect(component.lastAttendanceRoleCode).toBe('enseignant');

    component.persistAttendanceStreamFilter('tous');
    terminalAttendanceEvents.next({ ...staffEvent, role: 'apprenant', employeeNoString: 'ESA003' });
    expect(component.lastAttendanceRoleCode).toBe('apprenant');
  });

  it('restores the selected Hikvision filter after the terminal page is recreated', () => {
    fixture.componentInstance.persistAttendanceStreamFilter('personnel');
    expect(localStorage.getItem(TerminalPointagePageComponent.ATTENDANCE_STREAM_FILTER_STORAGE_KEY))
      .toBe('personnel');

    fixture.destroy();
    fixture = TestBed.createComponent(TerminalPointagePageComponent);

    expect(fixture.componentInstance.attendanceStreamFilter).toBe('personnel');
  });

  it('announces a saved Hikvision attendance event received over Socket.IO', () => {
    const speak = spyOn(window.speechSynthesis, 'speak');
    pointageService.getToday.and.returnValue(of(null));
    fixture.componentInstance.loading = false;
    fixture.componentInstance.loadError = '';
    fixture.detectChanges();
    terminalAttendanceEvents.next({
      utilisateurId: 12,
      nom: 'Doe',
      prenoms: 'Jane',
      role: 'apprenant',
      employeeNoString: '68624276',
      matricule: '2026-L1-J-26-ESA',
      date: '2026-10-18',
      time: '09:18:22',
      mode: 'arrivee',
      etablissementId: 1,
      avertissementPaiement: 'Échéance mois 2 partiellement payée.',
      messagePointage: '🟢 Bravo Jane Doe - 1ère année, vous êtes à jour.\nProchaine échéance : Échéance 2 - 1 500 F avant le 5 Décembre à 17h.\nPassage : 09h18',
      situationFinanciere: {
        sommeGlobale: 3000,
        montantPaye: 1500,
        resteAPayer: 1500,
        estAJour: true,
        echeancesEnRetard: 0,
        echeancesPayees: 1,
        echeancesTotales: 2,
        moisEnCours: null,
        echeances: [
          {
            id: 1,
            numeroEcheance: 1,
            type: 'inscription',
            mois: '2026-09',
            montant: 1000,
            montantPaye: 1000,
            resteAPayer: 0,
            devise: 'XAF',
            dateLimite: '2026-09-01',
            statut: 'paye',
            estPaye: true,
            enRetard: false
          },
          {
            id: 2,
            numeroEcheance: 2,
            type: 'scolarite',
            mois: '2026-11',
            montant: 2000,
            montantPaye: 500,
            resteAPayer: 1500,
            devise: 'XAF',
            dateLimite: '2026-11-01',
            statut: 'partiel',
            estPaye: false,
            enRetard: false
          }
        ]
      },
      photo: 'jane-doe.jpg',
      photoType: 'apprenant'
    });

    expect(fixture.componentInstance.lastAttendanceName).toBe('Jane Doe');
    expect(fixture.componentInstance.lastAttendanceRole).toBe('Étudiant autorisé');
    expect(fixture.componentInstance.lastAttendanceMatricule).toBe('2026-L1-J-26-ESA');
    expect(fixture.componentInstance.lastAttendancePhotoUrl).toContain('/media/photos/apprenants/jane-doe.jpg');
    expect(fixture.componentInstance.scanSuccess).toBe(
      '🟢 Bravo Jane Doe - 1ère année, vous êtes à jour.\nProchaine échéance : Échéance 2 - 1 500 F avant le 5 Décembre à 17h.\nPassage : 09h18'
    );
    expect(fixture.componentInstance.scanWarning).toBe('Échéance mois 2 partiellement payée.');
    expect(fixture.componentInstance.lastAttendanceSituationFinanciere?.sommeGlobale).toBe(3000);
    expect(speak.calls.mostRecent().args[0].text).toContain('Bravo Jane Doe - 1ère année, vous êtes à jour.');
    expect(speak.calls.mostRecent().args[0].text).toContain('Échéance 2');
    expect(speak.calls.mostRecent().args[0].text).toContain('Passage : 09h18');
    expect(speak.calls.mostRecent().args[0].text).toContain('Attention. Échéance mois 2 partiellement payée.');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.pointage-state-card--success img')?.getAttribute('src'))
      .toContain('/media/photos/apprenants/jane-doe.jpg');
    expect(fixture.nativeElement.querySelector('.pointage-success-matricule')?.textContent)
      .toContain('2026-L1-J-26-ESA');
  });

  it('keeps the Hikvision result in automatic-wait mode without a continue button', () => {
    pointageService.getToday.and.returnValue(of(null));
    const component = fixture.componentInstance as any;
    component.loading = false;
    component.loadError = '';
    component.voiceAnnouncementsEnabled = false;
    spyOn(component, 'playBeepSucces');
    fixture.detectChanges();

    terminalAttendanceEvents.next({
      utilisateurId: 12,
      nom: 'Doe',
      prenoms: 'Jane',
      role: 'apprenant',
      employeeNoString: 'ESA001',
      date: '2026-10-18',
      time: '09:18:22',
      mode: 'arrivee',
      etablissementId: 1
    });
    fixture.detectChanges();

    expect(component.autoAdvanceMode).toBeTrue();
    expect(fixture.nativeElement.querySelector('.pointage-attendance-result button')).toBeNull();
    expect(fixture.nativeElement.querySelector('.pointage-attendance-result [role="status"]').textContent)
      .toContain('En attente du prochain passage');
    expect(fixture.nativeElement.querySelector('.pointage-scanner-header button')).toBeNull();
  });

  it('shows and announces the partial-payment warning after a QR pointage', () => {
    const speak = spyOn(window.speechSynthesis, 'speak');
    pointageService.getToday.and.returnValue(of(null));
    pointageService.pointerParQR.and.returnValue(of({
      success: true,
      mode: 'passage',
      pointage: { heureArrivee: '08:00:00', heureDepart: null } as any,
      avertissementPaiement: 'Échéance mois 2 partiellement payée.'
    }));
    fixture.detectChanges();

    fixture.componentInstance.scannedUser = { userId: '42', nom: 'Doe', prenoms: 'Jane', role: 'apprenant' };
    Object.assign(fixture.componentInstance, { scannedCodeQR: 'signed-qr' });
    fixture.componentInstance.pointerScannedUser('arrivee');

    expect(fixture.componentInstance.scanWarning).toBe('Échéance mois 2 partiellement payée.');
    expect(speak.calls.mostRecent().args[0].text).toContain('Attention. Échéance mois 2 partiellement payée.');
  });

  it('asks staff whether the second Hikvision scan is a departure, but does not ask on arrival', () => {
    pointageService.getToday.and.returnValue(of(null));
    const speak = spyOn(window.speechSynthesis, 'speak');
    fixture.detectChanges();

    const staffEvent: TerminalAttendanceEvent = {
      utilisateurId: 42,
      nom: 'Doe',
      prenoms: 'Jane',
      role: 'enseignant',
      employeeNoString: 'ENS042',
      date: '2026-10-18',
      time: '17:00:00',
      mode: 'arrivee',
      etablissementId: 1
    };
    terminalAttendanceEvents.next(staffEvent);
    expect(pointageService.pointerDepartByScan).not.toHaveBeenCalled();

    terminalAttendanceEvents.next({ ...staffEvent, mode: 'passage' });
    fixture.detectChanges();

    expect(pointageService.pointerDepartByScan).toHaveBeenCalledOnceWith('42');
    expect(fixture.componentInstance.departureConfirmation?.userId).toBe('42');
    expect(fixture.componentInstance.departureConfirmation?.matricule).toBe('ENS042');
    expect(fixture.nativeElement.querySelector('.pointage-departure-confirmation').textContent)
      .toContain('Voulez-vous pointer le départ de');
    expect(speak.calls.mostRecent().args[0].text).toContain('Voulez-vous pointer le départ de Jane Doe');
  });

  it('shows worked hours in a result popup after confirming a terminal staff departure', () => {
    pointageService.getToday.and.returnValue(of(null));
    pointageService.pointerDepartByScan.and.returnValues(
      of({
        success: true,
        requiresConfirmation: true,
        mode: 'depart',
        heureDepart: '17:00:00',
        confirmationToken: 'terminal-depart-token'
      } as any),
      of({
        success: true,
        mode: 'depart',
        pointage: { heureArrivee: '08:00:00', heureDepart: '17:00:00' } as any
      } as any)
    );
    fixture.detectChanges();
    terminalAttendanceEvents.next({
      utilisateurId: 42,
      nom: 'Doe',
      prenoms: 'Jane',
      role: 'enseignant',
      employeeNoString: 'ENS042',
      date: '2026-10-18',
      time: '17:00:00',
      mode: 'passage',
      etablissementId: 1
    });

    fixture.componentInstance.confirmerDepart();
    fixture.detectChanges();

    expect(pointageService.pointerDepartByScan).toHaveBeenCalledWith('42', 'terminal-depart-token');
    expect(fixture.componentInstance.departureResultPopup?.minutesTotales).toBe(540);
    expect(fixture.nativeElement.querySelector('.pointage-departure-result').textContent)
      .toContain('Temps total effectué');
    expect(fixture.nativeElement.querySelector('.pointage-departure-result').textContent)
      .toContain('9 h 00');
    expect(fixture.nativeElement.querySelector('.pointage-departure-result').textContent)
      .toContain('Heures supplémentaires');

    fixture.componentInstance.fermerResultatDepart();
    expect(fixture.componentInstance.departureResultPopup).toBeNull();
  });

  it('asks before recording a scheduled teacher course end and announces it after confirmation', () => {
    pointageService.getToday.and.returnValue(of(null));
    const speak = spyOn(window.speechSynthesis, 'speak');
    fixture.detectChanges();
    terminalAttendanceEvents.next({
      utilisateurId: 42,
      nom: 'Doe',
      prenoms: 'Jane',
      role: 'enseignant',
      employeeNoString: 'ENS042',
      date: '2026-10-18',
      time: '08:55:00',
      mode: 'passage',
      etablissementId: 1,
      seancePointage: {
        action: 'fin',
        seanceId: 81,
        cours: 'Mathématiques',
        heureDebutPrevue: '08:00:00',
        heureFinPrevue: '09:00:00',
        heureDebutReelle: '08:15:00',
        heureFinReelle: null,
        heureReelle: '08:55:00',
        confirmationToken: 'course-end-token'
      }
    });
    fixture.detectChanges();

    expect(pointageService.pointerFinCoursByScan).not.toHaveBeenCalled();
    expect(pointageService.pointerDepartByScan).not.toHaveBeenCalled();
    expect(fixture.componentInstance.departureConfirmation?.seancePointage?.cours).toBe('Mathématiques');
    expect(fixture.nativeElement.querySelector('.pointage-departure-confirmation').textContent)
      .toContain('Voulez-vous enregistrer la fin du cours Mathématiques');
    expect(fixture.nativeElement.querySelector('#pointage-motif-depart')).not.toBeNull();
    expect(speak.calls.mostRecent().args[0].text).toContain('Voulez-vous confirmer la fin du cours');

    fixture.componentInstance.confirmerDepart();
    expect(fixture.componentInstance.departureReasonError).toContain('motif');
    expect(pointageService.pointerFinCoursByScan).not.toHaveBeenCalled();
    fixture.componentInstance.departureReason = 'Raison de service';
    pointageService.pointerFinCoursByScan.and.returnValue(of({
      pointage: { heureArrivee: '08:15:00', heureDepart: '08:55:00' },
      navigationCours: {
        siteActuel: 'Campus principal',
        prochainCours: {
          site: 'Campus principal',
          heureDebut: '10:00:00',
          salle: 'B12',
          etage: '2e étage',
          memeSite: true
        }
      }
    } as any));
    fixture.componentInstance.confirmerDepart();
    fixture.detectChanges();

    expect(pointageService.pointerFinCoursByScan).toHaveBeenCalledOnceWith('course-end-token', 'Raison de service');
    expect(fixture.componentInstance.departureResultPopup?.titre).toBe('Fin du cours enregistrée');
    expect(fixture.componentInstance.departureResultPopup?.cours).toBe('Mathématiques');
    expect(fixture.componentInstance.departureResultPopup?.minutesTotales).toBe(40);
    expect(speak.calls.mostRecent().args[0].text).toContain('Fin du cours Mathématiques à 08:55');
    expect(speak.calls.mostRecent().args[0].text)
      .toContain('Votre prochain cours sur le site Campus principal est en salle B12, à l’étage 2e étage à 10:00.');
  });

  it('calculates course time from the scheduled start when the teacher scanned early', () => {
    pointageService.getToday.and.returnValue(of(null));
    fixture.detectChanges();
    terminalAttendanceEvents.next({
      utilisateurId: 42,
      nom: 'Doe',
      prenoms: 'Jane',
      role: 'enseignant',
      employeeNoString: 'ENS042',
      date: '2026-10-18',
      time: '11:40:00',
      mode: 'passage',
      etablissementId: 1,
      seancePointage: {
        action: 'fin',
        seanceId: 81,
        cours: 'Mathématiques',
        heureDebutPrevue: '10:40:00',
        heureFinPrevue: '11:40:00',
        heureDebutReelle: '10:31:00',
        heureDebutEffective: '10:40:00',
        heureFinReelle: null,
        heureReelle: '11:40:00',
        confirmationToken: 'course-end-token'
      }
    });

    expect(fixture.componentInstance.lastAttendanceHeureArrivee).toBe('10:40');
    pointageService.pointerFinCoursByScan.and.returnValue(of({
      pointage: { heureArrivee: '10:31:00', heureDepart: '11:40:00' },
      navigationCours: { siteActuel: 'Campus principal', prochainCours: null }
    } as any));
    fixture.componentInstance.confirmerDepart();

    expect(fixture.componentInstance.departureResultPopup?.heureArrivee).toBe('10:40');
    expect(fixture.componentInstance.departureResultPopup?.minutesTotales).toBe(60);
  });

  it('announces when the next teacher course is on a different site', () => {
    pointageService.getToday.and.returnValue(of(null));
    const speak = spyOn(window.speechSynthesis, 'speak');
    fixture.detectChanges();
    terminalAttendanceEvents.next({
      utilisateurId: 42,
      nom: 'Doe',
      prenoms: 'Jane',
      role: 'enseignant',
      employeeNoString: 'ENS042',
      date: '2026-10-18',
      time: '08:55:00',
      mode: 'passage',
      etablissementId: 1,
      seancePointage: {
        action: 'fin',
        seanceId: 81,
        cours: 'Mathématiques',
        heureDebutPrevue: '08:00:00',
        heureFinPrevue: '09:00:00',
        heureDebutReelle: '08:15:00',
        heureFinReelle: null,
        heureReelle: '08:55:00',
        confirmationToken: 'course-end-token'
      }
    });
    fixture.detectChanges();

    fixture.componentInstance.departureReason = 'Raison de service';
    pointageService.pointerFinCoursByScan.and.returnValue(of({
      pointage: { heureArrivee: '08:15:00', heureDepart: '08:55:00' },
      navigationCours: {
        siteActuel: 'Campus principal',
        prochainCours: {
          site: 'Campus secondaire',
          heureDebut: '10:30:00',
          salle: null,
          etage: null,
          memeSite: false
        }
      }
    } as any));
    fixture.componentInstance.confirmerDepart();

    expect(speak.calls.mostRecent().args[0].text)
      .toContain('Vous n’avez plus de cours sur le site Campus principal. Votre prochain cours est sur le site Campus secondaire à 10:30.');
  });

  it('announces the explicit rejection reason for a late teacher departure', () => {
    const speak = spyOn(window.speechSynthesis, 'speak');
    pointageService.getToday.and.returnValue(of(null));
    fixture.detectChanges();

    terminalAttendanceEvents.next({
      utilisateurId: 31,
      nom: 'Doe',
      prenoms: 'Jane',
      role: 'enseignant',
      employeeNoString: 'ENS031',
      date: '2026-10-17',
      time: '09:15:01',
      mode: 'refuse',
      etablissementId: 1,
      motifRefus: 'Le délai de 15 minutes après la fin prévue du cours est dépassé.',
    });

    expect(speak.calls.mostRecent().args[0].text)
      .toContain('Le délai de 15 minutes après la fin prévue du cours est dépassé.');
  });

  it('shows the combined financial summary after a student attendance event', () => {
    pointageService.getToday.and.returnValue(of(null));
    fixture.detectChanges();

    terminalAttendanceEvents.next({
      utilisateurId: 12,
      nom: 'Doe',
      prenoms: 'Jane',
      role: 'apprenant',
      employeeNoString: 'ESA001',
      date: '2026-10-18',
      time: '09:18:22',
      mode: 'passage',
      etablissementId: 1,
      situationFinanciere: {
        sommeGlobale: 3000,
        montantPaye: 1500,
        resteAPayer: 1500,
        fraisInscriptionSession: 1000,
        fraisScolariteSession: 2000,
        montantInscriptionPaye: 1000,
        montantScolaritePaye: 500,
        resteInscriptionSession: 0,
        resteScolariteSession: 1500,
        estAJour: true,
        echeancesEnRetard: 0,
        echeancesPayees: 0,
        echeancesTotales: 1,
        moisEnCours: null,
        echeances: [{
          id: 2, numeroEcheance: 2, type: 'scolarite', mois: '2026-11',
          montant: 2000, montantPaye: 500, resteAPayer: 1500, devise: 'XAF',
          dateLimite: '2026-11-01', statut: 'partiel', estPaye: false, enRetard: false
        }]
      }
    });
    expect(pointageService.pointerDepartByScan).not.toHaveBeenCalled();
    fixture.detectChanges();

    const summary = fixture.nativeElement.querySelector('.pointage-finance--result');
    const recap = summary.querySelector('.pointage-finance-summary');
    const installmentsTable = summary.querySelector('table');
    if (!recap || !installmentsTable) {
      fail('Le récapitulatif et le tableau des échéances doivent être affichés.');
      return;
    }
    expect(summary.textContent).toContain('Montant global');
    expect(summary.textContent).toContain('Montant payé');
    expect(summary.textContent).toContain('Reste dû');
    expect(recap.querySelectorAll('.pointage-finance-summary-item').length).toBe(3);
    expect(recap.compareDocumentPosition(installmentsTable) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(summary.textContent).toContain('Échéance 2');
    const installments = summary.querySelectorAll('tbody tr');
    expect(installments.length).toBe(1);
    expect(installments[0].classList.contains('is-partial')).toBeTrue();
  });

  it('uses green, orange, and red frames for paid, partial, and unpaid installments', () => {
    pointageService.getToday.and.returnValue(of(null));
    fixture.detectChanges();
    fixture.componentInstance.scannedUser = {
      userId: '42',
      nom: 'Doe',
      prenoms: 'Jane',
      role: 'apprenant',
      statut: 'vert',
      situationFinanciere: {
        echeancesPayees: 1,
        echeancesTotales: 3,
        moisEnCours: {
          mois: '2026-11', estPaye: false, statut: 'partiel',
          montantPaye: 50, resteAPayer: 50, enRetard: false
        },
        echeances: [
          { id: 1, mois: '2026-09', numeroEcheance: 1, montant: 100, montantPaye: 100, resteAPayer: 0, estPaye: true, statut: 'paye' },
          { id: 2, mois: '2026-10', numeroEcheance: 2, montant: 100, montantPaye: 50, resteAPayer: 50, estPaye: false, statut: 'partiel' },
          { id: 3, mois: '2026-11', numeroEcheance: 3, montant: 100, montantPaye: 0, resteAPayer: 100, estPaye: false, statut: 'impaye' }
        ]
      }
    };
    fixture.detectChanges();

    const cards = fixture.nativeElement.querySelectorAll('.pointage-finance tbody tr');
    expect(cards[0].classList.contains('is-paid')).toBeTrue();
    expect(cards[1].classList.contains('is-partial')).toBeTrue();
    expect(cards[2].classList.contains('is-unpaid')).toBeTrue();
    expect(fixture.nativeElement.querySelector('.pointage-finance-current').classList.contains('is-partial')).toBeTrue();
  });

  it('shows Hikvision as the only facial terminal on the attendance page', () => {
    fixture.detectChanges();

    const pageText = fixture.nativeElement.textContent;
    expect(pageText).toContain('Hikvision MinMoe');
    expect(pageText).not.toContain('ZKTeco');
  });

  it('retries the failed request and clears the previous error', () => {
    pointageService.getToday.and.returnValues(
      throwError(() => new Error('network unavailable')),
      throwError(() => new Error('network unavailable')),
      of(null)
    );
    fixture.detectChanges();
    fixture.componentInstance.retryLoadTodayPointage();

    expect(pointageService.getToday).toHaveBeenCalledTimes(3);
    expect(fixture.componentInstance.loadError).toBe('');
    expect(fixture.componentInstance.loading).toBeFalse();
  });

  // E1/E2(a)/E3 — frappe rapide du lecteur clôturée par Enter
  it('validates a fast reader scan ending with Enter and calls the status service', () => {
    fixture.detectChanges();
    const code = 'CARTE|v=1|abc123';

    typeFast(code);
    dispatchKey('Enter');

    expect(pointageService.verifierStatutByQR).toHaveBeenCalledWith(code);
    expect(pointageService.pointerParQR).toHaveBeenCalledWith(code);
  });

  it('preserves QR separators typed through AltGr on an AZERTY keyboard', () => {
    fixture.detectChanges();
    const code = 'CARTE|v=1|payload0123456789abcdef';

    typeFast('CARTE');
    dispatchAltGraphKey('|');
    typeFast('v=1');
    dispatchAltGraphKey('|');
    typeFast('payload0123456789abcdef');
    dispatchKey('Enter');

    expect(pointageService.verifierStatutByQR).toHaveBeenCalledWith(code);
    expect(pointageService.pointerParQR).toHaveBeenCalledWith(code);
  });

  // E2(b) — fin de scan par interruption (~400 ms) sans Enter
  it('validates a fast reader scan after the inactivity flush delay', () => {
    jasmine.clock().install();
    try {
      jasmine.clock().mockDate(new Date(2026, 0, 1));
      fixture.detectChanges();
      const code = 'MAT-2024-001';

      typeFast(code);
      expect(pointageService.verifierStatutByQR).not.toHaveBeenCalled();

      jasmine.clock().tick(TerminalPointagePageComponent.TOVI_FLUSH_MS);
      expect(pointageService.verifierStatutByQR).toHaveBeenCalledWith(code);
      expect(pointageService.pointerParQR).toHaveBeenCalledWith(code);
    } finally {
      jasmine.clock().uninstall();
    }
  });

  // E2/robustesse — une frappe humaine lente ne doit jamais déclencher de scan
  it('ignores a slow human cadence (gap > 150 ms)', () => {
    jasmine.clock().install();
    try {
      jasmine.clock().mockDate(new Date(2026, 0, 1));
      fixture.detectChanges();

      const keys = 'UTIL01';
      for (let i = 0; i < keys.length; i++) {
        dispatchKey(keys.charAt(i));
        jasmine.clock().tick(TerminalPointagePageComponent.TOVI_CHAR_MAX_GAP_MS + 50);
      }
      dispatchKey('Enter');

      expect(pointageService.verifierStatutByQR).not.toHaveBeenCalled();
    } finally {
      jasmine.clock().uninstall();
    }
  });

  // E4 — la saisie dans un champ de formulaire n'est pas capturée
  it('ignores keydown events coming from a form field', () => {
    fixture.detectChanges();
    const input = document.createElement('input');
    document.body.appendChild(input);
    try {
      typeFast('CARTE|v=1|abc123', input);
      dispatchKey('Enter', input);

      expect(pointageService.verifierStatutByQR).not.toHaveBeenCalled();
    } finally {
      document.body.removeChild(input);
    }
  });

  // E5 — le buffer est vidé après chaque validation
  it('clears the reader buffer after a validation', () => {
    fixture.detectChanges();
    const component = fixture.componentInstance as any;

    typeFast('CARTE|v=1|abc123');
    dispatchKey('Enter');

    expect(component.toviBuffer).toBe('');
  });

  it('does not record when the server rejects the scanned identity', () => {
    pointageService.verifierStatutByQR.and.returnValue(of({
      statut: 'rouge',
      utilisateurId: 'u1',
      message: 'Dossier suspendu'
    }));
    fixture.detectChanges();

    typeFast('CARTE|v=1|blocked');
    dispatchKey('Enter');

    expect(pointageService.pointerParQR).not.toHaveBeenCalled();
    expect(fixture.componentInstance.scannedUser.statut).toBe('rouge');
  });

  it('ignores a repeated HID scan during the duplicate window', () => {
    fixture.detectChanges();
    const code = 'CARTE|v=1|duplicate';

    typeFast(code);
    dispatchKey('Enter');
    typeFast(code);
    dispatchKey('Enter');

    expect(pointageService.verifierStatutByQR).toHaveBeenCalledTimes(1);
    expect(pointageService.pointerParQR).toHaveBeenCalledTimes(1);
  });

  it('queues distinct successive HID scans and lets the server determine the mode', () => {
    fixture.detectChanges();
    fixture.componentInstance.scanMode = 'depart';

    typeFast('CARTE|v=1|first');
    dispatchKey('Enter');
    typeFast('CARTE|v=1|second');
    dispatchKey('Enter');

    expect(pointageService.verifierStatutByQR).toHaveBeenCalledTimes(2);
    expect(pointageService.pointerParQR).toHaveBeenCalledWith('CARTE|v=1|first');
    expect(pointageService.pointerParQR).toHaveBeenCalledWith('CARTE|v=1|second');
  });

  it('serializes scans received while the first server validation is still pending', () => {
    const pendingValidation = new Subject<any>();
    pointageService.verifierStatutByQR.and.returnValues(
      pendingValidation,
      of({ statut: 'vert', utilisateurId: 'u2', nom: 'Deuxième' })
    );
    fixture.detectChanges();

    typeFast('CARTE|v=1|first-pending');
    dispatchKey('Enter');
    typeFast('CARTE|v=1|second-queued');
    dispatchKey('Enter');

    expect(pointageService.verifierStatutByQR).toHaveBeenCalledTimes(1);
    pendingValidation.next({ statut: 'vert', utilisateurId: 'u1', nom: 'Premier' });
    pendingValidation.complete();

    expect(pointageService.verifierStatutByQR).toHaveBeenCalledTimes(2);
    expect(pointageService.pointerParQR).toHaveBeenCalledWith('CARTE|v=1|first-pending');
    expect(pointageService.pointerParQR).toHaveBeenCalledWith('CARTE|v=1|second-queued');
  });

  it('continues processing later scans after an earlier scan fails', () => {
    pointageService.verifierStatutByQR.and.returnValues(
      throwError(() => new Error('network unavailable')),
      of({ statut: 'vert', utilisateurId: 'u2', nom: 'Deuxième' })
    );
    fixture.detectChanges();

    typeFast('CARTE|v=1|network-error');
    dispatchKey('Enter');
    typeFast('CARTE|v=1|network-recovered');
    dispatchKey('Enter');

    expect(pointageService.verifierStatutByQR).toHaveBeenCalledTimes(2);
    expect(pointageService.pointerParQR).toHaveBeenCalledTimes(1);
    expect(pointageService.pointerParQR).toHaveBeenCalledWith('CARTE|v=1|network-recovered');
  });

  it('announces a staff arrival with the name and hour after a QR pointage succeeds', () => {
    pointageService.verifierStatutByQR.and.returnValue(of({ statut: 'vert', utilisateurId: 'u1', nom: 'Test', prenoms: 'Paul', role: 'enseignant' }));
    const speak = spyOn(window.speechSynthesis, 'speak');
    fixture.detectChanges();

    typeFast('CARTE|v=1|voice-success');
    dispatchKey('Enter');

    expect(pointageService.pointerParQR).toHaveBeenCalled();
    expect(speak).toHaveBeenCalledTimes(1);
    const utterance = speak.calls.mostRecent().args[0] as SpeechSynthesisUtterance;
    expect(utterance.lang).toBe('fr-FR');
    expect(utterance.text).toContain('Bonjour');
    expect(utterance.text).toContain('Bonne arrivée');
    expect(utterance.text).toContain('08:00');
  });

  it('uses the server-selected departure mode for the announcement', () => {
    pointageService.verifierStatutByQR.and.returnValue(of({ statut: 'vert', utilisateurId: 'u1', nom: 'Test', prenoms: 'Paul', role: 'enseignant' }));
    pointageService.pointerParQR.and.returnValue(of({
      success: true,
      mode: 'depart',
      pointage: { heureArrivee: '08:00:00', heureDepart: '17:00:00' } as any
    }));
    const speak = spyOn(window.speechSynthesis, 'speak');
    fixture.detectChanges();

    typeFast('CARTE|v=1|voice-departure');
    dispatchKey('Enter');

    expect(speak).toHaveBeenCalledTimes(1);
    const utterance = speak.calls.mostRecent().args[0] as SpeechSynthesisUtterance;
    expect(utterance.text).toContain('Au revoir');
    expect(utterance.text).toContain('Départ');
    expect(utterance.text).toContain('17:00');
    expect(fixture.componentInstance.scanSuccess).toContain('17:00:00');
  });

  it('announces a recorded student passage with the hour on a QR scan', () => {
    pointageService.verifierStatutByQR.and.returnValue(of({ statut: 'vert', utilisateurId: 'u1', nom: 'Test', prenoms: 'Ada', role: 'apprenant' }));
    pointageService.pointerParQR.and.returnValue(of({
      success: true,
      mode: 'passage',
      pointage: { heureArrivee: '10:30:00', heureDepart: null } as any
    }));
    const speak = spyOn(window.speechSynthesis, 'speak');
    fixture.detectChanges();

    typeFast('CARTE|v=1|voice-passage');
    dispatchKey('Enter');

    expect(speak).toHaveBeenCalledTimes(1);
    const utterance = speak.calls.mostRecent().args[0] as SpeechSynthesisUtterance;
    expect(utterance.text).toContain('Ada');
    expect(utterance.text).toContain('Passage enregistré');
    expect(utterance.text).toContain('10:30');
  });

  it('announces the refusal when the scanned identity is not up to date', () => {
    pointageService.verifierStatutByQR.and.returnValue(of({
      statut: 'rouge',
      utilisateurId: 'u1',
      nom: 'Test',
      prenoms: 'Ada',
      role: 'apprenant',
      situationFinanciere: {
        sommeGlobale: 3000,
        montantPaye: 1000,
        resteAPayer: 2000,
        estAJour: false,
        echeancesEnRetard: 1,
        echeancesPayees: 1,
        echeancesTotales: 2,
        moisEnCours: null,
        echeances: []
      }
    }));
    const speak = spyOn(window.speechSynthesis, 'speak');
    fixture.detectChanges();

    typeFast('CARTE|v=1|voice-refused');
    dispatchKey('Enter');

    expect(pointageService.pointerParQR).not.toHaveBeenCalled();
    expect(speak).toHaveBeenCalledTimes(1);
    const utterance = speak.calls.mostRecent().args[0] as SpeechSynthesisUtterance;
    expect(utterance.text)
      .toBe('Ada Test. Vous n’êtes pas à jour. Veuillez passer à la banque pour régulariser votre situation. Merci.');
  });

  it('shows the recognized learner photo and identity with a Hikvision refusal', () => {
    const speak = spyOn(window.speechSynthesis, 'speak');
    fixture.detectChanges();

    terminalAttendanceEvents.next({
      utilisateurId: 12,
      nom: 'Doe',
      prenoms: 'Jane',
      role: 'apprenant',
      employeeNoString: 'ESA001',
      date: '2026-10-18',
      time: '09:18:22',
      mode: 'refuse',
      etablissementId: 1,
      motifRefus: 'Aucun dossier d’inscription actif n’est lié à cet étudiant.',
      photo: 'jane-doe.jpg',
      photoType: 'apprenant'
    });

    expect(speak).toHaveBeenCalledTimes(1);
    const utterance = speak.calls.mostRecent().args[0] as SpeechSynthesisUtterance;
    expect(utterance.text).toContain('Votre dossier est en cours de traitement, Jane Doe.');
    expect(fixture.componentInstance.scanError).toBe('Votre dossier est en cours de traitement, Jane Doe.');
    expect(fixture.componentInstance.terminalRefusalDetailsVisible).toBeTrue();
    expect(fixture.componentInstance.terminalRefusalInProgress).toBeTrue();
    expect(fixture.componentInstance.lastAttendanceName).toBe('Jane Doe');
    expect(fixture.componentInstance.lastAttendanceMatricule).toBe('ESA001');
    expect(fixture.componentInstance.lastAttendancePhotoUrl).toContain('/media/photos/apprenants/jane-doe.jpg');
  });

  it('announces bank regularization for a Hikvision refusal caused by overdue tuition', () => {
    const speak = spyOn(window.speechSynthesis, 'speak');
    fixture.detectChanges();

    terminalAttendanceEvents.next({
    utilisateurId: 12,
    nom: 'Doe',
    prenoms: 'Jane',
    role: 'apprenant',
    employeeNoString: 'ESA001',
    date: '2026-10-18',
    time: '09:18:22',
    mode: 'refuse',
    etablissementId: 1,
    motifRefus: 'Échéance mois 2 en retard',
    situationFinanciere: {
      sommeGlobale: 3000,
      montantPaye: 1000,
      resteAPayer: 2000,
      estAJour: false,
      echeancesEnRetard: 1,
      echeancesPayees: 1,
      echeancesTotales: 2,
      moisEnCours: null,
      echeances: []
    }
    });

    expect(speak.calls.mostRecent().args[0].text)
    .toBe('Jane Doe. Vous n’êtes pas à jour. Veuillez passer à la banque pour régulariser votre situation. Merci.');
    expect(fixture.componentInstance.scanError).toBe('Échéance mois 2 en retard');
  });

  it('congratulates a learner whose financial situation is up to date', () => {
    const speak = spyOn(window.speechSynthesis, 'speak');
    fixture.detectChanges();

    terminalAttendanceEvents.next({
      utilisateurId: 12,
      nom: 'Doe',
      prenoms: 'Jane',
      role: 'apprenant',
      employeeNoString: 'ESA001',
      date: '2026-10-18',
      time: '09:18:22',
      mode: 'passage',
      etablissementId: 1,
      situationFinanciere: {
        sommeGlobale: 3000,
        montantPaye: 3000,
        resteAPayer: 0,
        estAJour: true,
        echeancesEnRetard: 0,
        echeancesPayees: 2,
        echeancesTotales: 2,
        moisEnCours: null,
        echeances: []
      }
    });

    expect(speak.calls.mostRecent().args[0].text)
      .toBe('Jane Doe. Passage enregistré à 09:18. Bravooo !');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.pointage-state-card--error img')?.getAttribute('src'))
      .toContain('/media/photos/apprenants/jane-doe.jpg');
    expect(fixture.nativeElement.querySelector('.pointage-state-card--error .state-title')?.textContent)
      .toContain('Dossier en cours de traitement');
    expect(fixture.nativeElement.querySelector('.pointage-state-card--error .state-desc')?.textContent)
      .toContain('Votre dossier est en cours de traitement, Jane Doe.');
    expect(fixture.nativeElement.querySelector('.pointage-state-card--error .pointage-success-person')?.textContent)
      .toContain('Jane Doe');
    expect(fixture.nativeElement.querySelector('.pointage-state-card--error .pointage-success-matricule')?.textContent)
      .toContain('ESA001');

    fixture.componentInstance.resetScan();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.pointage-state-card--error .pointage-success-person')).toBeNull();
  });

  it('does not announce a QR scan when the server did not record the attendance', () => {
    const failure = { error: { message: 'Pointage déjà effectué' } };
    pointageService.pointerParQR.and.callFake(() => new Observable<never>((subscriber) => {
      subscriber.error(failure);
    }));
    const speak = spyOn(window.speechSynthesis, 'speak');
    fixture.detectChanges();

    typeFast('CARTE|v=1|voice-rejected');
    dispatchKey('Enter');

    expect(speak).not.toHaveBeenCalled();
    expect(fixture.componentInstance.scanError).toBe('Pointage déjà effectué');
  });

  it('shows a duplicate QR attendance as a yellow warning instead of an error', () => {
    pointageService.getToday.and.returnValue(of(null));
    fixture.componentInstance.loading = false;
    fixture.componentInstance.loadError = '';
    pointageService.pointerParQR.and.callFake(() => new Observable<never>((subscriber) => {
      subscriber.error({
        error: {
          alreadyExists: true,
          code: 'ALREADY_EXISTS',
          message: 'Départ déjà pointé aujourd’hui'
        }
      });
    }));
    fixture.detectChanges();

    typeFast('CARTE|v=1|duplicate-attendance');
    dispatchKey('Enter');
    fixture.detectChanges();

    expect(fixture.componentInstance.scanWarning).toBe('Départ déjà pointé aujourd’hui');
    expect(fixture.componentInstance.scanError).toBe('');
    expect(fixture.nativeElement.querySelector('.pointage-state-card--warning')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.pointage-state-card--error')).toBeNull();
  });

  it('asks for confirmation instead of saving a staff departure on the second scan', () => {
    pointageService.verifierStatutByQR.and.returnValue(of({
      statut: 'vert', utilisateurId: 'u1', nom: 'Test', prenoms: 'Paul', role: 'enseignant', matricule: 'ENS001'
    }));
    pointageService.pointerParQR.and.returnValue(of({
      success: true,
      requiresConfirmation: true,
      mode: 'depart',
      heureDepart: '17:00:00',
      confirmationToken: 'tok-123'
    } as any));
    const speak = spyOn(window.speechSynthesis, 'speak');
    fixture.detectChanges();

    typeFast('CARTE|v=1|departure-pending');
    dispatchKey('Enter');
    fixture.detectChanges();

    expect(pointageService.pointerParQR).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.departureConfirmation?.confirmationToken).toBe('tok-123');
    expect(fixture.componentInstance.departureConfirmation?.heure).toBe('17:00:00');
    expect(fixture.componentInstance.departureConfirmation?.matricule).toBe('ENS001');
    expect(fixture.componentInstance.scanSuccess).toBe('');
    expect(speak).toHaveBeenCalledTimes(1);
    expect((speak.calls.mostRecent().args[0] as SpeechSynthesisUtterance).text)
      .toContain('Voulez-vous pointer le départ de Paul Test à 17:00');
    const buttons = fixture.nativeElement.querySelectorAll('.pointage-departure-actions .pointage-btn');
    expect(buttons.length).toBe(2);
    expect(buttons[0].textContent).toContain('Oui, pointer le départ');
    expect(buttons[1].textContent).toContain('Annuler');
    expect(fixture.nativeElement.querySelector('.pointage-departure-confirmation').textContent)
      .toContain('Voulez-vous pointer le départ de');
    expect(fixture.nativeElement.querySelector('.pointage-departure-confirmation').getAttribute('aria-modal'))
      .toBe('true');
  });

  it('shows the departure confirmation question and hour immediately after the second scan', () => {
    pointageService.verifierStatutByQR.and.returnValue(of({
      statut: 'vert', utilisateurId: 'u1', nom: 'Test', prenoms: 'Paul', role: 'enseignant'
    }));
    pointageService.pointerParQR.and.returnValue(of({
      success: true,
      requiresConfirmation: true,
      mode: 'depart',
      heureDepart: '17:00:00',
      confirmationToken: 'tok-123'
    } as any));
    fixture.detectChanges();

    typeFast('CARTE|v=1|departure-warning');
    dispatchKey('Enter');
    fixture.detectChanges();

    const panel = fixture.nativeElement.querySelector('.pointage-departure-confirmation') as HTMLElement;
    expect(panel.textContent).toContain('Voulez-vous pointer le départ de');
    expect(panel.textContent).toContain('Paul Test');
    expect(panel.textContent).toContain('17:00:00');
    expect(panel.textContent).toContain('Oui, pointer le départ');
    expect(fixture.nativeElement.querySelector('.pointage-departure-overlay')).not.toBeNull();
  });

  it('records the departure only after the operator confirms with Oui', () => {
    pointageService.verifierStatutByQR.and.returnValue(of({
      statut: 'vert', utilisateurId: 'u1', nom: 'Test', prenoms: 'Paul', role: 'enseignant'
    }));
    pointageService.pointerParQR.and.returnValues(
      of({
        success: true,
        requiresConfirmation: true,
        mode: 'depart',
        heureDepart: '20:30:00',
        confirmationToken: 'tok-123'
      } as any),
      of({
        success: true,
        mode: 'depart',
        pointage: { heureArrivee: '08:00:00', heureDepart: '20:30:00' } as any
      } as any)
    );
    const speak = spyOn(window.speechSynthesis, 'speak');
    fixture.detectChanges();

    typeFast('CARTE|v=1|departure-confirmed');
    dispatchKey('Enter');
    fixture.componentInstance.confirmerDepart();

    expect(pointageService.pointerParQR).toHaveBeenCalledWith('CARTE|v=1|departure-confirmed', 'tok-123');
    expect(fixture.componentInstance.departureConfirmation).toBeNull();
    expect(fixture.componentInstance.scanSuccess).toContain('20:30:00');
    expect(fixture.componentInstance.scanSuccess).toContain('Temps normal : 10 h 00');
    expect(fixture.componentInstance.scanSuccess).toContain('Heures supplémentaires : 2 h 30');
    expect(speak).toHaveBeenCalledTimes(2);
    const annonceDepart = (speak.calls.mostRecent().args[0] as SpeechSynthesisUtterance).text;
    expect(annonceDepart).toContain('Au revoir');
    expect(annonceDepart).toContain('Temps normal : 10 heures');
    expect(annonceDepart).toContain('Heures supplémentaires : 2 heures et 30 minutes');
  });

  it('cancels a pending departure without saving it', () => {
    pointageService.verifierStatutByQR.and.returnValue(of({
      statut: 'vert', utilisateurId: 'u1', nom: 'Test', prenoms: 'Paul', role: 'enseignant'
    }));
    pointageService.pointerParQR.and.returnValue(of({
      success: true,
      requiresConfirmation: true,
      mode: 'depart',
      heureDepart: '17:00:00',
      confirmationToken: 'tok-123'
    } as any));
    fixture.detectChanges();

    typeFast('CARTE|v=1|departure-cancelled');
    dispatchKey('Enter');
    fixture.componentInstance.annulerConfirmationDepart();

    expect(pointageService.pointerParQR).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.departureConfirmation).toBeNull();
    expect(fixture.componentInstance.scanSuccess).toBe('');
  });

  it('provides a voice test action so the browser can initialize speech playback', () => {
    const speak = spyOn(window.speechSynthesis, 'speak');
    fixture.detectChanges();

    fixture.componentInstance.testVoiceAnnouncement();

    expect(speak).toHaveBeenCalledTimes(1);
    expect((speak.calls.mostRecent().args[0] as SpeechSynthesisUtterance).text).toBe('ESA, le label des diplômes de qualité');
  });
});
