import { Component, OnDestroy, OnInit } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { forkJoin } from 'rxjs';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { DemandeDocumentService } from 'src/app/data/modules/scolarite/services/demande-document.service';
import { RecuCaisseService } from 'src/app/data/modules/scolarite/services/recu-caisse.service';

type EtatFile = 'a_imprimer' | 'imprimes';
type CleTri = 'etudiant' | 'filiere' | 'type' | 'date' | 'pv' | 'statut';

interface ErreurImpression {
  documentId: number;
  code: string;
  message: string;
}

interface ResultatImpressionLot {
  success: boolean;
  imprimes: number;
  erreurs: ErreurImpression[];
}

@Component({
  selector: 'app-file-impression-documents-page',
  templateUrl: './file-impression-documents-page.component.html',
  styleUrls: ['./file-impression-documents-page.component.scss']
})
export class FileImpressionDocumentsPageComponent extends BaseComponentClass implements OnInit, OnDestroy {
  etat: EtatFile = 'a_imprimer';
  vue: 'queue' | 'history' | 'reprints' = 'queue';
  searchMode = false;
  demandes: any[] = [];
  page = 1;
  totalPages = 1;
  total = 0;
  loading = false;
  actionId: number | null = null;
  exportLoading = false;
  errorMessage = '';
  successMessage = '';
  recherche = '';
  filtres = {
    typeDocumentId: '',
    classeId: '',
    niveauEtudeId: '',
    parcoursId: '',
    etablissementId: '',
    dateDebut: '',
    dateFin: '',
    statut: '',
    reimpressionsOnly: '',
  };
  selectedIds: number[] = [];
  sortKey: CleTri = 'date';
  sortDirection: 'asc' | 'desc' = 'desc';

  selectedPreview: any = null;
  previewUrl: SafeResourceUrl | null = null;
  previewLoading = false;
  previewError = '';

  batchModalOpen = false;
  batchStep: 1 | 2 | 3 = 1;
  batchBusy = false;
  batchLoadingPreview = false;
  batchPreviewUrl: SafeResourceUrl | null = null;
  batchErrorMessage = '';
  batchResult: ResultatImpressionLot | null = null;

  deliveryModalOpen = false;
  deliveryDemand: any = null;
  deliveryName = '';

  reprintModalOpen = false;
  reprintDemand: any = null;
  reprintCategory = '';
  reprintReason = '';
  today = new Date();

  private previewObjectUrl: string | null = null;
  private batchObjectUrl: string | null = null;
  private rechercheTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private demandeService: DemandeDocumentService,
    private recuService: RecuCaisseService,
    private sanitizer: DomSanitizer,
    private route: ActivatedRoute
  ) {
    super();
  }

  ngOnInit(): void {
    const routeVue = this.route.snapshot.data['secretariatView'];
    const queryParams = this.route.snapshot.queryParamMap;
    this.searchMode = routeVue === 'student-search';
    this.vue = routeVue === 'history' || routeVue === 'reprints' ? routeVue : 'queue';
    this.etat = this.vue === 'queue' ? 'a_imprimer' : 'imprimes';
    this.filtres.reimpressionsOnly = this.vue === 'reprints' ? 'true' : '';
    this.filtres.statut = this.vue === 'history' ? queryParams.get('statut') || '' : '';
    this.filtres.dateDebut = queryParams.get('dateDebut') || '';
    this.filtres.dateFin = queryParams.get('dateFin') || '';
    this.chargerFile();
  }

  ngOnDestroy(): void {
    if (this.rechercheTimer) clearTimeout(this.rechercheTimer);
    this.revoquerApercu();
    this.revoquerApercuLot();
  }

  get demandesTriees(): any[] {
    const direction = this.sortDirection === 'asc' ? 1 : -1;
    return [...this.demandes].sort((a, b) => {
      const valeurA = this.valeurTri(a);
      const valeurB = this.valeurTri(b);
      const comparaison = typeof valeurA === 'number' && typeof valeurB === 'number'
        ? valeurA - valeurB
        : String(valeurA).localeCompare(String(valeurB), 'fr');
      return comparaison * direction;
    });
  }

  get tousSelectionnes(): boolean {
    return this.demandes.length > 0
      && this.demandes.every(demande => this.selectedIds.includes(Number(demande.id)));
  }

  get demandesSelectionnees(): any[] {
    return this.demandes.filter(demande => this.selectedIds.includes(Number(demande.id)));
  }

  get lotsParType(): Array<{ libelle: string; nombre: number }> {
    const comptes = new Map<string, number>();
    this.demandesSelectionnees.forEach(demande => {
      const libelle = demande.typeDocument?.libelle || 'Document';
      comptes.set(libelle, (comptes.get(libelle) || 0) + 1);
    });
    return Array.from(comptes, ([libelle, nombre]) => ({ libelle, nombre }));
  }

  get optionsTypes(): Array<{ id: string; libelle: string }> {
    return this.optionsUniques('typeDocumentId', demande => demande.typeDocument?.libelle || 'Document');
  }

  get optionsClasses(): Array<{ id: string; libelle: string }> {
    return this.optionsUniques('classeId', demande => demande.classe || `Classe ${demande.classeId}`);
  }

  get optionsNiveaux(): Array<{ id: string; libelle: string }> {
    return this.optionsUniques('niveauEtudeId', demande => demande.niveau || `Niveau ${demande.niveauEtudeId}`);
  }

  get optionsFilieres(): Array<{ id: string; libelle: string }> {
    return this.optionsUniques('parcoursId', demande => demande.filiere || `Filière ${demande.parcoursId}`);
  }

  get optionsEtablissements(): Array<{ id: string; libelle: string }> {
    return this.optionsUniques('etablissementId', demande => demande.pole || `Pôle ${demande.etablissementId}`);
  }

  changerFile(etat: EtatFile): void {
    const prochaineVue = etat === 'a_imprimer' ? 'queue' : 'history';
    if (this.etat === etat && this.vue === prochaineVue) return;
    this.etat = etat;
    this.vue = prochaineVue;
    this.filtres.statut = '';
    this.filtres.reimpressionsOnly = '';
    this.page = 1;
    this.selectedIds = [];
    this.fermerApercu();
    this.chargerFile();
  }

  chargerFile(): void {
    this.loading = true;
    this.errorMessage = '';
    this.recuService.getFileImpression(this.etat, this.page, {
      ...this.filtres,
      recherche: this.recherche.trim(),
    }).subscribe({
      next: result => {
        this.demandes = result.data || [];
        this.total = result.pagination?.total || 0;
        this.totalPages = Math.max(1, result.pagination?.totalPages || 1);
        this.selectedIds = this.selectedIds.filter(id =>
          this.demandes.some(demande => Number(demande.id) === id)
        );
        this.loading = false;
      },
      error: err => {
        this.loading = false;
        this.errorMessage = err?.error?.message || "Impossible de charger la file d'impression.";
      }
    });
  }

  appliquerFiltres(): void {
    this.page = 1;
    this.selectedIds = [];
    this.chargerFile();
  }

  onRechercheInput(): void {
    if (!this.searchMode) return;
    if (this.rechercheTimer) clearTimeout(this.rechercheTimer);
    this.rechercheTimer = setTimeout(() => this.appliquerFiltres(), 300);
  }

  exporterHistorique(): void {
    if (this.etat !== 'imprimes' || this.exportLoading || this.total === 0) return;
    this.exportLoading = true;
    const totalPages = Math.ceil(this.total / 100);
    const filtres = { ...this.filtres, recherche: this.recherche.trim() };
    const pages = Array.from({ length: totalPages }, (_, index) =>
      this.recuService.getFileImpression('imprimes', index + 1, filtres, 100)
    );
    forkJoin(pages).subscribe({
      next: results => {
        const documents = results.reduce((all, result) => all.concat(result.data || []), [] as any[]);
        const lines = [
          ['Élève', 'Matricule', 'Filière', 'Niveau', 'Document', 'Référence PV', 'Statut', 'Date impression', 'Date remise', 'Nombre d’impressions'],
          ...documents.map(demande => [
            `${demande.etudiant?.nom || ''} ${demande.etudiant?.prenoms || ''}`.trim(),
            this.matricule(demande),
            demande.filiere || '',
            demande.niveau || demande.classe || '',
            demande.typeDocument?.libelle || 'Document',
            demande.pvReference || '',
            this.libelleStatut(demande),
            this.dateCsv(demande.dateImpression),
            this.dateCsv(demande.dateRemise),
            String(demande.nbImpressions || 0),
          ]),
        ];
        const csv = `\uFEFF${lines.map(line => line.map(value => this.csvCell(value)).join(';')).join('\r\n')}`;
        const blobUrl = window.URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = `historique-impressions-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        window.setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1000);
        this.exportLoading = false;
        this.successMessage = `${documents.length} ligne(s) exportée(s).`;
      },
      error: err => {
        this.exportLoading = false;
        this.errorMessage = err?.error?.message || "Impossible d'exporter l'historique.";
      },
    });
  }

  reinitialiserFiltres(): void {
    this.recherche = '';
    this.filtres = {
      typeDocumentId: '',
      classeId: '',
      niveauEtudeId: '',
      parcoursId: '',
      etablissementId: '',
      dateDebut: '',
      dateFin: '',
      statut: '',
      reimpressionsOnly: this.vue === 'reprints' ? 'true' : '',
    };
    this.appliquerFiltres();
  }

  changerPage(page: number): void {
    if (page < 1 || page > this.totalPages || this.loading) return;
    this.page = page;
    this.selectedIds = [];
    this.chargerFile();
  }

  trier(cle: CleTri): void {
    if (this.sortKey === cle) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortKey = cle;
      this.sortDirection = cle === 'date' ? 'desc' : 'asc';
    }
  }

  toggleSelection(demande: any, event: Event): void {
    event.stopPropagation();
    const id = Number(demande.id);
    this.selectedIds = this.selectedIds.includes(id)
      ? this.selectedIds.filter(selectedId => selectedId !== id)
      : [...this.selectedIds, id];
  }

  toggleToutesLesLignes(event: Event): void {
    event.stopPropagation();
    this.selectedIds = (event.target as HTMLInputElement).checked
      ? this.demandes.map(demande => Number(demande.id))
      : [];
  }

  estSelectionne(demande: any): boolean {
    return this.selectedIds.includes(Number(demande.id));
  }

  ouvrirApercu(demande: any): void {
    if (!demande?.id) return;
    this.fermerApercu();
    this.selectedPreview = demande;
    this.previewLoading = true;
    this.previewError = '';
    this.demandeService.telechargerDocumentPret(String(demande.id)).subscribe({
      next: blob => {
        this.previewObjectUrl = window.URL.createObjectURL(blob);
        this.previewUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.previewObjectUrl);
        this.previewLoading = false;
      },
      error: err => {
        this.previewLoading = false;
        this.previewError = err?.error?.message || "Impossible de charger l'aperçu du document.";
      }
    });
  }

  fermerApercu(): void {
    this.selectedPreview = null;
    this.previewUrl = null;
    this.previewError = '';
    this.previewLoading = false;
    this.revoquerApercu();
  }

  imprimerDepuisApercu(): void {
    if (!this.selectedPreview || !this.estImprimable(this.selectedPreview)) return;
    this.selectedIds = [Number(this.selectedPreview.id)];
    this.ouvrirModalLot();
  }

  ouvrirModalLot(): void {
    if (this.selectedIds.length === 0 || this.batchBusy) return;
    this.fermerApercu();
    this.batchModalOpen = true;
    this.batchStep = 1;
    this.batchResult = null;
    this.batchErrorMessage = '';
    this.batchPreviewUrl = null;
  }

  passerAValidationLot(): void {
    this.batchStep = 2;
    const premiereDemande = this.demandesSelectionnees[0];
    if (!premiereDemande) {
      this.batchErrorMessage = "La sélection n'est plus disponible. Actualisez la file puis réessayez.";
      return;
    }
    this.batchLoadingPreview = true;
    this.batchErrorMessage = '';
    this.demandeService.telechargerDocumentPret(String(premiereDemande.id)).subscribe({
      next: blob => {
        this.batchObjectUrl = window.URL.createObjectURL(blob);
        this.batchPreviewUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.batchObjectUrl);
        this.batchLoadingPreview = false;
      },
      error: err => {
        this.batchLoadingPreview = false;
        this.batchErrorMessage = err?.error?.message || "Impossible de charger le document d'aperçu.";
      }
    });
  }

  confirmerLot(): void {
    if (this.selectedIds.length === 0 || this.batchBusy) return;
    this.batchBusy = true;
    this.batchErrorMessage = '';
    this.demandeService.imprimerLot(this.selectedIds).subscribe({
      next: result => {
        this.batchResult = {
          success: !!result?.success,
          imprimes: Number(result?.imprimes) || 0,
          erreurs: Array.isArray(result?.erreurs) ? result.erreurs : [],
        };
        this.selectedIds = this.batchResult.erreurs.map(erreur => Number(erreur.documentId));
        this.batchStep = 3;
        this.batchBusy = false;
        this.chargerFile();
      },
      error: err => {
        this.batchBusy = false;
        this.batchErrorMessage = err?.error?.message || "Impossible d'enregistrer l'impression du lot.";
      }
    });
  }

  reessayerEchecs(): void {
    const ids = (this.batchResult?.erreurs || []).map(erreur => Number(erreur.documentId));
    if (ids.length === 0) return;
    this.selectedIds = ids;
    this.confirmerLot();
  }

  fermerModalLot(): void {
    if (this.batchBusy) return;
    this.batchModalOpen = false;
    this.batchStep = 1;
    this.batchResult = null;
    this.batchErrorMessage = '';
    this.batchPreviewUrl = null;
    this.revoquerApercuLot();
  }

  ouvrirModalRemise(demande: any): void {
    this.deliveryDemand = demande;
    this.deliveryName = '';
    this.deliveryModalOpen = true;
  }

  confirmerRemise(): void {
    const nom = this.deliveryName.trim();
    if (!nom || nom.length < 2 || !this.deliveryDemand?.id) {
      this.errorMessage = 'Saisissez le nom complet du retirant.';
      return;
    }
    this.actionId = Number(this.deliveryDemand.id);
    this.errorMessage = '';
    this.demandeService.confirmerRemise(String(this.deliveryDemand.id), nom).subscribe({
      next: () => {
        this.actionId = null;
        this.deliveryModalOpen = false;
        this.successMessage = 'La remise du document a été enregistrée.';
        this.chargerFile();
      },
      error: err => {
        this.actionId = null;
        this.errorMessage = err?.error?.message || "Impossible d'enregistrer la remise.";
      }
    });
  }

  ouvrirModalReimpression(demande: any): void {
    this.reprintDemand = demande;
    this.reprintCategory = '';
    this.reprintReason = '';
    this.reprintModalOpen = true;
  }

  confirmerReimpression(): void {
    const motifLibre = this.reprintReason.trim();
    if (!this.reprintDemand?.id || !this.reprintCategory || motifLibre.length < 5) {
      this.errorMessage = 'Choisissez un motif et ajoutez au moins 5 caractères de précision.';
      return;
    }
    const motif = `${this.reprintCategory} — ${motifLibre}`;
    this.actionId = Number(this.reprintDemand.id);
    this.errorMessage = '';
    this.demandeService.reimprimer(String(this.reprintDemand.id), motif).subscribe({
      next: () => {
        this.actionId = null;
        this.reprintModalOpen = false;
        this.successMessage = 'Le duplicata a été enregistré.';
        this.chargerFile();
      },
      error: err => {
        this.actionId = null;
        this.errorMessage = err?.error?.message || 'Impossible de demander la réimpression.';
      }
    });
  }

  fermerToast(): void {
    this.errorMessage = '';
    this.successMessage = '';
  }

  estImprimable(demande: any): boolean {
    return demande?.statut === 'approuve' || demande?.statut === 'document_pret';
  }

  libelleStatut(demande: any): string {
    if (demande?.statut === 'remis' || demande?.statut === 'remise') return 'Remis';
    if (demande?.statut === 'imprime') return 'Imprimé';
    return 'Approuvé';
  }

  matricule(demande: any): string {
    return demande?.matricule || demande?.etudiant?.matricule || demande?.etudiant?.identifiant || 'Matricule non renseigné';
  }

  private csvCell(value: string): string {
    return `"${String(value || '').replace(/"/g, '""')}"`;
  }

  private dateCsv(value: string | Date | null | undefined): string {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('fr-FR');
  }

  private optionsUniques(
    idField: string,
    libelle: (demande: any) => string
  ): Array<{ id: string; libelle: string }> {
    const options = new Map<string, string>();
    this.demandes.forEach(demande => {
      const id = demande[idField];
      if (id !== null && id !== undefined && String(id) !== '') {
        options.set(String(id), libelle(demande));
      }
    });
    return Array.from(options, ([id, texte]) => ({ id, libelle: texte }))
      .sort((a, b) => a.libelle.localeCompare(b.libelle, 'fr'));
  }

  private valeurTri(demande: any): string | number {
    switch (this.sortKey) {
      case 'etudiant':
        return `${demande.etudiant?.nom || ''} ${demande.etudiant?.prenoms || ''}`.toLocaleLowerCase();
      case 'filiere':
        return `${demande.filiere || ''} ${demande.niveau || ''}`.toLocaleLowerCase();
      case 'type':
        return (demande.typeDocument?.libelle || '').toLocaleLowerCase();
      case 'date':
        return new Date(demande.approvedAt || demande.dateGeneration || demande.date).getTime() || 0;
      case 'pv':
        return (demande.pvReference || '').toLocaleLowerCase();
      default:
        return this.libelleStatut(demande).toLocaleLowerCase();
    }
  }

  private revoquerApercu(): void {
    if (this.previewObjectUrl) window.URL.revokeObjectURL(this.previewObjectUrl);
    this.previewObjectUrl = null;
  }

  private revoquerApercuLot(): void {
    if (this.batchObjectUrl) window.URL.revokeObjectURL(this.batchObjectUrl);
    this.batchObjectUrl = null;
  }
}
