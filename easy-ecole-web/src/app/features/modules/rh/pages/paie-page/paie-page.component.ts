import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { RhPeriodePaieService } from 'src/app/data/modules/rh/services/rh-periode-paie.service';
import { RhBulletinPaieService } from 'src/app/data/modules/rh/services/rh-bulletin-paie.service';
import { PeriodePaie } from 'src/app/data/modules/rh/models/PeriodePaie.model';
import { ActivatedRoute, Router } from '@angular/router';
import { BulletinPaie } from 'src/app/data/modules/rh/models/BulletinPaie.model';
import { from } from 'rxjs';
import { concatMap, toArray } from 'rxjs/operators';

const MOIS_NOMS = ['', 'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const MOIS_MAP: any = { 'Janvier': 1, 'Février': 2, 'Mars': 3, 'Avril': 4, 'Mai': 5, 'Juin': 6, 'Juillet': 7, 'Août': 8, 'Septembre': 9, 'Octobre': 10, 'Novembre': 11, 'Décembre': 12 };

interface PrestationParNiveau {
  niveau: string;
  heures: number;
  tauxHoraire: number;
  montantBrut: number;
}

@Component({
  selector: 'app-paie-page',
  templateUrl: './paie-page.component.html',
  styleUrls: ['./paie-page.component.scss']
})
export class PaiePageComponent extends BaseComponentClass implements OnInit {
  population: 'personnel' | 'enseignants' = 'personnel';
  loading = false;
  loadingBulletins = false;
  generating = false;
  validatingPeriod = false;
  selectedPeriodeId = '';
  bulletinError = '';
  legacyBulletinsCount = 0;
  periodes: any[] = [];
  bulletins: BulletinPaie[] = [];
  bulletinCounts: Record<'personnel' | 'enseignants', number | null> = { personnel: null, enseignants: null };
  showModal = false;
  isEditing = false;
  form!: FormGroup;

  constructor(
    private fb: FormBuilder,
    private periodeService: RhPeriodePaieService,
    private bulletinService: RhBulletinPaieService,
    private route: ActivatedRoute,
    private router: Router
  ) { super() }

  ngOnInit(): void {
    this.route.queryParamMap.subscribe(params => {
      this.population = params.get('population') === 'enseignants' || params.get('part') === 'enseignants'
        ? 'enseignants'
        : 'personnel';
      if (this.selectedPeriodeId) this.loadBulletins();
    });
    this.form = this.fb.group({
      id: [null],
      mois: ['', Validators.required],
      annee: [new Date().getFullYear(), Validators.required],
      dateDebut: ['', Validators.required],
      dateFin: ['', Validators.required],
      statut: ['ouverte']
    });
    this.loadPeriodes();
  }

  selectionnerPopulation(population: 'personnel' | 'enseignants'): void {
    this.router.navigate(['/rh/paie'], { queryParams: { population } });
  }

  closeModal() {
    this.showModal = false;
  }

  loadPeriodes() {
    this.loading = true;
    this.periodeService.getAll().subscribe({
      next: (data) => {
        this.periodes = data.map(p => ({
          ...p,
          mois: MOIS_NOMS[p.mois!] || p.mois,
          bulletins: p.bulletinsPaie ? p.bulletinsPaie.length : 0
        }));
        this.periodes.sort((a, b) => Number(b.annee) - Number(a.annee) || this.numeroMois(b.mois) - this.numeroMois(a.mois));
        if (!this.periodes.some(periode => String(periode.id) === this.selectedPeriodeId)) {
          this.selectedPeriodeId = this.periodes.length > 0 ? String(this.periodes[0].id) : '';
        }
        this.loading = false;
        if (this.selectedPeriodeId) this.loadBulletins();
        else {
          this.bulletins = [];
          this.loadingBulletins = false;
          this.bulletinCounts = { personnel: null, enseignants: null };
          this.legacyBulletinsCount = 0;
        }
      },
      error: () => { this.loading = false; }
    });
  }

  selectionnerPeriode(id: string): void {
    this.selectedPeriodeId = id;
    this.bulletinCounts = { personnel: null, enseignants: null };
    if (id) this.loadBulletins();
    else {
      this.bulletins = [];
      this.loadingBulletins = false;
      this.legacyBulletinsCount = 0;
    }
  }

  getPeriodeSelectionnee(): any {
    return this.periodes.find(periode => String(periode.id) === String(this.selectedPeriodeId));
  }

  loadBulletins(): void {
    if (!this.selectedPeriodeId) return;
    const periodeId = this.selectedPeriodeId;
    const population = this.population;
    this.loadingBulletins = true;
    this.bulletinError = '';
    if (population !== 'enseignants') this.legacyBulletinsCount = 0;
    this.bulletinService.getByPeriode(periodeId, population, true).subscribe({
      next: bulletins => {
        if (periodeId !== this.selectedPeriodeId || population !== this.population) return;
        this.legacyBulletinsCount = population === 'enseignants'
          ? bulletins.filter(bulletin => this.estBulletinAncienPrestataire(bulletin)).length
          : 0;
        this.bulletins = population === 'enseignants'
          ? bulletins.filter(bulletin => !this.estBulletinAncienPrestataire(bulletin))
          : bulletins;
        this.bulletinCounts[population] = this.bulletins.length;
        this.loadingBulletins = false;
      },
      error: () => {
        if (periodeId !== this.selectedPeriodeId || population !== this.population) return;
        this.bulletinError = 'Les bulletins de cette période n’ont pas pu être chargés.';
        this.loadingBulletins = false;
      }
    });
    const autrePopulation = population === 'enseignants' ? 'personnel' : 'enseignants';
    this.bulletinService.getByPeriode(periodeId, autrePopulation).subscribe({
      next: bulletins => {
        if (periodeId === this.selectedPeriodeId) this.bulletinCounts[autrePopulation] = bulletins.length;
      },
      error: () => {
        if (periodeId === this.selectedPeriodeId) this.bulletinError = 'Le nombre de bulletins de l’autre population n’a pas pu être chargé.';
      }
    });
  }

  openCreate() {
    this.isEditing = false;
    this.form.reset({ id: null, mois: '', annee: new Date().getFullYear(), dateDebut: '', dateFin: '', statut: 'ouverte' });
    this.showModal = true;
  }

  openEdit(p: any) {
    this.isEditing = true;
    this.form.patchValue({
      id: p.id,
      mois: p.mois,
      annee: p.annee,
      dateDebut: p.dateDebut,
      dateFin: p.dateFin,
      statut: p.statut
    });
    this.showModal = true;
  }

  onSubmit() {
    if (this.form.invalid) return;
    const formVal = this.form.value;
    const payload: any = {
      mois: MOIS_MAP[formVal.mois] || formVal.mois,
      annee: formVal.annee,
      dateDebut: formVal.dateDebut,
      dateFin: formVal.dateFin,
      statut: formVal.statut
    };
    if (this.isEditing) {
      payload.id = this.form.value.id;
      this.periodeService.update(payload).subscribe(() => {
        this.loadPeriodes();
        this.showModal = false;
      });
    } else {
      this.periodeService.create(payload).subscribe(() => {
        this.loadPeriodes();
        this.showModal = false;
      });
    }
  }

  deleteItem(id: number) {
    if (confirm('Supprimer cette période ?')) {
      this.periodeService.delete(String(id)).subscribe(() => {
        this.selectedPeriodeId = '';
        this.bulletins = [];
        this.loadPeriodes();
      });
    }
  }

  genererBulletins(): void {
    if (!this.selectedPeriodeId) return;
    this.generating = true;
    this.periodeService.genererBulletins(this.selectedPeriodeId, this.population).subscribe({
      next: (res: any) => {
        alert(res.message || 'Bulletins générés');
        this.generating = false;
        this.loadPeriodes();
      },
      error: (err) => {
        alert(err.error?.message || 'Erreur de génération');
        this.generating = false;
      }
    });
  }

  validerPeriode(): void {
    const brouillons = this.bulletins.filter(bulletin => bulletin.statut === 'brouillon');
    if (brouillons.length === 0 || !this.selectedPeriodeId) return;
    if (!confirm(`Valider les ${brouillons.length} bulletin(s) brouillon(s) de cette période ?`)) return;
    this.validatingPeriod = true;
    from(brouillons).pipe(
      concatMap(bulletin => this.bulletinService.valider(String(bulletin.id))),
      toArray()
    ).subscribe({
      next: () => {
        this.validatingPeriod = false;
        this.loadBulletins();
      },
      error: () => {
        this.validatingPeriod = false;
        this.loadBulletins();
        this.bulletinError = 'La validation a été interrompue. Certains bulletins ont pu être validés; la liste est actualisée.';
      }
    });
  }

  hasBrouillons(): boolean {
    return this.bulletins.some(bulletin => bulletin.statut === 'brouillon');
  }

  validerBulletin(bulletin: BulletinPaie): void {
    this.bulletinService.valider(String(bulletin.id)).subscribe({
      next: () => this.loadBulletins(),
      error: err => { this.bulletinError = err.error?.message || 'Le bulletin n’a pas pu être validé.'; }
    });
  }

  verserBulletin(bulletin: BulletinPaie): void {
    if (!confirm(`Confirmer le versement du bulletin de ${this.nomEmploye(bulletin)} ?`)) return;
    this.bulletinService.verser(String(bulletin.id)).subscribe({
      next: () => this.loadBulletins(),
      error: err => { this.bulletinError = err.error?.message || 'Le bulletin n’a pas pu être marqué comme versé.'; }
    });
  }

  lignesPrestations(bulletin: BulletinPaie): any[] {
    return (bulletin.lignesBulletin || []).filter(ligne => ligne.source === 'prestation');
  }

  private estBulletinAncienPrestataire(bulletin: BulletinPaie): boolean {
    return Number(bulletin.totalGains) > 0 && this.lignesPrestations(bulletin).length === 0;
  }

  prestationsParNiveau(bulletin: BulletinPaie): PrestationParNiveau[] {
    const niveaux = new Map<string, PrestationParNiveau>();
    this.lignesPrestations(bulletin).forEach(ligne => {
      const niveau = ligne.niveauEtudeLibelle || ligne.libelle || 'Niveau non précisé';
      const prestation = niveaux.get(niveau) || { niveau, heures: 0, tauxHoraire: 0, montantBrut: 0 };
      prestation.heures += Number(ligne.base) || 0;
      prestation.montantBrut += Number(ligne.montant) || 0;
      prestation.tauxHoraire = prestation.heures > 0 ? prestation.montantBrut / prestation.heures : Number(ligne.taux) || 0;
      niveaux.set(niveau, prestation);
    });
    return niveaux.size > 0
      ? Array.from(niveaux.values())
      : [{ niveau: 'Aucun niveau pointé', heures: 0, tauxHoraire: 0, montantBrut: 0 }];
  }

  heuresBulletin(bulletin: BulletinPaie): number {
    const lignes = this.population === 'enseignants'
      ? this.lignesPrestations(bulletin)
      : (bulletin.lignesBulletin || []).filter(ligne =>
        ligne.source === 'hs' || (ligne.source === 'base' && String(ligne.libelle || '').startsWith('Heures normales pointées'))
      );
    return lignes.reduce((total, ligne) => total + (Number(ligne.base) || 0), 0);
  }

  totalHeures(): number {
    return this.bulletins.reduce((total, bulletin) => total + this.heuresBulletin(bulletin), 0);
  }

  totalMontant(cle: 'totalGains' | 'totalRetenues' | 'netAPayer'): number {
    return this.bulletins.reduce((total, bulletin) => total + (Number(bulletin[cle]) || 0), 0);
  }

  ligneRetenuePrestataire(bulletin: BulletinPaie): any {
    return (bulletin.lignesBulletin || []).find(ligne =>
      String(ligne.libelle || '').toLocaleLowerCase().includes('retenue prestataire')
    );
  }

  statutNif(bulletin: BulletinPaie): string {
    if (bulletin.prestataire) return bulletin.prestataire.nifFourni ? 'NIF fourni' : 'Non fourni';
    const libelle = String(this.ligneRetenuePrestataire(bulletin)?.libelle || '').toLocaleLowerCase();
    if (libelle.includes('avec nif')) return 'NIF fourni';
    if (libelle.includes('sans nif')) return 'Non fourni';
    return '—';
  }

  tauxRetenueNif(bulletin: BulletinPaie): number {
    return Number(this.ligneRetenuePrestataire(bulletin)?.taux) || 0;
  }

  diplomePrestataire(bulletin: BulletinPaie): string {
    return bulletin.prestataire?.plusHautDiplome
      || bulletin.employe?.qualification
      || bulletin.employe?.niveauProfessionnel
      || 'Diplôme non précisé';
  }

  montantRetenueNif(bulletin: BulletinPaie): number {
    return Number(this.ligneRetenuePrestataire(bulletin)?.montant) || 0;
  }

  montantNifTotal(): number {
    return this.bulletins.reduce((total, bulletin) => total + this.montantRetenueNif(bulletin), 0);
  }

  nomEmploye(bulletin: BulletinPaie): string {
    const employe = bulletin.employe || {};
    return `${employe.prenoms || ''} ${employe.nom || ''}`.trim() || employe.matricule || `Employé #${bulletin.employeId || bulletin.id}`;
  }

  formatMontant(value: unknown): string {
    return `${(Number(value) || 0).toLocaleString('fr-FR')} XAF`;
  }

  imprimerBulletins(): void {
    window.print();
  }

  formatStatut(statut: string): string {
    const labels: Record<string, string> = { brouillon: 'Brouillon', 'validé': 'Validé', 'versé': 'Versé' };
    return labels[statut] || statut || '—';
  }

  exporterCsv(): void {
    const headers = this.population === 'enseignants'
      ? ['Prestataire', 'Heures', 'Montant brut', 'Statut NIF', 'Taux NIF', 'Retenue NIF', 'Net à payer', 'Statut']
      : ['Employé', 'Heures', 'Montant brut', 'Retenues', 'Net à payer', 'Statut'];
    const rows = this.bulletins.map(bulletin => this.population === 'enseignants'
      ? [this.nomEmploye(bulletin), this.heuresBulletin(bulletin), bulletin.totalGains, this.statutNif(bulletin),
        `${this.tauxRetenueNif(bulletin)}%`, this.montantRetenueNif(bulletin), bulletin.netAPayer, this.formatStatut(bulletin.statut || '')]
      : [this.nomEmploye(bulletin), this.heuresBulletin(bulletin), bulletin.totalGains, bulletin.totalRetenues,
        bulletin.netAPayer, this.formatStatut(bulletin.statut || '')]);
    const csv = [headers, ...rows].map(row => row.map(value =>
      `"${String(value ?? '').replace(/"/g, '""')}"`
    ).join(';')).join('\r\n');
    const file = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = `paie-${this.population}-${this.selectedPeriodeId}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  private numeroMois(mois: string | number): number {
    const index = MOIS_NOMS.indexOf(String(mois));
    return index > 0 ? index : Number(mois) || 0;
  }

  getStatutBadge(statut: string): string {
    const s = (statut || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const map: Record<string, string> = {
      ouverte: 'paie-badge--ouverte', verrouillee: 'paie-badge--verrouillee', cloturee: 'paie-badge--cloturee',
      brouillon: 'paie-badge--brouillon', valide: 'paie-badge--ouverte', verse: 'paie-badge--cloturee'
    };
    return map[s] || map[statut] || 'paie-badge--cloturee';
  }

  countByStatut(statut: string): number {
    return this.periodes.filter(p => {
      const s = (p.statut || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return s === statut;
    }).length;
  }
}
