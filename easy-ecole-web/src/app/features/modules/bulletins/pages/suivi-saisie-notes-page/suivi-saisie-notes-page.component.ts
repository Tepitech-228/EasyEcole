import { Component, OnInit } from '@angular/core';
import { ToastService } from 'src/app/core/services/toast.service';
import { ListeNoteEvaluationService } from 'src/app/data/modules/inscription/services/liste-note-evaluation.service';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { Observable } from 'rxjs';

type ActionSuivi = 'bloquer' | 'debloquer' | 'correction' | 'cloturer';

@Component({
  selector: 'app-suivi-saisie-notes-page',
  templateUrl: './suivi-saisie-notes-page.component.html'
})
export class SuiviSaisieNotesPageComponent extends BaseComponentClass implements OnInit {
  evaluations: any[] = [];
  loading = true;
  submitting = false;
  errorMessage = '';
  actionDialog: ActionSuivi | null = null;
  selectedEvaluation: any = null;
  motif = '';
  dateLimiteSaisie = '';

  constructor(
    private evaluationsService: ListeNoteEvaluationService,
    private toastService: ToastService
  ) {
    super();
  }

  ngOnInit(): void {
    if (!this.rolesValue.isSuperviseurGeneral) return;
    this.charger();
  }

  charger(): void {
    this.loading = true;
    this.evaluationsService.getSuivi().subscribe({
      next: (data) => {
        this.evaluations = data || [];
        this.loading = false;
      },
      error: (error) => {
        this.loading = false;
        this.errorMessage = error?.error?.message || 'Le suivi des évaluations est indisponible.';
      }
    });
  }

  ouvrirAction(action: ActionSuivi, evaluation: any): void {
    this.actionDialog = action;
    this.selectedEvaluation = evaluation;
    this.motif = '';
    this.dateLimiteSaisie = '';
    this.errorMessage = '';
  }

  fermerAction(): void {
    if (this.submitting) return;
    this.actionDialog = null;
    this.selectedEvaluation = null;
  }

  envoyerAction(): void {
    if (!this.actionDialog || !this.selectedEvaluation?.id || !this.motif.trim()) {
      this.errorMessage = 'Un motif est obligatoire.';
      return;
    }
    if ((this.actionDialog === 'correction' || (this.actionDialog === 'bloquer' && this.dateLimiteSaisie))
      && (!this.dateLimiteSaisie || new Date(this.dateLimiteSaisie).getTime() <= Date.now())) {
      this.errorMessage = 'Choisissez une échéance future.';
      return;
    }

    const id = Number(this.selectedEvaluation.id);
    const dateLimiteISO = this.dateLimiteSaisie
      ? new Date(this.dateLimiteSaisie).toISOString()
      : undefined;
    let request: Observable<any> | null = null;
    switch (this.actionDialog) {
      case 'bloquer':
        request = this.evaluationsService.bloquerSaisie(id, this.motif.trim(), dateLimiteISO);
        break;
      case 'debloquer':
        request = this.evaluationsService.debloquerSaisie(id, this.motif.trim());
        break;
      case 'correction':
        request = this.evaluationsService.ouvrirFenetreCorrection(id, this.motif.trim(), dateLimiteISO!);
        break;
      case 'cloturer':
        request = this.evaluationsService.cloturerSaisie(id, this.motif.trim());
        break;
    }

    if (!request) return;
    this.submitting = true;
    request.subscribe({
      next: () => {
        this.submitting = false;
        this.actionDialog = null;
        this.selectedEvaluation = null;
        this.toastService.success('La gestion de la saisie a été mise à jour.');
        this.charger();
      },
      error: (error) => {
        this.submitting = false;
        this.errorMessage = error?.error?.message || 'Impossible d’appliquer cette action.';
      }
    });
  }

  blocageEffectif(evaluation: any): boolean {
    if (!evaluation?.saisieBloquee) return false;
    if (!evaluation.saisieBloqueeJusqua) return true;
    return new Date(evaluation.saisieBloqueeJusqua).getTime() > Date.now();
  }

  correctionOuverte(evaluation: any): boolean {
    return !!evaluation?.fenetreCorrectionJusqua
      && new Date(evaluation.fenetreCorrectionJusqua).getTime() >= Date.now()
      && !evaluation.verrouillageDefinitif;
  }

  enseignant(evaluation: any): string {
    const utilisateur = evaluation?.cours?.enseignant?.utilisateur;
    return utilisateur
      ? `${utilisateur.nom || ''} ${utilisateur.prenoms || ''}`.trim()
      : '—';
  }

  libelleAction(): string {
    switch (this.actionDialog) {
      case 'bloquer': return 'Bloquer la saisie';
      case 'debloquer': return 'Réouvrir la saisie';
      case 'correction': return 'Autoriser une correction';
      case 'cloturer': return 'Clôturer définitivement';
      default: return '';
    }
  }
}
