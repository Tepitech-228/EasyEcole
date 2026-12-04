import { Component, OnInit } from '@angular/core';
import { ToastService } from 'src/app/core/services/toast.service';
import { SanteResume } from 'src/app/data/modules/sante/models/sante.model';
import { SanteService } from 'src/app/data/modules/sante/services/sante.service';

@Component({
  selector: 'app-sante-mon-suivi-page',
  templateUrl: './sante-mon-suivi-page.component.html',
  styleUrls: ['./sante-mon-suivi-page.component.scss']
})
export class SanteMonSuiviPageComponent implements OnInit {
  suivis: SanteResume[] = [];
  loading = false;
  error = '';

  constructor(
    private santeService: SanteService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.loadSuivis();
  }

  private loadSuivis(): void {
    this.loading = true;
    this.error = '';
    this.santeService.getMesSuivis().subscribe({
      next: response => {
        this.suivis = response.data || [];
        this.loading = false;
      },
      error: error => {
        this.loading = false;
        this.error = error?.error?.message || 'Impossible de charger le résumé de santé.';
        this.toastService.error(this.error);
      }
    });
  }
}
