import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import { FormGroup, FormControl, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { Ecue } from 'src/app/data/modules/inscription/models/Ecue.model';
import { ListeNoteEvaluation } from 'src/app/data/modules/inscription/models/ListeNoteEvaluation.model';
import { TypeNoteEvaluation } from 'src/app/data/modules/inscription/models/TypeNoteEvaluation.model';
import { CoursService } from 'src/app/data/modules/inscription/services/cours.service';
import { ListeNoteEvaluationService } from 'src/app/data/modules/inscription/services/liste-note-evaluation.service';
import { TypeNoteEvaluationService } from 'src/app/data/modules/inscription/services/type-note-evaluation.service';
import { AnneeAcademiqueService } from 'src/app/data/modules/inscription/services/annee-academique.service';
import { ClasseService } from 'src/app/data/modules/inscription/services/classe.service';
import { Classe } from 'src/app/data/modules/inscription/models/Classe.model';
import { Cours } from 'src/app/data/modules/inscription/models/Cours.model';

@Component({
  selector: 'app-nouvelle-evaluation-page',
  templateUrl: './nouvelle-evaluation-page.component.html',
  styleUrls: ['./nouvelle-evaluation-page.component.scss']
})
export class NouvelleEvaluationPageComponent extends BaseComponentClass implements OnInit {

  error: boolean = false
  alreadyExists: boolean = false
  ecues: Ecue[] = []
  ecuesLoading = false
  ecuesErreur = ''
  typesNote: TypeNoteEvaluation[] = []
  anneesAcademiques: any[] = []
  classes: Classe[] = []
  private coursDisponibles: Cours[] = []

  evaluationForm: FormGroup = new FormGroup({
    classeId: new FormControl(null),
    ecueId: new FormControl(null, [Validators.required]),
    typeNoteEvaluationId: new FormControl(null, [Validators.required]),
    date: new FormControl(null, [Validators.required]),
    heureDebut: new FormControl(null, [Validators.required]),
    heureFin: new FormControl(null, [Validators.required]),
    poidsTypeNoteEvaluation: new FormControl(null, [Validators.required]),
    anneeAcademiqueId: new FormControl(null, [Validators.required]),
  })

  constructor(
    private router: Router,
    private coursService: CoursService,
    private typeNoteEvaluationService: TypeNoteEvaluationService,
    private listeNoteEvaluationService: ListeNoteEvaluationService,
    private anneeAcademiqueService: AnneeAcademiqueService,
    private classeService: ClasseService) {
    super()
    if (!this.rolesValue.isInstitution && !this.rolesValue.isEnseignant && !this.rolesValue.isAdmin) {
      this.router.navigate(['/cours/notes'])
    }
    if (!this.rolesValue.isEnseignant) {
      this.evaluationForm.get('classeId')!.setValidators([Validators.required])
      this.evaluationForm.get('classeId')!.updateValueAndValidity()
    }
  }

  ngOnInit(): void {
    this.ecuesLoading = true
    if (this.rolesValue.isEnseignant) {
      this.coursService.getEcuesPourEvaluation().subscribe({
        next: (res) => {
          this.ecues = res
          this.ecuesLoading = false
        },
        error: (err) => {
          this.ecuesErreur = err?.error?.message || 'Impossible de charger les ECUE disponibles.'
          this.ecuesLoading = false
        }
      })
    } else {
      this.classeService.getAll().subscribe(res => this.classes = res)
      this.coursService.getAll().subscribe({
        next: (cours) => {
          this.coursDisponibles = cours
          this.ecuesLoading = false
        },
        error: (err) => {
          this.ecuesErreur = err?.error?.message || 'Impossible de charger les ECUE disponibles.'
          this.ecuesLoading = false
        }
      })
    }
    this.typeNoteEvaluationService.getAll().subscribe({
      next: (res) => {
        this.typesNote = res.filter(t =>
          ['devoir', 'examen'].includes(String(t.categorie || '').toLowerCase())
        )
      },
      error: (err) => { console.log(err) }
    })
    this.anneeAcademiqueService.getAll().subscribe({ next: (res) => { this.anneesAcademiques = res }, error: (err) => { console.log(err) } })
  }

  onClasseChange(): void {
    this.evaluationForm.get('ecueId')!.setValue(null)
    const classeId = String(this.evaluationForm.get('classeId')!.value || '')
    this.ecues = this.coursDisponibles
      .filter(cours => String(cours.classeId || '') === classeId)
      .reduce<Ecue[]>((items, cours) => items.concat(cours.ecues || []), [])
  }

  // Règle métier : les devoirs sont créés par les profs, les examens sont programmés par l'institution.
  get typesNoteDisponibles(): TypeNoteEvaluation[] {
    if (this.rolesValue.isEnseignant && !this.rolesValue.isInstitution && !this.rolesValue.isAdmin) {
      return this.typesNote.filter(t => String(t.categorie).toLowerCase() === 'devoir')
    }
    return this.typesNote
  }

  // Le règlement pédagogique fixe ces poids quels que soient les poids historiques de la référence.
  onTypeChange(): void {
    const typeId = this.evaluationForm.get('typeNoteEvaluationId')!.value
    const type = this.typesNote.find(t => String(t.id) === String(typeId))
    if (type) {
      const categorie = String(type.categorie || '').toLowerCase()
      const poids = categorie === 'examen' ? 60 : categorie === 'devoir' ? 40 : null
      if (poids == null) return
      this.evaluationForm.get('poidsTypeNoteEvaluation')!.setValue(poids)
    }
  }

  create(): void {
    this.evaluationForm.markAllAsTouched()
    if (this.evaluationForm.valid) {
      const ecue = this.ecues.find(item => String(item.id) === String(this.evaluationForm.get('ecueId')!.value))
      if (!ecue?.coursId) {
        this.error = true
        setTimeout(() => { this.error = false }, 3000)
        return
      }

      const liste: ListeNoteEvaluation = new ListeNoteEvaluation()
      liste.coursId = ecue.coursId
      liste.ecueId = ecue.id
      liste.typeNoteEvaluationId = this.evaluationForm.get('typeNoteEvaluationId')!.value
      liste.date = this.evaluationForm.get('date')!.value
      liste.heureDebut = this.evaluationForm.get('heureDebut')!.value
      liste.heureFin = this.evaluationForm.get('heureFin')!.value
      liste.poidsTypeNoteEvaluation = this.evaluationForm.get('poidsTypeNoteEvaluation')!.value
      liste.anneeAcademiqueId = this.evaluationForm.get('anneeAcademiqueId')!.value

      this.listeNoteEvaluationService.create(liste).subscribe({
        next: (res) => {
          this.router.navigate(['/cours/notes', res.id, 'saisie'])
        },
        error: (err: HttpErrorResponse) => {
          console.log(err)
          if (err.error?.alreadyExists) {
            this.alreadyExists = true
            setTimeout(() => { this.alreadyExists = false }, 4000)
          } else {
            this.error = true
            setTimeout(() => { this.error = false }, 3000)
          }
        }
      })
    }
  }
}
