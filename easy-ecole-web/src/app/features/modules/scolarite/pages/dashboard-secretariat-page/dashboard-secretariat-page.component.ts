import { Component, OnInit } from '@angular/core';
import { SecretariatDashboardService } from 'src/app/data/modules/scolarite/services/secretariat-dashboard.service';
import { RecuCaisseService } from 'src/app/data/modules/scolarite/services/recu-caisse.service';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { untilDestroyed } from 'src/app/core/utils/take-until-destroy';

@Component({
  selector: 'app-dashboard-secretariat-page',
  templateUrl: './dashboard-secretariat-page.component.html',
  styleUrls: ['./dashboard-secretariat-page.component.scss']
})
export class DashboardSecretariatPageComponent extends BaseComponentClass implements OnInit {
  loading: boolean = true;
  stats: any = {};
  activity: any[] = [];
  latestApproved: any[] = [];
  errorMessage = '';
  activityErrorMessage = '';
  latestLoading = true;
  readonly dateToday = this.getLocalDate();

  constructor(
    private dashboardService: SecretariatDashboardService,
    private recuService: RecuCaisseService
  ) {
    super();
  }

  ngOnInit(): void {
    this.loadStats();
    this.loadActivity();
    this.loadLatestApproved();
  }

  loadStats(): void {
    this.loading = true;
    this.errorMessage = '';
    this.dashboardService.getStats().pipe(untilDestroyed(this)).subscribe({
      next: (data) => { this.stats = data; this.loading = false; },
      error: () => {
        this.errorMessage = 'Impossible de charger les indicateurs du secrétariat.';
        this.loading = false;
      }
    });
  }

  loadActivity(): void {
    this.activityErrorMessage = '';
    this.dashboardService.getRecentActivity(10).pipe(untilDestroyed(this)).subscribe({
      next: (data) => { this.activity = data; },
      error: () => { this.activityErrorMessage = 'Impossible de charger l’activité récente.'; }
    });
  }

  loadLatestApproved(): void {
    this.latestLoading = true;
    this.recuService.getFileImpression('a_imprimer', 1).pipe(untilDestroyed(this)).subscribe({
      next: (result) => {
        this.latestApproved = (result.data || []).slice(0, 5);
        this.latestLoading = false;
      },
      error: () => {
        this.latestApproved = [];
        this.latestLoading = false;
        this.errorMessage = 'Impossible de charger les derniers documents approuvés.';
      }
    });
  }

  actualiser(): void {
    this.loadStats();
    this.loadActivity();
    this.loadLatestApproved();
  }

  private getLocalDate(): string {
    const date = new Date();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  }
}
