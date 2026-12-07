import { Component, OnInit } from '@angular/core';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { SalleDeClasseService } from 'src/app/data/modules/inscription/services/salle-de-classe.service';
import { ClasseService } from 'src/app/data/modules/inscription/services/classe.service';
import { ParcoursService } from 'src/app/data/modules/inscription/services/parcours.service';
import { SalleDeClasse } from 'src/app/data/modules/inscription/models/SalleDeClasse.model';
import { Classe } from 'src/app/data/modules/inscription/models/Classe.model';
import { Parcours } from 'src/app/data/modules/inscription/models/Parcours.model';
import { AuthService, SiteUtilisateur } from 'src/app/data/modules/auth/services/auth.service';
import { JwtTokenService } from 'src/app/core/services/jwt-token.service';
import { LocalStorageService } from 'src/app/core/services/local-storage.service';

@Component({
  selector: 'app-liste-salles-de-classe-page',
  templateUrl: './liste-salles-de-classe-page.component.html',
  styleUrls: ['./liste-salles-de-classe-page.component.scss']
})
export class ListeSallesDeClassePageComponent extends BaseComponentClass implements OnInit {
  salles: SalleDeClasse[] = [];
  classes: Classe[] = [];
  parcoursList: Parcours[] = [];
  sitesDisponibles: SiteUtilisateur[] = [];
  activeEtablissementId?: string;
  sitesError: string = '';
  loading: boolean = false;
  showForm: boolean = false;
  editingId: string | null = null;
  selectedClasseId: string = '';
  selectedParcoursId: string = '';
  selectedType: string = '';
  selectedRegime: string = '';
  selectedStatut: string = '';
  private readonly classesParId = new Map<string, string>();
  private readonly parcoursParId = new Map<string, string>();
  private readonly sitesParId = new Map<number, string>();
  formData: { code: string; libelle: string; description: string; etage: string; type: string; regime: string; statut: string; capacite: number | null; classeId: string; parcoursId: string; etablissementId: string } = {
    code: '', libelle: '', description: '', etage: '', type: '', regime: '', statut: '', capacite: null, classeId: '', parcoursId: '', etablissementId: ''
  };

  constructor(
    private salleService: SalleDeClasseService,
    private classeService: ClasseService,
    private parcoursService: ParcoursService,
    private authService: AuthService,
    private localStorage: LocalStorageService,
  ) { super(); }

  ngOnInit(): void {
    this.activeEtablissementId = this.getActiveEtablissementId();
    this.classeService.getAll(undefined, this.activeEtablissementId).subscribe(data => {
      this.classes = data;
      this.classesParId.clear();
      data.forEach(classe => {
        if (classe.id) this.classesParId.set(String(classe.id), classe.libelle || '-');
      });
    });
    this.parcoursService.getAll().subscribe(data => {
      this.parcoursList = data;
      this.parcoursParId.clear();
      data.forEach(parcours => {
        if (parcours.id) this.parcoursParId.set(String(parcours.id), parcours.titre || '-');
      });
    });
    this.authService.getSitesMoi().subscribe({
      next: (sites) => {
        this.sitesDisponibles = sites;
        this.sitesParId.clear();
        sites.forEach(site => this.sitesParId.set(Number(site.id), site.nom));
      },
      error: () => this.sitesError = 'Les sites autorisés n’ont pas pu être chargés.'
    });
    this.getSalles();
  }

  private getActiveEtablissementId(): string | undefined {
    const token = this.localStorage.get(LocalStorageService.AUTH_TOKEN);
    if (!token) return undefined;

    const jwtTokenService = new JwtTokenService();
    jwtTokenService.setToken(token);
    const tokenData = jwtTokenService.getDecodeToken() as { etablissementId?: string | number };
    const etablissementId = Number(tokenData?.etablissementId);
    return Number.isSafeInteger(etablissementId) && etablissementId > 0
      ? String(etablissementId)
      : undefined;
  }

  getSalles(): void {
    this.loading = true;
    const classeId = this.selectedClasseId !== '' ? this.selectedClasseId : undefined;
    const parcoursId = this.selectedParcoursId !== '' ? this.selectedParcoursId : undefined;
    const type = this.selectedType !== '' ? this.selectedType : undefined;
    const regime = this.selectedRegime !== '' ? this.selectedRegime : undefined;
    const statut = this.selectedStatut !== '' ? this.selectedStatut : undefined;
    this.salleService.getAll(classeId, parcoursId, this.activeEtablissementId, type, regime, statut).subscribe({
      next: (res) => { this.salles = res },
      error: () => this.loading = false,
      complete: () => this.loading = false
    });
  }

  get totalSalles(): number { return this.salles.length }

  ouvrirFormulaire() {
    this.editingId = null;
    this.formData = { code: '', libelle: '', description: '', etage: '', type: '', regime: '', statut: '', capacite: null, classeId: '', parcoursId: '', etablissementId: '' };
    this.showForm = true;
  }

  editerSalle(salle: SalleDeClasse) {
    this.editingId = salle.id;
    this.formData = {
      code: salle.code || '',
      libelle: salle.libelle || '',
      description: salle.description || '',
      etage: salle.etage || '',
      type: salle.type || '',
      regime: salle.regime || '',
      statut: salle.statut || '',
      capacite: salle.capacite ?? null,
      classeId: salle.classeId || '',
      parcoursId: salle.parcoursId || '',
      etablissementId: String(salle.etablissementId ?? ''),
    };
    this.showForm = true;
  }

  fermerFormulaire() { this.showForm = false; this.editingId = null; }

  sauvegarder() {
    if (!this.formData.libelle) return;
    const salle = new SalleDeClasse();
    salle.code = this.formData.code || null;
    salle.libelle = this.formData.libelle;
    salle.description = this.formData.description;
    salle.etage = this.formData.etage || null;
    salle.type = (this.formData.type || null) as SalleDeClasse['type'];
    salle.regime = (this.formData.regime || null) as SalleDeClasse['regime'];
    salle.statut = (this.formData.statut || null) as SalleDeClasse['statut'];
    salle.capacite = this.formData.capacite;
    salle.classeId = this.formData.classeId || null;
    salle.parcoursId = this.formData.parcoursId || null;
    salle.etablissementId = this.formData.etablissementId || null;
    if (this.editingId) {
      salle.id = this.editingId;
      this.salleService.update(salle).subscribe({
        next: () => { this.fermerFormulaire(); this.getSalles(); },
        error: (err) => console.error(err)
      });
    } else {
      this.salleService.create(salle).subscribe({
        next: () => { this.fermerFormulaire(); this.getSalles(); },
        error: (err) => console.error(err)
      });
    }
  }

  supprimer(id?: string) {
    if (!id) return;
    if (!confirm('Supprimer cette salle ?')) return;
    this.salleService.delete(id).subscribe({ next: () => this.getSalles() });
  }

  getAffectation(salle: SalleDeClasse): string {
    const parts: string[] = [];
    if (salle.classeId) parts.push(`Classe ${this.getClasseLibelle(salle.classeId)}`);
    if (salle.parcoursId) parts.push(`Filière ${this.getParcoursTitre(salle.parcoursId)}`);
    return parts.length > 0 ? parts.join(' • ') : 'À tout';
  }

  getClasseLibelle(classeId?: string | null): string {
    return classeId ? this.classesParId.get(String(classeId)) || '-' : '-';
  }

  getParcoursTitre(parcoursId?: string | null): string {
    return parcoursId ? this.parcoursParId.get(String(parcoursId)) || '-' : '-';
  }

  getSiteNom(id?: string | number | null): string {
    if (id == null) return 'Tous les sites';
    return this.sitesParId.get(Number(id)) || '-';
  }

  getTypeLibelle(type?: string | null): string {
    switch (type) {
      case 'COURS': return 'Salle de cours';
      case 'AMPHITHEATRE': return 'Amphithéâtre';
      case 'LABORATOIRE': return 'Laboratoire';
      case 'INFORMATIQUE': return 'Salle informatique';
      case 'AUTRE': return 'Autre';
      default: return '-';
    }
  }

  getRegimeLibelle(regime?: string | null): string {
    switch (regime) {
      case 'JOUR': return 'Jour';
      case 'SOIR': return 'Soir';
      case 'JOUR_ET_SOIR': return 'Jour et Soir';
      default: return '-';
    }
  }

  getStatutLibelle(statut?: string | null): string {
    switch (statut) {
      case 'DISPONIBLE': return 'Disponible';
      case 'INDISPONIBLE': return 'Indisponible';
      default: return '-';
    }
  }

  trackByFn(index: number, item: SalleDeClasse): any { return item.id; }
}
