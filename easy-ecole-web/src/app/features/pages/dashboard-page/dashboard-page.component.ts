import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { untilDestroyed } from 'src/app/core/utils/take-until-destroy';
import { Session } from 'src/app/data/modules/inscription/models/Session.model';
import { EtatsSession } from 'src/app/data/enums/EtatsSession';
import { LocalStorageService } from 'src/app/core/services/local-storage.service';
import { environment } from 'src/environments/environment';

interface ProchaineEcheance {
  libelle: string;
  montant: number;
  dateLimite: string;
}

interface EcheancesInfo {
  totalImpayees: number;
  enRetard: number;
  prochaineEcheance: ProchaineEcheance | null;
}

@Component({
  selector: 'app-dashboard-page',
  templateUrl: './dashboard-page.component.html',
  styleUrls: ['./dashboard-page.component.scss']
})
export class DashboardPageComponent extends BaseComponentClass implements OnInit {
  currentYear = new Date().getFullYear();
  loading = true;
  dashboardError = '';
  utilisateur: any = null;
  dashboardData: any = {};
  sessions: any[] = [];
  currentSession = 0;
  demandesEnCours: any[] = [];
  demandesCompletes: any[] = [];
  showNouvelleDemandeModal = false;
  alreadySignUp = false;
  demandeError = false;

  readonly PHOTOS_PATH = environment.MEDIAS_PATH.AUTH.PHOTOS;
  readonly QR_CODES_PATH = environment.QR_CODES_PATH;
  readonly API_URL = environment.API_URL;

  constructor(
    private http: HttpClient,
    private router: Router,
  ) { super(); }

  ngOnInit(): void {
    // Au tout premier chargement qui suit la connexion (reload après vérification
    // OTP), le jeton peut ne pas encore être recopié dans le localStorage au moment
    // où ce composant tire ses données. Lancer les requêtes sans token produisait
    // des 401 « No access token provided » → dashboard à 0 partout. On diffère le
    // chargement jusqu'à ce qu'un jeton soit disponible (avec garde-fou temporel).
    this.whenTokenReady(() => {
      this.loadDashboard();
      this.loadSessions();
      this.loadUserInfo();
      this.loadMesDemandes();
    });
  }

  /**
   * Attend que le jeton d'authentification soit présent avant d'exécuter `cb`.
   * Récupération | undefined : le jeton arrive généralement quelques ms après le
   * premier bootstrap ; on attend qu'il existe, avec un échec silencieux après
   * ~1,5 s pour ne pas bloquer l'interface indéfiniment (dans ce cas les gardes
   * de route redirigeront déjà l'utilisateur vers la connexion).
   */
  private whenTokenReady(cb: () => void): void {
    const token = localStorage.getItem(LocalStorageService.AUTH_TOKEN);
    if (token) {
      cb();
      return;
    }
    // Pas encore de jeton (course au démarrage) : on attend qu'il apparaisse
    // (jusqu'à ~5 s). Au-delà, on tente quand même le chargement : s'il n'y a
    // réellement aucune session, les gardes de route redirigeront vers la
    // connexion, et l'intercepteur ne déconnecte plus à tort.
    let attempts = 0;
    const timer = setInterval(() => {
      attempts++;
      if (localStorage.getItem(LocalStorageService.AUTH_TOKEN)) {
        clearInterval(timer);
        cb();
      } else if (attempts >= 50) {
        clearInterval(timer);
        cb();
      }
    }, 100);
  }

  private loadDashboard(): void {
    this.loading = true;
    this.dashboardError = '';
    this.http.get(`${this.API_URL}/inscription/dashboard`).pipe(untilDestroyed(this)).subscribe({
      next: (res: any) => {
        if (res?.success === false || !res?.data || typeof res.data !== 'object') {
          this.dashboardData = {};
          this.dashboardError = res?.message || 'Le serveur n’a pas renvoyé les indicateurs du tableau de bord.';
        } else {
          this.dashboardData = res.data;
        }
        this.loading = false;
      },
      error: (error: HttpErrorResponse) => {
        this.dashboardData = {};
        this.dashboardError = typeof error.error?.message === 'string' && error.error.message.trim()
          ? error.error.message
          : 'Les indicateurs du tableau de bord n’ont pas pu être chargés.';
        this.loading = false;
      }
    });
  }

  private loadSessions(): void {
    this.http.get(`${this.API_URL}/inscription/sessions`).pipe(untilDestroyed(this)).subscribe({
      next: (res: any) => {
        this.sessions = (Array.isArray(res) ? res : []).filter(
          (s: any) => Session.getEtat(s.dateDebut, s.dateFin) === EtatsSession.OUVERTE
        );
      },
      error: () => {}
    });
  }

  private loadUserInfo(): void {
    this.http.get(`${this.API_URL}/auth/utilisateurs/moi`).pipe(untilDestroyed(this)).subscribe({
      next: (u: any) => {
        this.utilisateur = u;
        // Rediriger les étudiants "cours en ligne" vers le Pôle E-Learning
        if (this.rolesValue.isApprenant && u?.apprenant?.periode === 'en_ligne') {
          this.router.navigate(['/pole-elearning']);
        }
        // Rediriger les secrétaires vers leur tableau de bord
        if (this.rolesValue.isSecretaire) {
          this.router.navigate(['/scolarite/secretariat/dashboard']);
        }
      },
      error: () => {}
    });
  }

  private loadMesDemandes(): void {
    if (!this.rolesValue?.isApprenant) return;
    this.http.get(`${this.API_URL}/inscription/demandesInscription`).pipe(untilDestroyed(this)).subscribe({
      next: (res: any) => {
        const demandes = Array.isArray(res) ? res : (res?.data || []);
        this.demandesCompletes = demandes.filter((d: any) => this.getDemandeStatutKey(d) === 'valide');
        this.demandesEnCours = demandes.filter((d: any) => this.getDemandeStatutKey(d) !== 'valide');
      },
      error: () => {}
    });
  }

  private getDemandeStatutKey(d: any): string {
    return d?.statutPipeline || d?.preInscription?.statut || 'soumis';
  }

  getDemandeStatutLabel(d: any): string {
    const statut = this.getDemandeStatutKey(d);
    switch (statut) {
      case 'valide': return 'Validée';
      case 'rejete': return 'Rejetée';
      case 'correction_demandee': return 'Correction demandée';
      case 'authentifie': return 'Audit';
      case 'transmis_comite': return 'À traiter';
      case 'saisie_validee': return 'Saisie validée';
      case 'en_attente': return 'En attente';
      default: return 'En cours';
    }
  }

  getDemandeStatutClasse(d: any): string {
    const statut = this.getDemandeStatutKey(d);
    switch (statut) {
      case 'valide': return 'bg-emerald-50 text-emerald-700';
      case 'rejete': return 'bg-red-50 text-red-700';
      case 'correction_demandee': return 'bg-blue-50 text-blue-700';
      case 'authentifie': return 'bg-slate-50 text-slate-700';
      case 'transmis_comite': return 'bg-amber-50 text-amber-700';
      case 'saisie_validee': return 'bg-indigo-50 text-indigo-700';
      case 'en_attente': return 'bg-amber-50 text-amber-700';
      default: return 'bg-gray-50 text-gray-700';
    }
  }

  aDesPiecesAReposer(d: any): boolean {
    return Array.isArray(d?.dossiersDemande) && d.dossiersDemande.some((piece: any) => piece.correctionDemandee);
  }

  getDemandeActionRoute(d: any): any[] {
    return this.getDemandeStatutKey(d) === 'correction_demandee' && this.aDesPiecesAReposer(d)
      ? ['/inscription/demandes', d.id, 'correction']
      : ['/inscription/demandes', d.id];
  }

  getDemandeActionLabel(d: any): string {
    return this.getDemandeStatutKey(d) === 'correction_demandee' && this.aDesPiecesAReposer(d)
      ? 'Remplacer les pièces'
      : 'Continuer';
  }

  faireDemandeInscription(): void {
    if (!this.sessions.length) return;
    const body = { dateDemande: new Date(), sessionId: this.sessions[this.currentSession].id };
    this.http.post(`${this.API_URL}/inscription/demandesInscription`, body).pipe(untilDestroyed(this)).subscribe({
      next: (res: any) => this.router.navigate(['/inscription/demandes', res.id]),
      error: (err: HttpErrorResponse) => {
        if (err.error?.alreadySignUp) {
          this.alreadySignUp = true;
          setTimeout(() => this.alreadySignUp = false, 3000);
        } else {
          this.demandeError = true;
          setTimeout(() => this.demandeError = false, 3000);
        }
      }
    });
  }

  getEtatSession(d: Date, f: Date): EtatsSession {
    return Session.getEtat(d, f);
  }

  scrollCarousel(dir: number): void {
    const max = this.sessions.length - 1;
    this.currentSession = Math.max(0, Math.min(max, this.currentSession + dir));
  }

  // ─── Admin Charts ──────────────────────────────────────
  get adminBarChartData(): any {
    const months = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];
    const demandes = this.dashboardData.demandesParMois || [];
    return {
      labels: months,
      datasets: [{
        label: 'Inscriptions',
        data: demandes.length ? demandes : months.map(() => 0),
        backgroundColor: ['#1769aa', '#1d7bb8', '#258cc0', '#2d9dc7', '#35aebd', '#3bb9a7', '#4bc29b', '#62c88e', '#78cd83', '#8dce7b', '#a5cf75', '#b8cf70'],
        hoverBackgroundColor: '#087f8c',
        borderColor: '#ffffff',
        borderWidth: 2,
        borderRadius: 8,
        borderSkipped: false,
      }]
    };
  }

  get adminDoughnutData(): any {
    const total = this.dashboardData.totalApprenants || 0;
    const ens = this.dashboardData.totalEnseignants || 0;
    const personnel = this.dashboardData.totalPersonnelAdministratif || 0;
    const surveillants = this.dashboardData.totalSurveillants || 0;
    return {
      labels: ['Étudiants inscrits', 'Enseignants', 'Personnel administratif', 'Surveillants'],
      datasets: [{
        data: [total, ens, personnel, surveillants],
        backgroundColor: ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b'],
        hoverBackgroundColor: ['#2563eb', '#059669', '#7c3aed', '#d97706'],
        borderColor: ['#ffffff', '#ffffff', '#ffffff', '#ffffff'],
        borderWidth: 4,
        hoverOffset: 10,
      }]
    };
  }

  get adminResourcesChartData(): any {
    return {
      labels: ['Étudiants inscrits', 'Enseignants', 'Personnel administratif', 'Surveillants'],
      datasets: [{
        label: 'Volume',
        data: [
          this.dashboardData.totalApprenants || 0,
          this.dashboardData.totalEnseignants || 0,
          this.dashboardData.totalPersonnelAdministratif || 0,
          this.dashboardData.totalSurveillants || 0,
        ],
        backgroundColor: ['#1769aa', '#087f8c', '#36a38d', '#e0a11a'],
        borderRadius: 8,
        borderSkipped: false,
        barThickness: 22,
      }]
    };
  }

  get adminPriorityChartData(): any {
    return {
      labels: ['Demandes ouvertes', 'Échéances impayées', 'Sessions ouvertes'],
      datasets: [{
        data: [
          this.dashboardData.demandesOuvertes || 0,
          this.dashboardData.echeancesImpayees || 0,
          this.dashboardData.sessionsOuvertes || 0,
        ],
        backgroundColor: ['#e0a11a', '#dc5a5a', '#087f8c'],
        hoverBackgroundColor: ['#c4870d', '#b94343', '#05636d'],
        borderColor: '#ffffff',
        borderWidth: 4,
        hoverOffset: 10,
      }]
    };
  }

  get adminDemandStatusChartData(): any {
    const statuts = this.dashboardData.demandesParStatut || {};
    return {
      labels: ['Validées', 'En attente', 'Rejetées'],
      datasets: [{
        data: [statuts.validees || 0, statuts.enAttente || 0, statuts.rejetees || 0],
        backgroundColor: ['#087f8c', '#e0a11a', '#dc5a5a'],
        hoverBackgroundColor: ['#05636d', '#c4870d', '#b94343'],
        borderColor: '#ffffff',
        borderWidth: 4,
        hoverOffset: 10,
      }]
    };
  }

  get adminStudentsByProgramChartData(): any {
    const programmes = this.dashboardData.etudiantsParFiliere || [];
    return {
      labels: programmes.length ? programmes.map((p: any) => p.filiere) : ['Aucune filière'],
      datasets: [{
        label: 'Étudiants',
        data: programmes.length ? programmes.map((p: any) => p.total) : [0],
        backgroundColor: '#1769aa',
        hoverBackgroundColor: '#087f8c',
        borderRadius: 8,
        borderSkipped: false,
        barThickness: 20,
      }]
    };
  }

  adminBarOptions: any = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 1200, easing: 'easeOutQuart' as any },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#0f172a',
        titleFont: { size: 12, family: 'Inter, sans-serif' },
        bodyFont: { size: 12, family: 'Inter, sans-serif' },
        padding: 14,
        cornerRadius: 12,
        displayColors: false,
        callbacks: {
          label: (ctx: any) => ` ${ctx.dataset.label}: ${ctx.parsed.y}`
        }
      }
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { font: { size: 11, family: 'Inter, sans-serif' }, color: '#64748b' }
      },
      y: {
        grid: { color: '#e2e8f0', drawBorder: false },
        beginAtZero: true,
        ticks: {
          font: { size: 11, family: 'Inter, sans-serif' },
          color: '#64748b',
          callback: (value: any) => value.toString()
        }
      }
    },
    elements: { bar: { borderRadius: 8, borderSkipped: false } }
  };

  adminDoughnutOptions: any = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '72%',
    animation: { animateRotate: true, duration: 1500, easing: 'easeOutQuart' as any },
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          padding: 16,
          usePointStyle: true,
          pointStyle: 'circle',
          font: { size: 12, family: 'Inter, sans-serif' },
          color: '#475569'
        }
      },
      tooltip: {
        backgroundColor: '#0f172a',
        titleFont: { size: 12, family: 'Inter, sans-serif' },
        bodyFont: { size: 12, family: 'Inter, sans-serif' },
        padding: 14,
        cornerRadius: 12,
        callbacks: {
          label: (ctx: any) => {
            const total = ctx.dataset.data.reduce((a: number, b: number) => a + b, 0);
            const pct = total ? ((ctx.parsed / total) * 100).toFixed(1) : '0.0';
            return ` ${ctx.label}: ${ctx.parsed} (${pct}%)`;
          }
        }
      }
    }
  };

  adminHorizontalBarOptions: any = {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: 'y',
    animation: { duration: 1100, easing: 'easeOutQuart' as any },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#10233f',
        padding: 12,
        cornerRadius: 10,
        displayColors: false,
        callbacks: { label: (ctx: any) => ` ${ctx.parsed.x} élément(s)` }
      }
    },
    scales: {
      x: {
        beginAtZero: true,
        grid: { color: '#e6edf3', drawBorder: false },
        ticks: { precision: 0, color: '#64748b', font: { size: 10, family: 'Inter, sans-serif' } }
      },
      y: {
        grid: { display: false },
        ticks: { color: '#334155', font: { size: 11, weight: '600', family: 'Inter, sans-serif' } }
      }
    }
  };

  adminPriorityChartOptions: any = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '68%',
    animation: { animateRotate: true, duration: 1200, easing: 'easeOutQuart' as any },
    plugins: {
      legend: {
        position: 'bottom',
        labels: { padding: 14, usePointStyle: true, pointStyle: 'circle', color: '#475569', font: { size: 11, family: 'Inter, sans-serif' } }
      },
      tooltip: {
        backgroundColor: '#10233f', padding: 12, cornerRadius: 10,
        callbacks: { label: (ctx: any) => ` ${ctx.label}: ${ctx.parsed}` }
      }
    }
  };

  // ─── Institution Charts ────────────────────────────────
  get institutionBarData(): any {
    return {
      labels: ['Classes', 'Cours', 'Enseignants', 'Apprenants'],
      datasets: [{
        label: 'Effectifs',
        data: [
          this.dashboardData.totalClasses || 0,
          this.dashboardData.totalCours || 0,
          this.dashboardData.totalEnseignants || 0,
          this.dashboardData.totalApprenants || 0
        ],
        backgroundColor: [
          'rgba(139, 92, 246, 0.85)', 'rgba(59, 130, 246, 0.85)',
          'rgba(16, 185, 129, 0.85)', 'rgba(245, 158, 11, 0.85)'
        ],
        borderColor: ['#8b5cf6', '#3b82f6', '#10b981', '#f59e0b'],
        borderWidth: 2,
        borderRadius: 8,
        borderSkipped: false,
      }]
    };
  }

  institutionBarOptions: any = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 1000, easing: 'easeOutBounce' as any },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#1e293b',
        padding: 12, cornerRadius: 10,
        callbacks: {
          label: (ctx: any) => ` ${ctx.parsed.y} ${ctx.label}`
        }
      }
    },
    scales: {
      x: { grid: { display: false }, ticks: { font: { size: 11 } } },
      y: { grid: { color: '#f1f5f9' }, beginAtZero: true, ticks: { stepSize: 20 } }
    }
  };

  // ─── Caissier Charts ────────────────────────────────────
  get caissierBarData(): any {
    return {
      labels: ['Paiements', 'Bordereaux', 'Échéances impayées'],
      datasets: [{
        label: 'Volume',
        data: [
          this.dashboardData.totalPaiements || 0,
          this.dashboardData.totalBordereaux || 0,
          this.dashboardData.echeancesImpayees || 0
        ],
        backgroundColor: [
          'rgba(16, 185, 129, 0.85)', 'rgba(59, 130, 246, 0.85)', 'rgba(239, 68, 68, 0.85)'
        ],
        borderColor: ['#10b981', '#3b82f6', '#ef4444'],
        borderWidth: 2,
        borderRadius: 8,
        borderSkipped: false,
      }]
    };
  }

  caissierBarOptions: any = {
    responsive: true, maintainAspectRatio: false,
    animation: { duration: 1000, easing: 'easeOutBounce' as any },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#1e293b', padding: 12, cornerRadius: 10,
        callbacks: { label: (ctx: any) => ` ${ctx.parsed.y} ` }
      }
    },
    scales: {
      x: { grid: { display: false }, ticks: { font: { size: 10 } } },
      y: { grid: { color: '#f1f5f9' }, beginAtZero: true }
    }
  };

  // ─── Orientation Charts ─────────────────────────────────
  /** Palette du comité : ambre = à traiter, vert = validé, rouge = rejeté, bleu = correction. */
  private static readonly PALETTE_COMITE = {
    attente: '#f59e0b',
    valide: '#10b981',
    rejete: '#ef4444',
    correction: '#3b82f6',
  };

  get orientationDoughnutData(): any {
    const enAttente = this.dashboardData.enAttente || 0;
    const validees = this.dashboardData.validees || 0;
    const rejetees = this.dashboardData.rejetees || 0;
    // 4e état du pipeline : une correction demandée n'est ni validée ni
    // rejetée, l'élève doit encore agir. Le masquer faussait le total.
    const corrections = this.dashboardData.correctionsDemandees || 0;
    const P = DashboardPageComponent.PALETTE_COMITE;
    return {
      labels: ['À traiter', 'Validés', 'Rejetés', 'Correction demandée'],
      datasets: [{
        data: [enAttente, validees, rejetees, corrections],
        backgroundColor: [P.attente, P.valide, P.rejete, P.correction],
        hoverBackgroundColor: ['#d97706', '#059669', '#dc2626', '#2563eb'],
        // Segments détachés et arrondis : plus lisible qu'un contour blanc épais.
        borderWidth: 0,
        spacing: 3,
        borderRadius: 6,
        hoverOffset: 10,
      }]
    };
  }

  /** Libellé + couleur du statut pipeline, pour les listes du bloc comité. */
  private static readonly STATUTS_PIPELINE: Record<string, { label: string; classe: string }> = {
    soumis:                { label: 'Soumis',                classe: 'bg-gray-50 text-gray-700' },
    authentifie:           { label: 'Authentifié',           classe: 'bg-slate-50 text-slate-700' },
    saisie_validee:        { label: 'Saisie validée',        classe: 'bg-indigo-50 text-indigo-700' },
    transmis_comite:       { label: 'À traiter',             classe: 'bg-amber-50 text-amber-700' },
    valide:                { label: 'Validé',                classe: 'bg-emerald-50 text-emerald-700' },
    correction_demandee:   { label: 'Correction demandée',   classe: 'bg-blue-50 text-blue-700' },
    rejete:                { label: 'Rejeté',                classe: 'bg-red-50 text-red-700' },
  };

  statutDossier(d: any): { label: string; classe: string } {
    return DashboardPageComponent.STATUTS_PIPELINE[d?.statutPipeline || '']
      || { label: 'En cours', classe: 'bg-gray-50 text-gray-700' };
  }

  orientationDoughnutOptions: any = {
    responsive: true,
    maintainAspectRatio: false,
    // Espace central pour le total affiché en surimpression (cf. template).
    cutout: '74%',
    animation: { animateRotate: true, animateScale: false, duration: 1100, easing: 'easeOutQuart' as any },
    layout: { padding: 8 },
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          padding: 16,
          usePointStyle: true,
          pointStyle: 'circle',
          boxWidth: 8,
          boxHeight: 8,
          font: { size: 12, family: 'Inter, sans-serif' },
          color: '#475569'
        }
      },
      tooltip: {
        backgroundColor: '#0f172a',
        titleFont: { size: 12, family: 'Inter, sans-serif', weight: '600' },
        bodyFont: { size: 13, family: 'Inter, sans-serif' },
        padding: 12,
        cornerRadius: 10,
        displayColors: true,
        usePointStyle: true,
        boxWidth: 8,
        boxHeight: 8,
        callbacks: {
          label: (ctx: any) => {
            const total = ctx.dataset.data.reduce((a: number, b: number) => a + Number(b), 0);
            const pct = total ? ((Number(ctx.parsed) / total) * 100).toFixed(0) : '0';
            return `  ${ctx.label} : ${ctx.parsed} (${pct} %)`;
          },
        },
      }
    }
  };

  /** Total affiché au centre du donut. */
  get orientationTotal(): number {
    return (this.dashboardData.enAttente || 0)
      + (this.dashboardData.validees || 0)
      + (this.dashboardData.rejetees || 0)
      + (this.dashboardData.correctionsDemandees || 0);
  }

  // ─── COMITÉ : répartition 1ère inscription / réinscription ──
  get orientationRepartitionData(): any {
    const p = this.dashboardData?.parType || {};
    return {
      labels: ['1ère inscription', 'Réinscription'],
      datasets: [{
        data: [p.premiereInscription || 0, p.reinscription || 0],
        backgroundColor: ['#4f46e5', '#0ea5e9'],
        hoverBackgroundColor: ['#4338ca', '#0284c7'],
        borderRadius: 8,
        barThickness: 26,
      }],
    };
  }

  orientationRepartitionOptions: any = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 900, easing: 'easeOutQuart' as any },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#0f172a',
        padding: 12,
        cornerRadius: 10,
        displayColors: false,
        callbacks: { label: (ctx: any) => `  ${ctx.parsed.x} dossier(s)` },
      },
    },
    scales: {
      x: { beginAtZero: true, grid: { color: '#eef2f7' }, border: { display: false }, ticks: { precision: 0, color: '#64748b', font: { size: 11 } } },
      y: { grid: { display: false }, border: { display: false }, ticks: { color: '#334155', font: { size: 11, weight: '600' } } },
    },
  };

  // ─── Enseignant Charts ─────────────────────────────────
  get enseignantBarData(): any {
    const agendaParJour = this.dashboardData.agendaParJour || [];
    return {
      labels: agendaParJour.map((jour: any) => jour.jour),
      datasets: [{
        label: 'Cours',
        data: agendaParJour.map((jour: any) => jour.total),
        backgroundColor: ['rgba(16, 185, 129, 0.85)', 'rgba(16, 185, 129, 0.7)', 'rgba(16, 185, 129, 0.85)', 'rgba(16, 185, 129, 0.7)', 'rgba(16, 185, 129, 0.85)', 'rgba(16, 185, 129, 0.3)'],
        borderColor: '#10b981',
        borderWidth: 2,
        borderRadius: 8,
        borderSkipped: false,
      }]
    };
  }

  enseignantBarOptions: any = {
    responsive: true, maintainAspectRatio: false,
    animation: { duration: 1000, easing: 'easeOutQuart' as any },
    plugins: {
      legend: { display: false },
      tooltip: { backgroundColor: '#1e293b', padding: 12, cornerRadius: 10, displayColors: false }
    },
    scales: {
      x: { grid: { display: false }, ticks: { font: { size: 10 }, color: '#94a3b8' } },
      y: { grid: { color: '#f1f5f9', drawBorder: false }, beginAtZero: true, ticks: { stepSize: 1, font: { size: 10 }, color: '#94a3b8' } }
    }
  };

  get enseignantDoughnutData(): any {
    return {
      labels: ['Notes saisies', 'Notes à saisir'],
      datasets: [{
        data: [this.dashboardData.totalNotesSaisies || 0, this.dashboardData.totalNotesASaisir || 0],
        backgroundColor: ['#10b981', '#f59e0b'],
        hoverBackgroundColor: ['#059669', '#d97706'],
        borderWidth: 0,
        hoverOffset: 8,
      }]
    };
  }

  // ─── Apprenant Charts ─────────────────────────────────
  get apprenantBarData(): any {
    const notes = this.dashboardData.notesRecentes || [];
    const labels = notes.slice(0, 8).map((n: any) => n.cours?.substring(0, 10) || 'Matière');
    const data = notes.slice(0, 8).map((n: any) => n.note || 0);
    if (labels.length === 0) {
      return {
        labels: ['Aucune note'],
        datasets: [{
          label: 'Notes',
          data: [0],
          backgroundColor: 'rgba(156, 163, 175, 0.5)',
          borderColor: '#9ca3af',
          borderWidth: 1,
          borderRadius: 8,
          borderSkipped: false,
        }]
      };
    }
    return {
      labels,
      datasets: [{
        label: 'Notes /20',
        data,
        backgroundColor: data.map((v: number) => v >= 10 ? 'rgba(16, 185, 129, 0.85)' : 'rgba(239, 68, 68, 0.85)'),
        borderColor: data.map((v: number) => v >= 10 ? '#10b981' : '#ef4444'),
        borderWidth: 2,
        borderRadius: 8,
        borderSkipped: false,
      }]
    };
  }

  apprenantBarOptions: any = {
    responsive: true, maintainAspectRatio: false,
    animation: { duration: 1200, easing: 'easeOutQuart' as any },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#1e293b', padding: 12, cornerRadius: 10,
        callbacks: {
          label: (ctx: any) => ` ${ctx.parsed.y}/20`
        }
      }
    },
    scales: {
      x: { grid: { display: false }, ticks: { font: { size: 9 }, color: '#94a3b8' } },
      y: { grid: { color: '#f1f5f9', drawBorder: false }, min: 0, max: 20, ticks: { stepSize: 5, font: { size: 10 }, color: '#94a3b8' } }
    }
  };

  // ─── Dynamic charts (payload modern-ui) ────────────────
  /** Occupe le sous-objet `charts` renvoyé par le backend `/inscription/dashboard`. */
  get charts(): any {
    return this.dashboardData?.charts || {};
  }

  // ─── Apprenant : répartition des notes (doughnut) ─────
  get apprenantNotesRepartitionPayload(): any {
    const r = this.charts?.notesRepartition;
    if (!r) return null;
    return {
      type: 'doughnut',
      labels: ['Validées', 'Non validées'],
      datasets: [{ label: 'Notes', data: [r.validees || 0, r.nonValidees || 0] }],
      colors: ['#10b981', '#ef4444'],
    };
  }

  // ─── Apprenant : moyenne par cours (barres) ───────────
  get apprenantMoyenneParCoursPayload(): any {
    const list = this.charts?.moyenneParCours;
    if (!Array.isArray(list) || list.length === 0) return null;
    return {
      type: 'bar',
      labels: list.map((c: any) => c.cours || 'Matière'),
      datasets: [{ label: 'Moyenne /20', data: list.map((c: any) => Number(c.moyenne) || 0) }],
      colors: list.map((_, i: number) => i % 2 ? '#0ea5e9' : '#2563eb'),
    };
  }

  // ─── Apprenant : crédits ECTS par semestre (progression) ─
  get apprenantCreditsPayload(): any {
    const list = this.charts?.credits;
    if (!Array.isArray(list) || list.length === 0) return null;
    return {
      type: 'horizontalBar',
      labels: list.map((c: any) => c.libelle || 'Semestre'),
      datasets: [{
        label: `ECTS validés (${this.charts?.totalNotes ?? 0} notes)`,
        data: list.map((c: any) => Number(c.valides) || 0),
      }],
      colors: list.map((_, i: number) => ['#10b981', '#059669', '#047857'][i % 3]),
    };
  }

  // ─── ESA-COMPTA : montants par statut (area) ─────────
  get esaMontantsParStatutPayload(): any {
    const s = this.charts?.montantsParStatut;
    if (s) {
      return {
        type: 'area',
        labels: ['Validé', 'En attente', 'Rejeté'],
        datasets: [
          { label: 'Montant (FCFA)', data: [s.valide || 0, s.attente || 0, s.rejete || 0] },
        ],
        colors: ['#10b981'],
      };
    }
    // Repli : série temporelle par mois si disponible.
    const parMois = this.charts?.parMois;
    if (Array.isArray(parMois) && parMois.length) {
      const months = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];
      const labels = parMois.slice(0, 12).map((_, i) => months[i] || '');
      return {
        type: 'area',
        labels,
        datasets: [{ label: 'Montants par mois (FCFA)', data: parMois }],
        colors: ['#0ea5e9'],
      };
    }
    // Repli final : indicateurs plats disponibles du backend.
    if (this.dashboardData && (this.dashboardData.montantValide !== undefined || this.dashboardData.montantEnAttente !== undefined)) {
      return {
        type: 'area',
        labels: ['Validé', 'En attente', 'Rejeté'],
        datasets: [{
          label: 'Montant (FCFA)',
          data: [
            this.dashboardData.montantValide || 0,
            this.dashboardData.montantEnAttente || 0,
            this.dashboardData.montantRejete || 0,
          ],
        }],
        colors: ['#10b981'],
      };
    }
    return null;
  }

  // ─── ESA-COMPTA : paiements par banque (barres horizontales) ─
  get esaParBanquePayload(): any {
    const list = this.charts?.parBanque;
    if (!Array.isArray(list) || list.length === 0) return null;
    return {
      type: 'horizontalBar',
      labels: list.map((b: any) => b.banque || 'Banque'),
      datasets: [{ label: 'Montant (FCFA)', data: list.map((b: any) => Number(b.montant) || 0) }],
      colors: list.map((_, i: number) => ['#4f46e5', '#8b5cf6', '#6366f1', '#06b6d4', '#0891b2'][i % 5]),
    };
  }

  // ─── ESA-COMPTA : répartition modes (doughnut) ────────
  get esaRepartitionModesPayload(): any {
    const list = this.charts?.repartitionModes;
    if (!Array.isArray(list) || list.length === 0) return null;
    return {
      type: 'doughnut',
      labels: list.map((m: any) => m.mode || 'Mode'),
      datasets: [{ label: 'Montant', data: list.map((m: any) => Number(m.montant) || 0) }],
      colors: ['#10b981', '#0ea5e9', '#f59e0b', '#8b5cf6', '#ef4444', '#6366f1'],
    };
  }

  // ─── ESA-COMPTA : montants affichés (formatés) ────────
  get esaMontantValide(): string {
    return Number(this.dashboardData?.montantValide || 0).toLocaleString('fr-FR');
  }

  get esaMontantEnAttente(): string {
    return Number(this.dashboardData?.montantEnAttente || 0).toLocaleString('fr-FR');
  }

  // ─── COMPTABLE : trésorerie (area) ────────────────────
  get comptableTresoreriePayload(): any {
    const enc = this.charts?.encaissementsParMois;
    const dep = this.charts?.depensesParMois;
    const labels = this.charts?.moisLabels;
    if (!Array.isArray(enc) || !Array.isArray(dep)) return null;
    const mois = (Array.isArray(labels) && labels.length) ? labels : enc.map((_, i) => `M${i + 1}`);
    return {
      type: 'area',
      labels: mois,
      datasets: [
        { label: 'Encaissements', data: enc },
        { label: 'Dépenses', data: dep },
      ],
      colors: ['#10b981', '#ef4444'],
    };
  }

  // ─── COMPTABLE : répartition modes (doughnut) ─────────
  get comptableRepartitionModesPayload(): any {
    const list = this.charts?.repartitionModes;
    if (!Array.isArray(list) || list.length === 0) return null;
    return {
      type: 'doughnut',
      labels: list.map((m: any) => m.mode || 'Mode'),
      datasets: [{ label: 'Montant', data: list.map((m: any) => Number(m.montant) || 0) }],
      colors: ['#10b981', '#0ea5e9', '#f59e0b', '#8b5cf6', '#ef4444', '#6366f1'],
    };
  }

  // ─── INSTITUTION : étudiants par filière (barres horizontales) ─
  get institutionEtudiantsFilierePayload(): any {
    const list = this.dashboardData?.etudiantsParFiliere;
    if (!Array.isArray(list) || list.length === 0) return null;
    return {
      type: 'horizontalBar',
      labels: list.map((f: any) => f.filiere || 'Filière'),
      datasets: [{ label: 'Étudiants', data: list.map((f: any) => Number(f.total) || 0) }],
      colors: list.map((_, i: number) => ['#7c3aed', '#6d28d9', '#8b5cf6', '#a78bfa', '#c4b5fd', '#2563eb'][i % 6]),
    };
  }

  // ─── INSTITUTION : pré-inscriptions par mois (barres) ─
  get institutionPreInscriptionsPayload(): any {
    const demandes = this.dashboardData?.demandesParMois;
    const months = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];
    const data = Array.isArray(demandes) ? demandes : [];
    const labels = this.dashboardData?.moisLabels && (this.dashboardData.moisLabels as string[]).length
      ? (this.dashboardData.moisLabels as string[])
      : months;
    return {
      type: 'bar',
      labels: data.length ? labels.slice(0, data.length) : months,
      datasets: [{ label: 'Pré-inscriptions', data: data.length ? data : months.map(() => 0) }],
      colors: data.length ? labels.slice(0, data.length).map((_: any, i: number) => ['#7c3aed', '#8b5cf6', '#6d28d9', '#a78bfa'][i % 4]) : months.map(() => '#7c3aed'),
    };
  }

  // ─── Helpers ───────────────────────────────────────────
  private createGradient(start: string, end: string, count: number): string[] {
    return Array(count).fill(null).map((_, index) => {
      const alpha = 0.85 - (index * 0.04);
      return start.replace(/0\.85/, alpha.toFixed(2));
    });
  }

  get total(): number {
    return (this.dashboardData.totalApprenants || 0) + (this.dashboardData.totalEnseignants || 0);
  }

  formatFcfa(amount: number | string | null | undefined): string {
    const value = Number(amount);
    return `${new Intl.NumberFormat('fr-FR').format(Number.isFinite(value) ? value : 0)} F`;
  }

  get recentDemandes(): any[] {
    return this.dashboardData.recentDemandes || [];
  }

  get progressionSemestrielle(): any {
    return this.dashboardData.progression || null;
  }

  get semestresProgression(): any[] {
    return this.progressionSemestrielle?.semestres || [];
  }

  get anneeActiveProgression(): string {
    return this.progressionSemestrielle?.anneeActuelle || '';
  }

  get semestreEnCoursProgression(): string | null {
    return this.progressionSemestrielle?.semestreEnCours || null;
  }

  get paiementsRecents(): any[] {
    return this.dashboardData.paiementsRecents || [];
  }

  get demandesRecentes(): any[] {
    return this.dashboardData.demandesRecentes || [];
  }

  // ─── Paiements (Apprenant) ───────────────────────────
  get echeancesInfo(): EcheancesInfo | null {
    const e = this.dashboardData?.echeances;
    if (!e || typeof e !== 'object') return null;
    return {
      totalImpayees: Number(e.totalImpayees) || 0,
      enRetard: Number(e.enRetard) || 0,
      prochaineEcheance: e.prochaineEcheance ?? null
    };
  }

  get paiementAlertState(): 'retard' | 'aVenir' | 'aJour' | null {
    const e = this.echeancesInfo;
    if (!e) return null;
    if (e.enRetard > 0) return 'retard';
    if (e.totalImpayees > 0 && e.prochaineEcheance) return 'aVenir';
    return 'aJour';
  }

  get echeancesEnRetard(): number {
    return this.echeancesInfo?.enRetard ?? 0;
  }

  get prochaineEcheance(): ProchaineEcheance | null {
    return this.echeancesInfo?.prochaineEcheance ?? null;
  }

  // ─── Unified Banner Config ───────────────────────────
  get bannerConfig(): { title: string; subtitle: string; avatar: boolean } {
    const { isAdmin, isInstitution, isEnseignant, isApprenant, isRessourcesHumaines, isCaissierBanque, isCabinetComptable, isEsacompta, isComiteOrientation, isSecretaire } = this.rolesValue;
    const prenoms = this.utilisateur?.prenoms || '';
    const year = this.currentYear;

    if (isAdmin) return {
      title: `Bonjour ${prenoms || 'Admin'}`,
      subtitle: `${year} · Aperçu général de l'établissement`,
      avatar: false
    };
    if (isInstitution) return {
      title: `Bonjour ${prenoms || 'Directeur'}`,
      subtitle: `${year} · Pilotage de l'établissement`,
      avatar: false
    };
    if (isEnseignant) return {
      title: `Bonjour ${prenoms || 'Professeur'}`,
      subtitle: `${year} · Aperçu de votre journée`,
      avatar: false
    };
    if (isApprenant) return {
      title: `Bonjour ${prenoms || 'Étudiant'}`,
      subtitle: `${year} · Vue d'ensemble de votre scolarité`,
      avatar: true
    };
    if (isRessourcesHumaines) return {
      title: `Bonjour ${prenoms || 'RH'}`,
      subtitle: `${year} · Gestion du personnel`,
      avatar: false
    };
    if (isCaissierBanque) return {
      title: `Bonjour ${prenoms || 'Caissier'}`,
      subtitle: `${year} · Caisse et encaissements`,
      avatar: false
    };
    if (isCabinetComptable) return {
      title: `Bonjour ${prenoms || 'Comptable'}`,
      subtitle: `${year} · Finance et comptabilité`,
      avatar: false
    };
    if (isEsacompta) return {
      title: `Bonjour ${prenoms || 'Comptable'}`,
      subtitle: `${year} · Traitement des bordereaux et paiements`,
      avatar: false
    };
    if (isComiteOrientation) return {
      title: `Bonjour ${prenoms || 'Orientation'}`,
      subtitle: `${year} · Suivi des inscriptions`,
      avatar: false
    };
    if (isSecretaire) return {
      title: `Bonjour ${prenoms || 'Secrétaire'}`,
      subtitle: `${year} · Secrétariat et demandes de documents`,
      avatar: false
    };
    return {
      title: `Bonjour ${prenoms || 'Utilisateur'}`,
      subtitle: `${year}`,
      avatar: false
    };
  }

  // ─── Banner Background CSS ──────────────────────────
  get bannerBackground(): string {
    const { isAdmin, isInstitution, isEnseignant, isApprenant, isRessourcesHumaines, isCaissierBanque, isCabinetComptable, isEsacompta, isComiteOrientation, isSecretaire } = this.rolesValue;

    if (isAdmin)       return 'linear-gradient(135deg, #2563eb, #1d4ed8, #3730a3)';
    if (isInstitution) return 'linear-gradient(135deg, #7c3aed, #6d28d9, #581c87)';
    if (isEnseignant)  return 'linear-gradient(135deg, #059669, #047857, #0f766e)';
    if (isApprenant)   return 'linear-gradient(135deg, #2563eb, #1d4ed8, #1e40af)';
    if (isRessourcesHumaines) return 'linear-gradient(135deg, #db2777, #be185d, #9d174d)';
    if (isCaissierBanque)     return 'linear-gradient(135deg, #16a34a, #15803d, #065f46)';
    if (isCabinetComptable)   return 'linear-gradient(135deg, #0891b2, #0e7490, #1e40af)';
    if (isEsacompta)          return 'linear-gradient(135deg, #0891b2, #0e7490, #1e40af)';
    if (isComiteOrientation)  return 'linear-gradient(135deg, #4f46e5, #4338ca, #1e40af)';
    if (isSecretaire)         return 'linear-gradient(135deg, #002147, #003366, #004d99)';
    return 'linear-gradient(135deg, #374151, #111827)';
  }
}
