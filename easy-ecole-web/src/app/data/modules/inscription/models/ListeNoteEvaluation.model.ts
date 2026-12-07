import { TypeNoteEvaluation } from "./TypeNoteEvaluation.model"
import { Cours } from "./Cours.model"
import { Enseignant } from "../../auth/models/Enseignant.model"
import { NoteEvaluation } from "./NoteEvaluation.model"
import { AnneeAcademique } from "./AnneeAcademique.model"
import { Ecue } from "./Ecue.model"

export class ListeNoteEvaluation {
  declare id?: string
  declare date?: Date
  declare heureDebut?: string
  declare heureFin?: string
  declare commentaire?: string
  declare poidsTypeNoteEvaluation?: number

  declare typeNoteEvaluationId?: string
  declare typeNoteEvaluation?: TypeNoteEvaluation
  declare coursId?: string
  declare cours?: Cours
  declare ecueId?: string | null
  declare ecue?: Ecue
  declare enseignantId?: string
  declare enseignant?: Enseignant
  declare anneeAcademiqueId?: number
  declare anneeAcademique?: AnneeAcademique
  declare statutGestion?: 'brouillon' | 'publie' | 'annulee'
  declare dateLimiteSaisie?: Date | null
  declare saisieBloquee?: boolean
  declare saisieBloqueeJusqua?: Date | null
  declare fenetreCorrectionJusqua?: Date | null
  declare verrouillageDefinitif?: boolean
  declare notesEvaluation?: NoteEvaluation[]

  declare readonly createdAt?: Date
  declare readonly updatedAt?: Date
}
