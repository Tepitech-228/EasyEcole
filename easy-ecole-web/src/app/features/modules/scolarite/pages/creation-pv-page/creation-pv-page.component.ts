import { Component, OnInit } from '@angular/core';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { ToastService } from 'src/app/core/services/toast.service';
import { AnneeAcademiqueService } from 'src/app/data/modules/inscription/services/annee-academique.service';
import { ClasseService } from 'src/app/data/modules/inscription/services/classe.service';
import { CoursService } from 'src/app/data/modules/inscription/services/cours.service';
import { Cours } from 'src/app/data/modules/inscription/models/Cours.model';
import { Ecue } from 'src/app/data/modules/inscription/models/Ecue.model';
import { TypeNoteEvaluationService } from 'src/app/data/modules/inscription/services/type-note-evaluation.service';
import { ListeNoteEvaluationService } from 'src/app/data/modules/inscription/services/liste-note-evaluation.service';

@Component({
  selector: 'app-creation-pv-page',
  templateUrl: './creation-pv-page.component.html',
  styleUrls: ['./creation-pv-page.component.scss']
})
export class CreationPvPageComponent extends BaseComponentClass implements OnInit {
  annees: any[] = [];
  classes: any[] = [];
  coursDisponibles: Cours[] = [];
  ecues: Ecue[] = [];
  types: any[] = [];
  pv: any[] = [];

  anneeId: number | null = null;
  semestre = 'semestre1';
  classeId: number | null = null;
  coursId: number | null = null;
  ecueId: number | null = null;
  typeId: number | null = null;
  modeLot = false;
  verification: any = null;
  rapport: any = null;
  loading = false;
  coursLoading = false;
  coursErreur = '';
  ecuesMessage = '';

  constructor(
    private anneeService: AnneeAcademiqueService,
    private classeService: ClasseService,
    private coursService: CoursService,
    private typeService: TypeNoteEvaluationService,
    private pvService: ListeNoteEvaluationService,
    private toastService: ToastService
  ) {
    super();
  }

  ngOnInit(): void {
    this.anneeService.getAll().subscribe(data => this.annees = data);
    this.classeService.getAll().subscribe(data => this.classes = data);
    this.typeService.getAll().subscribe(data => {
      this.types = data.filter((type: any) =>
        ['devoir', 'examen'].includes(String(type.categorie).toLowerCase())
      );
      const examen = this.types.find((type: any) => String(type.categorie).toLowerCase() === 'examen');
      this.typeId = examen?.id || this.types[0]?.id || null;
    });
    this.loadPv();
  }

  onClasseChange(): void {
    const classeDemandee = this.classeId;
    const semestreDemande = this.semestre;
    this.coursId = null;
    this.ecueId = null;
    this.verification = null;
    this.ecues = [];
    this.coursErreur = '';
    this.ecuesMessage = '';
    if (!this.classeId) {
      this.coursLoading = false;
      return;
    }
    this.coursLoading = true;
    this.coursService.getAllPaginated({
      page: 1,
      limit: 500,
      classeId: String(this.classeId),
      semestre: this.semestre
    }).subscribe({
      next: result => {
        if (this.classeId !== classeDemandee || this.semestre !== semestreDemande) return;
        this.coursDisponibles = Array.isArray(result.data) ? result.data : [];
        const ecues = new Map<string, Ecue>();
        this.coursDisponibles.forEach(cours => {
          (cours.ecues || []).forEach(ecue => {
            if (!ecue.coursId && cours.id) {
              ecue.coursId = cours.id;
            }
            if (ecue.id) {
              ecues.set(String(ecue.id), ecue);
            }
          });
        });
        this.ecues = Array.from(ecues.values());
        this.ecuesMessage = '';
        this.coursLoading = false;
        if (this.classeId && !this.ecues.length) {
          this.ecuesMessage = 'Aucune matière (ECUE) n’est liée aux cours de cette classe et de ce semestre.';
        }
      },
      error: error => {
        if (this.classeId !== classeDemandee || this.semestre !== semestreDemande) return;
        this.coursErreur = error?.error?.message || 'Impossible de charger les cours de cette classe.';
        this.coursLoading = false;
      }
    });
  }

  onEcueChange(): void {
    this.verification = null;
    const ecue = this.ecues.find(item => Number(item.id) === Number(this.ecueId));
    this.coursId = ecue?.coursId ? Number(ecue.coursId) : null;
  }

  verifierDoublon(): void {
    if (!this.anneeId || !this.classeId || !this.coursId || !this.ecueId || !this.typeId) return;
    this.pvService.verifierDoublon({
      anneeAcademiqueId: this.anneeId,
      semestre: this.semestre,
      classeId: this.classeId,
      coursId: this.coursId,
      ecueId: this.ecueId,
      typeNoteEvaluationId: this.typeId
    }).subscribe({
      next: data => this.verification = data,
      error: () => this.verification = null
    });
  }

  creer(): void {
    if (!this.anneeId || !this.classeId || !this.typeId) {
      this.toastService.error('Année, classe et type de PV sont obligatoires');
      return;
    }
    if (!this.modeLot && (!this.coursId || !this.ecueId)) {
      this.toastService.error('La matière (ECUE) est obligatoire');
      return;
    }
    this.loading = true;
    if (this.modeLot) {
      this.pvService.creerEnLot({
        anneeAcademiqueId: this.anneeId,
        semestre: this.semestre,
        classeId: this.classeId,
        typeNoteEvaluationId: this.typeId
      }).subscribe({
        next: result => {
          this.loading = false;
          this.rapport = result.rapport;
          this.toastService.success(`${result.rapport?.crees || 0} PV créé(s), ${result.rapport?.dejaExistants || 0} déjà existant(s)`);
          this.loadPv();
        },
        error: error => {
          this.loading = false;
          this.toastService.error(error?.error?.message || 'Erreur lors de la création en lot');
        }
      });
      return;
    }
    this.pvService.create({
      date: new Date(),
      heureDebut: '08:00',
      heureFin: '10:00',
      commentaire: '',
      poidsTypeNoteEvaluation: 0,
      typeNoteEvaluationId: this.typeId,
      coursId: this.coursId!,
      ecueId: this.ecueId!,
      anneeAcademiqueId: this.anneeId,
      statutGestion: 'brouillon'
    } as any).subscribe({
      next: () => {
        this.loading = false;
        this.toastService.success('PV créé');
        this.verification = null;
        this.loadPv();
      },
      error: error => {
        this.loading = false;
        this.toastService.error(error?.error?.message || 'Erreur lors de la création');
      }
    });
  }

  private loadPv(): void {
    this.pvService.getPvSummary().subscribe({
      next: data => this.pv = Array.isArray(data) ? data : (data as any)?.data || [],
      error: () => this.pv = []
    });
  }

  formatDate(value: any): string {
    return value ? new Date(value).toLocaleDateString('fr-FR') : '—';
  }
}
