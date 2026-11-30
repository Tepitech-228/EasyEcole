import { Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import {
  QuitusApercu,
  QuitusDelivre,
  QuitusEnAttente,
  QuitusService,
} from 'src/app/data/modules/inscription/services/quitus.service';

type QuitusPageMode = 'en-attente' | 'delivres';

@Component({
  selector: 'app-quitus-page',
  templateUrl: './quitus-page.component.html'
})
export class QuitusPageComponent implements OnInit {
  @ViewChild('previewFrame') previewFrame?: ElementRef<HTMLIFrameElement>;

  mode: QuitusPageMode = 'en-attente';
  enAttente: QuitusEnAttente[] = [];
  delivres: QuitusDelivre[] = [];
  loading = false;
  submitting = false;
  errorMessage = '';
  successMessage = '';
  previewContent: SafeHtml | null = null;
  selectedDossierId: number | null = null;
  printLaunched = false;

  constructor(
    private route: ActivatedRoute,
    private quitusService: QuitusService,
    private sanitizer: DomSanitizer,
  ) { }

  ngOnInit(): void {
    this.mode = this.route.snapshot.data['mode'] === 'delivres' ? 'delivres' : 'en-attente';
    this.chargerQuitus();
  }

  get titre(): string {
    return this.mode === 'delivres' ? 'Quitus délivrés' : 'Quitus à délivrer';
  }

  get listeVide(): boolean {
    return this.mode === 'delivres' ? this.delivres.length === 0 : this.enAttente.length === 0;
  }

  chargerQuitus(): void {
    this.loading = true;
    this.errorMessage = '';
    if (this.mode === 'delivres') {
      this.quitusService.getDelivres().subscribe({
        next: items => this.delivres = items,
        error: error => this.handleLoadError(error),
        complete: () => this.loading = false
      });
      return;
    }

    this.quitusService.getEnAttente().subscribe({
      next: items => this.enAttente = items,
      error: error => this.handleLoadError(error),
      complete: () => this.loading = false
    });
  }

  private handleLoadError(error: HttpErrorResponse): void {
    this.errorMessage = error.error?.message || 'Impossible de charger les quitus.';
    this.loading = false;
  }

  visualiser(dossierEtudiantId: number): void {
    this.errorMessage = '';
    this.previewContent = null;
    this.selectedDossierId = dossierEtudiantId;
    this.printLaunched = false;
    this.quitusService.visualiser(dossierEtudiantId).subscribe({
      next: (apercu: QuitusApercu) => {
        this.previewContent = this.sanitizer.bypassSecurityTrustHtml(apercu.contenuDocument);
      },
      error: error => {
        this.errorMessage = error?.error?.message || 'Impossible de préparer l’aperçu du quitus.';
      }
    });
  }

  imprimer(): void {
    const frameWindow = this.previewFrame?.nativeElement.contentWindow;
    if (!frameWindow) {
      this.errorMessage = 'L’aperçu du quitus n’est pas encore prêt.';
      return;
    }

    this.errorMessage = '';
    frameWindow.focus();
    frameWindow.print();
    this.printLaunched = true;
  }

  confirmerDelivrance(): void {
    if (this.selectedDossierId == null || !this.printLaunched) return;
    this.submitting = true;
    this.errorMessage = '';
    this.quitusService.delivrer(this.selectedDossierId).subscribe({
      next: () => {
        this.successMessage = 'La délivrance du quitus a été enregistrée.';
        this.fermerApercu();
        this.chargerQuitus();
      },
      error: error => {
        this.errorMessage = error?.error?.message || 'Impossible de confirmer la délivrance du quitus.';
        this.submitting = false;
      },
      complete: () => this.submitting = false
    });
  }

  fermerApercu(): void {
    this.previewContent = null;
    this.selectedDossierId = null;
    this.printLaunched = false;
  }

  getNomEtudiant(quitus: QuitusDelivre): string {
    const utilisateur = quitus.dossierEtudiant?.utilisateur;
    return utilisateur ? `${utilisateur.nom} ${utilisateur.prenoms}`.trim() : 'Étudiant';
  }

  getNomEmetteur(quitus: QuitusDelivre): string {
    const emetteur = quitus.emisPar;
    return emetteur ? `${emetteur.nom} ${emetteur.prenoms}`.trim() : 'Non renseigné';
  }
}
