import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { untilDestroyed } from 'src/app/core/utils/take-until-destroy';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { RolesUtilisateur } from 'src/app/data/enums/RolesUtilisateur';
import { AuthService, SiteUtilisateur } from 'src/app/data/modules/auth/services/auth.service';
import { ReportingService } from 'src/app/data/modules/reporting/services/reporting.service';
import { EmploiDuTempsApprobation, SeanceService } from 'src/app/data/modules/inscription/services/seance.service';
import { PlanningEvent } from 'src/app/data/modules/inscription/models/Seance.model';

type DirectionPageKey = 'accueil' | 'validations' | 'planning' | 'services' | 'rapports' | 'decisions';

interface DirectionLink {
  key: DirectionPageKey;
  label: string;
  route: string;
  icon: string;
}

interface ServiceLink extends DirectionLink {
  description: string;
  metric: string;
  metricUnavailable: boolean;
}

interface SeanceDateGroup {
  date: string;
  dateFin?: string;
  seances: any[];
}

@Component({
  selector: 'app-espace-direction-page',
  templateUrl: './espace-direction-page.component.html',
  styleUrls: ['./espace-direction-page.component.scss'],
})
export class EspaceDirectionPageComponent extends BaseComponentClass implements OnInit {
  readonly links: DirectionLink[] = [
    { key: 'accueil', label: 'Vue d’ensemble', route: '/direction', icon: 'dashboard' },
    { key: 'validations', label: 'Validations', route: '/direction/validations', icon: 'fact_check' },
    { key: 'planning', label: 'Emplois du temps', route: '/direction/emplois-du-temps', icon: 'calendar_month' },
    { key: 'services', label: 'Suivi des services', route: '/direction/services', icon: 'business' },
    { key: 'rapports', label: 'Rapports', route: '/direction/rapports', icon: 'assessment' },
    { key: 'decisions', label: 'Journal des décisions', route: '/direction/decisions', icon: 'history' },
  ];

  readonly serviceLinks: ServiceLink[] = [
    { key: 'services', label: 'Scolarité et effectifs', description: 'Inscrits, effectifs et parcours', route: '/reporting/effectifs', icon: 'school', metric: 'Chargement…', metricUnavailable: false },
    { key: 'services', label: 'Finances', description: 'Paiements et situation financière', route: '/reporting/paiements', icon: 'payments', metric: 'Chargement…', metricUnavailable: false },
    { key: 'services', label: 'Pédagogie', description: 'Notes, réussite et emplois du temps', route: '/reporting/notes', icon: 'menu_book', metric: 'Chargement…', metricUnavailable: false },
    { key: 'services', label: 'Ressources humaines', description: 'Effectifs du personnel et paie', route: '/reporting/rh', icon: 'badge', metric: 'Chargement…', metricUnavailable: false },
    { key: 'services', label: 'Stocks et achats', description: 'Stocks, immobilisations et achats', route: '/reporting/stocks', icon: 'inventory_2', metric: 'Voir les rapports détaillés', metricUnavailable: false },
    { key: 'services', label: 'Pilotage budgétaire', description: 'Budget prévisionnel et réalisé', route: '/reporting/budget', icon: 'account_balance', metric: 'Chargement…', metricUnavailable: false },
  ];

  readonly reportLinks = [
    { label: 'Effectifs', route: '/reporting/effectifs' },
    { label: 'Notes et réussite', route: '/reporting/notes' },
    { label: 'Paiements', route: '/reporting/paiements' },
    { label: 'Budget', route: '/reporting/budget' },
    { label: 'Ressources humaines', route: '/reporting/rh' },
    { label: 'Stocks', route: '/reporting/stocks' },
    { label: 'Immobilisations', route: '/reporting/immobilisations' },
    { label: 'Achats', route: '/reporting/achats' },
  ];

  page: DirectionPageKey = 'accueil';
  dashboard: any = null;
  approbations: EmploiDuTempsApprobation[] = [];
  apercu: any[] = [];
  seancesPubliees: any[] = [];
  apercuParDate: SeanceDateGroup[] = [];
  seancesPublieesParDate: SeanceDateGroup[] = [];
  loadingDashboard = false;
  loadingApprobations = false;
  loadingPlanning = false;
  sites: SiteUtilisateur[] = [];
  selectedSiteId?: number;
  loadingSites = false;
  sitesError = '';
  actionId: number | null = null;
  commentaireCorrection = '';
  error = '';
  success = '';
  private sitesLoaded = false;
  private approbationsLoadId = 0;
  private planningLoadId = 0;

  constructor(
    private route: ActivatedRoute,
    private reportingService: ReportingService,
    private seanceService: SeanceService,
    private authService: AuthService,
  ) {
    super();
  }

  ngOnInit(): void {
    this.route.data.pipe(untilDestroyed(this)).subscribe(data => {
      this.page = data['page'] || 'accueil';
      this.error = '';
      this.success = '';
      if (this.page === 'accueil') this.loadDashboard();
      if (this.page === 'services') this.loadServiceSummaries();
      if (this.sitesLoaded) {
        this.loadPageData();
      }
    });
    this.loadSites();
  }

  get peutDeciderPlanning(): boolean {
    const role = BaseComponentClass.utilisateur.role;
    return role === RolesUtilisateur.INSTITUTION || role === RolesUtilisateur.ADMIN;
  }

  get visibleLinks(): DirectionLink[] {
    return BaseComponentClass.utilisateur.role === RolesUtilisateur.SUPERVISEUR_GENERAL
      ? this.links.filter(link => link.key === 'planning')
      : this.links;
  }

  get pageTitle(): string {
    const titles: Record<DirectionPageKey, string> = {
      accueil: 'Vue d’ensemble',
      validations: 'Validations à traiter',
      planning: 'Emplois du temps',
      services: 'Suivi des services',
      rapports: 'Rapports de direction',
      decisions: 'Journal des décisions',
    };
    return titles[this.page];
  }

  get demandesEnAttente(): EmploiDuTempsApprobation[] {
    return this.approbations.filter(item => item.statut === 'en_attente');
  }

  private get etablissementId(): number | undefined {
    const id = Number(BaseComponentClass.utilisateur.etablissementId);
    return Number.isSafeInteger(id) && id > 0 ? id : undefined;
  }

  private get siteIdPourRequete(): number | undefined {
    return this.selectedSiteId ?? this.etablissementId;
  }

  private grouperSeancesParDate(seances: any[], dateField: string, dateFinField?: string): SeanceDateGroup[] {
    const groupes = new Map<string, SeanceDateGroup>();
    for (const seance of seances) {
      const date = String(seance[dateField] || '');
      const dateFin = dateFinField ? String(seance[dateFinField] || '') : '';
      const dateDebutKey = date.slice(0, 10);
      const dateFinKey = dateFin ? dateFin.slice(0, 10) : dateDebutKey;
      const cle = `${dateDebutKey}|${dateFinKey}`;
      let groupe = groupes.get(cle);
      if (!groupe) {
        groupe = { date, dateFin, seances: [] };
        groupes.set(cle, groupe);
      }
      groupe.seances.push(seance);
    }
    return Array.from(groupes.values());
  }

  private loadSites(): void {
    this.loadingSites = true;
    this.authService.getSitesMoi().pipe(untilDestroyed(this)).subscribe({
      next: sites => {
        this.sites = sites;
        this.selectedSiteId = sites.find(site => Number(site.id) === this.etablissementId)?.id
          ?? sites[0]?.id
          ?? this.etablissementId;
        this.loadingSites = false;
        this.sitesLoaded = true;
        this.loadPageData();
      },
      error: () => {
        this.sitesError = 'La liste des sites autorisés ne peut pas être chargée.';
        this.selectedSiteId = this.etablissementId;
        this.loadingSites = false;
        this.sitesLoaded = true;
        this.loadPageData();
      },
    });
  }

  private loadPageData(): void {
    if (this.page === 'validations' || this.page === 'planning' || this.page === 'services' || this.page === 'decisions' || this.page === 'accueil') {
      this.loadApprobations();
    }
    if (this.page === 'planning') this.loadPublishedPlanning();
  }

  onSiteChange(siteId: number): void {
    if (this.actionId !== null || !this.sites.some(site => Number(site.id) === Number(siteId))) return;
    this.selectedSiteId = Number(siteId);
    this.error = '';
    this.success = '';
    this.approbations = [];
    this.apercu = [];
    this.seancesPubliees = [];
    this.apercuParDate = [];
    this.seancesPublieesParDate = [];
    this.loadPageData();
  }

  loadDashboard(): void {
    this.loadingDashboard = true;
    this.reportingService.getDashboard().pipe(untilDestroyed(this)).subscribe({
      next: data => {
        this.dashboard = data;
        this.loadingDashboard = false;
      },
      error: () => {
        this.error = 'Les indicateurs consolidés ne sont pas disponibles pour le moment.';
        this.loadingDashboard = false;
      },
    });
  }

  private loadServiceSummaries(): void {
    const requests = [
      this.summarize('Scolarité', this.reportingService.getEffectifsSummary(), (data: any) =>
        `${this.formatNumber(data?.totalActifs)} actifs · ${this.formatNumber(data?.totalInscrits)} inscrits`),
      this.summarize('Finances', this.reportingService.getPaiementsTotaux(), (data: any) =>
        `${this.formatNumber(data?.totalMontant)} XAF · ${this.formatNumber(data?.totalTransactions)} paiements`),
      this.summarize('Ressources humaines', this.reportingService.getRhEffectifs(), (data: any[]) => {
        const latest = data?.[data.length - 1];
        return latest
          ? `${this.formatNumber(latest.nbActifs)} actifs · ${this.formatNumber(latest.nbEmployes)} employés`
          : 'Aucune donnée consolidée';
      }),
      this.summarize('Pilotage budgétaire', this.reportingService.getBudgetEcart(), (data: any) =>
        `Écart : ${this.formatNumber(data?.ecartTotal)} XAF`),
    ];
    forkJoin(requests).pipe(untilDestroyed(this)).subscribe(results => {
      const serviceIndexes = [0, 1, 3, 5];
      results.forEach((result, index) => {
        const service = this.serviceLinks[serviceIndexes[index]];
        service.metric = result.metric;
        service.metricUnavailable = result.error;
      });
    });
  }

  private summarize<T>(service: string, request: Observable<T>, format: (data: T) => string): Observable<{ metric: string; error: boolean }> {
    return request.pipe(
      map(data => ({ metric: format(data), error: false })),
      catchError(error => {
        console.error(`[Direction] Impossible de charger les indicateurs du service ${service}`, error);
        return of({ metric: 'Indicateurs indisponibles', error: true });
      }),
    );
  }

  private formatNumber(value: unknown): string {
    const number = Number(value);
    return Number.isFinite(number) ? new Intl.NumberFormat('fr-FR').format(number) : '—';
  }

  loadApprobations(): void {
    const requestId = ++this.approbationsLoadId;
    this.loadingApprobations = true;
    this.seanceService.getApprobations(this.siteIdPourRequete).pipe(untilDestroyed(this)).subscribe({
      next: result => {
        if (requestId !== this.approbationsLoadId) return;
        this.approbations = result.data || [];
        this.apercu = result.apercu || [];
        this.apercuParDate = this.grouperSeancesParDate(this.apercu, 'dateDebut', 'dateFin');
        if (this.page === 'services') {
          this.serviceLinks[2].metric = this.demandesEnAttente.length
            ? `${this.demandesEnAttente.length} validation(s) de planning en attente`
            : 'Aucune validation de planning en attente';
        }
        this.loadingApprobations = false;
      },
      error: err => {
        if (requestId !== this.approbationsLoadId) return;
        this.error = err.error?.message || 'Le suivi des validations est indisponible.';
        this.loadingApprobations = false;
      },
    });
  }

  private loadPublishedPlanning(): void {
    const debut = new Date();
    const fin = new Date(debut);
    fin.setDate(fin.getDate() + 60);
    const requestId = ++this.planningLoadId;
    this.loadingPlanning = true;
    this.seanceService.getPlanning(
      debut.toISOString().slice(0, 10),
      fin.toISOString().slice(0, 10),
      undefined,
      undefined,
      this.siteIdPourRequete ? String(this.siteIdPourRequete) : undefined,
    ).pipe(untilDestroyed(this)).subscribe({
      next: events => {
        if (requestId !== this.planningLoadId) return;
        this.seancesPubliees = (events || []).filter((event: PlanningEvent) => Boolean(event.publieeLe));
        this.seancesPublieesParDate = this.grouperSeancesParDate(this.seancesPubliees, 'date');
        this.loadingPlanning = false;
      },
      error: () => {
        if (requestId !== this.planningLoadId) return;
        this.loadingPlanning = false;
        this.error = 'Le planning publié ne peut pas être chargé.';
      },
    });
  }

  approuver(id: number): void {
    this.actionId = id;
    this.error = '';
    this.success = '';
    this.seanceService.approuverEmploiDuTemps(id, this.siteIdPourRequete).pipe(untilDestroyed(this)).subscribe({
      next: result => {
        this.actionId = null;
        const notifications = result.notifications;
        const bilanNotifications = notifications
          ? ` Notifications : ${notifications.enseignantsNotifies} enseignant(s), ${notifications.etudiantsNotifies} apprenant(s), ${notifications.parentsNotifies} parent(s) et ${notifications.superviseursNotifies || 0} SG. Courriels envoyés aux SG : ${notifications.emailsSuperviseursEnvoyes || 0}.`
          : '';
        this.success = `${result.message || 'Emploi du temps approuvé et publié.'}${bilanNotifications}${result.avertissement ? ` ${result.avertissement}` : ''}`;
        this.loadApprobations();
      },
      error: err => {
        this.actionId = null;
        this.error = err.error?.message || "L'approbation et la publication ont échoué.";
        this.loadApprobations();
      },
    });
  }

  demanderCorrection(id: number): void {
    const commentaire = this.commentaireCorrection.trim();
    if (!commentaire) {
      this.error = 'Ajoutez un commentaire pour indiquer les corrections attendues.';
      return;
    }
    this.actionId = id;
    this.error = '';
    this.success = '';
    this.seanceService.demanderCorrectionEmploiDuTemps(id, commentaire, this.siteIdPourRequete).pipe(untilDestroyed(this)).subscribe({
      next: () => {
        this.actionId = null;
        this.commentaireCorrection = '';
        this.success = 'La demande de correction a été transmise au service.';
        this.loadApprobations();
      },
      error: err => {
        this.actionId = null;
        this.error = err.error?.message || 'La demande de correction n’a pas pu être envoyée.';
      },
    });
  }

  rafraichir(): void {
    this.error = '';
    if (this.page === 'accueil') this.loadDashboard();
    this.loadApprobations();
    if (this.page === 'planning') this.loadPublishedPlanning();
  }

  statutLabel(statut: string): string {
    const labels: Record<string, string> = {
      en_attente: 'En attente de décision',
      a_corriger: 'À corriger',
      publie: 'Approuvé et publié',
      obsolet: 'Soumission obsolète',
    };
    return labels[statut] || statut;
  }

  statutClass(statut: string): string {
    const classes: Record<string, string> = {
      en_attente: 'status-pending',
      a_corriger: 'status-correction',
      publie: 'status-published',
      obsolet: 'status-obsolete',
    };
    return classes[statut] || 'status-obsolete';
  }
}
