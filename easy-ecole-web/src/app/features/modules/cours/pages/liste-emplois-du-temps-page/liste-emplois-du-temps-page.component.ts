import { AfterViewInit, Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { CalendarOptions, EventInput } from '@fullcalendar/core';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import allLocales from '@fullcalendar/core/locales-all';
import { FullCalendarComponent } from '@fullcalendar/angular';
import { JoursSemaine } from 'src/app/data/enums/JoursSemaine';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { EmploiDuTempsApprobation, SeanceService } from 'src/app/data/modules/inscription/services/seance.service';
import { ConflitSeance, PlanningEvent, Seance } from 'src/app/data/modules/inscription/models/Seance.model';
import { Cours } from 'src/app/data/modules/inscription/models/Cours.model';
import { CoursService } from 'src/app/data/modules/inscription/services/cours.service';
import { Enseignant } from 'src/app/data/modules/auth/models/Enseignant.model';
import { EnseignantService } from 'src/app/data/modules/auth/services/enseignant.service';
import { AuthService, SiteUtilisateur } from 'src/app/data/modules/auth/services/auth.service';
import { ClasseService } from 'src/app/data/modules/inscription/services/classe.service';
import { Classe } from 'src/app/data/modules/inscription/models/Classe.model';
import { SalleDeClasse } from 'src/app/data/modules/inscription/models/SalleDeClasse.model';
import { SalleDeClasseService } from 'src/app/data/modules/inscription/services/salle-de-classe.service';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { JwtTokenService } from 'src/app/core/services/jwt-token.service';
import { LocalStorageService } from 'src/app/core/services/local-storage.service';
import { RolesUtilisateur } from 'src/app/data/enums/RolesUtilisateur';
import { saveAs } from 'file-saver';
import { from, Observable, of } from 'rxjs';
import { catchError, concatMap, map, toArray } from 'rxjs/operators';

const COULEURS_PALETTE = [
  '#2563eb', '#ca8a04',
];
const COULEURS_BADGES_CLASSE = ['#dbeafe', '#bbf7d0', '#fde68a', '#e9d5ff'];

const OPTION_JOURS_OUVRABLES = 'LUNDI_VENDREDI';
const JOURS_OUVRABLES: JoursSemaine[] = [
  JoursSemaine.LUNDI,
  JoursSemaine.MARDI,
  JoursSemaine.MERCREDI,
  JoursSemaine.JEUDI,
  JoursSemaine.VENDREDI,
];
const JOURS_SEMAINE_OPTIONS = [
  { value: JoursSemaine.LUNDI, label: 'Lundi' },
  { value: JoursSemaine.MARDI, label: 'Mardi' },
  { value: JoursSemaine.MERCREDI, label: 'Mercredi' },
  { value: JoursSemaine.JEUDI, label: 'Jeudi' },
  { value: JoursSemaine.VENDREDI, label: 'Vendredi' },
  { value: JoursSemaine.SAMEDI, label: 'Samedi' },
];

interface ResultatCreationJour {
  jourSemaine: JoursSemaine;
  statut: 'cree' | 'conflit' | 'erreur';
  conflits?: ConflitSeance[];
  message?: string;
}

interface LigneExportPlanning {
  classeId: string;
  classe: string;
  jour: string;
  date: string;
  debut: string;
  fin: string;
  cours: string;
  enseignant: string;
  salle: string;
  description: string;
}

interface GroupeExportPlanning {
  classeId: string;
  classe: string;
  rows: LigneExportPlanning[];
}

type StatutPublication = EmploiDuTempsApprobation['statut'] | 'non_soumis' | null;

@Component({
  selector: 'app-liste-emplois-du-temps-page',
  templateUrl: './liste-emplois-du-temps-page.component.html',
  styleUrls: ['./liste-emplois-du-temps-page.component.scss']
})
export class ListeEmploisDuTempsPageComponent extends BaseComponentClass implements OnInit, AfterViewInit {

  alreadyExists: boolean = false
  error: boolean = false
  apiErrorMessage: string = ''
  creationSemaineLoading: boolean = false
  readonly optionJoursOuvrables = OPTION_JOURS_OUVRABLES

  calendarOptions?: CalendarOptions
  @ViewChild('calendar') calendarComponent!: FullCalendarComponent;
  @ViewChild('planningCalendar', { read: ElementRef }) planningCalendar!: ElementRef<HTMLElement>;
  private dayColumnMinWidths: Record<string, number> = {};

  showNouvelleSeanceModal: boolean = false
  showModificationSeanceModal: boolean = false
  showSuppressionSeanceModal: boolean = false
  readonly joursSemaine = JoursSemaine

  cours: Cours[] = []
  coursLoading: boolean = false
  enseignants: Enseignant[] = []
  enseignantsLoading: boolean = false
  sitesDisponibles: SiteUtilisateur[] = []
  sitesLoading: boolean = false
  sitesError: string = ''
  classes: Classe[] = []
  classesLoading: boolean = false
  classesError: string = ''
  sallesDisponibles: SalleDeClasse[] = []
  sallesLoading: boolean = false
  sallesError: string = ''
  seances: Seance[] = []
  selectedSeance?: Seance
  planningEvents: PlanningEvent[] = []
  currentWeekStart: string = ''
  currentWeekEnd: string = ''
  filterSiteId: string = ''
  pointageEnCours: Record<string, boolean> = {}
  messagePointage: string = ''
  finAnticipeeEnAttente: PlanningEvent | null = null
  motifDepart: string = ''
  motifDepartErreur: string = ''

  private coursLoadRequestId = 0
  private enseignantsLoadRequestId = 0
  private classesLoadRequestId = 0
  private sallesLoadRequestId = 0

  filterEnseignantId: string = ''
  filterClasseId: string = ''
  filterClasseOption: string = ''
  filterClasseParcours: string = ''
  filterClasseNiveau: string = ''
  filterFormClasseOption: string = ''
  filterFormClasseParcours: string = ''
  filterFormClasseNiveau: string = ''

  readonly optionsFiltreClasse = [
    { value: 'JOUR', label: 'Jour' },
    { value: 'SOIR', label: 'Soir' },
  ]
  readonly parcoursFiltreClasse = [
    { value: 'LICENCE', label: 'Licence' },
    { value: 'MASTER', label: 'Master' },
    { value: 'MBA', label: 'MBA' },
  ]
  readonly niveauxFiltreClasse = [
    { value: 'LICENCE1', label: 'Licence 1' },
    { value: 'LICENCE2', label: 'Licence 2' },
    { value: 'LICENCE3', label: 'Licence 3' },
    { value: 'MASTER1', label: 'Master 1' },
    { value: 'MASTER2', label: 'Master 2' },
    { value: 'MBA1', label: 'MBA 1' },
    { value: 'MBA2', label: 'MBA 2' },
  ]

  get parcoursFiltreClassePlanning() {
    const parcours = this.getParcoursPourNiveau(this.filterClasseNiveau)
    return parcours
      ? this.parcoursFiltreClasse.filter((option) => option.value === parcours)
      : this.parcoursFiltreClasse
  }

  get niveauxFiltreClassePlanning() {
    return this.niveauxFiltreClasse.filter((niveau) =>
      !this.filterClasseParcours || this.getParcoursPourNiveau(niveau.value) === this.filterClasseParcours
    )
  }

  get parcoursFiltreClasseFormulaire() {
    const parcours = this.getParcoursPourNiveau(this.filterFormClasseNiveau)
    return parcours
      ? this.parcoursFiltreClasse.filter((option) => option.value === parcours)
      : this.parcoursFiltreClasse
  }

  get niveauxFiltreClasseFormulaire() {
    return this.niveauxFiltreClasse.filter((niveau) =>
      !this.filterFormClasseParcours || this.getParcoursPourNiveau(niveau.value) === this.filterFormClasseParcours
    )
  }

  get classesFiltreesPlanning(): Classe[] {
    return this.classes.filter((classe) => this.correspondAuxFiltresClasse(
      classe,
      this.filterClasseOption,
      this.filterClasseParcours,
      this.filterClasseNiveau,
    ))
  }

  get classesFiltreesFormulaire(): Classe[] {
    const classesSelectionnees = new Set([
      ...(this.nouvelleSeanceForm.get('classeGroupeIds')!.value || []),
      this.modificationSeanceForm.get('classeGroupeId')!.value,
    ].filter((id) => id !== null && id !== undefined).map(String))

    return this.classes.filter((classe) =>
      classesSelectionnees.has(String(classe.id)) || this.correspondAuxFiltresClasse(
        classe,
        this.filterFormClasseOption,
        this.filterFormClasseParcours,
        this.filterFormClasseNiveau,
      )
    )
  }

  conflits: ConflitSeance[] = []
  showConflits: boolean = false
  conflitModeCreation: boolean = false
  forceSave: boolean = false

  soumissionLoading: boolean = false
  showSoumissionMessage: boolean = false
  soumissionReussie: boolean = false
  soumissionMessage: string = ''
  statutPublication: StatutPublication = null
  statutPublicationLoading = false
  statutPublicationErreur = false
  private statutPublicationRequestId = 0

  // Import
  showImportPreview: boolean = false
  importCandidates: any[] = []
  importLoading: boolean = false
  showActionResult: boolean = false
  actionResultMessage: string = ''
  actionResultType: 'success' | 'warning' | 'error' = 'success'

  joursSemaineList = JOURS_SEMAINE_OPTIONS
  joursSemaineCreationList = [
    ...JOURS_SEMAINE_OPTIONS,
    { value: OPTION_JOURS_OUVRABLES, label: 'Du lundi au vendredi — mêmes horaires' },
  ]

  nouvelleSeanceForm: FormGroup = new FormGroup({
    titre: new FormControl(null, [Validators.required]),
    jourSemaine: new FormControl(null, [Validators.required]),
    salle: new FormControl(null),
    salleDeClasseId: new FormControl(null),
    classeGroupeIds: new FormControl([], [Validators.required]),
    dateDebut: new FormControl(null, [Validators.required]),
    dateFin: new FormControl(null, [Validators.required]),
    heureDebut: new FormControl(null, [Validators.required]),
    heureFin: new FormControl(null, [Validators.required]),
    cours: new FormControl(null, []),
    description: new FormControl(null, []),
    enseignant: new FormControl(null, []),
    choisirParmiLesCours: new FormControl(true, [Validators.required]),
  })

  modificationSeanceForm: FormGroup = new FormGroup({
    titre: new FormControl(null, [Validators.required]),
    jourSemaine: new FormControl(null, [Validators.required]),
    salle: new FormControl(null),
    salleDeClasseId: new FormControl(null),
    classeGroupeId: new FormControl(null, [Validators.required]),
    dateDebut: new FormControl(null, [Validators.required]),
    dateFin: new FormControl(null, [Validators.required]),
    heureDebut: new FormControl(null, [Validators.required]),
    heureFin: new FormControl(null, [Validators.required]),
    cours: new FormControl(null, []),
    description: new FormControl(null, []),
    enseignant: new FormControl(null, []),
    choisirParmiLesCours: new FormControl(true, [Validators.required]),
  })

  constructor(
    private seanceService: SeanceService,
    private coursService: CoursService,
    private enseignantService: EnseignantService,
    private authService: AuthService,
    private classeService: ClasseService,
    private salleDeClasseService: SalleDeClasseService,
    private planningJwtTokenService: JwtTokenService,
    private localStorageService: LocalStorageService,
  ) {
    super()
    this.calendarOptions = {
      initialView: 'timeGridWeek',
      timeZone: 'UTC',
      slotEventOverlap: false,
      hiddenDays: [0],
      headerToolbar: false,
      allDaySlot: false,
      plugins: [dayGridPlugin, interactionPlugin, timeGridPlugin, listPlugin],
      dayHeaderDidMount: (arg) => this.applyDayColumnWidth(arg.date, arg.el),
      dayCellDidMount: (arg) => this.applyDayColumnWidth(arg.date, arg.el),
      eventDidMount: (arg) => {
        if (!arg.event.start) return;
        const column = arg.el.closest('.fc-timegrid-col') as HTMLElement | null;
        this.applyDayColumnWidth(arg.event.start, column || arg.el);
      },
      dateClick: (arg) => this.handleDateClick(arg),
      eventClick: (arg) => this.handleEventClick(arg),
      locale: 'fr',
      locales: allLocales,
      nowIndicator: true,
      firstDay: 1,
      titleFormat: { year: 'numeric', month: 'long', day: 'numeric' },
      slotLabelFormat: {
        hour: '2-digit',
        minute: '2-digit',
        omitZeroMinute: false,
        hour12: false,
      },
      slotMinTime: '07:00:00',
      slotMaxTime: '22:00:00',
      slotDuration: '01:00:00',
      slotLabelInterval: '01:00:00',
      dayMaxEvents: true,
      expandRows: true,
      contentHeight: 800,
      eventBorderColor: 'transparent',
    };
  }

  ngOnInit(): void {
    this.getSitesPlanning()
    this.loadPlanningForCurrentWeek()
  }

  ngAfterViewInit(): void {
  }

  get peutGererPlanning(): boolean {
    return this.rolesValue.isSuperviseurGeneral || this.rolesValue.isAdmin
  }

  get sitesPlanning(): Array<{ id: number, nom: string }> {
    const sites = new Map<number, string>()
    for (const site of this.sitesDisponibles) {
      sites.set(Number(site.id), site.nom)
    }
    for (const event of this.planningEvents) {
      if (event.etablissementId) {
        if (!sites.has(event.etablissementId)) {
          sites.set(event.etablissementId, event.etablissement?.nom || `Site ${event.etablissementId}`)
        }
      }
    }
    return Array.from(sites, ([id, nom]) => ({ id, nom }))
  }

  trackBySitePlanningId(_index: number, site: { id: number, nom: string }): number {
    return Number(site.id)
  }

  get siteActifPlanning(): SiteUtilisateur | undefined {
    const etablissementId = this.siteActifIdCourant
    if (!etablissementId) return undefined
    return this.sitesDisponibles.find(site => Number(site.id) === etablissementId)
  }

  get siteCiblePlanningId(): number | undefined {
    const etablissementId = this.filterSiteId
      ? this.normaliserSiteId(this.filterSiteId)
      : this.siteActifIdCourant
    if (!etablissementId) return undefined
    return this.sitesDisponibles.some(site => Number(site.id) === etablissementId)
      ? etablissementId
      : undefined
  }

  private get siteActifIdCourant(): number | undefined {
    const token = this.localStorageService.get(LocalStorageService.AUTH_TOKEN)
    if (token) {
      this.planningJwtTokenService.setToken(token)
      const tokenData = this.planningJwtTokenService.getDecodeToken() as { etablissementId?: string | number }
      return this.normaliserSiteId(tokenData.etablissementId)
    }

    return this.normaliserSiteId(BaseComponentClass.utilisateur.etablissementId)
  }

  private normaliserSiteId(value: string | number | null | undefined): number | undefined {
    const etablissementId = Number(value)
    return Number.isSafeInteger(etablissementId) && etablissementId > 0
      ? etablissementId
      : undefined
  }

  get siteCiblePlanning(): SiteUtilisateur | undefined {
    return this.sitesDisponibles.find(site => Number(site.id) === this.siteCiblePlanningId)
  }

  get statutPublicationLabel(): string {
    if (this.statutPublicationLoading) return 'Vérification…'
    if (this.statutPublicationErreur) return 'Statut indisponible'
    if (!this.siteCiblePlanningId) return 'Choisissez un site'
    const labels: Record<Exclude<StatutPublication, null>, string> = {
      en_attente: 'En attente',
      a_corriger: 'À corriger',
      publie: 'Publié',
      obsolet: 'À resoumettre',
      non_soumis: 'Non soumis',
    }
    return this.statutPublication ? labels[this.statutPublication] : 'Statut inconnu'
  }

  get statutPublicationClass(): string {
    if (this.statutPublication === 'publie') return 'bg-emerald-100 text-emerald-800'
    if (this.statutPublication === 'en_attente' || this.statutPublication === 'a_corriger') {
      return 'bg-amber-100 text-amber-800'
    }
    if (this.statutPublicationErreur) return 'bg-red-100 text-red-800'
    return 'bg-slate-100 text-slate-700'
  }

  chargerStatutPublication(): void {
    const etablissementId = this.siteCiblePlanningId
    const requestId = ++this.statutPublicationRequestId
    this.statutPublicationErreur = false
    if (!this.peutGererPlanning || !etablissementId) {
      this.statutPublication = null
      this.statutPublicationLoading = false
      return
    }

    this.statutPublicationLoading = true
    this.seanceService.getApprobations(etablissementId).subscribe({
      next: result => {
        if (requestId !== this.statutPublicationRequestId) return
        this.statutPublication = result.data?.[0]?.statut || 'non_soumis'
        this.statutPublicationLoading = false
      },
      error: error => {
        if (requestId !== this.statutPublicationRequestId) return
        console.error('[Emploi du temps] Impossible de charger le statut de publication', error)
        this.statutPublication = null
        this.statutPublicationLoading = false
        this.statutPublicationErreur = true
      },
    })
  }

  private getSitesPlanning(): void {
    this.sitesLoading = true
    this.sitesError = ''
    this.authService.getSitesMoi().subscribe({
      next: (sites) => {
        this.sitesDisponibles = sites
        if (!this.filterSiteId && sites.length === 1) {
          this.filterSiteId = String(sites[0].id)
        }
        this.sitesLoading = false
        this.chargerStatutPublication()
        this.getCours()
        this.getEnseignants()
        this.getClasses()
        this.getSalles()
      },
      error: () => {
        this.sitesError = 'Les sites autorisés n’ont pas pu être chargés.'
        this.sitesLoading = false
      }
    })
  }

  getWeekRange(date: Date): { start: string, end: string } {
    const day = date.getDay()
    const diff = date.getDate() - day + (day === 0 ? -6 : 1)
    const start = new Date(date.setDate(diff))
    const end = new Date(start)
    end.setDate(end.getDate() + 6)
    return {
      start: start.toISOString().split('T')[0],
      end: end.toISOString().split('T')[0]
    }
  }

  loadPlanningForCurrentWeek(): void {
    const range = this.getWeekRange(new Date())
    this.currentWeekStart = range.start
    this.currentWeekEnd = range.end
    this.loadPlanning(range.start, range.end)
  }

  getCouleurSite(etablissementId?: number): string {
    if (!etablissementId) return COULEURS_PALETTE[0]
    return COULEURS_PALETTE[(Math.abs(Number(etablissementId)) - 1) % COULEURS_PALETTE.length]
  }

  private getCouleurMatiere(titre: string): string {
    const matiere = this.normalize(titre || '')
    if (/math|algebre|analyse/.test(matiere)) return '#2563eb'
    if (/franc|litterature|grammaire/.test(matiere)) return '#16a34a'
    if (/anglais|english/.test(matiere)) return '#f97316'
    if (/science|physique|chimie|biolog|svt/.test(matiere)) return '#7c3aed'
    if (/histoire|geographie/.test(matiere)) return '#dc2626'
    if (/sport|eps|education physique/.test(matiere)) return '#eab308'

    const couleursAutresMatieres = ['#0891b2', '#4f46e5', '#db2777', '#0f766e', '#64748b']
    const empreinte = Array.from(matiere).reduce((valeur, lettre) => valeur + lettre.charCodeAt(0), 0)
    return couleursAutresMatieres[empreinte % couleursAutresMatieres.length]
  }

  private getClassePourPlanning(event: PlanningEvent): Classe | undefined {
    const classeId = event.classeGroupeId || event.cours?.classeId || event.cours?.classe?.id
    return event.classeGroupe
      || event.cours?.classe
      || this.classes.find((classe) => String(classe.id) === String(classeId))
  }

  private getPlanningTimeValue(value: Date | string): string {
    const serialized = value instanceof Date ? value.toISOString() : String(value)
    const time = serialized.includes('T') ? serialized.slice(serialized.indexOf('T') + 1) : serialized
    return time.slice(0, 8)
  }

  private getPlanningTimeMinutes(value: Date | string): number {
    const [heures, minutes] = this.getPlanningTimeValue(value).split(':').map(Number)
    return heures * 60 + minutes
  }

  private calculerLargeursColonnes(events: PlanningEvent[]): void {
    const intervallesParJour = new Map<string, Array<{ debut: number, fin: number }>>()
    events.forEach((event) => {
      const debut = this.getPlanningTimeMinutes(event.heureDebut)
      const fin = this.getPlanningTimeMinutes(event.heureFin)
      if (!Number.isFinite(debut) || !Number.isFinite(fin) || fin <= debut) return
      const intervalles = intervallesParJour.get(event.date) || []
      intervalles.push({ debut, fin })
      intervallesParJour.set(event.date, intervalles)
    })

    this.dayColumnMinWidths = {}
    intervallesParJour.forEach((intervalles, date) => {
      const points: Array<{ minute: number, variation: number }> = []
      intervalles.forEach((intervalle) => {
        points.push(
          { minute: intervalle.debut, variation: 1 },
          { minute: intervalle.fin, variation: -1 },
        )
      })
      points.sort((a, b) => a.minute - b.minute || a.variation - b.variation)
      let simultane = 0
      let nombreMaxSimultane = 0
      points.forEach((point) => {
        simultane += point.variation
        nombreMaxSimultane = Math.max(nombreMaxSimultane, simultane)
      })
      this.dayColumnMinWidths[date] = Math.max(200, nombreMaxSimultane * 210)
    })
  }

  private applyDayColumnWidth(date: Date, element: HTMLElement): void {
    const dateKey = date.toISOString().slice(0, 10)
    const width = this.dayColumnMinWidths[dateKey] || 200
    const dateElements = this.planningCalendar?.nativeElement
      .querySelectorAll<HTMLElement>(`[data-date="${dateKey}"]`)
    if (dateElements?.length) {
      dateElements.forEach((dateElement) => this.setDayColumnWidth(dateElement, width))
    } else {
      this.setDayColumnWidth(element, width)
    }
  }

  private applyDayColumnWidthsToView(): void {
    const cells = this.planningCalendar?.nativeElement
      .querySelectorAll<HTMLElement>('.fc-col-header-cell[data-date], .fc-timegrid-col[data-date]')
    cells?.forEach((cell) => {
      const date = cell.dataset.date
      this.setDayColumnWidth(cell, (date && this.dayColumnMinWidths[date]) || 200)
    })
  }

  private setDayColumnWidth(element: HTMLElement, width: number): void {
    element.style.minWidth = `${width}px`
    element.style.width = `${width}px`
  }

  getClasseBadgeLabel(event: any): string {
    const props = event.extendedProps || {}
    if (props.classeLabel) return props.classeLabel
    const classe = props.classeGroupe || props.cours?.classe
      || this.classes.find((item) => String(item.id) === String(props.classeGroupeId))
    return classe ? this.getClasseOptionLabel(classe) : ''
  }

  getEventTooltip(event: any): string {
    const props = event.extendedProps || {}
    return [
      event.title,
      props.date ? `Date : ${props.date}` : '',
      props.startTime && props.endTime ? `${props.startTime} - ${props.endTime}` : '',
      props.enseignant ? `Enseignant : ${props.enseignant}` : '',
      props.salle ? `Salle : ${props.salle}` : '',
      this.getClasseBadgeLabel(event) ? `Classe : ${this.getClasseBadgeLabel(event)}` : '',
      props.etablissement ? `Site : ${props.etablissement}` : '',
      props.description ? `Description : ${props.description}` : '',
      props.statutPointage ? `Pointage : ${props.statutPointage}` : '',
    ].filter(Boolean).join('\n')
  }

  private heureAffichee(value: Date | string): string {
    const match = String(value).match(/(\d{1,2}):(\d{2})/)
    return match ? `${match[1].padStart(2, '0')}:${match[2]}` : ''
  }

  private minutesDepuisHeure(heure: string): number | null {
    const match = heure.match(/^(\d{2}):(\d{2})$/)
    if (!match) return null
    const heures = Number(match[1])
    const minutes = Number(match[2])
    return heures < 24 && minutes < 60 ? heures * 60 + minutes : null
  }

  private dureeEnMinutes(debut: string, fin: string): number | null {
    const debutMinutes = this.minutesDepuisHeure(debut)
    const finMinutes = this.minutesDepuisHeure(fin)
    if (debutMinutes === null || finMinutes === null || finMinutes <= debutMinutes) return null
    return finMinutes - debutMinutes
  }

  loadPlanning(semaineDebut: string, semaineFin: string): void {
    const enseignantId = this.filterEnseignantId || undefined
    const classeId = this.filterClasseId || undefined
    this.seanceService.getPlanning(
      semaineDebut,
      semaineFin,
      enseignantId,
      classeId,
      this.filterSiteId || undefined,
    )
      .subscribe({
        next: (events) => {
          this.planningEvents = events
          const filteredEvents = events
            .filter((event) => !this.filterSiteId || String(event.etablissementId) === this.filterSiteId)
          this.calculerLargeursColonnes(filteredEvents)
          const preparedEvents = filteredEvents.map((event: PlanningEvent, index: number) => {
            const title = event.cours?.intitule || event.titre
            const couleur = this.getCouleurMatiere(`${event.cours?.intitule || ''} ${event.titre}`)
            const classe = this.getClassePourPlanning(event)
            const startTime = this.heureAffichee(event.heureDebut)
            const endTime = this.heureAffichee(event.heureFin)
            const startMinutes = this.minutesDepuisHeure(startTime)
            const endMinutes = this.minutesDepuisHeure(endTime)
            const dureeMinutes = this.dureeEnMinutes(startTime, endTime)
            const enseignant = `${event.enseignant?.utilisateur?.nom || ''} ${event.enseignant?.utilisateur?.prenoms || ''}`.trim()
            const salle = event.salle || event.salleDeClasse?.libelle || ''
            const session = {
              id: event.id,
              seanceId: event.seanceId,
              title,
              date: event.date,
              startTime,
              endTime,
              salle,
              enseignant,
              couleur,
              couleurBadgeClasse: COULEURS_BADGES_CLASSE[index % COULEURS_BADGES_CLASSE.length],
              classe: classe ? this.getClasseOptionLabel(classe) : '',
              etablissementId: event.etablissementId,
              etablissement: event.etablissement?.nom,
              pointage: event.pointage,
              statutPointage: event.statutPointage,
            }
            const calendarEvent: EventInput = {
              id: event.id,
              title,
              start: `${event.date}T${startTime}:00`,
              end: `${event.date}T${endTime}:00`,
              backgroundColor: 'transparent',
              borderColor: 'transparent',
              textColor: '#111827',
              extendedProps: {
                seanceId: event.seanceId,
                index,
                description: event.description,
                salle,
                salleDeClasseId: event.salleDeClasseId,
                startTime,
                endTime,
                compact: dureeMinutes !== null && dureeMinutes <= 30,
                enseignant,
                enseignantId: event.enseignantId,
                cours: event.cours,
                coursId: event.coursId,
                classeGroupeId: event.classeGroupeId || event.cours?.classeId || event.cours?.classe?.id || null,
                classeGroupe: classe,
                classeLabel: classe ? this.getClasseOptionLabel(classe) : '',
                couleur: couleur,
                etablissementId: event.etablissementId,
                etablissement: event.etablissement?.nom,
                date: event.date,
                jourSemaine: event.jourSemaine,
                pointage: event.pointage,
                statutPointage: event.statutPointage,
              },
            }
            return { date: event.date, startMinutes, endMinutes, session, calendarEvent }
          })

          const evenementsParJour = new Map<string, typeof preparedEvents>()
          for (const event of preparedEvents) {
            const jour = evenementsParJour.get(event.date) || []
            jour.push(event)
            evenementsParJour.set(event.date, jour)
          }

          const calendarEvents: EventInput[] = []
          for (const jourEvents of evenementsParJour.values()) {
            jourEvents.sort((a, b) => (a.startMinutes ?? Infinity) - (b.startMinutes ?? Infinity))
            let groupe = [] as typeof jourEvents
            let groupeFin = -1
            const ajouterGroupe = (): void => {
              if (groupe.length === 1) {
                calendarEvents.push(groupe[0].calendarEvent)
              } else if (groupe.length > 1) {
                const premier = groupe[0].session
                const fin = groupe.reduce(
                  (finLaPlusTard, item) => Math.max(finLaPlusTard, item.endMinutes || finLaPlusTard),
                  groupeFin
                )
                const sessionFin = groupe.find(item => item.endMinutes === fin)?.session || groupe[0].session
                calendarEvents.push({
                  id: `stack-${groupe.map(item => item.session.id).join('-')}`,
                  title: `${groupe.length} séances`,
                  start: `${premier.date}T${premier.startTime}:00`,
                  end: `${sessionFin.date}T${sessionFin.endTime}:00`,
                  backgroundColor: 'transparent',
                  borderColor: 'transparent',
                  textColor: '#1e293b',
                  extendedProps: { stackedSessions: groupe.map(item => item.session) },
                })
              }
              groupe = []
              groupeFin = -1
            }

            for (const event of jourEvents) {
              if (event.startMinutes === null || event.endMinutes === null) {
                ajouterGroupe()
                calendarEvents.push(event.calendarEvent)
                continue
              }
              if (groupe.length && event.startMinutes >= groupeFin) ajouterGroupe()
              groupe.push(event)
              groupeFin = Math.max(groupeFin, event.endMinutes)
            }
            ajouterGroupe()
          }

          const calendarApi = this.calendarComponent?.getApi()
          if (calendarApi) {
            calendarApi.removeAllEvents()
            calendarApi.addEventSource(calendarEvents)
            this.applyDayColumnWidthsToView()
            calendarApi.updateSize()
          } else if (this.calendarOptions) {
            this.calendarOptions.events = calendarEvents
          }
        },
        error: (err) => {
          console.log(err)
        }
      })
  }

  onFilterChange(): void {
    if (this.currentWeekStart && this.currentWeekEnd) {
      this.loadPlanning(this.currentWeekStart, this.currentWeekEnd)
    }
  }

  onPlanningSiteChange(siteId: string): void {
    this.filterSiteId = siteId
    this.filterClasseId = ''
    this.chargerStatutPublication()
    this.classes = []
    this.sallesDisponibles = []
    this.cours = []
    this.enseignants = []
    this.nouvelleSeanceForm.patchValue({ salle: null, salleDeClasseId: null, classeGroupeIds: [] })
    this.modificationSeanceForm.patchValue({ salle: null, salleDeClasseId: null, classeGroupeId: null })
    this.getCours()
    this.getEnseignants()
    this.getClasses()
    this.getSalles()
    this.onFilterChange()
  }

  onClassesPlanningFilterChange(): void {
    const classeSelectionnee = this.classes.find(
      (classe) => String(classe.id) === this.filterClasseId
    )
    if (classeSelectionnee && !this.correspondAuxFiltresClasse(
      classeSelectionnee,
      this.filterClasseOption,
      this.filterClasseParcours,
      this.filterClasseNiveau,
    )) {
      this.filterClasseId = ''
      this.onFilterChange()
    }
  }

  onPlanningParcoursChange(): void {
    if (this.filterClasseParcours !== this.getParcoursPourNiveau(this.filterClasseNiveau)) {
      this.filterClasseNiveau = ''
    }
    this.onClassesPlanningFilterChange()
  }

  onPlanningNiveauChange(): void {
    const parcours = this.getParcoursPourNiveau(this.filterClasseNiveau)
    if (parcours) this.filterClasseParcours = parcours
    this.onClassesPlanningFilterChange()
  }

  onFormClasseParcoursChange(): void {
    if (this.filterFormClasseParcours !== this.getParcoursPourNiveau(this.filterFormClasseNiveau)) {
      this.filterFormClasseNiveau = ''
    }
  }

  onFormClasseNiveauChange(): void {
    const parcours = this.getParcoursPourNiveau(this.filterFormClasseNiveau)
    if (parcours) this.filterFormClasseParcours = parcours
  }

  private getParcoursPourNiveau(niveau: string): string {
    if (niveau.startsWith('LICENCE')) return 'LICENCE'
    if (niveau.startsWith('MASTER')) return 'MASTER'
    if (niveau.startsWith('MBA')) return 'MBA'
    return ''
  }

  private correspondAuxFiltresClasse(
    classe: Classe,
    option: string,
    parcours: string,
    niveau: string,
  ): boolean {
    if (option && this.getClasseOptionValue(classe) !== option) {
      return false
    }
    if (parcours && this.getClasseParcoursType(classe) !== parcours) {
      return false
    }
    if (niveau && this.getClasseNiveauValue(classe) !== niveau) {
      return false
    }
    return true
  }

  private getClasseOptionValue(classe: Classe): string {
    const option = String(classe.option || '').trim().toUpperCase()
    if (option) return option

    const libelleNormalise = this.normaliserTexteClasse(classe.libelle || '')
    if (/(^| )soir($| )/.test(libelleNormalise)) return 'SOIR'
    if (/(^| )jour($| )/.test(libelleNormalise)) return 'JOUR'
    return 'JOUR'
  }

  private getClasseParcoursType(classe: Classe): string {
    const type = String(classe.parcours?.type || '').trim().toUpperCase()
    if (type) return type

    const informationsClasse = [
      classe.parcours?.titre || '',
      classe.niveauEtude?.libelle || '',
      classe.libelle || '',
    ].join(' ')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
    const parcours = ['LICENCE', 'MASTER'].find((parcours) =>
      new RegExp(`(^| )${parcours.toLowerCase()}( |$)`).test(informationsClasse)
    )
    if (parcours) return parcours
    return /(^| )mba(?: ?[12])?( |$)/.test(informationsClasse) ? 'MBA' : ''
  }

  private getClasseNiveauValue(classe: Classe): string {
    const informationsClasse = this.normaliserTexteClasse([
      classe.niveauEtude?.libelle || '',
      classe.libelle || '',
    ].join(' '))
    const niveaux = [
      { value: 'LICENCE1', pattern: /\blicence 1\b|\bl1\b/ },
      { value: 'LICENCE2', pattern: /\blicence 2\b|\bl2\b/ },
      { value: 'LICENCE3', pattern: /\blicence 3\b|\bl3\b/ },
      { value: 'MASTER1', pattern: /\bmaster 1\b|\bm1\b/ },
      { value: 'MASTER2', pattern: /\bmaster 2\b|\bm2\b/ },
      { value: 'MBA1', pattern: /\bmba 1\b|\bmba1\b/ },
      { value: 'MBA2', pattern: /\bmba 2\b|\bmba2\b/ },
    ]
    return niveaux.find((niveau) => niveau.pattern.test(informationsClasse))?.value || ''
  }

  planningEvent(eventId: string): PlanningEvent | undefined {
    return this.planningEvents.find((event) => event.id === eventId)
  }

  pointerSeance(event: PlanningEvent | undefined, action: 'debut' | 'fin'): void {
    if (!event?.seanceId || this.pointageEnCours[event.id]) return
    if (action === 'fin' && this.estDepartAnticipe(event)) {
      this.finAnticipeeEnAttente = event
      this.motifDepart = ''
      this.motifDepartErreur = ''
      return
    }
    this.enregistrerPointageSeance(event, action)
  }

  confirmerFinAnticipee(): void {
    const event = this.finAnticipeeEnAttente
    const motif = this.motifDepart.trim()
    if (!event) return
    if (!motif) {
      this.motifDepartErreur = 'Veuillez indiquer le motif du départ anticipé.'
      return
    }
    if (motif.length > 500) {
      this.motifDepartErreur = 'Le motif ne peut pas dépasser 500 caractères.'
      return
    }
    this.finAnticipeeEnAttente = null
    this.motifDepartErreur = ''
    this.enregistrerPointageSeance(event, 'fin', motif)
  }

  annulerFinAnticipee(): void {
    this.finAnticipeeEnAttente = null
    this.motifDepart = ''
    this.motifDepartErreur = ''
  }

  private enregistrerPointageSeance(event: PlanningEvent, action: 'debut' | 'fin', motifDepart?: string): void {
    this.pointageEnCours[event.id] = true
    this.messagePointage = ''
    const request = action === 'debut'
      ? this.seanceService.pointerDebut(event.seanceId, event.date)
      : this.seanceService.pointerFin(event.seanceId, event.date, motifDepart)
    request.subscribe({
      next: (result) => {
        const message = result.message || 'Pointage enregistré.'
        const navigationCours = action === 'fin' ? result.navigationCours : null
        this.messagePointage = navigationCours
          ? `${message} ${this.messageNavigationCours(navigationCours)}`
          : message
        this.motifDepart = ''
        this.annoncer(this.messagePointage)
        this.loadPlanning(this.currentWeekStart, this.currentWeekEnd)
      },
      error: (error) => {
        this.messagePointage = error.error?.message || 'Le pointage n’a pas pu être enregistré.'
        this.annoncer(this.messagePointage)
        this.pointageEnCours[event.id] = false
      },
      complete: () => {
        this.pointageEnCours[event.id] = false
      },
    })
  }

  private estDepartAnticipe(event: PlanningEvent): boolean {
    if (event.date !== new Date().toISOString().slice(0, 10)) return false
    const finPrevue = this.secondesDepuisHeure(event.heureFin)
    const heureActuelle = this.secondesDepuisHeure(new Date().toISOString().slice(11, 19))
    return finPrevue !== null && heureActuelle !== null && heureActuelle < finPrevue
  }

  private secondesDepuisHeure(value: unknown): number | null {
    const heure = value instanceof Date ? value.toISOString().slice(11, 19) : String(value ?? '').slice(0, 8)
    const match = heure.match(/^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/)
    return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3] || 0) : null
  }

  private messageNavigationCours(navigation: {
    siteActuel: string
    prochainCours: {
      site: string
      heureDebut: string
      salle: string | null
      etage: string | null
      memeSite: boolean
    } | null
  }): string {
    const prochain = navigation.prochainCours
    if (!prochain) {
      return `Vous n’avez plus de cours sur le site ${navigation.siteActuel} aujourd’hui.`
    }
    if (!prochain.memeSite) {
      return `Vous n’avez plus de cours sur le site ${navigation.siteActuel}.`
        + ` Votre prochain cours est sur le site ${prochain.site} à ${prochain.heureDebut.slice(0, 5)}.`
    }
    const salle = prochain.salle ? ` en salle ${prochain.salle}` : ''
    const etage = prochain.etage ? `, à l’étage ${prochain.etage}` : ''
    return `Votre prochain cours sur le site ${navigation.siteActuel} est${salle || etage ? salle + etage : ''}`
      + ` à ${prochain.heureDebut.slice(0, 5)}.`
  }

  private annoncer(message: string): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(message))
    }
  }

  handleDateClick(arg: any) {
    if (!this.peutGererPlanning) return

    const dateStr = arg.dateStr || ''
    const parts = dateStr.split('T')
    const clickedDate = parts[0]
    const timePart = parts[1] || ''

    if (clickedDate) {
      this.nouvelleSeanceForm.get('dateDebut')!.setValue(clickedDate)
    }
    if (timePart) {
      this.nouvelleSeanceForm.get('heureDebut')!.setValue(timePart.split('Z')[0].slice(0, 5))
    }
    if (clickedDate) {
      const dayOfWeek = (new Date(clickedDate).getDay() + 6) % 7 + 1
      const jourMap: Record<number, string> = {
        1: JoursSemaine.LUNDI, 2: JoursSemaine.MARDI, 3: JoursSemaine.MERCREDI,
        4: JoursSemaine.JEUDI, 5: JoursSemaine.VENDREDI, 6: JoursSemaine.SAMEDI,
        7: JoursSemaine.DIMANCHE
      }
      this.nouvelleSeanceForm.get('jourSemaine')!.setValue(jourMap[dayOfWeek])
    }
    this.openNouvelleSeanceModal()
  }

  handleEventClick(clickInfo: any) {
    if (this.peutGererPlanning) {
      const sessions = clickInfo.event.extendedProps?.stackedSessions
      this.ouvrirModificationSeance(sessions?.[0] || clickInfo.event.extendedProps, clickInfo.event.id)
    }
  }

  dupliquerSeance(arg: any): void {
    if (!this.peutGererPlanning) return

    const event = arg.event
    const props = event.extendedProps
    const date = props.date || event.startStr?.slice(0, 10)
    this.nouvelleSeanceForm.reset()
    this.nouvelleSeanceForm.patchValue({
      titre: event.title,
      jourSemaine: props.jourSemaine,
      salle: props.salle || null,
      salleDeClasseId: props.salleDeClasseId || null,
      classeGroupeIds: props.classeGroupeId ? [String(props.classeGroupeId)] : [],
      dateDebut: date,
      dateFin: date,
      heureDebut: props.startTime,
      heureFin: props.endTime,
      description: props.description || null,
      cours: props.coursId || null,
      enseignant: props.enseignantId || null,
      choisirParmiLesCours: Boolean(props.coursId),
    })
    this.showConflits = false
    this.conflits = []
    this.showNouvelleSeanceModal = true
  }

  ouvrirModificationSeance(session: any, id?: string): void {
    this.openModificationSeanceModal({
      event: {
        id: id || session.id,
        extendedProps: {
          seanceId: session.seanceId,
          etablissementId: session.etablissementId,
        },
      },
    })
  }

  ouvrirSuppressionSeance(session: any): void {
    this.openSuppressionSeanceModal({
      event: {
        id: session.id,
        extendedProps: {
          seanceId: session.seanceId,
          etablissementId: session.etablissementId,
        },
      },
    })
  }

  prevDate(): void {
    let calendarApi = this.calendarComponent.getApi();
    calendarApi.prev();
    const range = this.getWeekRange(calendarApi.getDate())
    this.currentWeekStart = range.start
    this.currentWeekEnd = range.end
    this.loadPlanning(range.start, range.end)
  }

  nextDate(): void {
    let calendarApi = this.calendarComponent.getApi();
    calendarApi.next();
    const range = this.getWeekRange(calendarApi.getDate())
    this.currentWeekStart = range.start
    this.currentWeekEnd = range.end
    this.loadPlanning(range.start, range.end)
  }

  onDateChange(event: any): void {
    let calendarApi = this.calendarComponent.getApi();
    calendarApi.gotoDate(event.target.value);
    const range = this.getWeekRange(calendarApi.getDate())
    this.currentWeekStart = range.start
    this.currentWeekEnd = range.end
    this.loadPlanning(range.start, range.end)
  }

  getCours(): void {
    this.coursLoading = true
    const requestId = ++this.coursLoadRequestId
    const etablissementId = this.siteCiblePlanningId
    this.coursService.getAll(undefined, etablissementId ? String(etablissementId) : undefined)
      .subscribe({
        next: (res) => {
          if (requestId !== this.coursLoadRequestId) return
          this.cours = res
        },
        error: (err) => {
          if (requestId !== this.coursLoadRequestId) return
          console.error('Impossible de charger les cours du site sélectionné.', err)
          this.coursLoading = false
        },
        complete: () => {
          if (requestId === this.coursLoadRequestId) this.coursLoading = false
        }
      })
  }

  getEnseignants(): void {
    this.enseignantsLoading = true
    const requestId = ++this.enseignantsLoadRequestId
    const etablissementId = this.siteCiblePlanningId
    this.enseignantService.getAll(etablissementId ? String(etablissementId) : undefined)
      .subscribe({
        next: (res) => {
          if (requestId !== this.enseignantsLoadRequestId) return
          this.enseignants = res.filter(enseignant =>
            enseignant.utilisateur?.role === RolesUtilisateur.ENSEIGNANT
          )
        },
        error: (err) => {
          if (requestId !== this.enseignantsLoadRequestId) return
          console.error('Impossible de charger les enseignants du site sélectionné.', err)
          this.enseignantsLoading = false
        },
        complete: () => {
          if (requestId === this.enseignantsLoadRequestId) this.enseignantsLoading = false
        }
      })
  }

  getClasses(): void {
    this.classesLoading = true
    this.classesError = ''
    const requestId = ++this.classesLoadRequestId
    const etablissementId = this.siteCiblePlanningId
    if (!etablissementId) {
      this.classes = []
      this.classesLoading = false
      this.classesError = 'Choisissez un site dans le filtre du planning pour afficher ses classes.'
      return
    }

    this.classeService.getAll(undefined, String(etablissementId))
      .subscribe({
        next: (res) => {
          if (requestId !== this.classesLoadRequestId) return
          this.classes = res
          this.classesLoading = false
        },
        error: (err) => {
          if (requestId !== this.classesLoadRequestId) return
          this.classesError = err?.error?.message || 'Impossible de charger les classes du site.'
          this.classesLoading = false
        }
      })
  }

  getClasseOptionLabel(classe: Classe): string {
    const libelle = classe.libelle?.trim() || ''
    const libelleNormalise = this.normaliserTexteClasse(libelle)
    const parties = libelle ? [libelle] : []

    const parcours = classe.parcours?.titre?.trim() || ''
    const parcoursNormalise = this.normaliserTexteClasse(parcours)
    if (parcours && parcoursNormalise && !libelleNormalise.includes(parcoursNormalise)) {
      parties.push(parcours)
    }

    const niveau = classe.niveauEtude?.libelle?.trim() || ''
    const niveauNormalise = this.normaliserTexteClasse(niveau)
    if (niveau && niveauNormalise && !libelleNormalise.includes(niveauNormalise)) {
      parties.push(niveau)
    }

    return parties.join(' — ') || 'Classe sans libellé'
  }

  private normaliserTexteClasse(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s*\((licence|master|mba|bts)\)\s*/g, ' ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
  }

  getSalles(): void {
    this.sallesLoading = true
    this.sallesError = ''
    this.sallesDisponibles = []
    const requestId = ++this.sallesLoadRequestId
    const etablissementId = this.siteCiblePlanningId
    if (!etablissementId) {
      this.sallesDisponibles = []
      this.sallesLoading = false
      this.sallesError = 'Choisissez un site dans le filtre du planning pour afficher ses salles.'
      this.synchroniserSalleModification()
      return
    }

    this.salleDeClasseService.getAll(
      undefined,
      undefined,
      String(etablissementId),
      undefined,
      undefined,
      'DISPONIBLE',
    ).subscribe({
      next: (salles) => {
        if (requestId !== this.sallesLoadRequestId) return
        this.sallesDisponibles = salles
        this.sallesLoading = false
        this.synchroniserSalleModification()
      },
      error: (err) => {
        if (requestId !== this.sallesLoadRequestId) return
        this.sallesError = err?.error?.message || 'Impossible de charger les salles disponibles.'
        this.sallesLoading = false
      }
    })
  }

  getSeances(): void {
    this.seanceService.getAll()
      .subscribe({
        next: (res) => {
          this.seances = res
        },
        error: (err) => {
          console.log(err)
        }
      })
  }

  customCoursSearchFn(term: string, item: Cours) {
    term = term.toLowerCase();
    return item.intitule!.toLowerCase().indexOf(term) > -1 || item.code!.toLowerCase().indexOf(term) > -1;
  }

  isClasseSelectionnee(classeId: string): boolean {
    const selectedIds: string[] = this.nouvelleSeanceForm.get('classeGroupeIds')!.value || []
    return selectedIds.some((selectedId) => String(selectedId) === String(classeId))
  }

  onClasseSelectionChange(classeId: string | undefined, event: Event): void {
    if (!classeId) return

    const control = this.nouvelleSeanceForm.get('classeGroupeIds')!
    const selectedIds: string[] = control.value || []
    const checked = (event.target as HTMLInputElement).checked
    const nextIds = checked
      ? [...selectedIds.filter((id) => String(id) !== String(classeId)), classeId]
      : selectedIds.filter((id) => String(id) !== String(classeId))
    control.setValue(nextIds)
    control.markAsTouched()
  }

  customEnseignantSearchFn(term: string, item: Enseignant) {
    term = term.toLowerCase();
    return item.utilisateur!.nom!.toLowerCase().indexOf(term) > -1 || item.utilisateur!.prenoms!.toLowerCase().indexOf(term) > -1;
  }

  onSalleChange(salleId: string | null, modification: boolean = false): void {
    const form = modification ? this.modificationSeanceForm : this.nouvelleSeanceForm
    const salle = this.sallesDisponibles.find(item => String(item.id) === String(salleId))
    form.get('salle')!.setValue(salle?.libelle || null)
  }

  private synchroniserSalleModification(): void {
    if (!this.showModificationSeanceModal || !this.selectedSeance) return
    const salle = this.sallesDisponibles.find(item =>
      String(item.id) === String(this.selectedSeance!.salleDeClasseId)
      || (!this.selectedSeance!.salleDeClasseId && item.libelle === this.selectedSeance!.salle)
    )
    if (salle) {
      this.modificationSeanceForm.get('salleDeClasseId')!.setValue(salle.id)
      this.modificationSeanceForm.get('salle')!.setValue(salle.libelle)
    }
  }

  onCoursChange(event: Cours, modification: boolean = false): void {
    if (event) {
      const form = modification ? this.modificationSeanceForm : this.nouvelleSeanceForm
      const classeId = event.classeId || event.classe?.id
      const classesSelectionnees = form.get('classeGroupeIds')?.value
      form.patchValue({
        titre: event.code,
        description: event.intitule,
        enseignant: event.enseignantId,
        ...(modification
          ? { classeGroupeId: classeId || null }
          : { classeGroupeIds: classesSelectionnees?.length ? classesSelectionnees : classeId ? [classeId] : [] }),
      })
    }
  }

  private collectFormData(form: FormGroup): any {
    const classesSelectionnees: string[] = form.get('classeGroupeIds')?.value
      || (form.get('classeGroupeId')?.value ? [form.get('classeGroupeId')!.value] : [])
    return {
      titre: form.get('titre')!.value,
      jourSemaine: form.get('jourSemaine')!.value,
      salle: form.get('salle')!.value || null,
      salleDeClasseId: form.get('salleDeClasseId')!.value || null,
      etablissementId: this.siteCiblePlanningId,
      classeGroupeId: classesSelectionnees[0] || null,
      classeGroupeIds: classesSelectionnees,
      dateDebut: form.get('dateDebut')!.value,
      dateFin: form.get('dateFin')!.value,
      heureDebut: form.get('heureDebut')!.value,
      heureFin: form.get('heureFin')!.value,
      description: form.get('description')!.value,
      coursId: form.get('cours')!.value,
      enseignantId: form.get('enseignant')!.value,
    }
  }

  verifierConflitsAvantCreation(): void {
    if (this.creationSemaineLoading) return
    this.nouvelleSeanceForm.markAllAsTouched()
    if (!this.nouvelleSeanceForm.valid) return
    this.conflits = []
    this.showConflits = false
    this.forceSave = false
    const data = this.collectFormData(this.nouvelleSeanceForm)

    if (data.jourSemaine === OPTION_JOURS_OUVRABLES) {
      this.creerSeancesJoursOuvrables(data)
      return
    }

    if (data.classeGroupeIds.length > 1) {
      this.verifierConflitsPourClasses(data).subscribe({
        next: (conflits) => {
          if (conflits.length > 0) {
            this.conflits = conflits
            this.showConflits = true
            this.conflitModeCreation = true
          } else {
            this.ajouterSeance()
          }
        },
        error: (error) => {
          this.apiErrorMessage = error?.error?.message || 'Les conflits n’ont pas pu être vérifiés. Réessayez.'
        },
      })
      return
    }

    this.seanceService.checkConflits(data).subscribe({
      next: (conflits) => {
        if (conflits.length > 0) {
          this.conflits = conflits
          this.showConflits = true
          this.conflitModeCreation = true
        } else {
          this.ajouterSeance()
        }
      },
      error: () => {
        this.ajouterSeance()
      }
    })
  }

  private creerSeancesJoursOuvrables(data: any): void {
    this.creationSemaineLoading = true
    from(JOURS_OUVRABLES).pipe(
      concatMap((jourSemaine) => this.verifierEtCreerJour(data, jourSemaine)),
      toArray(),
    ).subscribe({
      next: (resultats) => {
        this.creationSemaineLoading = false
        const crees = resultats.filter((resultat) => resultat.statut === 'cree')
        const problemes = resultats.filter((resultat) => resultat.statut !== 'cree')
        const message = [
          `${crees.length} séance(s) créée(s) sur ${JOURS_OUVRABLES.length}.`,
          ...problemes.map((resultat) => {
            const jour = this.joursSemaineList.find((option) => option.value === resultat.jourSemaine)?.label || resultat.jourSemaine
            if (resultat.statut === 'conflit') {
              const details = resultat.conflits?.map((conflit) => conflit.message).join(' ; ')
              return `Conflit ${jour}${details ? ` : ${details}` : '.'}`
            }
            return `${jour} : ${resultat.message || 'la séance n’a pas pu être vérifiée ou créée.'}`
          }),
        ].join(' ')

        if (crees.length > 0) {
          this.loadPlanning(this.currentWeekStart, this.currentWeekEnd)
        }
        this.closeNouvelleSeanceModal()
        this.afficherResultat(
          problemes.length === 0 ? 'success' : 'warning',
          message,
        )
      },
      error: (error) => {
        this.creationSemaineLoading = false
        this.apiErrorMessage = error?.error?.message || 'La programmation du lundi au vendredi n’a pas pu être terminée.'
      },
    })
  }

  private verifierEtCreerJour(data: any, jourSemaine: JoursSemaine): Observable<ResultatCreationJour> {
    const donneesJour = { ...data, jourSemaine }
    const verification = donneesJour.classeGroupeIds.length > 1
      ? this.verifierConflitsPourClasses(donneesJour)
      : this.seanceService.checkConflits(donneesJour)
    return verification.pipe(
      concatMap((conflits) => {
        if (conflits.length > 0) {
          return of<ResultatCreationJour>({ jourSemaine, statut: 'conflit', conflits })
        }

        return this.creerSeances(donneesJour).pipe(
          map((): ResultatCreationJour => ({ jourSemaine, statut: 'cree' })),
          catchError((error) => of<ResultatCreationJour>(
            error.status === 409
              ? { jourSemaine, statut: 'conflit', conflits: error.error?.conflits || [] }
              : { jourSemaine, statut: 'erreur', message: error.error?.message || error.message || 'erreur lors de la création.' },
          )),
        )
      }),
      catchError((error) => of<ResultatCreationJour>({
        jourSemaine,
        statut: 'erreur',
        message: `vérification impossible : ${error.error?.message || error.message || 'erreur technique.'}`,
      })),
    )
  }

  private verifierConflitsPourClasses(data: any): Observable<ConflitSeance[]> {
    return from(data.classeGroupeIds as string[]).pipe(
      concatMap((classeGroupeId) =>
        this.seanceService.checkConflits({ ...data, classeGroupeId })
      ),
      toArray(),
      map((resultats) => resultats.reduce((conflits, resultat) => conflits.concat(resultat), [] as ConflitSeance[])),
    )
  }

  private creerSeances(data: any): Observable<Seance | Seance[]> {
    const classeGroupeIds: string[] = data.classeGroupeIds || [data.classeGroupeId]
    if (classeGroupeIds.length > 1) {
      return this.seanceService.createForClasses(data, classeGroupeIds)
    }

    const seance = new Seance()
    seance.titre = data.titre
    seance.jourSemaine = data.jourSemaine
    seance.salle = data.salle
    seance.salleDeClasseId = data.salleDeClasseId
    seance.classeGroupeId = classeGroupeIds[0]
    seance.dateDebut = data.dateDebut
    seance.dateFin = data.dateFin
    seance.heureDebut = data.heureDebut
    seance.heureFin = data.heureFin
    seance.description = data.description
    seance.coursId = data.coursId
    seance.enseignantId = data.enseignantId
    seance.etablissementId = data.etablissementId
    return this.seanceService.create(seance)
  }

  verifierConflitsAvantModification(): void {
    this.modificationSeanceForm.markAllAsTouched()
    if (!this.modificationSeanceForm.valid || !this.selectedSeance) return
    this.conflits = []
    this.showConflits = false
    this.forceSave = false
    const data = { ...this.collectFormData(this.modificationSeanceForm), excludeId: this.selectedSeance.id }

    this.seanceService.checkConflits(data).subscribe({
      next: (conflits) => {
        if (conflits.length > 0) {
          this.conflits = conflits
          this.showConflits = true
          this.conflitModeCreation = false
        } else {
          this.modifierSeance()
        }
      },
      error: () => {
        this.modifierSeance()
      }
    })
  }

  forcerSauvegarde(): void {
    if (this.conflitModeCreation) {
      this.ajouterSeance()
    } else {
      this.modifierSeance()
    }
    this.showConflits = false
    this.conflits = []
  }

  ajouterSeance(): void {
    this.apiErrorMessage = ''
    const data = this.collectFormData(this.nouvelleSeanceForm)
    data.coursId = this.nouvelleSeanceForm.get('cours')!.value
    data.enseignantId = this.nouvelleSeanceForm.get('enseignant')!.value
    this.creerSeances(data).subscribe({
      next: (res) => {
        this.loadPlanning(this.currentWeekStart, this.currentWeekEnd)
        this.closeNouvelleSeanceModal()
      },
      error: (err) => {
        if (err.status === 409) {
          this.conflits = err.error?.conflits || []
          this.showConflits = true
          this.conflitModeCreation = true
        } else {
          this.alreadyExists = Boolean(err?.error?.alreadyExists)
          this.apiErrorMessage = err?.error?.message || 'La séance n’a pas pu être enregistrée.'
          if (!this.alreadyExists) {
            this.error = true
          }
          setTimeout(() => {
            this.error = false
            this.alreadyExists = false
            this.apiErrorMessage = ''
          }, 3000)
        }
      }
    })
  }

  modifierSeance(): void {
    if (this.selectedSeance) {
      this.apiErrorMessage = ''
      let seance: Seance = new Seance()
      seance.id = this.selectedSeance.id
      seance.titre = this.modificationSeanceForm.get('titre')!.value
      seance.jourSemaine = this.modificationSeanceForm.get('jourSemaine')!.value
      seance.salle = this.modificationSeanceForm.get('salle')!.value
      seance.salleDeClasseId = this.modificationSeanceForm.get('salleDeClasseId')!.value || null
      seance.classeGroupeId = this.modificationSeanceForm.get('classeGroupeId')!.value || null
      seance.dateDebut = this.modificationSeanceForm.get('dateDebut')!.value
      seance.dateFin = this.modificationSeanceForm.get('dateFin')!.value
      seance.heureDebut = this.modificationSeanceForm.get('heureDebut')!.value
      seance.heureFin = this.modificationSeanceForm.get('heureFin')!.value
      seance.description = this.modificationSeanceForm.get('description')!.value
      seance.coursId = this.modificationSeanceForm.get('cours')!.value
      seance.enseignantId = this.modificationSeanceForm.get('enseignant')!.value

      this.seanceService.update(seance).subscribe({
        next: (res) => {
          this.loadPlanning(this.currentWeekStart, this.currentWeekEnd)
          this.closeModificationSeanceModal()
        },
        error: (err) => {
          if (err.status === 409) {
            this.conflits = err.error?.conflits || []
            this.showConflits = true
            this.conflitModeCreation = false
          } else {
            this.alreadyExists = Boolean(err?.error?.alreadyExists)
            this.apiErrorMessage = err?.error?.message || 'La séance n’a pas pu être modifiée.'
            if (!this.alreadyExists) {
              this.error = true
            }
            setTimeout(() => {
              this.error = false
              this.alreadyExists = false
              this.apiErrorMessage = ''
            }, 3000)
          }
        }
      })
    }
  }

  supprimerSeance(): void {
    if (this.selectedSeance) {
      this.seanceService.delete(this.selectedSeance.id!, this.selectedSeance.etablissementId).subscribe({
        next: (res) => {
          this.loadPlanning(this.currentWeekStart, this.currentWeekEnd)
          this.closeSuppressionSeanceModal()
        },
        error: (err) => {
          console.log(err)
          this.error = true

          setTimeout(() => {
            this.error = false
          }, 3000)
        }
      })
    }
  }

  soumettreEmploiDuTemps(): void {
    this.soumissionLoading = true;
    this.showSoumissionMessage = false;
    this.seanceService.soumettreEmploiDuTemps(this.siteCiblePlanningId).subscribe({
      next: (res) => {
        this.soumissionLoading = false;
        this.showSoumissionMessage = true;
        this.soumissionReussie = true;
        this.soumissionMessage = res.message || "Emploi du temps soumis à l’approbation du Directeur.";
        this.chargerStatutPublication();
        setTimeout(() => this.showSoumissionMessage = false, 5000);
      },
      error: (err) => {
        this.soumissionLoading = false;
        this.showSoumissionMessage = true;
        this.soumissionReussie = false;
        this.soumissionMessage = err.error?.message || "L'emploi du temps n'a pas pu être soumis à la direction.";
        setTimeout(() => this.showSoumissionMessage = false, 5000);
      }
    });
  }

  // ===================== EXPORT EXCEL / WORD =====================

  private getEnseignantLabel(event: PlanningEvent): string {
    if (event.enseignant?.utilisateur?.nom) {
      return `${event.enseignant.utilisateur.nom} ${event.enseignant.utilisateur.prenoms || ''}`.trim()
    }
    return ''
  }

  private getCoursLabel(event: PlanningEvent): string {
    return event.cours?.code || event.titre || ''
  }

  private getDescriptionLabel(event: PlanningEvent): string {
    return event.cours?.intitule || event.description || ''
  }

  private formatHeure(h: any): string {
    if (h === null || h === undefined) return ''
    const s = String(h)
    if (/^\d{1,2}:\d{2}/.test(s)) return s.split(':').slice(0, 2).join(':')
    const d = new Date(s)
    if (!isNaN(d.getTime())) {
      const hh = ('0' + d.getHours()).slice(-2)
      const mm = ('0' + d.getMinutes()).slice(-2)
      return `${hh}:${mm}`
    }
    return s
  }

  private formatDateFr(dateStr: string): string {
    if (!dateStr) return ''
    const parts = String(dateStr).split('T')[0].split('-')
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dateStr
  }

  private jourDeSemaine(dateStr: string): string {
    const jours = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']
    const d = new Date(String(dateStr).split('T')[0] + 'T00:00:00')
    return jours[d.getDay()]
  }

  private getClasseNomenclatureExport(classe: Classe): string | null {
    const libelle = classe.libelle?.trim() || ''
    const codeMatch = libelle.match(/(?:^|\s-\s)((?:LICENCE|MASTER|DOCTORAT|MBA|BTS|L|M)\s*\d+)[- ]+([A-Z0-9]+)(?=\s-\s|-|$)/i)
    if (!codeMatch) return null

    const niveauMatch = (classe.niveauEtude?.libelle || codeMatch[1])
      .match(/^(LICENCE|MASTER|DOCTORAT|MBA|BTS|L|M)\s*[- ]?\s*(\d+)$/i)
    if (!niveauMatch) return null

    const option = classe.option
      || libelle.match(/(?:^|\s-\s|-)(JOUR|SOIR|EN_LIGNE)(?=\s-\s|-|$)/i)?.[1]

    const familles: { [key: string]: string } = {
      L: 'LICENCE',
      LICENCE: 'LICENCE',
      M: 'MASTER',
      MASTER: 'MASTER',
      MBA: 'MBA',
      BTS: 'BTS',
      DOCTORAT: 'DOCTORAT',
    }
    const niveau = `${familles[niveauMatch[1].toUpperCase()]}-${niveauMatch[2]}`
    const optionLabel = option ? option.toUpperCase().replace('_', '-') : ''
    const siteName = classe.etablissement?.nom
      || this.sitesDisponibles.find(site => String(site.id) === String(classe.etablissementId))?.nom
    const siteSuffix = siteName?.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '')

    return [niveau, codeMatch[2].toUpperCase(), optionLabel, siteSuffix]
      .filter(Boolean)
      .join('-')
  }

  private getClasseExport(event: PlanningEvent): { id: string, label: string } {
    const classeId = event.classeGroupeId || event.classeGroupe?.id || event.cours?.classeId || event.cours?.classe?.id
    const classe = event.classeGroupe || event.cours?.classe
      || this.classes.find((item) => String(item.id) === String(classeId))
    const label = classe
      ? (this.getClasseNomenclatureExport(classe) || this.getClasseOptionLabel(classe))
      : (classeId ? String(classeId) : '')
    return {
      id: classeId ? String(classeId) : (label ? `label:${label}` : ''),
      label,
    }
  }

  private getExportRows(): LigneExportPlanning[] {
    return this.planningEvents
      .map((event) => {
        const classe = this.getClasseExport(event)
        return {
          classeId: classe.id,
          classe: classe.label,
          jour: this.jourDeSemaine(event.date),
          date: this.formatDateFr(event.date),
          debut: this.formatHeure(event.heureDebut),
          fin: this.formatHeure(event.heureFin),
          cours: this.getCoursLabel(event),
          enseignant: this.getEnseignantLabel(event),
          salle: event.salle || '',
          description: this.getDescriptionLabel(event),
        }
      })
      .sort((a, b) => {
        const cmpDate = a.date.localeCompare(b.date)
        if (cmpDate !== 0) return cmpDate
        return a.debut.localeCompare(b.debut)
      })
  }

  private getExportGroups(): GroupeExportPlanning[] {
    const groups = new Map<string, GroupeExportPlanning>()
    this.getExportRows().forEach((row) => {
      const key = row.classeId || 'sans-classe'
      let group = groups.get(key)
      if (!group) {
        group = {
          classeId: key,
          classe: row.classe || 'Sans classe',
          rows: [],
        }
        groups.set(key, group)
      }
      group.rows.push(row)
    })
    return Array.from(groups.values()).sort((a, b) => a.classe.localeCompare(b.classe, 'fr'))
  }

  private getFiltresLabel(): string {
    const labels: string[] = []
    if (this.filterEnseignantId) {
      const e = this.enseignants.find((i) => i.id === this.filterEnseignantId)
      labels.push(`Enseignant : ${e?.utilisateur?.nom || ''} ${e?.utilisateur?.prenoms || ''}`.trim())
    }
    if (this.filterClasseId) {
      const c = this.classes.find((i) => i.id === this.filterClasseId)
      labels.push(`Classe : ${c?.libelle || ''}`)
    }
    return labels.length ? labels.join(' | ') : 'Aucun filtre'
  }

  private getPeriodeLabel(): string {
    return `Semaine du ${this.formatDateFr(this.currentWeekStart)} au ${this.formatDateFr(this.currentWeekEnd)}`
  }

  private escapeXml(value: any): string {
    if (value === null || value === undefined) return ''
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;')
  }

  exporterExcel(): void {
    const groups = this.getExportGroups()
    if (!groups.length) return
    const xml = this.buildExcelWorkbook(groups)
    const blob = new Blob(['\ufeff' + xml], { type: 'application/vnd.ms-excel;charset=utf-8' })
    saveAs(blob, `emploi-du-temps_${this.currentWeekStart}_${this.currentWeekEnd}.xls`)
  }

  private buildExcelWorkbook(groups: GroupeExportPlanning[]): string {
    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
    xml += '<?mso-application progid="Excel.Sheet"?>\n'
    xml += '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n'
    xml += ' <Styles>\n'
    xml += '  <Style ss:ID="titre"><Alignment ss:Horizontal="Center"/><Font ss:Bold="1" ss:Size="14" ss:Color="#1E3A8A"/></Style>\n'
    xml += '  <Style ss:ID="sousTitre"><Alignment ss:Horizontal="Center"/><Font ss:Italic="1" ss:Size="10" ss:Color="#666666"/></Style>\n'
    xml += '  <Style ss:ID="entete"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#1E3A8A" ss:Pattern="Solid"/></Style>\n'
    xml += '  <Style ss:ID="cellule"><Alignment ss:Vertical="Center"/></Style>\n'
    xml += ' </Styles>\n'
    const usedSheetNames = new Set<string>()
    groups.forEach((group, index) => {
      const name = this.getExcelWorksheetName(group.classe, index, usedSheetNames)
      xml += this.buildExcelWorksheet(group, name)
    })
    xml += '</Workbook>'
    return xml
  }

  private getExcelWorksheetName(label: string, index: number, usedNames: Set<string>): string {
    const base = (label || `Classe ${index + 1}`)
      .replace(/[\[\]:*?/\\]/g, ' ')
      .trim()
      .slice(0, 31) || `Classe ${index + 1}`
    let name = base
    let suffix = 2
    while (usedNames.has(name.toLowerCase())) {
      const suffixText = ` (${suffix++})`
      name = `${base.slice(0, 31 - suffixText.length)}${suffixText}`
    }
    usedNames.add(name.toLowerCase())
    return name
  }

  private buildExcelWorksheet(group: GroupeExportPlanning, name: string): string {
    const headers = ['Jour', 'Date', 'Début', 'Fin', 'Cours', 'Enseignant', 'Classe', 'Salle', 'Description']
    let xml = ` <Worksheet ss:Name="${this.escapeXml(name)}">\n`
    xml += '  <Table>\n'
    xml += '   <Column ss:Width="75"/><Column ss:Width="80"/><Column ss:Width="65"/><Column ss:Width="65"/><Column ss:Width="130"/><Column ss:Width="170"/><Column ss:Width="180"/><Column ss:Width="85"/><Column ss:Width="200"/>\n'
    xml += `   <Row><Cell ss:MergeAcross="8" ss:StyleID="titre"><Data ss:Type="String">EMPLOI DU TEMPS — ${this.escapeXml(group.classe)}</Data></Cell></Row>\n`
    xml += `   <Row><Cell ss:MergeAcross="8" ss:StyleID="sousTitre"><Data ss:Type="String">${this.escapeXml(this.getPeriodeLabel())}</Data></Cell></Row>\n`
    xml += `   <Row><Cell ss:MergeAcross="8" ss:StyleID="sousTitre"><Data ss:Type="String">Filtres : ${this.escapeXml(this.getFiltresLabel())}</Data></Cell></Row>\n`
    xml += '   <Row>'
    headers.forEach((header) => { xml += `<Cell ss:StyleID="entete"><Data ss:Type="String">${header}</Data></Cell>` })
    xml += '</Row>\n'
    group.rows.forEach((row) => {
      xml += '   <Row>'
      xml += `<Cell ss:StyleID="cellule"><Data ss:Type="String">${this.escapeXml(row.jour)}</Data></Cell>`
      xml += `<Cell ss:StyleID="cellule"><Data ss:Type="String">${this.escapeXml(row.date)}</Data></Cell>`
      xml += `<Cell ss:StyleID="cellule"><Data ss:Type="String">${this.escapeXml(row.debut)}</Data></Cell>`
      xml += `<Cell ss:StyleID="cellule"><Data ss:Type="String">${this.escapeXml(row.fin)}</Data></Cell>`
      xml += `<Cell ss:StyleID="cellule"><Data ss:Type="String">${this.escapeXml(row.cours)}</Data></Cell>`
      xml += `<Cell ss:StyleID="cellule"><Data ss:Type="String">${this.escapeXml(row.enseignant)}</Data></Cell>`
      xml += `<Cell ss:StyleID="cellule"><Data ss:Type="String">${this.escapeXml(row.classe)}</Data></Cell>`
      xml += `<Cell ss:StyleID="cellule"><Data ss:Type="String">${this.escapeXml(row.salle)}</Data></Cell>`
      xml += `<Cell ss:StyleID="cellule"><Data ss:Type="String">${this.escapeXml(row.description)}</Data></Cell>`
      xml += '</Row>\n'
    })
    xml += '  </Table>\n'
    xml += ' </Worksheet>\n'
    return xml
  }

  exporterWord(): void {
    const groups = this.getExportGroups()
    if (!groups.length) return
    const html = this.buildWordDocument(groups)
    const blob = new Blob(['\ufeff' + html], { type: 'application/msword;charset=utf-8' })
    saveAs(blob, `emploi-du-temps_${this.currentWeekStart}_${this.currentWeekEnd}.doc`)
  }

  private buildWordDocument(groups: GroupeExportPlanning[]): string {
    const dateGeneration = new Date().toLocaleString('fr-FR')
    let html = '<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">'
    html += '<head><meta charset="utf-8"><title>Emploi du temps</title></head>'
    html += '<body style="font-family:Arial, sans-serif;font-size:12px;">'
    groups.forEach((group, groupIndex) => {
      if (groupIndex > 0) html += '<div style="page-break-before:always;"></div>'
      html += `<h1 style="text-align:center;color:#1E3A8A;margin-bottom:2px;">EMPLOI DU TEMPS — ${this.escapeXml(group.classe)}</h1>`
      html += `<p style="text-align:center;color:#666666;font-style:italic;margin:2px 0;">${this.escapeXml(this.getPeriodeLabel())}</p>`
      html += `<p style="text-align:center;color:#666666;font-style:italic;margin:2px 0;">Filtres : ${this.escapeXml(this.getFiltresLabel())}</p>`
      const joursMap: { [key: string]: LigneExportPlanning[] } = {}
      group.rows.forEach((row) => {
        if (!joursMap[row.date]) joursMap[row.date] = []
        joursMap[row.date].push(row)
      })
      Object.keys(joursMap).forEach((date) => {
        const dayRows = joursMap[date]
        html += `<h2 style="color:#1E3A8A;margin:16px 0 6px 0;font-size:14px;">${this.escapeXml(dayRows[0].jour)} ${this.escapeXml(date)}</h2>`
        html += '<table border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse;width:100%;">'
        html += '<tr style="background-color:#1E3A8A;color:#ffffff;text-align:left;">'
        html += '<th style="width:80px;">Début</th><th style="width:80px;">Fin</th><th>Cours</th><th>Enseignant</th><th>Classe</th><th style="width:90px;">Salle</th>'
        html += '</tr>'
        dayRows.forEach((row) => {
          html += '<tr>'
          html += `<td>${this.escapeXml(row.debut)}</td><td>${this.escapeXml(row.fin)}</td>`
          const coursAvecDescription = row.description && row.description !== row.cours
            ? `${row.cours} (${row.description})`
            : row.cours
          html += `<td>${this.escapeXml(coursAvecDescription)}</td><td>${this.escapeXml(row.enseignant)}</td><td>${this.escapeXml(row.classe)}</td><td>${this.escapeXml(row.salle)}</td>`
          html += '</tr>'
        })
        html += '</table>'
      })
    })
    html += `<p style="text-align:center;color:#999999;font-size:10px;margin-top:24px;">Document généré le ${this.escapeXml(dateGeneration)} — EasyEcole</p>`
    html += '</body></html>'
    return html
  }

  // ===================== MODÈLE & IMPORT =====================

  telechargerModele(): void {
    const entetes = ['Jour', 'Date', 'Début', 'Fin', 'Cours', 'Enseignant', 'Classe', 'Salle', 'Description']
    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
    xml += '<?mso-application progid="Excel.Sheet"?>\n'
    xml += '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n'
    xml += ' <Styles>\n'
    xml += '  <Style ss:ID="titre"><Alignment ss:Horizontal="Center"/><Font ss:Bold="1" ss:Size="14" ss:Color="#1E3A8A"/></Style>\n'
    xml += '  <Style ss:ID="sousTitre"><Alignment ss:Horizontal="Center"/><Font ss:Italic="1" ss:Size="10" ss:Color="#666666"/></Style>\n'
    xml += '  <Style ss:ID="entete"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#1E3A8A" ss:Pattern="Solid"/></Style>\n'
    xml += '  <Style ss:ID="cellule"><Alignment ss:Vertical="Center"/></Style>\n'
    xml += ' </Styles>\n'
    xml += ' <Worksheet ss:Name="Modèle emploi du temps">\n'
    xml += '  <Table>\n'
    xml += '   <Column ss:Width="75"/><Column ss:Width="80"/><Column ss:Width="65"/><Column ss:Width="65"/><Column ss:Width="130"/><Column ss:Width="170"/><Column ss:Width="180"/><Column ss:Width="85"/><Column ss:Width="200"/>\n'
    xml += '   <Row><Cell ss:MergeAcross="8" ss:StyleID="titre"><Data ss:Type="String">MODÈLE — EMPLOI DU TEMPS</Data></Cell></Row>\n'
    xml += '   <Row><Cell ss:MergeAcross="8" ss:StyleID="sousTitre"><Data ss:Type="String">Renseignez une ligne par séance, puis importez ce fichier.</Data></Cell></Row>\n'
    xml += '   <Row><Cell ss:MergeAcross="8" ss:StyleID="sousTitre"><Data ss:Type="String">Jour | Date (JJ/MM/AAAA) | Début (HH:MM) | Fin (HH:MM) | Cours (code ou intitulé) | Enseignant (Nom Prénom) | Classe (libellé) | Salle | Description</Data></Cell></Row>\n'
    xml += '   <Row>'
    entetes.forEach((h) => { xml += `<Cell ss:StyleID="entete"><Data ss:Type="String">${h}</Data></Cell>` })
    xml += '</Row>\n'
    for (let k = 0; k < 3; k++) {
      xml += '   <Row>'
      entetes.forEach(() => { xml += '<Cell ss:StyleID="cellule"><Data ss:Type="String"></Data></Cell>' })
      xml += '</Row>\n'
    }
    xml += '  </Table>\n'
    xml += ' </Worksheet>\n'
    xml += '</Workbook>'

    const blob = new Blob(['\ufeff' + xml], { type: 'application/vnd.ms-excel;charset=utf-8' })
    saveAs(blob, 'modele-emploi-du-temps.xls')
  }

  onImportFileSelected(event: any): void {
    const input = event.target as HTMLInputElement
    const file = input.files && input.files[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = () => {
      const text = String(reader.result || '')
      let rows: string[][] = []
      const nom = file.name.toLowerCase()
      if (nom.endsWith('.csv')) {
        rows = this.parseCsv(text)
      } else if (nom.endsWith('.xls') || nom.endsWith('.xml')) {
        rows = this.parseXmlExcel(text)
      } else {
        this.afficherResultat('error', 'Format non supporté. Utilisez un fichier .csv ou le modèle .xls téléchargé.')
        input.value = ''
        return
      }
      const candidates = this.buildImportCandidates(rows)
      if (!candidates.length) {
        this.afficherResultat('error', 'Aucune séance reconnue dans le fichier. Vérifiez que les colonnes correspondent au modèle.')
        input.value = ''
        return
      }
      this.importCandidates = candidates
      this.showImportPreview = true
      input.value = ''
    }
    reader.readAsText(file)
  }

  private detectDelimiter(text: string): string {
    const firstLine = text.split(/\r?\n/)[0] || ''
    const semicolons = (firstLine.match(/;/g) || []).length
    const commas = (firstLine.match(/,/g) || []).length
    return semicolons >= commas ? ';' : ','
  }

  private parseCsv(text: string): string[][] {
    const delim = this.detectDelimiter(text)
    const rows: string[][] = []
    let row: string[] = []
    let cell = ''
    let inQuotes = false
    for (let i = 0; i < text.length; i++) {
      const ch = text[i]
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') { cell += '"'; i++ } else { inQuotes = false }
        } else {
          cell += ch
        }
      } else if (ch === '"') {
        inQuotes = true
      } else if (ch === delim) {
        row.push(cell); cell = ''
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++
        row.push(cell); cell = ''
        if (row.some((c) => c.trim() !== '')) rows.push(row)
        row = []
      } else {
        cell += ch
      }
    }
    row.push(cell)
    if (row.some((c) => c.trim() !== '')) rows.push(row)
    return rows
  }

  private parseXmlExcel(text: string): string[][] {
    if (!text.includes('<Workbook')) return []
    const doc = new DOMParser().parseFromString(text, 'application/xml')
    const rowsEl = doc.getElementsByTagName('Row')
    const rows: string[][] = []
    for (let i = 0; i < rowsEl.length; i++) {
      const cells = rowsEl[i].getElementsByTagName('Cell')
      const row: string[] = []
      for (let j = 0; j < cells.length; j++) {
        const data = cells[j].getElementsByTagName('Data')[0]
        row.push(data && data.textContent ? data.textContent : '')
      }
      if (row.some((c) => c.trim() !== '')) rows.push(row)
    }
    return rows
  }

  private normalize(s: string): string {
    return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
  }

  private buildImportCandidates(rows: string[][]): any[] {
    const knownHeaders = ['jour', 'date', 'debut', 'fin', 'cours', 'titre', 'enseignant', 'classe', 'salle', 'description']
    let headerIndex = -1
    let cols: { [key: string]: number } = {}
    for (let i = 0; i < rows.length; i++) {
      const matched: { [key: string]: number } = {}
      rows[i].forEach((cell, idx) => {
        const h = this.normalize(cell)
        if (knownHeaders.indexOf(h) > -1) matched[h] = idx
      })
      if (Object.keys(matched).length >= 3) {
        headerIndex = i
        cols = matched
        break
      }
    }
    if (headerIndex === -1) return []

    const joursMap: { [key: string]: string } = {
      lundi: '1', mardi: '2', mercredi: '3', jeudi: '4', vendredi: '5', samedi: '6', dimanche: '7',
    }

    const candidates: any[] = []
    for (let i = headerIndex + 1; i < rows.length; i++) {
      const cells = rows[i]
      const get = (key: string): string => {
        const idx = cols[key]
        return idx !== undefined && idx < cells.length ? (cells[idx] || '').trim() : ''
      }

      const jourRaw = get('jour')
      const dateRaw = get('date')
      const debut = get('debut')
      const fin = get('fin')
      const coursLabel = get('cours') || get('titre')
      const enseignantLabel = get('enseignant')
      let classeLabel = get('classe')
      const salle = get('salle')
      const description = get('description')

      if (!jourRaw && !dateRaw && !debut && !fin && !coursLabel && !enseignantLabel && !classeLabel && !salle) continue

      // Date : JJ/MM/AAAA ou AAAA-MM-JJ → AAAA-MM-JJ
      let isoDate = ''
      const dateParts = dateRaw.split('/')
      if (dateParts.length === 3 && dateParts[0].length === 2) {
        isoDate = `${dateParts[2]}-${dateParts[1]}-${dateParts[0]}`
      } else if (/^\d{4}-\d{2}-\d{2}/.test(dateRaw)) {
        isoDate = dateRaw.slice(0, 10)
      }

      let jourSemaine = ''
      if (isoDate) {
        const d = new Date(isoDate + 'T00:00:00')
        jourSemaine = String((d.getDay() + 6) % 7 + 1)
      }
      if (!jourSemaine && jourRaw) {
        jourSemaine = joursMap[this.normalize(jourRaw)] || ''
      }

      let enseignantId = ''
      let coursId = ''
      let classeGroupeId = ''
      const warnings: string[] = []
      if (enseignantLabel) {
        const normLabel = this.normalize(enseignantLabel)
        const ens = this.enseignants.find((e) => {
          const nom = this.normalize(`${e.utilisateur?.nom || ''} ${e.utilisateur?.prenoms || ''}`)
          const nomInverse = this.normalize(`${e.utilisateur?.prenoms || ''} ${e.utilisateur?.nom || ''}`)
          return nom === normLabel || nomInverse === normLabel
        })
        if (ens) { enseignantId = ens.id! } else { warnings.push('Enseignant introuvable') }
      }
      if (coursLabel) {
        const normLabel = this.normalize(coursLabel)
        const cours = this.cours.find((c) =>
          this.normalize(c.code || '') === normLabel || this.normalize(c.intitule || '') === normLabel)
        if (cours) { coursId = cours.id! } else { warnings.push('Cours introuvable') }
      }
      if (classeLabel) {
        const normLabel = this.normalize(classeLabel)
        const fullLabelMatches = this.classes.filter((classe) =>
          this.normalize(this.getClasseOptionLabel(classe)) === normLabel)
        const matches = fullLabelMatches.length
          ? fullLabelMatches
          : this.classes.filter((classe) => this.normalize(classe.libelle || '') === normLabel)
        if (matches.length === 1 && matches[0].id) {
          classeGroupeId = String(matches[0].id)
        } else if (matches.length > 1) {
          warnings.push('Classe ambiguë : indiquez son libellé complet')
        } else {
          warnings.push('Classe introuvable')
        }
      } else {
        const coursSelectionne = this.cours.find((cours) => String(cours.id) === String(coursId))
        const classeId = coursSelectionne?.classeId || coursSelectionne?.classe?.id
        if (classeId) {
          classeGroupeId = String(classeId)
          const classe = this.classes.find((item) => String(item.id) === classeGroupeId)
          classeLabel = classe ? this.getClasseOptionLabel(classe) : classeGroupeId
        } else {
          warnings.push('Classe manquante')
        }
      }
      if (!isoDate) warnings.push('Date invalide')
      if (!debut || !fin) warnings.push('Heures manquantes')
      if (!salle) warnings.push('Salle manquante')

      candidates.push({
        jour: jourRaw || (isoDate ? this.jourDeSemaine(isoDate) : ''),
        date: dateRaw,
        isoDate,
        debut,
        fin,
        coursLabel,
        enseignantLabel,
        classeLabel,
        classeGroupeId,
        salle,
        description,
        titre: coursLabel || 'Séance',
        jourSemaine,
        coursId,
        enseignantId,
        warnings,
        valide: warnings.length === 0,
      })
    }
    return candidates
  }

  importer(): void {
    const valides = this.importCandidates.filter((c) => c.valide)
    if (!valides.length || this.importLoading) return
    this.importLoading = true

    let ok = 0
    let echec = 0
    const queue = [...valides]
    const traiter = () => {
      if (!queue.length) {
        this.importLoading = false
        this.showImportPreview = false
        this.importCandidates = []
        this.loadPlanning(this.currentWeekStart, this.currentWeekEnd)
        const message = echec === 0
          ? `${ok} séance(s) importée(s) avec succès.`
          : `${ok} séance(s) importée(s), ${echec} en échec (conflit ou erreur).`
        this.afficherResultat(echec === 0 ? 'success' : 'warning', message)
        return
      }
      const c = queue.shift()
      const seance: Seance = new Seance()
      seance.titre = c.titre
      seance.jourSemaine = c.jourSemaine
      seance.salle = c.salle
      seance.dateDebut = c.isoDate
      seance.dateFin = c.isoDate
      seance.heureDebut = c.debut
      seance.heureFin = c.fin
      seance.description = c.description || undefined
      seance.coursId = c.coursId || undefined
      seance.enseignantId = c.enseignantId || undefined
      seance.classeGroupeId = c.classeGroupeId || undefined
      this.seanceService.create(seance).subscribe({
        next: () => { ok++; traiter() },
        error: () => { echec++; traiter() },
      })
    }
    traiter()
  }

  hasImportValides(): boolean {
    return this.importCandidates.some((c) => c.valide)
  }

  resetImportPreview(): void {
    this.showImportPreview = false
    this.importCandidates = []
    this.importLoading = false
  }

  private afficherResultat(type: 'success' | 'warning' | 'error', message: string): void {
    this.actionResultType = type
    this.actionResultMessage = message
    this.showActionResult = true
    setTimeout(() => { this.showActionResult = false }, 8000)
  }

  // Modals
  openNouvelleSeanceModal(): void {
    this.showConflits = false
    this.conflits = []
    this.showNouvelleSeanceModal = true
  }

  closeNouvelleSeanceModal(): void {
    this.nouvelleSeanceForm.reset()
    this.nouvelleSeanceForm.get('choisirParmiLesCours')!.setValue(true)
    this.showNouvelleSeanceModal = false
    this.showConflits = false
    this.conflits = []
  }

  openModificationSeanceModal(arg: any): void {
    const seanceId = arg.event.extendedProps['seanceId']
    const etablissementId = Number(arg.event.extendedProps['etablissementId'])

    if (seanceId) {
      if (Number.isSafeInteger(etablissementId) && etablissementId > 0) {
        this.filterSiteId = String(etablissementId)
        this.getClasses()
        this.getSalles()
      }
      this.seanceService.get(seanceId, etablissementId || undefined).subscribe({
        next: (seance) => {
          this.selectedSeance = seance
          this.modificationSeanceForm.get('titre')!.setValue(seance.titre)
          this.modificationSeanceForm.get('jourSemaine')!.setValue(seance.jourSemaine)
          this.modificationSeanceForm.get('salle')!.setValue(seance.salle)
          this.modificationSeanceForm.get('salleDeClasseId')!.setValue(seance.salleDeClasseId || null)
          this.modificationSeanceForm.get('classeGroupeId')!.setValue(
            seance.classeGroupeId || seance.cours?.classeId || seance.cours?.classe?.id || null
          )
          this.modificationSeanceForm.get('dateDebut')!.setValue(seance.dateDebut)
          this.modificationSeanceForm.get('dateFin')!.setValue(seance.dateFin)
          this.modificationSeanceForm.get('heureDebut')!.setValue(seance.heureDebut)
          this.modificationSeanceForm.get('heureFin')!.setValue(seance.heureFin)
          this.modificationSeanceForm.get('description')!.setValue(seance.description)
          this.modificationSeanceForm.get('cours')!.setValue(seance.coursId)
          this.modificationSeanceForm.get('enseignant')!.setValue(seance.enseignantId)

          this.showConflits = false
          this.conflits = []
          this.showModificationSeanceModal = true
          this.synchroniserSalleModification()
        },
        error: (err) => {
          console.log(err)
        }
      })
    }
  }

  closeModificationSeanceModal(): void {
    this.modificationSeanceForm.reset()
    this.modificationSeanceForm.get('choisirParmiLesCours')!.setValue(true)
    this.showModificationSeanceModal = false
    this.showConflits = false
    this.conflits = []
  }

  openSuppressionSeanceModal(arg: any): void {
    const seanceId = arg.event.extendedProps['seanceId']
    const etablissementId = Number(arg.event.extendedProps['etablissementId'])

    if (seanceId) {
      this.seanceService.get(seanceId, etablissementId || undefined).subscribe({
        next: (seance) => {
          this.selectedSeance = seance
          this.showSuppressionSeanceModal = true
        },
        error: (err) => {
          console.log(err)
        }
      })
    }
  }

  closeSuppressionSeanceModal(): void {
    this.showSuppressionSeanceModal = false
  }
}
