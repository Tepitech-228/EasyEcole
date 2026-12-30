import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { RhGrilleSalarialeService } from 'src/app/data/modules/rh/services/rh-grille-salariale.service';
import { RhCategorieProfessionnelleService } from 'src/app/data/modules/rh/services/rh-categorie-professionnelle.service';
import { GrilleSalariale } from 'src/app/data/modules/rh/models/GrilleSalariale.model';
import { CategorieProfessionnelle } from 'src/app/data/modules/rh/models/CategorieProfessionnelle.model';
import {
  RhTauxHoraireEnseignantService,
  TauxHoraireEnseignant
} from 'src/app/data/modules/rh/services/rh-taux-horaire-enseignant.service';

type GrillePart = 'salaries' | 'enseignants';

@Component({
  selector: 'app-liste-grilles-salariales-page',
  templateUrl: './liste-grilles-salariales-page.component.html',
  styleUrls: ['./liste-grilles-salariales-page.component.scss']
})
export class ListeGrillesSalarialesPageComponent extends BaseComponentClass implements OnInit {
  grilles: GrilleSalariale[] = [];
  categories: CategorieProfessionnelle[] = [];
  tauxEnseignants: TauxHoraireEnseignant[] = [];
  niveauxEtude: Array<{ id: number; libelle: string }> = [];
  niveauxProfesseur: string[] = [];
  activePart: GrillePart = 'salaries';
  loading: boolean = false;
  loadingTaux: boolean = false;
  tauxError = '';
  grilleError = '';
  showForm: boolean = false;
  formData = {
    categorieId: '',
    echelon: '',
    salaireMin: '',
    salaireMax: '',
    anneeVigueur: new Date().getFullYear()
  };
  filterCategorieId: string = '';

  constructor(
    private grilleService: RhGrilleSalarialeService,
    private categorieService: RhCategorieProfessionnelleService,
    private tauxService: RhTauxHoraireEnseignantService,
    private route: ActivatedRoute,
  ) { super(); }

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      this.filterCategorieId = params['categorieId'] || '';
      this.activePart = params['part'] === 'enseignants' ? 'enseignants' : 'salaries';
    });
    this.categorieService.getAll().subscribe({
      next: data => this.categories = data,
      error: () => { this.grilleError = 'Les catégories professionnelles n’ont pas pu être chargées.'; }
    });
    this.getGrilles();
    this.loadTauxEnseignants();
  }

  getGrilles(): void {
    this.loading = true;
    this.grilleError = '';
    this.grilleService.getAll().subscribe({
      next: (res) => { this.grilles = res },
      error: () => {
        this.grilleError = 'Les grilles salariales n’ont pas pu être chargées.';
        this.loading = false;
      },
      complete: () => this.loading = false
    });
  }

  get filteredGrilles(): GrilleSalariale[] {
    if (!this.filterCategorieId) return this.grilles;
    return this.grilles.filter(g => String(g.categorieId) === this.filterCategorieId);
  }

  ouvrirFormulaire() {
    this.formData = {
      categorieId: this.filterCategorieId,
      echelon: '',
      salaireMin: '',
      salaireMax: '',
      anneeVigueur: new Date().getFullYear()
    };
    this.showForm = true;
  }

  fermerFormulaire() { this.showForm = false; }

  creerGrille() {
    const categorieId = Number(this.formData.categorieId);
    const salaireMin = Number(this.formData.salaireMin);
    const salaireMax = Number(this.formData.salaireMax);
    const anneeVigueur = Number(this.formData.anneeVigueur);
    if (
      !categorieId
      || this.formData.salaireMin === ''
      || this.formData.salaireMax === ''
      || !Number.isFinite(salaireMin)
      || !Number.isFinite(salaireMax)
      || salaireMin > salaireMax
      || !Number.isInteger(anneeVigueur)
      || anneeVigueur < 2000
    ) {
      this.grilleError = 'Sélectionnez une catégorie et renseignez une fourchette de salaires valide.';
      return;
    }
    this.grilleError = '';
    const item: GrilleSalariale = {
      categorieId,
      posteId: null,
      echelon: this.formData.echelon.trim() || undefined,
      salaireMin,
      salaireMax,
      anneeVigueur
    };
    this.grilleService.create(item).subscribe({
      next: () => { this.fermerFormulaire(); this.getGrilles(); },
      error: () => { this.grilleError = 'La grille salariale n’a pas pu être enregistrée.'; }
    });
  }

  supprimer(id?: number) {
    if (!id) return;
    if (!confirm('Supprimer cette grille salariale ?')) return;
    this.grilleService.delete(String(id)).subscribe({
      next: () => this.getGrilles(),
      error: () => { this.grilleError = 'La grille salariale n’a pas pu être supprimée.'; }
    });
  }

  getCategorieNom(id?: number | string): string {
    if (!id) return '-';
    const cat = this.categories.find(c => String(c.id) === String(id));
    return cat ? cat.libelle || '-' : '-';
  }

  setPart(part: GrillePart): void {
    this.activePart = part;
  }

  loadTauxEnseignants(): void {
    this.loadingTaux = true;
    this.tauxError = '';
    this.tauxService.getOptions().subscribe({
      next: options => {
        this.niveauxEtude = options.niveaux || [];
        this.niveauxProfesseur = options.niveauxProfesseur || [];
        this.tauxService.getAll().subscribe({
          next: rates => {
            this.tauxEnseignants = rates || [];
            this.loadingTaux = false;
          },
          error: () => {
            this.tauxError = 'Les taux des prestations n’ont pas pu être chargés.';
            this.loadingTaux = false;
          }
        });
      },
      error: () => {
        this.tauxError = 'Les niveaux de classe et diplômes n’ont pas pu être chargés.';
        this.loadingTaux = false;
      }
    });
  }

  libelleNiveauEtude(id: number): string {
    return this.niveauxEtude.find(niveau => Number(niveau.id) === Number(id))?.libelle || `Niveau #${id}`;
  }

  trackByFn(index: number, item: GrilleSalariale): number | undefined { return item.id; }
}
