import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { RhEmployeService } from 'src/app/data/modules/rh/services/rh-employe.service';
import {
  RhTauxHoraireEnseignantService,
  TauxHoraireEnseignant
} from 'src/app/data/modules/rh/services/rh-taux-horaire-enseignant.service';

type PopulationTaux = 'personnel' | 'enseignants';

@Component({
  selector: 'app-parametres-taux-horaires-page',
  templateUrl: './parametres-taux-horaires-page.component.html',
  styleUrls: ['./parametres-taux-horaires-page.component.scss']
})
export class ParametresTauxHorairesPageComponent extends BaseComponentClass implements OnInit {
  population: PopulationTaux = 'personnel';
  employes: any[] = [];
  tauxEnseignants: TauxHoraireEnseignant[] = [];
  enseignants: Array<{
    utilisateurId: number;
    nom: string;
    prenoms: string;
    plusHautDiplome: string;
    nifFourni: boolean;
  }> = [];
  niveauxEtude: Array<{ id: number; libelle: string }> = [];
  niveauxProfesseur: string[] = [];
  loadingPersonnel = false;
  loadingEnseignants = false;
  savingTaux = false;
  tauxError = '';
  personnelError = '';
  tauxForm = { niveauProfesseur: '', niveauEtudeId: null as number | null, tauxHoraire: '' };
  private readonly enseignantsUtilisateurIds = new Set<number>();
  private readonly savingEmployeIds = new Set<number>();
  private readonly employeErrors: Record<number, string> = {};

  constructor(
    private employeService: RhEmployeService,
    private tauxService: RhTauxHoraireEnseignantService,
    private route: ActivatedRoute,
    private router: Router
  ) { super(); }

  ngOnInit(): void {
    this.route.queryParamMap.subscribe(params => {
      this.population = params.get('population') === 'enseignants' ? 'enseignants' : 'personnel';
    });
    this.loadPersonnelTaux();
    this.loadEnseignantTaux();
  }

  selectionnerPopulation(population: PopulationTaux): void {
    this.router.navigate(['/rh/parametres-taux-horaires'], { queryParams: { population } });
  }

  private loadPersonnelTaux(): void {
    this.loadingPersonnel = true;
    this.personnelError = '';
    this.tauxService.getOptions().subscribe({
      next: options => {
        this.enseignantsUtilisateurIds.clear();
        (options.enseignantUtilisateurIds || []).forEach(id => this.enseignantsUtilisateurIds.add(Number(id)));
        this.employeService.getAll().subscribe({
          next: employes => {
            this.employes = employes.filter(employe =>
              employe.statut === 'actif'
              && !this.enseignantsUtilisateurIds.has(Number(employe.utilisateurId))
            );
            this.loadingPersonnel = false;
          },
          error: () => {
            this.personnelError = 'Les taux du personnel administratif n’ont pas pu être chargés.';
            this.loadingPersonnel = false;
          }
        });
      },
      error: () => {
        this.personnelError = 'La liste des professeurs ne peut pas être vérifiée pour distinguer les populations.';
        this.loadingPersonnel = false;
      }
    });
  }

  private loadEnseignantTaux(): void {
    this.loadingEnseignants = true;
    this.tauxError = '';
    this.tauxService.getOptions().subscribe({
      next: options => {
        this.niveauxEtude = options.niveaux || [];
        this.niveauxProfesseur = options.niveauxProfesseur || [];
        this.enseignants = options.enseignants || [];
        this.tauxService.getAll().subscribe({
          next: rates => {
            this.tauxEnseignants = rates || [];
            this.loadingEnseignants = false;
          },
          error: () => {
            this.tauxError = 'Les taux horaires des professeurs n’ont pas pu être chargés.';
            this.loadingEnseignants = false;
          }
        });
      },
      error: () => {
        this.tauxError = 'Les niveaux de classe et diplômes n’ont pas pu être chargés.';
        this.loadingEnseignants = false;
      }
    });
  }

  enregistrerTauxPersonnel(employe: any): void {
    const tauxHoraireNormal = Number(employe.tauxHoraireNormal);
    const tauxHoraireSupplementaire = Number(employe.tauxHoraireSupplementaire);
    const id = Number(employe.id);
    if (
      !Number.isSafeInteger(id) || id <= 0
      || !Number.isFinite(tauxHoraireNormal) || tauxHoraireNormal < 0
      || !Number.isFinite(tauxHoraireSupplementaire) || tauxHoraireSupplementaire < 0
    ) {
      this.employeErrors[id] = 'Saisissez des taux horaires valides (montants positifs ou nuls).';
      return;
    }

    delete this.employeErrors[id];
    this.savingEmployeIds.add(id);
    this.employeService.update({ id, tauxHoraireNormal, tauxHoraireSupplementaire }).subscribe({
      next: updated => {
        Object.assign(employe, updated);
        this.savingEmployeIds.delete(id);
      },
      error: err => {
        this.employeErrors[id] = err.error?.message || 'Les taux de cet employé n’ont pas pu être enregistrés.';
        this.savingEmployeIds.delete(id);
      }
    });
  }

  erreurEmploye(id: number): string {
    return this.employeErrors[id] || '';
  }

  tauxPersonnelEnCours(id: number): boolean {
    return this.savingEmployeIds.has(id);
  }

  enregistrerTauxEnseignant(): void {
    const niveauProfesseur = this.tauxForm.niveauProfesseur.trim();
    const tauxHoraire = Number(this.tauxForm.tauxHoraire);
    if (!niveauProfesseur || !this.tauxForm.niveauEtudeId || !Number.isFinite(tauxHoraire) || tauxHoraire <= 0) {
      this.tauxError = 'Renseignez le plus haut diplôme, le niveau de la classe et un taux horaire positif.';
      return;
    }
    this.savingTaux = true;
    this.tauxError = '';
    this.tauxService.save({
      niveauProfesseur,
      niveauEtudeId: this.tauxForm.niveauEtudeId,
      tauxHoraire
    }).subscribe({
      next: () => {
        this.tauxForm = { niveauProfesseur: '', niveauEtudeId: null, tauxHoraire: '' };
        this.savingTaux = false;
        this.loadEnseignantTaux();
      },
      error: err => {
        this.tauxError = err.error?.message || 'Le taux de prestation n’a pas pu être enregistré.';
        this.savingTaux = false;
      }
    });
  }

  supprimerTauxEnseignant(taux: TauxHoraireEnseignant): void {
    if (!confirm('Supprimer ce taux de prestation ?')) return;
    this.tauxService.delete(taux.id).subscribe({
      next: () => this.loadEnseignantTaux(),
      error: err => { this.tauxError = err.error?.message || 'Le taux n’a pas pu être supprimé.'; }
    });
  }

  libelleNiveauEtude(id: number): string {
    return this.niveauxEtude.find(niveau => Number(niveau.id) === Number(id))?.libelle || `Niveau #${id}`;
  }

  nomEmploye(employe: any): string {
    return `${employe.prenoms || ''} ${employe.nom || ''}`.trim() || employe.matricule || `Employé #${employe.id}`;
  }

  nomProfesseur(enseignant: { utilisateurId: number; nom: string; prenoms: string }): string {
    return `${enseignant.prenoms} ${enseignant.nom}`.trim() || `Professeur #${enseignant.utilisateurId}`;
  }
}
