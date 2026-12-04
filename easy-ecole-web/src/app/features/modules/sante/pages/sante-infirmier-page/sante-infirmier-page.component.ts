import { Component, OnInit } from '@angular/core';
import { ToastService } from 'src/app/core/services/toast.service';
import {
  SanteAnneeAcademique,
  SanteConsultation,
  SanteDossier,
  SanteDossierDetail,
  SanteEtudiant,
  SanteRapportAnnuel,
  SanteVaccination
} from 'src/app/data/modules/sante/models/sante.model';
import { SanteService } from 'src/app/data/modules/sante/services/sante.service';

@Component({
  selector: 'app-sante-infirmier-page',
  templateUrl: './sante-infirmier-page.component.html',
  styleUrls: ['./sante-infirmier-page.component.scss']
})
export class SanteInfirmierPageComponent implements OnInit {
  annees: SanteAnneeAcademique[] = [];
  anneeAcademiqueId: number | null = null;
  rapport: SanteRapportAnnuel | null = null;
  etudiants: SanteEtudiant[] = [];
  page = 1;
  totalPages = 1;
  etudiantSelectionne: SanteEtudiant | null = null;
  dossier: SanteDossierDetail | null = null;
  recherche = '';
  loading = false;
  loadingDossier = false;
  savingProfile = false;
  savingConsultation = false;
  savingVaccination = false;
  error = '';

  profil: Partial<SanteDossier> = {};
  consultation: Omit<SanteConsultation, 'id'> = this.nouvelleConsultation();
  vaccination: Omit<SanteVaccination, 'id'> = this.nouvelleVaccination();

  constructor(
    private santeService: SanteService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.loadAnnees();
  }

  private loadAnnees(): void {
    this.loading = true;
    this.santeService.getAnnees().subscribe({
      next: response => {
        this.annees = response.data || [];
        this.anneeAcademiqueId = this.annees.length ? Number(this.annees[0].id) : null;
        this.loading = false;
        if (this.anneeAcademiqueId) this.loadYearData();
      },
      error: error => {
        this.loading = false;
        this.showError(error, 'Impossible de charger les années académiques.');
      }
    });
  }

  loadYearData(): void {
    if (!this.anneeAcademiqueId) return;
    this.page = 1;
    this.loadEtudiants();
    this.loadRapport();
    if (this.etudiantSelectionne?.dossierSanteId) this.loadDossier();
  }

  loadEtudiants(page = 1): void {
    if (!this.anneeAcademiqueId) return;
    this.page = page;
    this.loading = true;
    this.error = '';
    this.santeService.getEtudiants(this.anneeAcademiqueId, this.recherche, this.page).subscribe({
      next: response => {
        this.etudiants = response.data || [];
        this.totalPages = Math.max(1, response.pagination?.pages || 1);
        this.loading = false;
        if (this.etudiantSelectionne) {
          const current = this.etudiants.find(student => student.id === this.etudiantSelectionne?.id);
          if (current) this.etudiantSelectionne = current;
        }
      },
      error: error => {
        this.loading = false;
        this.showError(error, 'Impossible de charger la liste des étudiants du site.');
      }
    });
  }

  private loadRapport(): void {
    if (!this.anneeAcademiqueId) return;
    this.santeService.getRapport(this.anneeAcademiqueId).subscribe({
      next: response => this.rapport = response.data,
      error: error => this.showError(error, 'Impossible de charger le bilan annuel.')
    });
  }

  selectEtudiant(etudiant: SanteEtudiant): void {
    this.etudiantSelectionne = etudiant;
    this.dossier = null;
    this.profil = {};
    if (etudiant.dossierSanteId) {
      this.loadDossier();
      return;
    }

    this.loadingDossier = true;
    this.santeService.createDossier(etudiant.id).subscribe({
      next: response => {
        this.etudiantSelectionne = {
          ...etudiant,
          dossierSanteId: Number(response.data.id),
          misAJourLe: response.data.updatedAt || null
        };
        this.loadDossier();
        this.loadEtudiants();
      },
      error: error => {
        this.loadingDossier = false;
        this.showError(error, 'Impossible de créer le dossier de santé.');
      }
    });
  }

  private loadDossier(): void {
    const dossierId = this.etudiantSelectionne?.dossierSanteId;
    if (!dossierId || !this.anneeAcademiqueId) return;
    this.loadingDossier = true;
    this.santeService.getDossier(dossierId, this.anneeAcademiqueId).subscribe({
      next: response => {
        this.dossier = response.data;
        this.profil = { ...response.data.dossier };
        this.loadingDossier = false;
      },
      error: error => {
        this.loadingDossier = false;
        this.showError(error, 'Impossible de charger le dossier de santé.');
      }
    });
  }

  saveProfil(): void {
    const dossierId = this.dossier?.dossier.id;
    if (!dossierId) return;
    this.savingProfile = true;
    this.santeService.updateDossier(dossierId, this.profil).subscribe({
      next: response => {
        this.profil = { ...response.data };
        this.savingProfile = false;
        this.toastService.success('Fiche sanitaire enregistrée.');
        this.loadEtudiants();
      },
      error: error => {
        this.savingProfile = false;
        this.showError(error, 'Impossible d’enregistrer la fiche sanitaire.');
      }
    });
  }

  addConsultation(): void {
    if (!this.dossier?.dossier.id || !this.anneeAcademiqueId) return;
    this.savingConsultation = true;
    this.santeService.addConsultation(this.dossier.dossier.id, {
      ...this.consultation,
      anneeAcademiqueId: this.anneeAcademiqueId
    }).subscribe({
      next: () => {
        this.savingConsultation = false;
        this.consultation = this.nouvelleConsultation();
        this.toastService.success('Suivi de santé ajouté à cette année académique.');
        this.loadDossier();
        this.loadRapport();
      },
      error: error => {
        this.savingConsultation = false;
        this.showError(error, 'Impossible d’enregistrer le suivi.');
      }
    });
  }

  addVaccination(): void {
    if (!this.dossier?.dossier.id || !this.anneeAcademiqueId) return;
    this.savingVaccination = true;
    this.santeService.addVaccination(this.dossier.dossier.id, {
      ...this.vaccination,
      anneeAcademiqueId: this.anneeAcademiqueId
    }).subscribe({
      next: () => {
        this.savingVaccination = false;
        this.vaccination = this.nouvelleVaccination();
        this.toastService.success('Vaccination ajoutée à cette année académique.');
        this.loadDossier();
        this.loadRapport();
      },
      error: error => {
        this.savingVaccination = false;
        this.showError(error, 'Impossible d’enregistrer la vaccination.');
      }
    });
  }

  private nouvelleConsultation(): Omit<SanteConsultation, 'id'> {
    return {
      dateConsultation: new Date().toISOString().slice(0, 10),
      type: 'consultation',
      motif: '',
      symptomes: null,
      diagnostic: null,
      soinsEffectues: null,
      medicamentAdministre: null,
      consignesSuivi: null,
      prochaineDate: null
    };
  }

  private nouvelleVaccination(): Omit<SanteVaccination, 'id'> {
    return {
      vaccin: '',
      dose: null,
      dateAdministration: new Date().toISOString().slice(0, 10),
      prochaineDate: null,
      observations: null
    };
  }

  private showError(error: any, fallback: string): void {
    const message = error?.error?.message || fallback;
    this.error = message;
    this.toastService.error(message);
  }
}
