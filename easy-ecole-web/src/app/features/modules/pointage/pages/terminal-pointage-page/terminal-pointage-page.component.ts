import { Component, HostListener, NgZone, OnDestroy } from '@angular/core';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Observable, Subscription } from 'rxjs';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import {
  DepartureConfirmation,
  HikvisionTerminalConfig,
  HikvisionTerminalUpdatePayload,
  PointageScanResponse,
  PointageService,
  NavigationProchainCours,
  SeancePointageEndResponse
} from 'src/app/data/modules/inscription/services/pointage.service';
import { Pointage } from 'src/app/data/modules/inscription/models/Pointage.model';
import { AuthService, SiteUtilisateur } from 'src/app/data/modules/auth/services/auth.service';
import { SocketService, TerminalAttendanceEvent } from 'src/app/core/services/socket.service';
import { PointageEcheanceFinanciere, PointageSituationFinanciere } from 'src/app/shared/models/PointageSituationFinanciere.model';
import { RolesUtilisateur } from 'src/app/data/enums/RolesUtilisateur';
import { environment } from 'src/environments/environment';

interface PendingDepartureConfirmation {
  codeQR: string | null;
  userId: string;
  confirmationToken: string;
  heure: string;
  nom: string;
  prenoms: string;
  role: string;
  displayRole: string;
  matricule: string;
  photoUrl: string;
  seancePointage?: NonNullable<TerminalAttendanceEvent['seancePointage']>;
}

interface DepartureResultPopup {
  titre: string;
  cours: string | null;
  nomComplet: string;
  role: string;
  matricule: string;
  photoUrl: string;
  heureArrivee: string;
  heureDepart: string;
  minutesTotales: number | null;
  minutesNormales: number | null;
  minutesSupplementaires: number | null;
}

type TerminalAttendanceFilter = 'personnel' | 'etudiant' | 'tous';

@Component({
  selector: 'app-terminal-pointage-page',
  templateUrl: './terminal-pointage-page.component.html',
  styleUrls: ['./terminal-pointage-page.component.scss']
})
export class TerminalPointagePageComponent extends BaseComponentClass implements OnDestroy {
  static readonly ATTENDANCE_STREAM_FILTER_STORAGE_KEY = 'easyEcole.pointage.terminal.attendanceStreamFilter'
  private static readonly PERSONNEL_ROLES = new Set<string>(
    Object.values(RolesUtilisateur).filter(role =>
      role !== RolesUtilisateur.APPRENANT && role !== RolesUtilisateur.PARENT
    )
  )

  todayPointage: any = null
  loading: boolean = true
  loadError: string = ''
  scanning: boolean = false
  scanProcessing: boolean = false
  scanProcessingMessage: string = ''
  scanMode: 'arrivee' | 'depart' = 'arrivee'
  autoAdvanceMode: boolean = false
  scannedUser: any = null
  private scannedCodeQR: string | null = null
  scanError: string = ''
  scanWarning: string = ''
  scanSuccess: string = ''
  /** Départ personnel en attente de double confirmation (2e scan du jour). */
  departureConfirmation: PendingDepartureConfirmation | null = null
  departureConfirmationSaving: boolean = false
  departureReason: string = ''
  departureReasonError: string = ''
  departureResultPopup: DepartureResultPopup | null = null
  scanTimeout: boolean = false
  selfSuccess: string = ''
  selfError: string = ''
  selfWarning: string = ''
  /** Départ self-service en attente de double confirmation. */
  selfDepartureConfirmation: { confirmationToken: string, heure: string } | null = null
  selfDepartureStep: 'choix' | 'avertissement' = 'choix'
  selfDepartureSaving: boolean = false
  voiceAnnouncementsEnabled: boolean = true
  voiceError: string = ''
  attendanceStreamFilter: TerminalAttendanceFilter = 'tous'
  lastAttendanceName: string = ''
  lastAttendanceRole: string = ''
  lastAttendanceRoleCode: string = ''
  lastAttendanceMatricule: string = ''
  private lastAttendanceEmployeeNoString: string = ''
  lastAttendancePhotoUrl: string = ''
  terminalRefusalDetailsVisible: boolean = false
  terminalRefusalInProgress: boolean = false
  lastAttendanceSituationFinanciere: PointageSituationFinanciere | null = null
  lastAttendanceMode: 'arrivee' | 'depart' | 'passage' | 'refuse' = 'arrivee'
  lastAttendanceEventTime = ''
  lastAttendanceEventDate = ''
  lastAttendanceHeureArrivee = ''
  lastAttendanceHeureDepart = ''
  manualId: string = ''
  showManualInput: boolean = false
  readonly isAdmin: boolean
  terminalConfigOpen = false
  terminalConfigLoading = false
  terminalConfigSaving = false
  terminalConfigError = ''
  terminalConfigSuccess = ''
  terminalSites: SiteUtilisateur[] = []
  hikvisionTerminals: HikvisionTerminalConfig[] = []
  hikvisionTestingId: number | null = null
  /** Id du terminal en cours de suppression ; null = aucune suppression. */
  hikvisionDeletingId: number | null = null
  /** Id du terminal dont le jeton est en cours de renouvellement. */
  hikvisionRotatingId: number | null = null
  /** Jeton en clair affiché une seule fois après création ou rotation. */
  terminalDeviceToken = ''
  terminalDeviceTokenLabel = ''
  terminalDeviceTokenCopied = false
  /** Id du terminal en cours d'édition ; null = formulaire en création. */
  editingTerminalId: number | null = null
  hikvisionDraft = {
    serialNumber: '',
    nom: 'Hikvision MinMoe',
    sourceIp: '',
    port: 80,
    https: false,
    username: '',
    password: '',
    etablissementId: null as number | null,
    population: '' as '' | 'personnel' | 'etudiant'
  }
  torchSupported: boolean = false
  torchOn: boolean = false
  zoomSupported: boolean = false
  zoomMin: number = 1
  zoomMax: number = 1
  zoomStep: number = 0.1
  zoomValue: number = 1
  decoderNatif: boolean = false
  streamRes: string = ''
  private html5QrCode: Html5Qrcode | null = null
  private terminalAttendanceSubscription: Subscription | null = null
  private scanTimer: any = null
  private cameraResumeTimer: any = null
  private departureResultTimer: any = null
  private resumeCameraAfterReaderScan = false
  private static readonly SCAN_TIMEOUT_MS = 30000
  private static readonly CAMERA_RESUME_DELAY_MS = 3000
  private static readonly AUTO_ADVANCE_FEEDBACK_MS = 3000
  private static readonly CACHE_TTL_MS = 60000
  private audioCtx: AudioContext | null = null
  private permanenceAnnouncementTimer: number | null = null
  kioskClock = new Date()
  private kioskClockTimer: number | null = null
  private static lastPermanenceAnnouncementDate: string | null = null

  // Lecteur QR externe « Tovi » (clavier HID) : la carte TAPE les caractères.
  static readonly TOVI_FLUSH_MS = 400
  static readonly TOVI_CHAR_MAX_GAP_MS = 150
  static readonly TOVI_MIN_LENGTH = 4
  private toviBuffer: string = ''
  private toviLastKeyAt: number = 0
  private toviFlushTimer: any = null
  private readonly readerQueue: Array<{ codeQR: string, mode: 'arrivee' | 'depart' }> = []
  private readonly recentReaderScans = new Map<string, number>()
  private readonly pendingTerminalDepartureEvents: TerminalAttendanceEvent[] = []
  private terminalDepartureRequestUserId: string | null = null
  private readerScanInProgress: boolean = false
  private static readonly READER_DUPLICATE_WINDOW_MS = 2500

  readonly PHOTOS_PATH: string = environment.MEDIAS_PATH.AUTH.PHOTOS
  readonly TEACHER_PHOTOS_PATH: string = environment.MEDIAS_PATH.AUTH.PHOTOS_ENSEIGNANTS
  readonly PROFILE_PHOTOS_PATH: string = environment.MEDIAS_PATH.AUTH.PROFILES

  constructor(
    private pointageService: PointageService,
    private authService: AuthService,
    private socketService: SocketService,
    private ngZone: NgZone
  ) {
    super()
    this.isAdmin = this.rolesValue.isAdmin
    this.attendanceStreamFilter = this.loadAttendanceStreamFilter()
    this.loadTodayPointage()
    if (this.isAdmin) this.chargerConfigurationTerminaux()
    this.socketService.connect()
    this.terminalAttendanceSubscription = this.socketService.onTerminalAttendance().subscribe(event => {
      if (this.doitAfficherEvenementTerminal(event)) {
        this.ngZone.run(() => this.afficherPointageHikvision(event))
      }
    })
    this.verifierAnnoncePermanence()
    this.permanenceAnnouncementTimer = window.setInterval(() => this.verifierAnnoncePermanence(), 15000)
    this.kioskClockTimer = window.setInterval(() => {
      this.ngZone.run(() => { this.kioskClock = new Date() })
    }, 1000)
  }

  private chargerConfigurationTerminaux(): void {
    this.terminalConfigLoading = true
    this.terminalConfigError = ''
    this.authService.getSitesMoi().subscribe({
      next: sites => {
        this.terminalSites = sites
        if (!this.hikvisionDraft.etablissementId && sites.length) {
          this.hikvisionDraft.etablissementId = sites[0].id
        }
        this.terminalConfigLoading = false
      },
      error: () => {
        this.terminalConfigError = 'Les sites ne peuvent pas être chargés. Vérifiez votre connexion puis réessayez.'
        this.terminalConfigLoading = false
      }
    })
    this.chargerTerminauxHikvision()
  }

  enregistrerTerminalHikvision(): void {
    this.terminalConfigError = ''
    this.terminalConfigSuccess = ''
    const draft = this.hikvisionDraft
    const etablissementId = Number(draft.etablissementId)
    const editingId = this.editingTerminalId
    const population = draft.population
    // En édition, le mot de passe est facultatif : vide = conserver l'actuel.
    const identifiantsValides = !!draft.username.trim() && (editingId !== null || !!draft.password)
    if (
      !draft.serialNumber.trim() || !draft.nom.trim() ||
      !identifiantsValides ||
      !Number.isSafeInteger(draft.port) || draft.port < 1 || draft.port > 65535 ||
      !Number.isSafeInteger(etablissementId) || etablissementId <= 0 ||
      (population !== 'personnel' && population !== 'etudiant')
    ) {
      this.terminalConfigError = editingId !== null
        ? 'Renseignez le numéro de série, le nom, le port, le compte, le site et le type de comptes. Le mot de passe peut rester vide pour conserver l’actuel.'
        : 'Renseignez le numéro de série, le nom, le port, le compte, le mot de passe, le site et le type de comptes.'
      return
    }

    this.terminalConfigSaving = true

    if (editingId !== null) {
      const payload: HikvisionTerminalUpdatePayload = {
        serialNumber: draft.serialNumber.trim(),
        nom: draft.nom.trim(),
        sourceIp: draft.sourceIp.trim(),
        port: draft.port,
        https: draft.https,
        username: draft.username.trim(),
        etablissementId,
        population
      }
      // Champ omis (et non envoyé vide) : le backend conserve le mot de passe actuel.
      if (draft.password) payload.password = draft.password

      this.pointageService.modifierTerminalHikvision(editingId, payload).subscribe({
        next: updated => {
          this.hikvisionTerminals = this.hikvisionTerminals.map(item => item.id === updated.id ? updated : item)
          this.editingTerminalId = null
          this.reinitialiserBrouillonTerminal()
          this.terminalConfigSuccess = 'Terminal modifié. Les futurs enrôlements respecteront son type de comptes. Les fiches déjà présentes dans la pointeuse ne sont pas supprimées.'
          this.terminalConfigSaving = false
          this.testerTerminalHikvision(updated)
        },
        error: err => {
          this.terminalConfigError = err.error?.message || 'Le terminal Hikvision n’a pas pu être modifié.'
          this.terminalConfigSaving = false
        }
      })
      return
    }

    this.pointageService.creerTerminalHikvision({
      serialNumber: draft.serialNumber.trim(),
      nom: draft.nom.trim(),
      sourceIp: draft.sourceIp.trim(),
      port: draft.port,
      https: draft.https,
      username: draft.username.trim(),
      password: draft.password,
      etablissementId,
      population
    }).subscribe({
      next: terminal => {
        this.hikvisionTerminals = [...this.hikvisionTerminals, terminal]
        this.hikvisionDraft = {
          ...this.hikvisionDraft,
          serialNumber: '',
          sourceIp: '',
          username: '',
          password: '',
          etablissementId,
          population: ''
        }
        this.terminalConfigSuccess = 'Terminal enregistré. Copiez son jeton, puis testez la connexion ISAPI avant le premier pointage.'
        this.terminalConfigSaving = false
        this.afficherJetonTerminal(terminal, terminal.deviceToken)
        this.testerTerminalHikvision(terminal)
      },
      error: err => {
        this.terminalConfigError = err.error?.message || 'Le terminal Hikvision n’a pas pu être enregistré.'
        this.terminalConfigSaving = false
      }
    })
  }

  /** Charge un terminal existant dans le formulaire et bascule en mode édition. */
  modifierTerminalHikvision(terminal: HikvisionTerminalConfig): void {
    this.editingTerminalId = terminal.id
    this.terminalConfigError = ''
    this.terminalConfigSuccess = ''
    this.hikvisionDraft = {
      serialNumber: terminal.serialNumber,
      nom: terminal.nom,
      sourceIp: terminal.sourceIp || '',
      port: terminal.hikvisionPort,
      https: terminal.hikvisionHttps,
      username: terminal.username || '',
      password: '',
      etablissementId: terminal.etablissementId,
      population: terminal.population || 'personnel'
    }
    if (typeof document !== 'undefined') {
      document.querySelector('.pointage-terminal-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }

  annulerModificationTerminal(): void {
    this.editingTerminalId = null
    this.terminalConfigError = ''
    this.terminalConfigSuccess = ''
    this.reinitialiserBrouillonTerminal()
  }

  /** Brouillon vierge : site par défaut = premier site disponible. */
  private reinitialiserBrouillonTerminal(): void {
    this.hikvisionDraft = {
      serialNumber: '',
      nom: 'Hikvision MinMoe',
      sourceIp: '',
      port: 80,
      https: false,
      username: '',
      password: '',
      etablissementId: this.terminalSites.length ? this.terminalSites[0].id : null,
      population: ''
    }
  }

  testerTerminalHikvision(terminal: HikvisionTerminalConfig): void {
    this.terminalConfigError = ''
    this.hikvisionTestingId = terminal.id
    this.pointageService.testerTerminalHikvision(terminal.id).subscribe({
      next: result => {
        this.terminalConfigSuccess = result.message
        this.hikvisionTestingId = null
        this.chargerTerminauxHikvision()
      },
      error: err => {
        this.terminalConfigError = err.error?.message || 'La connexion ISAPI au terminal a échoué.'
        this.hikvisionTestingId = null
      }
    })
  }

  basculerTerminalHikvision(terminal: HikvisionTerminalConfig): void {
    this.terminalConfigError = ''
    this.pointageService.modifierEtatTerminalHikvision(terminal.id, !terminal.actif).subscribe({
      next: updated => {
        this.hikvisionTerminals = this.hikvisionTerminals.map(item => item.id === updated.id ? updated : item)
      },
      error: err => {
        this.terminalConfigError = err.error?.message || 'L’état du terminal Hikvision n’a pas pu être modifié.'
      }
    })
  }

  /**
   * Affiche un jeton en clair : c'est la seule occasion où il est visible,
   * le backend ne conservant que son empreinte SHA-256.
   */
  private afficherJetonTerminal(terminal: HikvisionTerminalConfig, token?: string): void {
    if (!token) return
    this.terminalDeviceToken = token
    this.terminalDeviceTokenLabel = terminal.nom
    this.terminalDeviceTokenCopied = false
  }

  copierJetonTerminal(): void {
    if (!this.terminalDeviceToken || typeof navigator === 'undefined' || !navigator.clipboard) return
    navigator.clipboard.writeText(this.terminalDeviceToken).then(
      () => this.terminalDeviceTokenCopied = true,
      () => this.terminalDeviceTokenCopied = false
    )
  }

  fermerJetonTerminal(): void {
    this.terminalDeviceToken = ''
    this.terminalDeviceTokenLabel = ''
    this.terminalDeviceTokenCopied = false
  }

  /** Renouvelle le jeton : l'ancien est invalidé, le nouveau est affiché une fois. */
  regenererJetonTerminalHikvision(terminal: HikvisionTerminalConfig): void {
    if (this.hikvisionRotatingId !== null) return
    if (typeof window !== 'undefined') {
      const confirme = window.confirm(
        `Renouveler le jeton de « ${terminal.nom} » ?\n\n`
        + 'L’ancien jeton cessera immédiatement de fonctionner : la pointeuse devra être reconfigurée avec le nouveau.'
      )
      if (!confirme) return
    }

    this.terminalConfigError = ''
    this.terminalConfigSuccess = ''
    this.hikvisionRotatingId = terminal.id
    this.pointageService.regenererJetonTerminalHikvision(terminal.id).subscribe({
      next: result => {
        this.hikvisionRotatingId = null
        this.afficherJetonTerminal(terminal, result.deviceToken)
        this.terminalConfigSuccess = 'Nouveau jeton généré. Copiez-le maintenant : il ne sera plus affiché.'
      },
      error: err => {
        this.terminalConfigError = err.error?.message || 'Le jeton du terminal n’a pas pu être renouvelé.'
        this.hikvisionRotatingId = null
      }
    })
  }

  /** Supprime un terminal après confirmation explicite (action définitive). */
  supprimerTerminalHikvision(terminal: HikvisionTerminalConfig): void {
    if (typeof window !== 'undefined') {
      const confirme = window.confirm(
        `Supprimer le terminal « ${terminal.nom} » (n° de série ${terminal.serialNumber}) ?\n\n`
        + 'Cette action est définitive : le terminal devra être réenregistré pour pointer à nouveau.'
      )
      if (!confirme) return
    }

    this.terminalConfigError = ''
    this.terminalConfigSuccess = ''
    this.hikvisionDeletingId = terminal.id

    this.pointageService.supprimerTerminalHikvision(terminal.id).subscribe({
      next: result => {
        this.hikvisionTerminals = this.hikvisionTerminals.filter(item => item.id !== terminal.id)
        if (this.editingTerminalId === terminal.id) {
          // annulerModificationTerminal() réinitialise les messages : on le fait avant le succès.
          this.annulerModificationTerminal()
        }
        this.terminalConfigSuccess = result?.message || 'Terminal supprimé.'
        this.hikvisionDeletingId = null
      },
      error: err => {
        this.terminalConfigError = err.error?.message || 'Le terminal Hikvision n’a pas pu être supprimé.'
        this.hikvisionDeletingId = null
      }
    })
  }

  definirPortHikvision(): void {
    this.hikvisionDraft.port = this.hikvisionDraft.https ? 443 : 80
  }

  private chargerTerminauxHikvision(): void {
    this.pointageService.getTerminauxHikvision().subscribe({
      next: terminals => this.hikvisionTerminals = terminals,
      error: err => {
        this.terminalConfigError = err.error?.message || 'Les terminaux Hikvision n’ont pas pu être chargés.'
      }
    })
  }

  terminalEstEnLigne(terminal: Pick<HikvisionTerminalConfig, 'lastSeenAt'>): boolean {
    return !!terminal.lastSeenAt && Date.now() - new Date(terminal.lastSeenAt).getTime() < 5 * 60 * 1000
  }

  nomSiteTerminal(terminal: Pick<HikvisionTerminalConfig, 'etablissementId'>): string {
    const site = this.terminalSites.find(item => Number(item.id) === Number(terminal.etablissementId))
    return site ? site.nom : `Site ${terminal.etablissementId}`
  }

  get hikvisionStatusLabel(): string {
    if (this.hikvisionTerminals.some(terminal => this.terminalEstEnLigne(terminal))) return 'CONNECTÉ'
    if (this.hikvisionTerminals.some(terminal => terminal.actif)) return 'CONFIGURÉ'
    return 'À CONFIGURER'
  }

  private afficherPointageHikvision(event: TerminalAttendanceEvent): void {
    this.autoAdvanceMode = true
    this.terminalRefusalDetailsVisible = event.mode === 'refuse'
    this.terminalRefusalInProgress = false
    const memePersonneMemeJour = this.lastAttendanceEmployeeNoString === event.employeeNoString
      && this.lastAttendanceEventDate === event.date
    if (!memePersonneMemeJour) {
      this.lastAttendanceHeureArrivee = ''
      this.lastAttendanceHeureDepart = ''
    }
    this.lastAttendanceName = this.formatPersonName(event)
    this.lastAttendanceRole = this.roleLabel(event.role)
    this.lastAttendanceRoleCode = String(event.role || '').toLowerCase()
    this.lastAttendanceEmployeeNoString = event.employeeNoString
    this.lastAttendanceMatricule = this.matriculeEvenement(event)
    this.lastAttendancePhotoUrl = this.buildPhotoUrl(event.photo, event.photoType)
    this.lastAttendanceSituationFinanciere = event.situationFinanciere || null
    this.lastAttendanceMode = event.mode
    this.lastAttendanceEventTime = this.formatHeureCourte(event.time)
    this.lastAttendanceEventDate = event.date
    if (event.mode === 'arrivee') this.lastAttendanceHeureArrivee = this.formatHeureCourte(event.time)
    if (event.mode === 'depart') this.lastAttendanceHeureDepart = this.formatHeureCourte(event.time)
    if (event.heureArrivee) this.lastAttendanceHeureArrivee = this.formatHeureCourte(event.heureArrivee)
    if (event.heureDepart) this.lastAttendanceHeureDepart = this.formatHeureCourte(event.heureDepart)
    if (event.seancePointage) {
      this.lastAttendanceHeureArrivee = this.formatHeureCourte(
        event.seancePointage.heureDebutEffective || event.seancePointage.heureDebutReelle
      )
    }
    if (event.seancePointage?.action === 'debut') this.lastAttendanceHeureDepart = ''
    this.scanError = ''
    this.scanWarning = event.avertissementPaiement || ''

    if (event.mode === 'refuse') {
      this.scanSuccess = ''
      const motifRefus = (event.motifRefus || '').replace(/[’‘]/g, "'").toLowerCase()
      const dossierEnTraitement = motifRefus.includes("aucun dossier d'inscription actif")
        || motifRefus.includes('votre dossier est en cours de traitement')
      this.terminalRefusalInProgress = dossierEnTraitement
      const messageRefus = dossierEnTraitement && this.lastAttendanceName
        ? `Votre dossier est en cours de traitement, ${this.lastAttendanceName}.`
        : event.motifRefus || 'Accès refusé'
      this.scanError = messageRefus
      this.playBeepRefus()
      this.announceAttendance(event, 'refuse', event.time, messageRefus, null, undefined, event.enseignantNonProgramme)
      return
    }

    if (event.seancePointage?.action === 'fin') {
      this.demanderConfirmationDepartTerminal(event)
      return
    }

    if (event.seancePointage) {
      const { action, cours, heureReelle } = event.seancePointage
      this.scanSuccess = `Début du cours « ${cours} » enregistré à ${heureReelle}.`
      this.playBeepSucces()
      this.announceAttendance(event, event.mode, heureReelle, event.avertissementPaiement, null, event.seancePointage)
      return
    }

    if (event.mode === 'passage' && this.isPersonnelRole(event.role)) {
      this.demanderConfirmationDepartTerminal(event)
      return
    }

    if (event.mode === 'depart') {
      this.scanSuccess = `Départ enregistré à ${event.time}`
    } else if (event.mode === 'passage') {
      this.scanSuccess = `Passage enregistré à ${event.time}`
    } else {
      this.scanSuccess = `Arrivée enregistrée à ${event.time}`
    }
    if (event.messagePointage) this.scanSuccess = event.messagePointage
    if (event.erreurDiffusion) this.scanWarning = event.erreurDiffusion
    this.playBeepSucces()
    this.announceAttendance(
      event,
      event.mode,
      event.time,
      event.avertissementPaiement,
      null,
      undefined,
      false,
      undefined,
      event.avertissementRetard
    )
  }

  private matriculeEvenement(event: TerminalAttendanceEvent): string {
    return event.matricule === undefined || event.matricule === null
      ? event.employeeNoString
      : event.matricule
  }

  private isPersonnelRole(role: string | undefined): boolean {
    return !!role && TerminalPointagePageComponent.PERSONNEL_ROLES.has(role.toLowerCase())
  }

  private loadAttendanceStreamFilter(): TerminalAttendanceFilter {
    const savedFilter = localStorage.getItem(TerminalPointagePageComponent.ATTENDANCE_STREAM_FILTER_STORAGE_KEY)
    return savedFilter === 'etudiant' || savedFilter === 'personnel' || savedFilter === 'tous'
      ? savedFilter
      : 'tous'
  }

  persistAttendanceStreamFilter(value: TerminalAttendanceFilter): void {
    if (value !== 'etudiant' && value !== 'personnel' && value !== 'tous') return
    this.attendanceStreamFilter = value
    localStorage.setItem(TerminalPointagePageComponent.ATTENDANCE_STREAM_FILTER_STORAGE_KEY, value)
  }

  private doitAfficherEvenementTerminal(event: TerminalAttendanceEvent): boolean {
    if (this.attendanceStreamFilter === 'tous') return true
    if (this.attendanceStreamFilter === 'etudiant') {
      return String(event.role || '').toLowerCase() === String(RolesUtilisateur.APPRENANT).toLowerCase()
    }
    return this.isPersonnelRole(event.role)
  }

  private demanderConfirmationDepartTerminal(event: TerminalAttendanceEvent): void {
    const userId = String(event.utilisateurId)
    if (
      this.departureConfirmation?.userId === userId ||
      this.terminalDepartureRequestUserId === userId ||
      this.pendingTerminalDepartureEvents.some(item => String(item.utilisateurId) === userId)
    ) {
      return
    }

    if (this.departureConfirmation || this.departureConfirmationSaving || this.departureResultPopup) {
      this.pendingTerminalDepartureEvents.push(event)
      return
    }

    if (event.seancePointage?.action === 'fin') {
      const seancePointage = event.seancePointage
      if (!seancePointage.confirmationToken) {
        this.scanError = 'La confirmation de fin de cours est manquante. Recommencez le pointage.'
        this.playBeepRefus()
        return
      }
      this.departureConfirmation = {
        codeQR: null,
        userId,
        confirmationToken: seancePointage.confirmationToken,
        heure: seancePointage.heureReelle,
        nom: event.nom,
        prenoms: event.prenoms,
        role: event.role,
        displayRole: this.roleLabel(event.role),
        matricule: this.matriculeEvenement(event),
        photoUrl: this.buildPhotoUrl(event.photo, event.photoType),
        seancePointage
      }
      this.departureReason = ''
      this.departureReasonError = ''
      this.departureConfirmationSaving = false
      this.scanSuccess = ''
      const nomComplet = this.formatPersonName(event)
      const heure = this.formatHeureCourte(seancePointage.heureReelle)
      this.speak(
        `Fin du cours ${seancePointage.cours}${heure ? ' à ' + heure : ''}.`
        + ` Voulez-vous confirmer la fin du cours pour ${nomComplet} ?`
      )
      return
    }

    this.terminalDepartureRequestUserId = userId
    this.departureConfirmationSaving = true
    this.pointageService.pointerDepartByScan(userId).subscribe({
      next: response => {
        this.terminalDepartureRequestUserId = null
        this.departureConfirmationSaving = false
        if (!this.isDepartureConfirmation(response)) {
          this.scanWarning = 'Le départ de cette personne n’a pas pu être confirmé.'
          this.traiterProchainDepartTerminal()
          return
        }

        this.departureConfirmation = {
          codeQR: null,
          userId,
          confirmationToken: response.confirmationToken,
          heure: response.heureDepart,
          nom: event.nom,
          prenoms: event.prenoms,
          role: event.role,
          displayRole: this.roleLabel(event.role),
          matricule: this.matriculeEvenement(event),
          photoUrl: this.buildPhotoUrl(event.photo, event.photoType)
        }
        this.departureReason = ''
        this.departureReasonError = ''
        this.scanSuccess = ''
        const nomComplet = this.formatPersonName(event)
        const heure = this.formatHeureCourte(response.heureDepart)
        this.speak(
          `Deuxième pointage détecté. Voulez-vous pointer le départ de ${nomComplet}`
          + `${heure ? ' à ' + heure : ''} ?`
        )
      },
      error: err => {
        this.terminalDepartureRequestUserId = null
        this.departureConfirmationSaving = false
        this.scanError = err.error?.message || 'Impossible de vérifier le départ de cette personne.'
        this.playBeepRefus()
        this.traiterProchainDepartTerminal()
      }
    })
  }

  private traiterProchainDepartTerminal(): void {
    if (this.departureConfirmation || this.departureConfirmationSaving || this.departureResultPopup) return
    const next = this.pendingTerminalDepartureEvents.shift()
    if (next) this.demanderConfirmationDepartTerminal(next)
  }

  ngOnDestroy(): void {
    this.terminalAttendanceSubscription?.unsubscribe()
    if (this.kioskClockTimer !== null) {
      window.clearInterval(this.kioskClockTimer)
    }
    if (this.permanenceAnnouncementTimer !== null) {
      window.clearInterval(this.permanenceAnnouncementTimer)
    }
    this.stopScanner()
    this.clearScanTimer()
    this.clearCameraResumeTimer()
    this.clearDepartureResultTimer()
    this.clearToviFlushTimer()
    if (this.audioCtx) {
      this.audioCtx.close()
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  }

  /* ============================================================
     LECTEUR EXTERNE (Tovi — clavier HID / keyboard-wedge)
     Écoute permanente au niveau document : le scan est reconnu
     quel que soit l'état affiché, sans clic ni souris.
     ============================================================ */

  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(event: KeyboardEvent): void {
    // E4 — ne jamais capturer la frappe saisie dans un champ de formulaire.
    if (this.isEditableTarget(event.target)) return
    // AltGr est requis pour des caractères QR comme `|` sur AZERTY.
    // Les vrais raccourcis Ctrl/Alt/Meta restent ignorés.
    const altGraph = event.getModifierState('AltGraph')
    if (event.metaKey || ((event.ctrlKey || event.altKey) && !altGraph)) return
    // Maintien de touche : ignoré (le lecteur émet une frappe par caractère).
    if (event.repeat) return

    // E2 (a) — fin de scan sur Enter : validation immédiate du buffer.
    if (event.key === 'Enter') {
      if (this.toviBuffer.length > 0) {
        event.preventDefault()
        event.stopPropagation()
      }
      this.flushToviBuffer()
      return
    }

    // Caractères imprimables uniquement (une seule unité) : ignore Tab,
    // Escape, flèches, F1-F12, Shift seul, Backspace, etc.
    if (event.key.length !== 1) return

    const now = Date.now()
    // Cadence lecteur : une pause > 150 ms signale une frappe humaine,
    // le buffer précédent est abandonné.
    if (this.toviBuffer.length > 0
      && now - this.toviLastKeyAt > TerminalPointagePageComponent.TOVI_CHAR_MAX_GAP_MS) {
      this.toviBuffer = ''
    }
    this.toviLastKeyAt = now
    this.toviBuffer += event.key

    // E2 (b) — fin de scan par interruption (~400 ms d'inactivité).
    this.restartToviFlushTimer()
  }

  private isEditableTarget(target: EventTarget | null): boolean {
    const el = target as HTMLElement | null
    if (!el || typeof el.tagName !== 'string') return false
    const tag = el.tagName.toUpperCase()
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
    if (el.isContentEditable) return true
    return typeof el.closest === 'function' && el.closest('[contenteditable]') !== null
  }

  private restartToviFlushTimer(): void {
    this.clearToviFlushTimer()
    this.toviFlushTimer = setTimeout(
      () => this.flushToviBuffer(),
      TerminalPointagePageComponent.TOVI_FLUSH_MS
    )
  }

  private clearToviFlushTimer(): void {
    if (this.toviFlushTimer) {
      clearTimeout(this.toviFlushTimer)
      this.toviFlushTimer = null
    }
  }

  /** Valide le buffer du lecteur puis le vide (E5). */
  private flushToviBuffer(): void {
    const code = this.toviBuffer.trim()
    this.toviBuffer = ''
    this.toviLastKeyAt = 0
    this.clearToviFlushTimer()
    if (code.length < TerminalPointagePageComponent.TOVI_MIN_LENGTH) return
    this.onToviScan(code)
  }

  /**
   * Le lecteur HID ne dépend pas de l'ouverture de la caméra. Chaque code
   * passe par la validation serveur puis par l'API QR qui revalide le jeton
   * avant d'enregistrer le pointage.
   */
  private onToviScan(code: string): void {
    const normalizedCode = code.trim()
    if (normalizedCode.length < TerminalPointagePageComponent.TOVI_MIN_LENGTH) return

    const now = Date.now()
    this.recentReaderScans.forEach((expiresAt, previousCode) => {
      if (expiresAt <= now) this.recentReaderScans.delete(previousCode)
    })
    if ((this.recentReaderScans.get(normalizedCode) || 0) > now) return
    this.recentReaderScans.set(
      normalizedCode,
      now + TerminalPointagePageComponent.READER_DUPLICATE_WINDOW_MS
    )

    this.resetScan()
    this.scannedCodeQR = normalizedCode
    this.autoAdvanceMode = true
    this.scanProcessing = true
    this.scanProcessingMessage = 'Code QR reçu. Vérification de l’identité auprès du serveur…'
    this.readerQueue.push({ codeQR: normalizedCode, mode: this.scanMode })
    this.playBeep()
    void this.stopScanner()
    this.processNextReaderScan()
  }

  private processNextReaderScan(): void {
    if (this.readerScanInProgress) return
    const scan = this.readerQueue.shift()
    if (!scan) {
      this.scanProcessing = false
      this.scanProcessingMessage = ''
      return
    }

    this.readerScanInProgress = true
    this.scanProcessing = true
    this.scanError = ''
    this.scanWarning = ''
    this.scanSuccess = ''
    this.scannedUser = null
    this.lastAttendanceSituationFinanciere = null
    this.pointageService.verifierStatutByQR(scan.codeQR).subscribe({
      next: (res) => {
        this.displayScannedResult(res, false)
        if (!res.utilisateurId || (res.statut === 'rouge' && !res.situationFinanciere)) {
          this.announceAttendance(this.scannedUser || {}, 'refuse', res.heurePassage)
          this.playBeepRefus()
          this.finishReaderScan()
          return
        }

        this.scanProcessingMessage = 'Identité confirmée. Enregistrement du pointage…'
        this.pointageService.pointerParQR(scan.codeQR).subscribe({
          next: (result) => {
            if (this.isDepartureConfirmation(result)) {
              this.presentDepartureConfirmation(scan.codeQR, result, this.scannedUser?.userId)
              this.finishReaderScan()
              return
            }
            const pointage = result.pointage
            this.lastAttendanceName = this.formatPersonName(this.scannedUser)
            this.lastAttendanceRole = this.roleLabel(this.scannedUser?.role)
            this.lastAttendanceRoleCode = String(this.scannedUser?.role || '').toLowerCase()
            this.lastAttendanceMatricule = this.scannedUser?.matricule || ''
            this.lastAttendancePhotoUrl = this.scannedUser?.photoUrl || ''
            this.lastAttendanceSituationFinanciere = result.situationFinanciere || this.scannedUser?.situationFinanciere || null
            this.lastAttendanceMode = result.mode
            const heure = result.heureEvenement || (
              result.mode === 'depart' ? pointage.heureDepart : pointage.heureArrivee
            )
            this.lastAttendanceEventTime = this.formatHeureCourte(heure)
            this.lastAttendanceEventDate = ''
            this.lastAttendanceHeureArrivee = this.formatHeureCourte(pointage.heureArrivee)
            this.lastAttendanceHeureDepart = this.formatHeureCourte(pointage.heureDepart)
            this.scanWarning = result.avertissementPaiement || ''
            if (result.messagePointage && this.scannedUser) {
              this.scannedUser.message = result.messagePointage
            }
            if (result.seancePointage?.action === 'debut') {
              this.lastAttendanceHeureArrivee = this.formatHeureCourte(
                result.seancePointage.heureDebutEffective || result.seancePointage.heureDebutReelle
              )
            }
            this.announceAttendance(
              this.scannedUser,
              result.mode,
              heure || undefined,
              result.avertissementPaiement,
              pointage,
              result.seancePointage,
              false,
              undefined,
              result.avertissementRetard
            )
            this.playBeepSucces()
            this.scanSuccess = result.seancePointage?.action === 'debut'
              ? `Début du cours « ${result.seancePointage.cours} » enregistré à ${this.formatHeureCourte(result.seancePointage.heureReelle)}.`
              : result.mode === 'depart'
              ? 'Départ enregistré à ' + pointage.heureDepart + this.tempsPointageMessage(pointage)
              : (result.mode === 'passage'
                ? (result.messagePointage || `Passage enregistré à ${this.formatHeureCourte(heure)}.`)
                : 'Arrivée enregistrée à ' + pointage.heureArrivee)
            this.scannedUser = null
            this.finishReaderScan()
          },
          error: (err) => {
            this.scannedUser = null
            if (this.isDuplicateAttendanceError(err)) {
              this.scanWarning = err.error?.message || 'Arrivée et départ déjà pointées aujourd’hui. Aucun nouveau pointage n’a été ajouté.'
            } else {
              this.scanError = err.error?.message || 'Le pointage n’a pas pu être enregistré. Réessayez.'
              if (err.error?.code === 'NOT_PROGRAMMED') {
                this.announceAttendance(this.scannedUser || {}, 'refuse', undefined, null, null, undefined, true)
              }
              this.playBeepRefus()
            }
            this.finishReaderScan()
          }
        })
      },
      error: (err) => {
        this.scannedUser = null
        this.scanError = err.error?.message || 'Code QR invalide ou service de pointage indisponible.'
        this.playBeepRefus()
        this.finishReaderScan()
      }
    })
  }

  private finishReaderScan(): void {
    this.readerScanInProgress = false
    if (this.readerQueue.length > 0 && !this.departureConfirmation) {
      this.processNextReaderScan()
    } else {
      this.scanProcessing = false
      this.scanProcessingMessage = ''
      if (this.resumeCameraAfterReaderScan && !this.departureConfirmation && !this.departureResultPopup) {
        this.scheduleCameraResume()
      }
    }
  }

  private scheduleCameraResume(): void {
    this.clearCameraResumeTimer()
    this.cameraResumeTimer = setTimeout(() => {
      this.cameraResumeTimer = null
      this.resumeCameraAfterReaderScan = false
      void this.startScanner(this.scanMode)
    }, TerminalPointagePageComponent.CAMERA_RESUME_DELAY_MS)
  }

  private clearCameraResumeTimer(): void {
    if (this.cameraResumeTimer) {
      clearTimeout(this.cameraResumeTimer)
      this.cameraResumeTimer = null
    }
  }

  private clearDepartureResultTimer(): void {
    if (this.departureResultTimer) {
      clearTimeout(this.departureResultTimer)
      this.departureResultTimer = null
    }
  }

  private playBeep(): void {
    try {
      if (!this.audioCtx) {
        this.audioCtx = new AudioContext()
      }
      const osc = this.audioCtx.createOscillator()
      const gain = this.audioCtx.createGain()
      osc.connect(gain)
      gain.connect(this.audioCtx.destination)
      osc.type = 'sine'
      osc.frequency.value = 1200
      gain.gain.setValueAtTime(0.3, this.audioCtx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.15)
      osc.start()
      osc.stop(this.audioCtx.currentTime + 0.15)
    } catch {}
    try {
      navigator.vibrate(150)
    } catch {}
  }

  private playTone(startTime: number, frequency: number, duration: number): void {
    const audioCtx = this.audioCtx
    if (!audioCtx) return
    const osc = audioCtx.createOscillator()
    const gain = audioCtx.createGain()
    osc.connect(gain)
    gain.connect(audioCtx.destination)
    osc.type = 'sine'
    osc.frequency.value = frequency
    gain.gain.setValueAtTime(0.3, startTime)
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration)
    osc.start(startTime)
    osc.stop(startTime + duration)
  }

  /** Succès : 2 bips brefs aigus (1568 Hz / G6) */
  private playBeepSucces(): void {
    try {
      if (!this.audioCtx) {
        this.audioCtx = new AudioContext()
      }
      const now = this.audioCtx.currentTime
      this.playTone(now, 1568, 0.09)
      this.playTone(now + 0.12, 1568, 0.09)
    } catch {}
    try {
      navigator.vibrate(150)
    } catch {}
  }

  /** Refus / erreur : double-bip grave (2 x 392 Hz / G4, ~0,15 s, espacés ~0,12 s) */
  private playBeepRefus(): void {
    try {
      if (!this.audioCtx) {
        this.audioCtx = new AudioContext()
      }
      const now = this.audioCtx.currentTime
      this.playTone(now, 392, 0.15)
      this.playTone(now + 0.27, 392, 0.15)
    } catch {}
    try {
      navigator.vibrate([150, 60, 150])
    } catch {}
  }

  private getCacheKey(codeQR: string): string {
    return 'scan_cache_' + codeQR
  }

  private getCachedResult(codeQR: string): any {
    try {
      const raw = sessionStorage.getItem(this.getCacheKey(codeQR))
      if (!raw) return null
      const data = JSON.parse(raw)
      if (Date.now() - data.timestamp < TerminalPointagePageComponent.CACHE_TTL_MS) {
        return data.result
      }
      sessionStorage.removeItem(this.getCacheKey(codeQR))
    } catch {}
    return null
  }

  private setCachedResult(codeQR: string, result: any): void {
    try {
      sessionStorage.setItem(this.getCacheKey(codeQR), JSON.stringify({
        result,
        timestamp: Date.now()
      }))
    } catch {}
  }

  private clearScanTimer(): void {
    if (this.scanTimer) {
      clearTimeout(this.scanTimer)
      this.scanTimer = null
    }
  }

  private loadTodayPointage(): void {
    this.loading = true
    this.loadError = ''
    this.pointageService.getToday().subscribe({
      next: (res) => {
        this.todayPointage = res
        this.loading = false
      },
      error: () => {
        this.loading = false
        this.loadError = 'Impossible de récupérer votre pointage. Réessayez.'
      }
    })
  }

  retryLoadTodayPointage(): void {
    this.loadTodayPointage()
  }

  pointerArrivee(): void {
    this.pointageService.pointerArrivee().subscribe({
      next: (res) => {
        this.todayPointage = res
        this.selfSuccess = 'Arrivée pointée à ' + res.heureArrivee
        this.playBeepSucces()
        setTimeout(() => this.selfSuccess = '', 4000)
      },
      error: (err) => {
        this.selfError = err.error?.message || 'Erreur lors du pointage'
        this.playBeepRefus()
        setTimeout(() => this.selfError = '', 4000)
      }
    })
  }

  pointerDepart(): void {
    this.selfWarning = ''
    this.pointageService.pointerDepart().subscribe({
      next: (res) => {
        if (this.isDepartureConfirmation(res)) {
          this.selfDepartureConfirmation = { confirmationToken: res.confirmationToken, heure: res.heureDepart }
          this.selfDepartureStep = 'choix'
          this.selfDepartureSaving = false
          this.selfSuccess = ''
          return
        }
        this.todayPointage = res
        this.selfSuccess = 'Départ pointé à ' + res.heureDepart
          + this.tempsPointageMessage(res)
        this.afficherResultatDepart(res, BaseComponentClass.utilisateur)
        this.playBeepSucces()
        this.announceAttendance(BaseComponentClass.utilisateur, 'depart', res.heureDepart, null, res)
        setTimeout(() => this.selfSuccess = '', 4000)
      },
      error: (err) => {
        this.selfError = err.error?.message || 'Erreur lors du pointage'
        this.playBeepRefus()
        setTimeout(() => this.selfError = '', 4000)
      }
    })
  }

  get utilisateurCourantLabel(): string {
    const utilisateur = BaseComponentClass.utilisateur
    return this.formatPersonName({ nom: utilisateur?.nom, prenoms: utilisateur?.prenoms })
  }

  get estDernierPointageEtudiant(): boolean {
    return this.lastAttendanceRoleCode.toLowerCase() === String(RolesUtilisateur.APPRENANT).toLowerCase()
  }

  get statutFinancierDernierPointage(): 'non-a-jour' | 'a-jour' | 'solde' {
    const situation = this.lastAttendanceSituationFinanciere
    if (!situation) return 'non-a-jour'
    if (situation.statutPointage === 'bleu') return 'solde'
    if (situation.statutPointage === 'rouge') return 'non-a-jour'
    if (situation.statutPointage === 'vert') return 'a-jour'
    if (situation.sommeGlobale > 0 && situation.resteAPayer <= 0) return 'solde'
    return situation.estAJour ? 'a-jour' : 'non-a-jour'
  }

  get libelleStatutFinancierDernierPointage(): string {
    if (this.statutFinancierDernierPointage === 'solde') return 'Soldé'
    return this.statutFinancierDernierPointage === 'a-jour' ? 'À jour' : 'Non à jour'
  }

  get dureeDernierPointagePersonnel(): string {
    if (!this.lastAttendanceHeureArrivee) return '—'
    if (!this.lastAttendanceHeureDepart) return 'En cours'
    const durees = this.calculerDureesPointage({
      heureArrivee: this.lastAttendanceHeureArrivee,
      heureDepart: this.lastAttendanceHeureDepart
    })
    return durees
      ? this.formaterDuree(durees.minutesNormales + durees.minutesSupplementaires)
      : 'Indisponible'
  }

  demanderConfirmationDepartPerso(): void {
    if (!this.selfDepartureConfirmation) return
    this.selfDepartureStep = 'avertissement'
  }

  annulerConfirmationDepartPerso(): void {
    this.selfDepartureConfirmation = null
    this.selfDepartureStep = 'choix'
    this.selfDepartureSaving = false
    this.selfWarning = 'Départ annulé. Aucun enregistrement n’a été effectué.'
    setTimeout(() => this.selfWarning = '', 4000)
  }

  confirmerDepartPerso(): void {
    const pending = this.selfDepartureConfirmation
    if (!pending || this.selfDepartureSaving) return
    this.selfDepartureSaving = true
    this.pointageService.pointerDepart(pending.confirmationToken).subscribe({
      next: (res) => {
        this.selfDepartureSaving = false
        if (this.isDepartureConfirmation(res)) {
          this.selfDepartureConfirmation = { confirmationToken: res.confirmationToken, heure: res.heureDepart }
          this.selfDepartureStep = 'choix'
          this.selfWarning = 'La confirmation a expiré. Recommencez le pointage du départ.'
          return
        }
        this.todayPointage = res
        this.selfDepartureConfirmation = null
        this.selfDepartureStep = 'choix'
        this.selfSuccess = 'Départ enregistré à ' + res.heureDepart
          + this.tempsPointageMessage(res)
        this.afficherResultatDepart(res, BaseComponentClass.utilisateur)
        this.playBeepSucces()
        this.announceAttendance(BaseComponentClass.utilisateur, 'depart', res.heureDepart, null, res)
        setTimeout(() => this.selfSuccess = '', 4000)
      },
      error: (err) => {
        this.selfDepartureSaving = false
        this.selfDepartureConfirmation = null
        this.selfDepartureStep = 'choix'
        this.selfError = err.error?.message || 'Le départ n’a pas pu être enregistré. Réessayez.'
        this.playBeepRefus()
        setTimeout(() => this.selfError = '', 4000)
      }
    })
  }

  async startScanner(mode: 'arrivee' | 'depart'): Promise<void> {
    this.clearCameraResumeTimer()
    this.clearDepartureResultTimer()
    this.resumeCameraAfterReaderScan = false
    this.scanMode = mode
    this.autoAdvanceMode = false
    this.scannedUser = null
    this.scannedCodeQR = null
    this.scanError = ''
    this.scanWarning = ''
    this.scanSuccess = ''
    this.scanTimeout = false
    this.showManualInput = false
    await this.stopScanner()
    this.scanning = true

    // Laisse Angular afficher le <div id="qr-reader-pointage"> (ngIf)
    // avant d'y attacher le lecteur, sinon l'élément n'existe pas encore.
    await new Promise((resolve) => setTimeout(resolve, 60))
    if (!document.getElementById('qr-reader-pointage')) {
      this.scanError = 'Zone de scan introuvable, réessayez'
      this.scanning = false
      return
    }

    this.clearScanTimer()
    this.scanTimer = setTimeout(() => {
      void this.stopScanner()
      this.scanTimeout = true
    }, TerminalPointagePageComponent.SCAN_TIMEOUT_MS)

    try {
      this.html5QrCode = new Html5Qrcode('qr-reader-pointage', { verbose: false })
    } catch {
      this.clearScanTimer()
      this.scanError = 'Initialisation du scanner impossible'
      this.scanning = false
      return
    }

    // Choix de la caméra : arrière si disponible, sinon la première.
    // `facingMode: environment` seul échoue sur les PC (une seule webcam
    // frontale) ou ouvre un flux basse résolution qui ne décode jamais.
    let cameraConfig: any = { facingMode: 'environment' }
    try {
      const cameras = await Html5Qrcode.getCameras()
      if (!cameras || cameras.length === 0) {
        throw new Error('no-camera')
      }
      const back = cameras.find((c) => /back|rear|environment|arrière/i.test(c.label))
      cameraConfig = { deviceId: { exact: (back || cameras[0]).id } }
    } catch {
      // getCameras peut échouer sans permission : on garde facingMode,
      // le navigateur demandera l'autorisation au start().
    }

    const qrboxFn = (w: number, h: number) => {
      // Grande boîte (85 % du viseur) : les QR denses CARTE|v=1|…
      // (~110 caractères) exigent beaucoup de pixels pour se décoder.
      const s = Math.floor(Math.min(w, h) * 0.85)
      const size = Math.max(200, Math.min(480, s))
      return { width: size, height: size }
    }
    const startWith = (cam: any, cfg: any) => this.html5QrCode!.start(
      cam,
      cfg,
      (decodedText) => this.onScanSuccess(decodedText),
      () => { /* pas de QR dans cette frame : normal, on ignore */ }
    )
    try {
      try {
        await startWith(cameraConfig, {
          // 30 tentatives/seconde : un QR flou sur une frame peut être
          // net sur la suivante (micro-mouvements de la main).
          fps: 30,
          qrbox: qrboxFn,
          aspectRatio: 1.0,
          // Flux HD : sans pixels, aucun décodeur ne lit un QR dense.
          videoConstraints: {
            width: { ideal: 1920 },
            height: { ideal: 1080 },
            focusMode: 'continuous'
          },
          disableFlip: false,
          rememberLastUsedCamera: true,
          formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
          experimentalFeatures: { useBarCodeDetectorIfSupported: true },
          verbose: false
        } as any)
      } catch (firstErr: any) {
        // Certaines webcams/Edge rejettent les contraintes HD (Overconstrained)
        // : on relance en mode simple, le navigateur choisit son flux natif.
        const retriable = ['OverconstrainedError', 'NotFoundError', 'NotReadableError'].includes(firstErr?.name)
          || /overconstrained|not found|constraint/i.test(firstErr?.message || '')
        if (!retriable) throw firstErr
        console.warn('[Pointage] contraintes HD rejetées, relance en mode simple', firstErr)
        await startWith({ facingMode: 'environment' }, {
          fps: 20,
          qrbox: qrboxFn,
          disableFlip: false,
          formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
          experimentalFeatures: { useBarCodeDetectorIfSupported: true },
          verbose: false
        } as any)
      }
      // Diagnostic : moteur utilisé + résolution réelle du flux.
      // Si le flux reste en 640x480 malgré la demande HD, aucun QR dense
      // ne passera : il faudra forcer la HD ou changer de capteur.
      this.decoderNatif = 'BarcodeDetector' in window
      try {
        const settings: any = this.html5QrCode.getRunningTrackSettings?.()
        if (settings?.width && settings?.height) {
          this.streamRes = settings.width + 'x' + settings.height
        }
      } catch { /* ignore */ }
      // Autofocus + exposition en continu : indispensable, une mise au point
      // figée sur l'infini rend tout QR flou de près. Non bloquant.
      try {
        await this.html5QrCode.applyVideoConstraints({
          advanced: [{ focusMode: 'continuous', exposureMode: 'continuous' }]
        } as any)
      } catch { /* capteur sans contrôle */ }
      try {
        const camCaps: any = this.html5QrCode.getRunningTrackCameraCapabilities?.()
        try {
          const zoom = camCaps?.zoomFeature?.()
          if (zoom?.isSupported?.()) {
            this.zoomMin = zoom.min()
            this.zoomMax = zoom.max()
            this.zoomStep = zoom.step() || 0.1
            this.zoomValue = this.zoomMin
            this.zoomSupported = this.zoomMax > this.zoomMin
          }
        } catch { /* zoom indisponible */ }
        try {
          this.torchSupported = camCaps?.torchFeature?.()?.isSupported?.() === true
        } catch {
          this.torchSupported = false
        }
        if (!this.torchSupported) {
          try {
            const caps: any = this.html5QrCode.getRunningTrackCapabilities?.() || {}
            this.torchSupported = caps?.torch === true
          } catch {
            this.torchSupported = false
          }
        }
      } catch {
        this.torchSupported = false
        this.zoomSupported = false
      }
    } catch (err: any) {
      this.clearScanTimer()
      this.scanning = false
      console.error('[Pointage] démarrage caméra impossible', err)
      const name: string = err?.name || ''
      const msg: string = err?.message || ''
      if (name === 'NotAllowedError' || /permission|denied/i.test(msg)) {
        this.scanError = 'Caméra refusée : autorisez l\'accès dans le navigateur (icône caméra dans la barre d\'adresse)'
      } else if (name === 'NotFoundError' || /no-camera/i.test(msg)) {
        this.scanError = 'Aucune caméra détectée sur cet appareil'
      } else if (name === 'NotReadableError' || /busy|in use/i.test(msg)) {
        this.scanError = 'Caméra déjà utilisée par une autre application (visio, Teams…) : fermez-la puis réessayez'
      } else if (name === 'OverconstrainedError' || /overconstrained/i.test(msg)) {
        this.scanError = 'Caméra incompatible avec ce mode : réessayez, le navigateur choisira un autre capteur'
      } else {
        this.scanError = 'Impossible de démarrer la caméra' + (msg ? ' : ' + msg : '')
      }
      try {
        await this.html5QrCode?.clear()
      } catch { /* ignore */ }
      this.html5QrCode = null
    }
  }

  /** Allume/éteint la lampe du téléphone (salles sombres, QR peu contrastés). */
  async toggleTorch(): Promise<void> {
    if (!this.html5QrCode || !this.torchSupported) return
    this.torchOn = !this.torchOn
    try {
      await this.html5QrCode.applyVideoConstraints({ advanced: [{ torch: this.torchOn }] } as any)
    } catch {
      this.torchOn = !this.torchOn
    }
  }

  /** Zoom optique/numérique sur le QR (petits codes imprimés). */
  async setZoom(v: number): Promise<void> {
    if (!this.html5QrCode) return
    this.zoomValue = Number(v)
    try {
      await this.html5QrCode.applyVideoConstraints({ advanced: [{ zoom: this.zoomValue }] } as any)
    } catch { /* capteur sans zoom */ }
  }

  async stopScanner(): Promise<void> {
    this.clearScanTimer()
    this.torchOn = false
    this.torchSupported = false
    this.zoomSupported = false
    this.zoomValue = this.zoomMin
    this.streamRes = ''
    if (this.html5QrCode) {
      const reader = this.html5QrCode
      this.html5QrCode = null
      try {
        await reader.stop()
      } catch { /* déjà arrêté ou jamais démarré */ }
      try {
        await reader.clear()
      } catch { /* ignore */ }
    }
    this.scanning = false
  }

  /** Secours : décoder un QR depuis une photo (diagnostique caméra vs décodeur). */
  async scannerDepuisImage(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    const file = input?.files?.[0]
    input.value = ''
    if (!file) return
    this.scanError = ''
    this.scanWarning = ''
    const reader = new Html5Qrcode('qr-reader-pointage')
    try {
      const decoded = await reader.scanFile(file, false)
      this.onScanSuccess(decoded)
    } catch {
      this.scanError = 'QR illisible sur cette image : rapprochez-vous, éclairez le code et évitez les reflets'
    } finally {
      try {
        await reader.clear()
      } catch { /* ignore */ }
    }
  }

  private onScanSuccess(decodedText: string): void {
    this.resumeCameraAfterReaderScan = true
    this.onToviScan(decodedText)
  }

  private displayScannedResult(res: any, playFeedback: boolean = true): void {
    const statutSituation = res.situationFinanciere?.statutPointage
    const statut = res.statut === 'rouge' || statutSituation === 'rouge'
      ? 'rouge'
      : res.statut === 'bleu' || statutSituation === 'bleu'
        ? 'bleu'
        : 'vert'
    const autorise = Boolean(res.utilisateurId) && (statut !== 'rouge' || Boolean(res.situationFinanciere))
    if (playFeedback && !autorise) {
      this.playBeepRefus()
    } else if (playFeedback) {
      // Bip : 1 si à jour, 2 si pas à jour
      const estAJour = res.situationFinanciere?.estAJour !== false
      if (estAJour) {
        this.playBeepSucces()
      } else {
        this.playBeepRefus()
      }
    }
    this.scannedUser = {
      userId: res.utilisateurId,
      matricule: res.matricule || '',
      nom: res.nom || 'Inconnu',
      prenoms: res.prenoms || '',
      role: res.role || 'apprenant',
      statut,
      message: res.messagePointage || res.message || res.situationFinanciere?.messagePointage || (autorise ? 'Accès autorisé' : 'Accès refusé'),
      avertissementPaiement: res.avertissementPaiement || '',
      photo: res.photo || '',
      photoUrl: this.buildPhotoUrl(res.photo, res.photoType),
      situationFinanciere: res.situationFinanciere || null,
      diffusionId: res.diffusionId || null,
      erreurDiffusion: res.erreurDiffusion || null
    }
  }

  private buildPhotoUrl(photo?: string | null, photoType?: string): string {
    if (!photo) return ''
    const photoBase = photoType === 'legacy-apprenant'
      ? `${environment.API_BASE_URL.replace(/\/$/, '')}/media/photos/legacy-apprenants/`
      : photoType === 'enseignant'
        ? this.TEACHER_PHOTOS_PATH
        : photoType === 'profile'
          ? this.PROFILE_PHOTOS_PATH
          : this.PHOTOS_PATH
    return photoBase + encodeURIComponent(photo)
  }

  photoPointageIndisponible(): void {
    this.lastAttendancePhotoUrl = ''
  }

  photoIndisponible(): void {
    if (this.scannedUser) this.scannedUser.photoUrl = ''
  }

  verifierParIdManuel(): void {
    if (!this.manualId.trim()) return
    this.scannedCodeQR = null
    this.verifierStatut(this.manualId.trim())
    this.showManualInput = false
  }

  private verifierStatut(codeQR: string): void {
    this.terminalRefusalDetailsVisible = false
    this.scannedUser = null
    this.lastAttendanceSituationFinanciere = null
    this.scanError = ''
    this.scanWarning = ''
    this.scanSuccess = ''
    this.pointageService.verifierStatutByQR(codeQR).subscribe({
      next: (res) => {
        this.setCachedResult(codeQR, res)
        this.displayScannedResult(res)
      },
      error: (err) => {
        this.scanError = err.error?.message || 'Utilisateur non trouvé'
        this.playBeepRefus()
      }
    })
  }

  pointerScannedUser(mode: 'arrivee' | 'depart'): void {
    if (!this.scannedUser?.userId) return
    const codeQR = this.scannedCodeQR
    const request$: Observable<PointageScanResponse | Pointage> = codeQR
      ? this.pointageService.pointerParQR(codeQR)
      : mode === 'arrivee'
        ? this.pointageService.pointerArriveeByScan(this.scannedUser.userId)
        : this.pointageService.pointerDepartByScan(this.scannedUser.userId)

    request$.subscribe({
      next: (response) => {
        if (this.isDepartureConfirmation(response)) {
          this.presentDepartureConfirmation(codeQR, response, this.scannedUser?.userId)
          return
        }
        const pointage = this.extractPointage(response)
        const actualMode: 'arrivee' | 'depart' | 'passage' = codeQR
          ? (response as { mode: 'arrivee' | 'depart' | 'passage' }).mode
          : mode
        this.lastAttendanceName = this.formatPersonName(this.scannedUser)
        this.lastAttendanceRole = this.roleLabel(this.scannedUser?.role)
        this.lastAttendanceRoleCode = String(this.scannedUser?.role || '').toLowerCase()
        this.lastAttendanceMatricule = this.scannedUser?.matricule || ''
        this.lastAttendancePhotoUrl = this.scannedUser?.photoUrl || ''
        this.lastAttendanceSituationFinanciere = 'situationFinanciere' in response
          ? response.situationFinanciere || null
          : this.scannedUser?.situationFinanciere || null
        this.lastAttendanceMode = actualMode
        const heureEvenement = 'heureEvenement' in response && typeof response.heureEvenement === 'string'
          ? response.heureEvenement
          : ''
        const heure = heureEvenement
          || (actualMode === 'depart' ? pointage.heureDepart : pointage.heureArrivee)
        this.lastAttendanceEventTime = this.formatHeureCourte(heure)
        this.lastAttendanceEventDate = ''
        this.lastAttendanceHeureArrivee = this.formatHeureCourte(pointage.heureArrivee)
        this.lastAttendanceHeureDepart = this.formatHeureCourte(pointage.heureDepart)
        const avertissementPaiement = 'avertissementPaiement' in response ? response.avertissementPaiement : null
        this.scanWarning = avertissementPaiement || ''
        if (('diffusionId' in response || 'erreurDiffusion' in response) && this.scannedUser) {
          this.scannedUser.diffusionId = response.diffusionId || null
          this.scannedUser.message = response.messagePointage || null
          this.scannedUser.erreurDiffusion = response.erreurDiffusion || null
          if (response.erreurDiffusion) this.scanWarning = response.erreurDiffusion
        } else if ('messagePointage' in response && response.messagePointage && this.scannedUser) {
          this.scannedUser.message = response.messagePointage
        }
        const seancePointage = 'seancePointage' in response ? response.seancePointage : undefined
        const avertissementRetard = 'avertissementRetard' in response ? response.avertissementRetard : null
        if (seancePointage?.action === 'debut') {
          this.lastAttendanceHeureArrivee = this.formatHeureCourte(
            seancePointage.heureDebutEffective || seancePointage.heureDebutReelle
          )
        }
        this.announceAttendance(
          this.scannedUser,
          actualMode,
          heure || undefined,
          avertissementPaiement,
          pointage,
          seancePointage,
          false,
          undefined,
          avertissementRetard
        )
        this.playBeepSucces()
        this.scanSuccess = seancePointage?.action === 'debut'
          ? `Début du cours « ${seancePointage.cours} » enregistré à ${this.formatHeureCourte(seancePointage.heureReelle)}.`
          : actualMode === 'depart'
          ? 'Départ pointé à ' + pointage.heureDepart + this.tempsPointageMessage(pointage)
          : (actualMode === 'passage'
            ? (('messagePointage' in response && response.messagePointage) || `Passage enregistré à ${this.formatHeureCourte(heure)}.`)
            : 'Arrivée pointée à ' + pointage.heureArrivee)
        this.scannedUser = null
        this.scannedCodeQR = null
        if (this.autoAdvanceMode) setTimeout(() => this.scanSuccess = '', 4000)
      },
      error: (err) => {
        if (this.isDuplicateAttendanceError(err)) {
          this.scanWarning = err.error?.message || (mode === 'arrivee'
            ? 'Arrivée déjà pointée aujourd\'hui'
            : 'Départ déjà pointé aujourd\'hui')
        } else {
          this.scanError = err.error?.message || 'Erreur lors du pointage'
          if (err.error?.code === 'NOT_PROGRAMMED') {
            this.announceAttendance(this.scannedUser || {}, 'refuse', undefined, null, null, undefined, true)
          }
          this.playBeepRefus()
        }
        this.scannedUser = null
        this.scannedCodeQR = null
        setTimeout(() => {
          this.scanError = ''
          this.scanWarning = ''
        }, 4000)
      }
    })
  }

  private isDepartureConfirmation(
    response: Pointage | PointageScanResponse | SeancePointageEndResponse
  ): response is DepartureConfirmation {
    return (response as DepartureConfirmation)?.requiresConfirmation === true
  }

  private extractPointage(response: Pointage | PointageScanResponse | SeancePointageEndResponse): Pointage {
    const wrapped = response as { pointage?: Pointage }
    return wrapped.pointage ?? (response as Pointage)
  }

  private extraireNavigationCours(
    response: Pointage | PointageScanResponse | SeancePointageEndResponse
  ): NavigationProchainCours | undefined {
    const navigationCours = (response as SeancePointageEndResponse).navigationCours
    return navigationCours && typeof navigationCours.siteActuel === 'string'
      ? navigationCours
      : undefined
  }

  /**
   * Le serveur demande une confirmation : le départ du personnel n'est pas
   * encore enregistré. On fige l'identité affichée puis on attend le choix
   * de l'opérateur (Enregistrer / Annuler).
   */
  private presentDepartureConfirmation(
    codeQR: string | null,
    confirmation: DepartureConfirmation,
    userId: string | number | undefined
  ): void {
    this.departureConfirmation = {
      codeQR,
      userId: String(confirmation.utilisateurId ?? userId ?? ''),
      confirmationToken: confirmation.confirmationToken,
      heure: confirmation.heureDepart,
      nom: this.scannedUser?.nom || '',
      prenoms: this.scannedUser?.prenoms || '',
      role: this.scannedUser?.role || '',
      displayRole: this.roleLabel(this.scannedUser?.role),
      matricule: this.scannedUser?.matricule || '',
      photoUrl: this.scannedUser?.photoUrl || '',
      seancePointage: confirmation.seancePointage
    }
    this.departureConfirmationSaving = false
    this.scanError = ''
    this.scanWarning = ''
    this.scanSuccess = ''
    const nomComplet = this.formatPersonName(this.departureConfirmation)
    const heure = this.formatHeureCourte(this.departureConfirmation.heure)
    if (confirmation.seancePointage) {
      this.speak(
        `Fin du cours ${confirmation.seancePointage.cours}${heure ? ' à ' + heure : ''}.`
        + ` Voulez-vous confirmer la fin du cours pour ${nomComplet} ?`
      )
    } else {
      this.speak(
        `Deuxième pointage détecté. Voulez-vous pointer le départ de ${nomComplet}`
        + `${heure ? ' à ' + heure : ''} ?`
      )
    }
    this.scannedUser = null
  }

  /** « Annuler » : aucun départ n'est enregistré. */
  annulerConfirmationDepart(): void {
    this.departureConfirmation = null
    this.departureConfirmationSaving = false
    this.departureReason = ''
    this.departureReasonError = ''
    this.resetScan()
    this.resumeReaderQueue()
    this.traiterProchainDepartTerminal()
  }

  /** « Oui » : enregistre le départ définitivement avec le jeton signé. */
  confirmerDepart(): void {
    const pending = this.departureConfirmation
    if (!pending || this.departureConfirmationSaving) return
    const motifDepart = this.departureReason.trim()
    if (this.estDepartAnticipeEnAttente() && !motifDepart) {
      this.departureReasonError = 'Veuillez indiquer le motif du départ anticipé.'
      return
    }
    if (motifDepart.length > 500) {
      this.departureReasonError = 'Le motif ne peut pas dépasser 500 caractères.'
      return
    }
    this.departureReasonError = ''
    this.departureConfirmationSaving = true
    const request$: Observable<Pointage | PointageScanResponse | SeancePointageEndResponse> = pending.seancePointage
      ? this.pointageService.pointerFinCoursByScan(pending.confirmationToken, motifDepart || undefined)
      : pending.codeQR
        ? this.pointageService.pointerParQR(pending.codeQR, pending.confirmationToken)
        : this.pointageService.pointerDepartByScan(pending.userId, pending.confirmationToken)
    request$.subscribe({
      next: (response) => {
        this.departureConfirmationSaving = false
        if (this.isDepartureConfirmation(response)) {
          this.departureConfirmation = {
            ...pending,
            confirmationToken: response.confirmationToken,
            heure: response.heureDepart
          }
          this.scanError = 'La confirmation a expiré. Recommencez l’enregistrement du départ.'
          this.playBeepRefus()
          return
        }
        const pointage = this.extractPointage(response)
        const personne = {
          nom: pending.nom,
          prenoms: pending.prenoms,
          role: pending.role,
          matricule: pending.matricule,
          photoUrl: pending.photoUrl
        }
        const heure = pointage.heureDepart || pending.heure
        this.lastAttendanceName = this.formatPersonName(personne)
        this.lastAttendanceRole = this.roleLabel(pending.role)
        this.lastAttendanceRoleCode = String(pending.role || '').toLowerCase()
        this.lastAttendanceMatricule = pending.matricule
        this.lastAttendancePhotoUrl = pending.photoUrl
        this.lastAttendanceMode = 'depart'
        this.lastAttendanceEventTime = this.formatHeureCourte(heure)
        this.lastAttendanceHeureArrivee = this.formatHeureCourte(
          pending.seancePointage?.heureDebutEffective || pointage.heureArrivee
        )
        this.lastAttendanceHeureDepart = this.formatHeureCourte(pointage.heureDepart || heure)
        const navigationCours = this.extraireNavigationCours(response)
        this.announceAttendance(personne, 'depart', heure, null, pointage, pending.seancePointage, false, navigationCours)
        this.playBeepSucces()
        this.scanSuccess = pending.seancePointage
          ? `Fin du cours « ${pending.seancePointage.cours} » enregistrée à ${heure}.`
          : 'Départ enregistré à ' + heure + this.tempsPointageMessage(pointage)
        this.afficherResultatDepart(pointage, personne, pending.seancePointage)
        this.departureConfirmation = null
        this.departureReason = ''
        this.departureReasonError = ''
        this.scannedUser = null
        this.scannedCodeQR = null
        this.resumeReaderQueue()
        this.traiterProchainDepartTerminal()
      },
      error: (err) => {
        this.departureConfirmationSaving = false
        this.departureConfirmation = null
        this.departureReason = ''
        this.departureReasonError = ''
        this.scanError = err.error?.message || 'Le départ n’a pas pu être enregistré. Réessayez.'
        this.speak(this.scanError)
        this.playBeepRefus()
        this.resumeReaderQueue()
        this.traiterProchainDepartTerminal()
      }
    })
  }

  fermerResultatDepart(): void {
    this.clearDepartureResultTimer()
    const autoAdvanceMode = this.autoAdvanceMode
    const resumeCamera = this.resumeCameraAfterReaderScan
    this.departureResultPopup = null
    this.resetScan()
    this.autoAdvanceMode = autoAdvanceMode
    if (resumeCamera) this.scheduleCameraResume()
    this.traiterProchainDepartTerminal()
  }

  private resumeReaderQueue(): void {
    if (this.readerQueue.length > 0) {
      this.processNextReaderScan()
    }
  }

  private isDuplicateAttendanceError(err: any): boolean {
    return err.error?.alreadyExists === true || err.error?.code === 'ALREADY_EXISTS'
  }

  resetScan(): void {
    this.clearDepartureResultTimer()
    this.autoAdvanceMode = false
    this.scannedUser = null
    this.terminalRefusalDetailsVisible = false
    this.terminalRefusalInProgress = false
    this.scanError = ''
    this.scanWarning = ''
    this.scanSuccess = ''
    this.scanTimeout = false
    this.manualId = ''
    this.showManualInput = false
    this.scannedCodeQR = null
    this.lastAttendanceSituationFinanciere = null
    this.departureConfirmation = null
    this.departureConfirmationSaving = false
  }

  toggleVoiceAnnouncements(): void {
    this.voiceAnnouncementsEnabled = !this.voiceAnnouncementsEnabled
    this.voiceError = ''
    if (!this.voiceAnnouncementsEnabled
      && typeof window !== 'undefined'
      && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  }

  testVoiceAnnouncement(): void {
    if (!this.voiceAnnouncementsEnabled) return
    this.speak('ESA, le label des diplômes de qualité')
  }

  private announceAttendance(
    user: any,
    mode: 'arrivee' | 'depart' | 'passage' | 'refuse',
    time?: string,
    avertissementPaiement?: string | null,
    pointage?: Pick<Pointage, 'heureArrivee' | 'heureDepart'> | null,
    seancePointage?: TerminalAttendanceEvent['seancePointage'],
    enseignantNonProgramme = false,
    navigationCours?: NavigationProchainCours,
    avertissementRetard?: string | null
  ): void {
    if (!this.voiceAnnouncementsEnabled) {
      if (user?.diffusionId) {
        this.reportVoiceResult(user.diffusionId, 'echec', 'Les annonces vocales sont désactivées sur cet écran.')
      }
      return
    }
    const prenom = (user?.prenoms || '').trim() || this.formatPersonName(user)
    const nomComplet = this.formatPersonName(user)
    const heure = this.formatHeureCourte(time)
    const estApprenant = String(user?.role || '').toLowerCase() === 'apprenant'

    if (mode === 'refuse') {
      if (enseignantNonProgramme) {
        this.speak('Vous n’êtes pas programmé à cette heure. Aucun pointage n’a été enregistré.')
        return
      }
      if (estApprenant && user?.situationFinanciere?.statutPointage === 'rouge') {
        this.speak(user.message || `${nomComplet}. Vous n’êtes pas à jour. Veuillez passer à la banque pour régulariser votre situation financière.`)
        return
      }
      if (estApprenant && user?.statut === 'rouge') {
        this.speak(`${user.message || `${nomComplet}. Aucun dossier d'inscription actif.`} Tentative à ${heure || 'une heure non disponible'}, pointage non enregistré.`)
        return
      }
      this.speak(avertissementPaiement || 'Accès refusé. Veuillez vous adresser à l’administration.')
      return
    }

    if (seancePointage) {
      const heureCours = this.formatHeureCourte(seancePointage.heureReelle)
      const annonce = seancePointage.action === 'debut'
        ? `Début du cours ${seancePointage.cours}${heureCours ? ' à ' + heureCours : ''}.`
        : `Fin du cours ${seancePointage.cours}${heureCours ? ' à ' + heureCours : ''}.`
      const prochaineEtape = seancePointage.action === 'fin' && navigationCours
        ? this.annoncerNavigationCours(navigationCours)
        : ''
      this.speak(`${prenom}. ${annonce}${prochaineEtape ? ' ' + prochaineEtape : ''}`)
      return
    }

    if (estApprenant) {
      if (user?.erreurDiffusion) return
      const messagePointage = user?.messagePointage || user?.message
      const annonce = messagePointage || `${nomComplet}. Passage enregistré${heure ? ' à ' + heure : ''}.`
      const avertissements = (
        user?.situationFinanciere?.statutPointage === 'rouge' && messagePointage
          ? [avertissementRetard]
          : [avertissementPaiement, avertissementRetard]
      ).filter(Boolean).join(' ')
      const felicitations = !messagePointage && user?.situationFinanciere?.estAJour === true ? ' Bravooo !' : ''
      this.speak(avertissements
        ? `${annonce} Attention. ${avertissements}${felicitations}`
        : `${annonce}${felicitations}`, user?.diffusionId)
      return
    }

    if (mode === 'depart') {
      const durees = this.calculerDureesPointage(pointage)
      const bilan = durees
        ? ` Temps normal : ${this.formaterDureePourVoix(durees.minutesNormales)}.`
          + ` Heures supplémentaires : ${this.formaterDureePourVoix(durees.minutesSupplementaires)}.`
        : ''
      this.speak(`Au revoir ${prenom}. Départ${heure ? ' à ' + heure : ''}.${bilan}`)
      return
    }

    this.speak(`Bonjour ${prenom}. Bonne arrivée${heure ? ' à ' + heure : ''}.`)
  }

  private annoncerNavigationCours(navigation: NavigationProchainCours): string {
    const siteActuel = navigation.siteActuel
    const prochain = navigation.prochainCours
    if (!prochain) {
      return `Vous n’avez plus de cours sur le site ${siteActuel} aujourd’hui.`
    }

    const heure = this.formatHeureCourte(prochain.heureDebut)
    if (!prochain.memeSite) {
      return `Vous n’avez plus de cours sur le site ${siteActuel}.`
        + ` Votre prochain cours est sur le site ${prochain.site}${heure ? ' à ' + heure : ''}.`
    }

    const salle = prochain.salle ? ` en salle ${prochain.salle}` : ''
    const etage = prochain.etage ? `, à l’étage ${prochain.etage}` : ''
    return `Votre prochain cours sur le site ${siteActuel} est${salle || etage ? salle + etage : ''}`
      + `${heure ? ' à ' + heure : ''}.`
  }

  private formatHeureCourte(time?: string): string {
    if (!time) return ''
    const match = String(time).match(/^(\d{2}):(\d{2})/)
    return match ? `${match[1]}:${match[2]}` : ''
  }

  estDepartAnticipeEnAttente(): boolean {
    const pending = this.departureConfirmation?.seancePointage
    if (!pending) return false
    const depart = this.secondesDepuisHeure(pending.heureReelle)
    const finPrevue = this.secondesDepuisHeure(pending.heureFinPrevue)
    return depart !== null && finPrevue !== null && depart < finPrevue
  }

  private secondesDepuisHeure(value: string): number | null {
    const match = String(value).match(/^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/)
    return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3] || 0) : null
  }

  private verifierAnnoncePermanence(): void {
    if (!this.voiceAnnouncementsEnabled) return
    const now = new Date()
    if (now.getHours() !== 18 || now.getMinutes() > 1) return

    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    if (TerminalPointagePageComponent.lastPermanenceAnnouncementDate === date) return
    TerminalPointagePageComponent.lastPermanenceAnnouncementDate = date
    this.speak('Début de permanence.')
  }

  private calculerDureesPointage(pointage?: Pick<Pointage, 'heureArrivee' | 'heureDepart'> | null): {
    minutesNormales: number;
    minutesSupplementaires: number;
  } | null {
    if (!pointage?.heureDepart) return null
    const minutes = (heure: string): number | null => {
      const match = String(heure).match(/^([01]\d|2[0-3]):([0-5]\d)/)
      return match ? Number(match[1]) * 60 + Number(match[2]) : null
    }
    const arrivee = minutes(pointage.heureArrivee)
    const depart = minutes(pointage.heureDepart)
    if (arrivee === null || depart === null || depart < arrivee) return null

    const debutHeuresSupplementaires = 18 * 60
    return {
      minutesNormales: Math.max(0, Math.min(depart, debutHeuresSupplementaires) - arrivee),
      minutesSupplementaires: Math.max(0, depart - Math.max(arrivee, debutHeuresSupplementaires))
    }
  }

  private tempsPointageMessage(pointage: Pick<Pointage, 'heureArrivee' | 'heureDepart'>): string {
    if (String(BaseComponentClass.utilisateur?.role || '').toLowerCase() === 'apprenant') return ''
    const durees = this.calculerDureesPointage(pointage)
    if (!durees) return ''
    return ` · Temps normal : ${this.formaterDuree(durees.minutesNormales)}`
      + ` · Heures supplémentaires : ${this.formaterDuree(durees.minutesSupplementaires)}`
  }

  private afficherResultatDepart(
    pointage: Pick<Pointage, 'heureArrivee' | 'heureDepart'>,
    personne: any,
    seancePointage?: NonNullable<TerminalAttendanceEvent['seancePointage']>
  ): void {
    const heureArrivee = seancePointage?.heureDebutEffective || seancePointage?.heureDebutReelle || pointage.heureArrivee
    const heureDepart = seancePointage?.heureReelle || pointage.heureDepart
    const durees = this.calculerDureesPointage({ heureArrivee, heureDepart })
    this.departureResultPopup = {
      titre: seancePointage ? 'Fin du cours enregistrée' : 'Départ enregistré',
      cours: seancePointage?.cours || null,
      nomComplet: this.formatPersonName(personne),
      role: this.roleLabel(personne?.role),
      matricule: personne?.matricule || '',
      photoUrl: personne?.photoUrl || this.buildPhotoUrl(personne?.photo, personne?.photoType),
      heureArrivee: heureArrivee ? this.formatHeureCourte(heureArrivee) : '—',
      heureDepart: heureDepart ? this.formatHeureCourte(heureDepart) : '—',
      minutesTotales: durees ? durees.minutesNormales + durees.minutesSupplementaires : null,
      minutesNormales: durees?.minutesNormales ?? null,
      minutesSupplementaires: durees?.minutesSupplementaires ?? null
    }
    if (this.autoAdvanceMode) {
      this.clearDepartureResultTimer()
      this.departureResultTimer = setTimeout(() => {
        this.departureResultTimer = null
        this.fermerResultatDepart()
      }, TerminalPointagePageComponent.AUTO_ADVANCE_FEEDBACK_MS)
    }
  }

  formaterDureeAffichee(minutes: number | null): string {
    return minutes === null ? 'Indisponible' : this.formaterDuree(minutes)
  }

  private formaterDuree(minutes: number): string {
    return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`
  }

  private formaterDureePourVoix(minutes: number): string {
    const heures = Math.floor(minutes / 60)
    const minutesRestantes = minutes % 60
    const heuresParole = `${heures} heure${heures === 1 ? '' : 's'}`
    const minutesParole = minutesRestantes
      ? ` et ${minutesRestantes} minute${minutesRestantes === 1 ? '' : 's'}`
      : ''
    return heuresParole + minutesParole
  }

  private speak(text: string, diffusionId?: number): void {
    if (!this.voiceAnnouncementsEnabled) return
    if (typeof window === 'undefined'
      || !('speechSynthesis' in window)
      || typeof SpeechSynthesisUtterance === 'undefined') {
      this.voiceError = 'La synthèse vocale n’est pas disponible dans ce navigateur.'
      if (diffusionId) this.reportVoiceResult(diffusionId, 'echec', this.voiceError)
      return
    }

    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'fr-FR'
    utterance.rate = 0.95
    utterance.onstart = () => { this.voiceError = '' }
    utterance.onend = () => {
      if (diffusionId) this.reportVoiceResult(diffusionId, 'diffuse')
    }
    utterance.onerror = (event) => {
      if (event.error !== 'canceled' && this.voiceAnnouncementsEnabled) {
        this.voiceError = 'La lecture vocale a échoué. Vérifiez le volume ou désactivez la voix.'
      }
      if (diffusionId) this.reportVoiceResult(
        diffusionId,
        'echec',
        event.error === 'canceled' ? 'Lecture vocale annulée.' : this.voiceError || 'La lecture vocale a échoué.'
      )
    }

    try {
      window.speechSynthesis.cancel()
      window.speechSynthesis.speak(utterance)
    } catch {
      this.voiceError = 'Impossible de lancer la lecture vocale dans ce navigateur.'
      if (diffusionId) this.reportVoiceResult(diffusionId, 'echec', this.voiceError)
    }
  }

  private reportVoiceResult(id: number, statut: 'diffuse' | 'echec', erreur?: string): void {
    this.pointageService.enregistrerResultatDiffusion(id, statut, erreur).subscribe({
      error: () => {
        this.voiceError = 'Le résultat de diffusion vocale n’a pas pu être enregistré.'
      }
    })
  }

  private formatPersonName(user: any): string {
    return [user?.prenoms, user?.nom].filter((part) => typeof part === 'string' && part.trim()).join(' ').trim()
      || 'Personne identifiée'
  }

  private roleLabel(role: string | undefined): string {
    const labels: { [key: string]: string } = {
      apprenant: 'Étudiant autorisé',
      enseignant: 'Enseignant autorisé',
      personnel_administratif: 'Personnel administratif autorisé',
      institution: 'Personnel de l’établissement autorisé',
      admin: 'Administrateur autorisé',
      ressources_humaines: 'Personnel des ressources humaines autorisé',
      surveillant: 'Surveillant autorisé',
      secretaire: 'Secrétaire autorisé',
      caissier_banque: 'Caissier autorisé',
      superviseur_general: 'Superviseur général autorisé',
      cabinet_comptable: 'Personnel comptable autorisé',
      comite_orientation: 'Membre du comité d’orientation autorisé',
      esa_compta: 'Personnel comptable autorisé'
    }
    return role ? labels[role.toLowerCase()] || 'Personnel autorisé' : 'Personne autorisée'
  }

  formatCurrency(value: number | undefined | null): string {
    if (value == null) return '—'
    return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.round(value)) + ' FCFA'
  }

  montantPayeExigible(situation: PointageSituationFinanciere | null | undefined): number {
    if (!situation) return 0
    return Math.max(0, (situation.montantAttenduDate || 0) - (situation.montantExigibleImpayé || 0))
  }

  montantRestantExigible(situation: PointageSituationFinanciere | null | undefined): number {
    return Math.max(0, situation?.montantExigibleImpayé || 0)
  }

  montantExigeDate(situation: PointageSituationFinanciere): number {
    if (typeof situation.montantAttenduDate === 'number' && Number.isFinite(situation.montantAttenduDate)) {
      return Math.max(0, situation.montantAttenduDate)
    }
    return Math.max(0, (situation.montantPaye || 0) + (situation.montantExigibleImpayé || 0))
  }

  libelleMois(mois: string | undefined | null): string {
    if (!mois) return '—'
    const m = String(mois).match(/^(\d{4})-(\d{2})$/)
    if (!m) return String(mois)
    const noms = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
      'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
    const nom = noms[Number(m[2]) - 1]
    return nom ? `${nom} ${m[1]}` : String(mois)
  }

  lignesSituationFinanciere(situation: PointageSituationFinanciere | null | undefined): PointageEcheanceFinanciere[] {
    if (!situation) return []
    return [...(situation.echeancesInscription || []), ...(situation.echeances || [])]
  }

  libelleLigneSituation(ligne: PointageEcheanceFinanciere): string {
    if (ligne.type === 'inscription') {
      const mois = this.libelleMois(ligne.mois).split(' ')[0]
      return mois && mois !== '—' ? `Inscription (${mois})` : 'Inscription'
    }
    const dateLimite = this.libelleDateLimite(ligne.dateLimite)
    return `Échéance ${ligne.numeroEcheance}${dateLimite ? ` (${dateLimite})` : ''}`
  }

  private libelleDateLimite(value: string | undefined | null): string {
    if (!value) return ''
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
    const date = dateOnly
      ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
      : new Date(value)
    if (Number.isNaN(date.getTime())) return ''
    const mois = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc']
    return `${String(date.getDate()).padStart(2, '0')} ${mois[date.getMonth()]}`
  }

  statutLigneSituation(ligne: PointageEcheanceFinanciere): 'paye' | 'partiel' | 'impaye' | 'avenir' {
    if (ligne.estPaye) return 'paye'
    if ((ligne.montantPaye || 0) > 0) return 'partiel'
    return ligne.enRetard || ligne.statut === 'en_retard' ? 'impaye' : 'avenir'
  }

  libelleStatutLigneSituation(ligne: PointageEcheanceFinanciere): string {
    const statut = this.statutLigneSituation(ligne)
    if (statut === 'paye') return 'SOLDÉ'
    if (statut === 'partiel') return 'PARTIEL'
    return statut === 'impaye' ? 'NON PAYÉ' : 'À VENIR'
  }

  classeLigneSituation(ligne: PointageEcheanceFinanciere): string {
    const statut = this.statutLigneSituation(ligne)
    if (statut === 'paye') return 'is-paid'
    if (statut === 'partiel') return 'is-partial'
    return statut === 'impaye' ? 'is-unpaid' : 'is-upcoming'
  }

  styleLigneSituation(ligne: PointageEcheanceFinanciere): { [key: string]: string } {
    const statut = this.statutLigneSituation(ligne)
    if (statut === 'paye') return { backgroundColor: '#E8F5E9' }
    if (statut === 'partiel') return { backgroundColor: '#FFF3E0' }
    if (statut === 'impaye') return { backgroundColor: '#FFEBEE' }
    return { backgroundColor: '#FFFFFF' }
  }

  styleStatutLigneSituation(ligne: PointageEcheanceFinanciere): { [key: string]: string } {
    const statut = this.statutLigneSituation(ligne)
    if (statut === 'paye') return { backgroundColor: '#15803D', color: '#FFFFFF' }
    if (statut === 'partiel') return { backgroundColor: '#FEF3C7', color: '#92400E' }
    if (statut === 'impaye') return { backgroundColor: '#DC2626', color: '#FFFFFF' }
    return { backgroundColor: '#E2E8F0', color: '#475569' }
  }

  couleurResteLigneSituation(ligne: PointageEcheanceFinanciere): string {
    const statut = this.statutLigneSituation(ligne)
    if (statut === 'impaye') return '#B91C1C'
    if (statut === 'partiel') return '#B45309'
    return statut === 'paye' ? '#0F172A' : '#64748B'
  }

  totalPayeLignesSituation(situation: PointageSituationFinanciere | null | undefined): number {
    return this.lignesSituationFinanciere(situation)
      .reduce((total, ligne) => total + (ligne.montantPaye || 0), 0)
  }
}
