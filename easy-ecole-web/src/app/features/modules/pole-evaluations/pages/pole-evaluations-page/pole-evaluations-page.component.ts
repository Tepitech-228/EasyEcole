import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { ListeNoteEvaluationService } from 'src/app/data/modules/inscription/services/liste-note-evaluation.service';
import { BulletinService } from 'src/app/features/modules/bulletins/services/bulletin.service';
import { ToastService } from 'src/app/core/services/toast.service';

type PoleEvaluationsPage = 'dashboard' | 'pv' | 'releves' | 'corrections';

@Component({
  selector: 'app-pole-evaluations-page',
  templateUrl: './pole-evaluations-page.component.html',
  styleUrls: ['./pole-evaluations-page.component.scss']
})
export class PoleEvaluationsPageComponent extends BaseComponentClass implements OnInit {
  page: PoleEvaluationsPage = 'dashboard';
  loading = true;
  pv: any[] = [];
  releves: any[] = [];
  corrections: any[] = [];

  classeFilter = '';
  semestreFilter = '';
  statutFilter = '';
  typeReleveFilter = '';
  generationModal = false;
  generationType: 'PROVISOIRE' | 'OFFICIEL' = 'PROVISOIRE';
  generationResult: any = null;
  generationClasseId: number | null = null;
  generationSemestre = '';
  generationAnneeId: number | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private listeNoteService: ListeNoteEvaluationService,
    private bulletinService: BulletinService,
    private toastService: ToastService
  ) {
    super();
  }

  ngOnInit(): void {
    this.route.data.subscribe(data => {
      this.page = (data['page'] || 'dashboard') as PoleEvaluationsPage;
      this.load();
    });
  }

  private load(): void {
    this.loading = true;
    forkJoin({
      pv: this.listeNoteService.getPvSummary().pipe(catchError(() => of([]))),
      releves: this.bulletinService.getAll().pipe(catchError(() => of([]))),
      corrections: this.listeNoteService.getCorrections().pipe(catchError(() => of([])))
    }).subscribe({
      next: ({ pv, releves, corrections }) => {
        this.pv = Array.isArray(pv) ? pv : (pv as any)?.data || [];
        const relevesData = releves as any;
        this.releves = Array.isArray(relevesData) ? relevesData : (relevesData?.data || relevesData?.bulletins || []);
        this.corrections = Array.isArray(corrections) ? corrections : [];
        this.loading = false;
      },
      error: () => this.loading = false
    });
  }

  navigate(route: 'dashboard' | 'pv' | 'releves' | 'corrections'): void {
    this.router.navigate(route === 'dashboard' ? ['/pole-evaluations'] : ['/pole-evaluations', route]);
  }

  get pvEnAttente(): number {
    return this.pv.filter(item => this.pvStatut(item) === 'EN_ATTENTE').length;
  }

  get pvValides(): number {
    return this.pv.filter(item => this.pvStatut(item) === 'VALIDE').length;
  }

  get pvRetournes(): number {
    return this.pv.filter(item => this.pvStatut(item) === 'RETOURNE').length;
  }

  get pvFiltres(): any[] {
    return this.pv.filter(item => {
      const classe = item.cours?.classe?.libelle || '';
      const type = item.typeNoteEvaluation?.categorie || '';
      const statut = this.pvStatut(item);
      return (!this.classeFilter || classe.toLowerCase() === this.classeFilter.toLowerCase())
        && (!this.statutFilter || statut === this.statutFilter)
        && (!this.semestreFilter || String(item.cours?.semestre || '').includes(this.semestreFilter));
    });
  }

  get relevesFiltres(): any[] {
    return this.releves.filter(item => {
      const classe = item.classe?.libelle || '';
      const type = item.typeReleve || item.type || '';
      return (!this.classeFilter || classe.toLowerCase() === this.classeFilter.toLowerCase())
        && (!this.semestreFilter || String(item.semestre || '').includes(this.semestreFilter))
        && (!this.typeReleveFilter || String(type).toUpperCase() === this.typeReleveFilter);
    });
  }

  pvStatut(item: any): 'BROUILLON' | 'EN_ATTENTE' | 'RETOURNE' | 'VALIDE' | 'ARCHIVE' {
    const statut = String(item?.statutGestion || item?.statut || 'brouillon').toLowerCase();
    if (statut === 'publie' || statut === 'en_attente') return 'EN_ATTENTE';
    if (statut === 'retourne') return 'RETOURNE';
    if (statut === 'valide') return 'VALIDE';
    if (statut === 'archive' || statut === 'annulee') return 'ARCHIVE';
    return 'BROUILLON';
  }

  badgePv(item: any): { label: string; css: string } {
    const statut = this.pvStatut(item);
    const classes: Record<string, { label: string; css: string }> = {
      BROUILLON: { label: 'Brouillon', css: 'badge-gray' },
      EN_ATTENTE: { label: 'En attente', css: 'badge-orange' },
      RETOURNE: { label: 'Retourné', css: 'badge-red' },
      VALIDE: { label: 'Validé', css: 'badge-green' },
      ARCHIVE: { label: 'Archivé', css: 'badge-blue' }
    };
    return classes[statut];
  }

  get canValidate(): boolean {
    return this.rolesValue.isServiceEvaluations || this.rolesValue.isAdmin;
  }

  openGeneration(type: 'PROVISOIRE' | 'OFFICIEL'): void {
    this.generationType = type;
    this.generationModal = true;
  }

  closeGeneration(): void {
    this.generationModal = false;
  }

  confirmerGeneration(): void {
    if (!this.generationClasseId || !this.generationAnneeId) {
      this.toastService.error('Classe et année académique sont obligatoires');
      return;
    }
    this.loading = true;
    this.bulletinService.generer(
      this.generationClasseId,
      this.generationSemestre || null,
      this.generationAnneeId,
      null,
      this.generationType
    ).subscribe({
      next: (data: any) => {
        this.loading = false;
        this.generationResult = data;
        this.generationModal = false;
        this.load();
        this.toastService.success(`${this.generationType === 'OFFICIEL' ? 'Relevé officiel' : 'Relevé provisoire'} généré`);
      },
      error: (error: any) => {
        this.loading = false;
        const detail = error?.error;
        this.toastService.error(detail?.message || 'Erreur lors de la génération');
        if (detail?.pvManquants?.length) {
          this.generationResult = detail;
        }
      }
    });
  }

  envoyerPv(item: any): void {
    this.listeNoteService.envoyer(Number(item.id)).subscribe({
      next: () => { this.toastService.success('PV envoyé au Service Évaluations'); this.load(); },
      error: (error: any) => this.toastService.error(error?.error?.message || 'Erreur lors de l’envoi')
    });
  }

  validerPv(item: any): void {
    this.listeNoteService.valider(Number(item.id)).subscribe({
      next: () => { this.toastService.success('PV validé'); this.load(); },
      error: (error: any) => this.toastService.error(error?.error?.message || 'Erreur lors de la validation')
    });
  }

  retournerPv(item: any): void {
    const motif = window.prompt('Motif obligatoire du retour');
    if (!motif?.trim()) {
      if (motif !== null) this.toastService.error('Un motif est obligatoire');
      return;
    }
    this.listeNoteService.retourner(Number(item.id), motif.trim()).subscribe({
      next: () => { this.toastService.success('PV retourné au professeur'); this.load(); },
      error: (error: any) => this.toastService.error(error?.error?.message || 'Erreur lors du retour')
    });
  }

  approuverCorrection(correction: any): void {
    this.listeNoteService.validerCorrection(Number(correction.id)).subscribe({
      next: () => { this.toastService.success('Correction approuvée'); this.load(); },
      error: (error: any) => this.toastService.error(error?.error?.message || 'Erreur lors de l’approbation')
    });
  }

  executerCorrection(correction: any): void {
    this.listeNoteService.executerCorrection(Number(correction.id)).subscribe({
      next: () => { this.toastService.success('Correction exécutée et PV remis en attente'); this.load(); },
      error: (error: any) => this.toastService.error(error?.error?.message || 'Erreur lors de l’exécution')
    });
  }

  exportPv(item: any): void {
    if (!item?.id) return;
    this.listeNoteService.exportPv(String(item.id), 'pdf').subscribe({
      next: (blob: Blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `PV-${item.id}.pdf`;
        link.click();
        URL.revokeObjectURL(url);
      }
    });
  }

  formatDate(value: any): string {
    return value ? new Date(value).toLocaleDateString('fr-FR') : '—';
  }
}
