import { Component, OnInit } from '@angular/core';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { CursusApprenant } from 'src/app/data/modules/inscription/models/CursusApprenant.model';
import { NiveauEtude } from 'src/app/data/modules/inscription/models/NiveauEtude.model';
import { Parcours } from 'src/app/data/modules/inscription/models/Parcours.model';
import { Utilisateur } from 'src/app/data/modules/auth/models/Utilisateur.model';
import {
  CursusApprenantService,
  EtudiantPourReaffectation,
} from 'src/app/data/modules/inscription/services/cursus-apprenant.service';
import { NiveauEtudeService } from 'src/app/data/modules/inscription/services/niveau-etude.service';
import { ParcoursService } from 'src/app/data/modules/inscription/services/parcours.service';

@Component({
  selector: 'app-reaffectation-filiere-page',
  templateUrl: './reaffectation-filiere-page.component.html',
  styleUrls: ['./reaffectation-filiere-page.component.scss']
})
export class ReaffectationFilierePageComponent extends BaseComponentClass implements OnInit {
  private readonly niveauxOrdre = ['LICENCE1', 'LICENCE2', 'LICENCE3', 'MASTER1', 'MASTER2'];
  etudiantsList: EtudiantPourReaffectation[] = [];
  parcoursList: Parcours[] = [];
  niveauxList: NiveauEtude[] = [];
  selectedCursus: CursusApprenant | null = null;
  selectedAction: 'filiere' | 'niveau' | null = null;
  selectedParcoursId = '';
  selectedNiveauEtudeId = '';
  searchQuery = '';
  currentPage = 1;
  pageSize = 25;
  total = 0;
  totalPages = 1;
  loading = false;
  saving = false;
  errorMessage = '';
  successMessage = '';

  constructor(
    private cursusService: CursusApprenantService,
    private parcoursService: ParcoursService,
    private niveauService: NiveauEtudeService
  ) {
    super();
  }

  ngOnInit(): void {
    this.loadParcours();
    this.loadNiveaux();
    this.loadEtudiants();
  }

  get parcoursDisponibles(): Parcours[] {
    return [...this.parcoursList]
      .sort((a, b) => (a.titre || '').localeCompare(b.titre || '', 'fr', { sensitivity: 'base' }));
  }

  get niveauxDisponibles(): NiveauEtude[] {
    return [...this.niveauxList]
      .filter(niveau => this.getNiveauOrdre(niveau.libelle) >= 0)
      .sort((a, b) => this.getNiveauOrdre(a.libelle) - this.getNiveauOrdre(b.libelle));
  }

  get niveauxPourFiliereCible(): NiveauEtude[] {
    const cycle = this.parcoursCible?.type;
    return this.niveauxDisponibles.filter(niveau => this.getCycleNiveau(niveau.libelle) === cycle);
  }

  get parcoursPourNiveauCible(): Parcours[] {
    const cycle = this.niveauCible ? this.getCycleNiveau(this.niveauCible.libelle) : null;
    return this.parcoursDisponibles.filter(parcours => parcours.type === cycle);
  }

  get parcoursCible(): Parcours | undefined {
    if (this.selectedParcoursId) {
      return this.parcoursList.find(parcours => String(parcours.id) === this.selectedParcoursId);
    }
    if (
      this.selectedAction === 'niveau'
      && this.niveauCible
      && this.getCycleNiveau(this.niveauCible.libelle) !== this.selectedCursus?.parcours?.type
    ) {
      return undefined;
    }
    return this.selectedCursus?.parcours;
  }

  get niveauCible(): NiveauEtude | undefined {
    const niveauId = this.selectedNiveauEtudeId || String(this.selectedCursus?.niveauEtudeId || '');
    return this.niveauxDisponibles.find(niveau => String(niveau.id) === niveauId)
      || this.selectedCursus?.niveauEtude;
  }

  get peutReaffecterNiveau(): boolean {
    return !!this.selectedCursus?.demandeInscriptionId && !!this.selectedCursus?.demandeInscription;
  }

  peutReaffecterNiveauPour(cursus: CursusApprenant | null): boolean {
    return !!cursus?.demandeInscriptionId && !!cursus?.demandeInscription;
  }

  get changementSelectionne(): boolean {
    if (!this.selectedCursus || !this.selectedAction) return false;
    const filiereChangee = !!this.selectedParcoursId
      && this.selectedParcoursId !== String(this.selectedCursus.parcoursId || '');
    const niveauChange = this.peutReaffecterNiveau
      && !!this.selectedNiveauEtudeId
      && this.selectedNiveauEtudeId !== String(this.selectedCursus.niveauEtudeId || '');
    const niveauCycle = this.niveauCible ? this.getCycleNiveau(this.niveauCible.libelle) : null;
    const cycleCible = this.parcoursCible?.type;
    const actionChangee = this.selectedAction === 'filiere' ? filiereChangee : niveauChange;
    return actionChangee
      && !!cycleCible
      && !!niveauCycle
      && cycleCible === niveauCycle
      && (!niveauChange || this.peutReaffecterNiveau);
  }

  loadParcours(): void {
    this.parcoursService.getAll().subscribe({
      next: (parcours: any) => {
        this.parcoursList = Array.isArray(parcours) ? parcours : (parcours?.data || []);
      },
      error: () => {
        this.errorMessage = 'Impossible de charger la liste des filières.';
      }
    });
  }

  loadNiveaux(): void {
    this.niveauService.getAll().subscribe({
      next: niveaux => {
        this.niveauxList = niveaux;
      },
      error: () => {
        this.errorMessage = 'Impossible de charger la liste des niveaux.';
      }
    });
  }

  loadEtudiants(): void {
    this.loading = true;
    this.errorMessage = '';
    this.cursusService.getEtudiantsPourReaffectation({
      page: this.currentPage,
      limit: this.pageSize,
      ...(this.searchQuery.trim() ? { search: this.searchQuery.trim() } : {})
    }).subscribe({
      next: response => {
        this.etudiantsList = response.data || [];
        this.total = response.pagination?.total || 0;
        this.totalPages = Math.max(1, response.pagination?.totalPages || 1);
        this.loading = false;
      },
      error: () => {
        this.errorMessage = 'Impossible de charger la liste des étudiants.';
        this.loading = false;
      }
    });
  }

  rechercher(): void {
    this.currentPage = 1;
    this.loadEtudiants();
  }

  selectionnerEtudiant(etudiant: EtudiantPourReaffectation, action: 'filiere' | 'niveau'): void {
    if (!etudiant.cursus) {
      this.annulerSelection();
      this.successMessage = '';
      this.errorMessage = `${this.nomEtudiant(etudiant)} n’a pas encore de cursus : aucune filière existante ne peut être réaffectée.`;
      return;
    }
    if (action === 'niveau' && !this.peutReaffecterNiveauPour(etudiant.cursus)) return;
    this.selectedCursus = etudiant.cursus;
    this.selectedAction = action;
    this.selectedParcoursId = action === 'niveau'
      ? String(etudiant.cursus.parcoursId || '')
      : '';
    this.selectedNiveauEtudeId = String(etudiant.cursus.niveauEtudeId || '');
    this.errorMessage = '';
    this.successMessage = '';
  }

  annulerSelection(): void {
    this.selectedCursus = null;
    this.selectedAction = null;
    this.selectedParcoursId = '';
    this.selectedNiveauEtudeId = '';
  }

  onParcoursCibleChange(): void {
    const cycleFiliere = this.parcoursCible?.type;
    const cycleNiveau = this.niveauCible ? this.getCycleNiveau(this.niveauCible.libelle) : null;
    if (cycleFiliere !== cycleNiveau) {
      const niveauActuel = this.selectedCursus?.niveauEtude;
      this.selectedNiveauEtudeId = niveauActuel && this.getCycleNiveau(niveauActuel.libelle) === cycleFiliere
        ? String(niveauActuel.id)
        : '';
    }
  }

  onNiveauCibleChange(): void {
    const cycleNiveau = this.niveauCible ? this.getCycleNiveau(this.niveauCible.libelle) : null;
    const parcoursActuel = this.selectedCursus?.parcours;
    const parcoursSelectionne = this.parcoursCible;
    if (parcoursSelectionne?.type !== cycleNiveau) {
      this.selectedParcoursId = parcoursActuel?.type === cycleNiveau
        ? String(parcoursActuel.id)
        : '';
    }
  }

  reaffecter(): void {
    if (!this.selectedCursus?.id || !this.selectedAction || this.saving) return;
    if (!this.changementSelectionne) {
      this.errorMessage = 'Choisissez une filière et un niveau compatibles. Le niveau ne peut être modifié qu’avec une demande d’inscription liée.';
      return;
    }
    const parcoursActuelId = String(this.selectedCursus.parcoursId || '');
    const parcoursCibleId = this.selectedParcoursId || parcoursActuelId;
    const niveauActuelId = String(this.selectedCursus.niveauEtudeId || '');
    const niveauCibleId = this.selectedNiveauEtudeId || niveauActuelId;
    const filiereChangee = parcoursCibleId !== parcoursActuelId;
    const cible = this.parcoursCible;
    if (!cible) {
      this.errorMessage = 'Sélectionnez une filière compatible avec le niveau choisi.';
      return;
    }

    const nom = this.nomEtudiant(this.selectedCursus);
    const changements: string[] = [];
    if (filiereChangee) changements.push(`la filière vers « ${cible.titre} »`);
    if (niveauCibleId !== niveauActuelId) {
      changements.push(`le niveau vers « ${this.niveauCible?.libelle || niveauCibleId} »`);
    }
    const confirmation = window.confirm(
      `Modifier ${changements.join(' et ')} pour ${nom} ? Sa classe actuelle sera retirée. Les cours, notes et présences déjà enregistrés seront conservés.`
    );
    if (!confirmation) return;

    this.saving = true;
    this.errorMessage = '';
    this.successMessage = '';
    const changement: { parcoursId?: string; niveauEtudeId?: string } = {};
    if (filiereChangee) changement.parcoursId = parcoursCibleId;
    if (niveauCibleId !== niveauActuelId) changement.niveauEtudeId = niveauCibleId;
    this.cursusService.reaffecterFiliere(this.selectedCursus.id, changement).subscribe({
      next: () => {
        this.successMessage = `${nom} : ${changements.join(' et ')} mis à jour.`;
        this.annulerSelection();
        this.saving = false;
        this.loadEtudiants();
      },
      error: err => {
        this.errorMessage = err?.error?.message || 'La réaffectation a échoué.';
        this.saving = false;
      }
    });
  }

  nomEtudiant(etudiant: {
    utilisateur?: Utilisateur;
    utilisateurId?: string | number;
    id?: string | number;
  }): string {
    const utilisateur = etudiant.utilisateur;
    const nom = `${utilisateur?.prenoms || ''} ${utilisateur?.nom || ''}`.trim();
    return nom || `Étudiant #${etudiant.utilisateurId || etudiant.id}`;
  }

  private getCycleNiveau(libelle: string): string | null {
    const niveau = String(libelle || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();
    if (/^licence\s*[1-3]\b/.test(niveau)) return 'LICENCE';
    if (/^master\s*[12]\b/.test(niveau)) return 'MASTER';
    if (/^mba\s*[12]\b/.test(niveau)) return 'MBA';
    return null;
  }

  private getNiveauOrdre(libelle: string): number {
    const niveau = String(libelle || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .replace(/\s+/g, '')
      .toUpperCase();
    return this.niveauxOrdre.indexOf(niveau);
  }

  pagePrecedente(): void {
    if (this.currentPage <= 1) return;
    this.currentPage--;
    this.loadEtudiants();
  }

  pageSuivante(): void {
    if (this.currentPage >= this.totalPages) return;
    this.currentPage++;
    this.loadEtudiants();
  }
}
