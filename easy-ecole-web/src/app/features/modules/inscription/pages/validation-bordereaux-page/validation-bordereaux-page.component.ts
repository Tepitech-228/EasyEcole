import { Component, OnDestroy, OnInit } from '@angular/core';
import { combineLatest, Observable, of, Subscription } from 'rxjs';
import { AbstractControl, FormBuilder, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { ToastService } from 'src/app/core/services/toast.service';
import { AuthService, SiteUtilisateur } from 'src/app/data/modules/auth/services/auth.service';
import { AnneeAcademique } from 'src/app/data/modules/inscription/models/AnneeAcademique.model';
import { BORDEREAU_BANK_REFERENCES, Bordereau } from 'src/app/data/modules/inscription/models/Bordereau.model';
import { NiveauEtude } from 'src/app/data/modules/inscription/models/NiveauEtude.model';
import { Parcours } from 'src/app/data/modules/inscription/models/Parcours.model';
import { Session } from 'src/app/data/modules/inscription/models/Session.model';
import { AnneeAcademiqueService } from 'src/app/data/modules/inscription/services/annee-academique.service';
import { BordereauService } from 'src/app/data/modules/inscription/services/bordereau.service';
import { NiveauEtudeService } from 'src/app/data/modules/inscription/services/niveau-etude.service';
import { ParcoursService } from 'src/app/data/modules/inscription/services/parcours.service';
import { SessionService } from 'src/app/data/modules/inscription/services/session.service';
import { DossierNode, BatchAction } from 'src/app/shared/components/dossier-view/dossier-view.component';

@Component({
  selector: 'app-validation-bordereaux-page',
  templateUrl: './validation-bordereaux-page.component.html',
  styleUrls: ['./validation-bordereaux-page.component.scss']
})
export class ValidationBordereauxPageComponent extends BaseComponentClass implements OnInit, OnDestroy {

  error: boolean = false
  successMessage: string = ''
  apiErrorMessage: string = ''

  showRejetModal: boolean = false
  showPdfModal: boolean = false
  pdfBordereau?: Bordereau
  pdfPreviewUrl: SafeResourceUrl | null = null
  pdfPreviewLoading: boolean = false
  pdfPreviewError: string = ''
  pdfImageRotation = 0
  pdfImageZoom = 1
  private previewObjectUrl: string | null = null
  private previewSubscription?: Subscription
  successResult: { type: 'inscription' | 'scolarite' | 'rattrapage', matricule?: string, codeQuitus?: string } | null = null
  showSuccessModal: boolean = false
  showDuplicateModal: boolean = false
  duplicateModalTitle = ''
  duplicateModalMessage = ''
  duplicateStudentName = ''
  duplicateNumeroBordereau = ''
  duplicateInfo: {
    etudiant?: { nom?: string; prenoms?: string }
    matricule?: string
    filiere?: string
    niveau?: string
  } | null = null

  validationForm: FormGroup
  private uniciteCheck: any = null

  /** Date d'aujourd'hui au format YYYY-MM-DD pour la constrainte max du input date */
  todayDate: string = new Date().toISOString().split('T')[0]

  bordereauxEnAttente: Bordereau[] = []
  selectedBordereau?: Bordereau
  commentaireRejet: string = ''

  activeFilter: 'tous' | 'inscription' | 'scolarite' = 'tous'

  // Filtres année / niveau / parcours
  annees: AnneeAcademique[] = []
  niveaux: NiveauEtude[] = []
  parcoursList: Parcours[] = []
  sessions: Session[] = []

  selectedAnneeId: string = ''
  selectedNiveauId: string = ''
  selectedParcoursId: string = ''
  selectedEtablissementId: string = ''
  searchTerm: string = ''

  niveauxFiltres: NiveauEtude[] = []
  parcoursFiltres: Parcours[] = []
  sitesDisponibles: SiteUtilisateur[] = []
  sitesLoading = false
  sitesErrorMessage = ''
  dataLoaded: boolean = false
  private presenceHeartbeat?: ReturnType<typeof setInterval>
  private bordereauxRequest?: Subscription
  private searchDebounce?: ReturnType<typeof setTimeout>
  private sitesRequest?: Subscription

  // Pagination
  currentPage: number = 1;
  pageSize: number = 20;
  totalItems: number = 0;
  totalPages: number = 1;

  // Batch
  selectedIds: number[] = [];
  batchLoading: boolean = false;

  // Dossier tree
  treeNodes: DossierNode[] = [];
  itemColumns = [
    { key: 'numeroSequenceLabel', label: 'Bordereau' },
    { key: 'type', label: 'Type' },
    { key: 'montant', label: 'Montant' },
    { key: 'referenceBancaire', label: 'Référence bancaire' },
    { key: 'dateSoumission', label: 'Date' }
  ];
  /**
   * Actions groupées : seul le rejet massif de pièces manifestement invalides est
   * conservé. La validation reste un acte individuel et traçable de l'Audit.
   */
  batchActions: BatchAction[] = this.rolesValue.isCabinetComptable
    ? [{ label: 'Rejeter', color: 'red', action: 'rejeter', icon: 'cancel' }]
    : [];

  /**
   * Nouveau workflow : l'Audit AUTHENTIFIE le bordereau (une seule action par ligne).
   * La modal affiche le bordereau à gauche et le formulaire de saisie à droite,
   * avec Rejeter / Valider en bas.
   */
  itemActions: BatchAction[] = this.rolesValue.isCabinetComptable
    ? [
      { label: 'Authentifier', color: 'green', action: 'authentifier', icon: 'verified_user' },
      { label: 'Libérer', color: 'gray', action: 'liberer', icon: 'lock_open' }
    ]
    : [{ label: 'Libérer', color: 'gray', action: 'liberer', icon: 'lock_open' }];

  /**
   * Le cabinet authentifie le bordereau et choisit le compte bancaire ;
   * le type et le montant sont saisis par ESA-COMPTA en aval.
   */
  canShowItemAction = (_item: any, action: string): boolean => {
    if (action === 'authentifier') return this.rolesValue.isCabinetComptable;
    return action === 'liberer' && (
      this.rolesValue.isCabinetComptable
      || this.rolesValue.isEsacompta
      || this.rolesValue.isAdmin
    );
  };
  readonly referencesBancaires = BORDEREAU_BANK_REFERENCES

  constructor(
    private bordereauService: BordereauService,
    private authService: AuthService,
    private anneeAcademiqueService: AnneeAcademiqueService,
    private niveauEtudeService: NiveauEtudeService,
    private parcoursService: ParcoursService,
    private sessionService: SessionService,
    private fb: FormBuilder,
    private toastService: ToastService,
    private sanitizer: DomSanitizer
  ) {
    super()
    this.validationForm = this.fb.group({
      referenceBancaire: ['', [Validators.required]],
      numeroBordereau: ['', [Validators.required], [this.verificateurUnicite('numeroBordereau')]],
      datePaiement: ['', [Validators.required]],
      commentaire: ['']
    })
  }

  /** Vérificateur d'unicité asynchrone avec debounce 300ms (inspiré d'ESA-COMPTA) */
  verificateurUnicite(champ: 'numeroBordereau') {
    return (control: AbstractControl): Observable<ValidationErrors | null> => {
      const valeur = (control.value || '').trim()
      this.duplicateInfo = null
      if (!valeur) return of(null)
      if (this.uniciteCheck) clearTimeout(this.uniciteCheck)
      return new Observable<ValidationErrors | null>((subscriber) => {
        this.uniciteCheck = setTimeout(() => {
          const params: any = { [champ]: valeur, excludeId: this.selectedBordereau?.id }
          if (this.selectedBordereau?.utilisateurId) {
            params.etudiantId = this.selectedBordereau.utilisateurId
          }
          this.bordereauService.verifierUniciteCabinet(params).subscribe({
            next: (res: any) => {
              const valeurActuelle = String(control.value || '').trim()
              if (valeurActuelle === valeur) {
                this.duplicateInfo = res?.unique ? null : res?.conflit || null
              }
              subscriber.next(null)
              subscriber.complete()
            },
            error: () => {
              subscriber.next(null)
              subscriber.complete()
            }
          })
        }, 300)
      })
    }
  }

  ngOnInit(): void {
    this.sitesLoading = true
    this.sitesRequest = this.authService.getSitesMoi().subscribe({
      next: (sites) => {
        this.sitesDisponibles = sites || []
        this.sitesLoading = false
      },
      error: (err) => {
        this.sitesLoading = false
        this.sitesErrorMessage = err?.error?.message || 'Impossible de charger la liste des sites.'
        console.error('Erreur chargement des sites de validation:', err)
      }
    })

    // Charger toutes les données en parallèle avec combineLatest
    combineLatest([
      this.anneeAcademiqueService.getAll(),
      this.niveauEtudeService.getAll(),
      this.parcoursService.getAll(),
      this.sessionService.getAll()
    ]).subscribe({
      next: ([annees, niveaux, parcours, sessions]) => {
        console.log('Data loaded - Annees:', annees.length, 'Niveaux:', niveaux.length, 'Parcours:', parcours.length, 'Sessions:', sessions.length)
        this.annees = annees
        this.niveaux = niveaux
        this.parcoursList = parcours
        this.sessions = sessions
        this.dataLoaded = true
      },
      error: (err) => {
        console.error('Erreur chargement données:', err)
        this.dataLoaded = true
      }
    })

    this.getBordereauxEnAttente()
    this.presenceHeartbeat = setInterval(() => this.getBordereauxEnAttente(), 30_000)
  }

  onAnneeChange(): void {
    this.currentPage = 1
    this.selectedIds = []
    this.selectedNiveauId = ''
    this.selectedParcoursId = ''
    this.niveauxFiltres = []
    this.parcoursFiltres = []

    if (this.selectedAnneeId) {
      const niveauIds = new Set<string>()

      this.sessions
        .filter(s => s.anneeAcademiqueId && String(s.anneeAcademiqueId) === String(this.selectedAnneeId))
        .forEach(s => {
          if (s.niveauEtudeId) {
            niveauIds.add(String(s.niveauEtudeId))
          }
        })

      if (niveauIds.size === 0) {
        this.niveauxFiltres = this.niveaux
      } else {
        this.niveauxFiltres = this.niveaux.filter(n => niveauIds.has(String(n.id!)))
      }
    }
    this.getBordereauxEnAttente()
  }

  onNiveauChange(): void {
    this.currentPage = 1
    this.selectedIds = []
    this.selectedParcoursId = ''
    this.parcoursFiltres = []

    if (this.selectedNiveauId) {
      this.parcoursFiltres = this.parcoursList.filter(
        p => String(p.niveauEtudeId) === String(this.selectedNiveauId)
      )
    }
    this.getBordereauxEnAttente()
  }

  onParcoursChange(): void {
    this.currentPage = 1
    this.selectedIds = []
    this.getBordereauxEnAttente()
  }

  setFilter(filter: 'tous' | 'inscription' | 'scolarite'): void {
    if (this.activeFilter === filter) return
    this.activeFilter = filter
    this.currentPage = 1
    this.selectedIds = []
    this.getBordereauxEnAttente()
  }

  onSiteChange(): void {
    this.currentPage = 1
    this.selectedIds = []
    this.getBordereauxEnAttente()
  }

  get hasActiveFilters(): boolean {
    return !!(
      this.selectedEtablissementId
      || this.selectedAnneeId
      || this.selectedNiveauId
      || this.selectedParcoursId
      || this.searchTerm.trim()
      || this.activeFilter !== 'tous'
    )
  }

  getBordereauxEnAttente(): void {
    const params: Record<string, string | number> = {
      statut: 'en_attente',
      page: this.currentPage,
      limit: this.pageSize
    }
    if (this.searchTerm.trim()) params.recherche = this.searchTerm.trim()
    if (this.selectedAnneeId) params.anneeAcademiqueId = this.selectedAnneeId
    if (this.selectedNiveauId) params.niveauEtudeId = this.selectedNiveauId
    if (this.selectedParcoursId) params.parcoursId = this.selectedParcoursId
    if (this.selectedEtablissementId) params.etablissementId = this.selectedEtablissementId
    if (this.activeFilter !== 'tous') params.type = this.activeFilter

    this.error = false
    this.apiErrorMessage = ''
    this.bordereauxRequest?.unsubscribe()
    this.bordereauxRequest = this.bordereauService.getAll(params).subscribe({
      next: (res: any) => {
        this.bordereauxEnAttente = Array.isArray(res) ? res : (res?.data || [])
        this.totalItems = Number(res?.pagination?.total ?? this.bordereauxEnAttente.length)
        this.totalPages = Math.max(1, Number(res?.pagination?.totalPages) || 1)
        this.buildTreeNodes()
        this.bordereauxRequest = undefined
      },
      error: (err) => {
        this.bordereauxRequest = undefined
        this.error = true
        this.apiErrorMessage = err?.error?.message || 'Impossible de charger les bordereaux à valider.'
        console.error('Erreur chargement des bordereaux à auditer:', err)
      }
    })
  }

  onSearchChange(value: string): void {
    this.searchTerm = value
    this.currentPage = 1
    this.selectedIds = []
    if (this.searchDebounce) clearTimeout(this.searchDebounce)
    this.searchDebounce = setTimeout(() => {
      this.getBordereauxEnAttente()
      this.searchDebounce = undefined
    }, 300)
  }

  validerBordereau(): void {
    if (this.selectedBordereau) {
      const type = this.selectedBordereau.type || this.selectedBordereau.echeance?.type
      const bordereauId = this.selectedBordereau.id
      this.error = false
      this.apiErrorMessage = ''

      // Validation du formulaire
      if (this.validationForm.invalid) {
        this.validationForm.markAllAsTouched()
        return
      }

      const raw = this.validationForm.value
      const payload = {
        referenceBancaire: raw.referenceBancaire,
        numeroBordereau: raw.numeroBordereau.trim(),
        datePaiement: raw.datePaiement,
        commentaire: raw.commentaire?.trim() || undefined
      }

      this.bordereauService.valider(bordereauId!, payload).subscribe({
        next: () => {
          this.getBordereauxEnAttente()
          this.closePdfModal(false)

          this.successResult = { type: type || 'scolarite' }
          this.showSuccessModal = true
          this.toastService.success('Le bordereau a été authentifié avec succès')
        },
        error: (err) => {
          console.error('Erreur validation bordereau:', err)
          const code = err?.error?.code
          if (code === 'BORDEREAU_NUMERO_DEJA_UTILISE_PAR_MEME_ETUDIANT'
            || code === 'BORDEREAU_NUMERO_DEJA_UTILISE_PAR_AUTRE_ETUDIANT') {
            const details = err?.error?.details
            const etudiant = details?.etudiant
            this.duplicateModalTitle = code === 'BORDEREAU_NUMERO_DEJA_UTILISE_PAR_MEME_ETUDIANT'
              ? 'Alerte fraude — bordereau déjà soumis'
              : 'Alerte fraude — numéro associé à un autre étudiant'
            this.duplicateModalMessage = err?.error?.message || 'Ce numéro de dépôt est déjà utilisé.'
            this.duplicateStudentName = [etudiant?.prenoms, etudiant?.nom].filter(Boolean).join(' ') || 'Nom indisponible'
            this.duplicateInfo = details || null
            this.duplicateNumeroBordereau = details?.numeroBordereau || payload.numeroBordereau
            this.showDuplicateModal = true
            return
          }
          this.apiErrorMessage = err?.error?.message || err?.error?.error?.message || 'Une erreur est survenue lors de la validation du bordereau.'
          this.error = true
          setTimeout(() => { this.error = false; this.apiErrorMessage = ''; }, 5000)
        }
      })
    }
  }

  /** Rejet groupé des bordereaux cochés dans l'arborescence (pièces manifestement invalides). */
  rejeterBordereau(): void {
    if (!this.commentaireRejet.trim()) return
    if (this.selectedIds.length === 0) return

    this.error = false
    this.apiErrorMessage = ''
    this.batchLoading = true

    this.bordereauService.batchRejeter(this.selectedIds, this.commentaireRejet).subscribe({
      next: () => {
        this.batchLoading = false
        this.selectedIds = []
        this.successMessage = 'Bordereaux rejetés. Les étudiants concernés seront notifiés par e-mail.'
        this.getBordereauxEnAttente()
        this.closeRejetModal()
        setTimeout(() => { this.successMessage = '' }, 4000)
      },
      error: (err) => {
        this.batchLoading = false
        console.error('Erreur rejet groupé bordereaux:', err)
        this.apiErrorMessage = err?.error?.message || err?.error?.error?.message || 'Une erreur est survenue lors du rejet groupé.'
        this.error = true
        setTimeout(() => { this.error = false; this.apiErrorMessage = '' }, 5000)
      }
    })
  }

  /**
   * Rejet depuis la modal d'authentification (bouton « Rejeter » en bas de l'écran scindé).
   * Le motif est obligatoire : notifié à l'étudiant par e-mail et conservé sur la demande
   * (statutPipeline='rejete' + motifPipeline) pour la reprise du dossier dans le wizard.
   */
  rejeterDepuisModal(): void {
    if (!this.selectedBordereau) return

    const motif = (this.validationForm.get('commentaire')?.value || '').trim()
    this.error = false
    this.apiErrorMessage = ''

    if (!motif) {
      this.validationForm.get('commentaire')?.markAsTouched()
      this.error = true
      this.apiErrorMessage = "Le motif du rejet est obligatoire : il sera notifié à l'étudiant."
      setTimeout(() => { this.error = false; this.apiErrorMessage = '' }, 5000)
      return
    }

    const bordereauId = this.selectedBordereau.id
    this.bordereauService.rejeter(bordereauId!, motif).subscribe({
      next: () => {
        this.successMessage = 'Bordereau rejeté. L\'étudiant sera notifié par e-mail et devra re-téléverser une pièce valide.'
        this.getBordereauxEnAttente()
        this.closePdfModal(false)
        setTimeout(() => { this.successMessage = '' }, 5000)
      },
      error: (err) => {
        console.error('Erreur rejet bordereau:', err)
        this.apiErrorMessage = err?.error?.message || err?.error?.error?.message || 'Une erreur est survenue lors du rejet du bordereau.'
        this.error = true
        setTimeout(() => { this.error = false; this.apiErrorMessage = '' }, 5000)
      }
    })
  }

  effacerFiltres(): void {
    if (this.searchDebounce) {
      clearTimeout(this.searchDebounce)
      this.searchDebounce = undefined
    }
    this.searchTerm = ''
    this.selectedEtablissementId = ''
    this.selectedAnneeId = ''
    this.selectedNiveauId = ''
    this.selectedParcoursId = ''
    this.activeFilter = 'tous'
    this.niveauxFiltres = []
    this.parcoursFiltres = []
    this.currentPage = 1
    this.selectedIds = []
    this.getBordereauxEnAttente()
  }

  getAnneeLibelle(id: string): string {
    return this.annees.find(a => String(a.id) === String(id))?.libelle || id
  }

  getNiveauLibelle(id: string): string {
    return this.niveaux.find(n => String(n.id) === String(id))?.libelle || id
  }

  getParcoursTitre(id: string): string {
    return this.parcoursList.find(p => String(p.id) === String(id))?.titre || id
  }

  getSiteLibelle(id: string): string {
    return this.sitesDisponibles.find(site => String(site.id) === String(id))?.nom || id
  }

  private buildTreeNodes(): void {
    const groups: { [key: string]: any } = {};
    for (const b of this.bordereauxEnAttente) {
      const anneeKey: string = this.selectedAnneeId || 'toutes-annees';
      const niveauKey: string = this.selectedNiveauId || 'tous-niveaux';
      const parcoursKey: string = this.selectedParcoursId || 'tous-parcours';
      const etudiantKey: string = b.utilisateurId || 'sans-etudiant';
      const etudiantLabel = b.utilisateur 
        ? `${b.utilisateur.nom || ''} ${b.utilisateur.prenoms || ''}`.trim() || `#${b.utilisateurId}` 
        : `#${b.utilisateurId}`;
      
      if (!groups[anneeKey]) groups[anneeKey] = {};
      if (!groups[anneeKey][niveauKey]) groups[anneeKey][niveauKey] = {};
      if (!groups[anneeKey][niveauKey][parcoursKey]) groups[anneeKey][niveauKey][parcoursKey] = {};
      if (!groups[anneeKey][niveauKey][parcoursKey][etudiantKey]) groups[anneeKey][niveauKey][parcoursKey][etudiantKey] = { label: etudiantLabel, items: [] };
      groups[anneeKey][niveauKey][parcoursKey][etudiantKey].items.push(b);
    }

    this.treeNodes = Object.entries(groups).map(([anneeKey, niveaux]: [string, any]) => ({
      type: 'annee' as const,
      label: this.getAnneeLibelle(anneeKey),
      expanded: true,
      children: Object.entries(niveaux).map(([niveauKey, parcours]: [string, any]) => ({
        type: 'niveau' as const,
        label: this.getNiveauLibelle(niveauKey),
        expanded: true,
        children: Object.entries(parcours).map(([parcoursKey, etudiants]: [string, any]) => ({
          type: 'parcours' as const,
          label: this.getParcoursTitre(parcoursKey),
          expanded: true,
          children: Object.entries(etudiants).map(([etudiantKey, etudiant]: [string, any]) => ({
            type: 'etudiant' as const,
            label: etudiant.label,
            id: etudiantKey,
            expanded: true,
            items: etudiant.items.map((bordereau: Bordereau) => ({
              ...bordereau,
              numeroSequenceLabel: this.getNumeroSequenceLabel(bordereau.numeroSequence)
            }))
          }))
        }))
      }))
    }));
  }

  private getNumeroSequenceLabel(numeroSequence?: number): string {
    if (!numeroSequence) return 'Bordereau'
    return `${numeroSequence}${numeroSequence === 1 ? 'er' : 'e'} bordereau`
  }

  onSelectionChange(event: { ids: number[] }): void {
    this.selectedIds = event.ids;
  }

  onBatchAction(event: { action: string; ids: number[] }): void {
    if (event.action === 'rejeter') {
      this.commentaireRejet = '';
      this.showRejetModal = true;
    }
  }

  onItemAction(event: { item: any; action: string }): void {
    if (event.action === 'authentifier') {
      this.openAuthentificationModal(event.item);
    } else if (event.action === 'liberer') {
      const bordereau = event.item as Bordereau;
      if (bordereau.id) this.libererBordereau(String(bordereau.id));
    }
  }

  onPageChange(page: number): void {
    if (!Number.isSafeInteger(page) || page < 1 || page > this.totalPages) return
    this.currentPage = page;
    this.selectedIds = []
    this.getBordereauxEnAttente();
  }

  // Modals
  /**
   * Ouverture de l'écran d'authentification : bordereau à gauche (aperçu PDF),
   * formulaire de saisie à droite, Rejeter / Valider en bas.
   * Le formulaire est pré-rempli avec les valeurs déjà saisies sur le bordereau,
   * ce qui limite la ressaisie de l'Audit.
   */
  openAuthentificationModal(bordereau: Bordereau): void {
    if (!bordereau.id) return;
    this.bordereauService.prendreEnChargeAudit(String(bordereau.id)).subscribe({
      next: () => {
        this.selectedBordereau = bordereau
        this.error = false
        this.apiErrorMessage = ''
        this.validationForm.reset({
          referenceBancaire: this.referencesBancaires.find(reference => reference === bordereau.referenceBancaire) || '',
          numeroBordereau: bordereau.ocrNumeroBordereau || bordereau.numeroBordereau || '',
          datePaiement: bordereau.ocrDatePaiement
            || (bordereau.datePaiement ? new Date(bordereau.datePaiement).toISOString().split('T')[0] : ''),
          commentaire: bordereau.commentaire || ''
        })
        this.openPdfModal(bordereau)
      },
      error: (err) => {
        this.toastService.warning(err?.error?.message || "Ce bordereau n'est plus disponible. Actualisez la file.")
        this.getBordereauxEnAttente()
      }
    })
  }

  closeRejetModal(): void {
    this.showRejetModal = false
    this.selectedBordereau = undefined
  }

  closeSuccessModal(): void {
    this.showSuccessModal = false
    this.successResult = null
    this.selectedBordereau = undefined
  }

  isImageFile(fichier: string): boolean {
    return /\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(fichier)
  }

  tournerImagePreview(direction: -1 | 1): void {
    this.pdfImageRotation = (this.pdfImageRotation + direction * 90 + 360) % 360
  }

  zoomerImagePreview(direction: -1 | 1): void {
    this.pdfImageZoom = Math.min(3, Math.max(0.5, this.pdfImageZoom + direction * 0.25))
  }

  reinitialiserImagePreview(): void {
    this.pdfImageRotation = 0
    this.pdfImageZoom = 1
  }

  openPdfModal(bordereau: Bordereau): void {
    this.clearPdfPreview()
    this.reinitialiserImagePreview()
    this.pdfBordereau = bordereau
    this.showPdfModal = true
    this.pdfPreviewLoading = true
    this.pdfPreviewError = ''

    if (!bordereau.id) {
      this.pdfPreviewLoading = false
      this.pdfPreviewError = 'Identifiant du bordereau manquant.'
      return
    }

    this.previewSubscription = this.bordereauService.downloadBordereau(bordereau.id).subscribe({
      next: (file) => {
        if (!file.size) {
          this.pdfPreviewError = 'Le fichier du bordereau est vide.'
          this.pdfPreviewLoading = false
          return
        }
        this.previewObjectUrl = URL.createObjectURL(file)
        this.pdfPreviewUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.previewObjectUrl)
        this.pdfPreviewLoading = false
      },
      error: (err) => {
        this.pdfPreviewError = err?.error?.message
          || (err.status === 404
            ? 'Le fichier du bordereau est introuvable.'
            : 'Impossible de charger le bordereau. Vérifiez vos droits puis réessayez.')
        this.pdfPreviewLoading = false
      }
    })
  }

  closePdfModal(release = true): void {
    const bordereauId = this.selectedBordereau?.id
    if (release && this.showPdfModal && bordereauId) {
      this.libererBordereau(String(bordereauId))
    }
    this.showPdfModal = false
    this.pdfBordereau = undefined
    this.selectedBordereau = undefined
    this.duplicateInfo = null
    this.validationForm.reset()
    this.clearPdfPreview()
  }

  closeDuplicateModal(): void {
    this.showDuplicateModal = false
  }

  ngOnDestroy(): void {
    if (this.presenceHeartbeat) clearInterval(this.presenceHeartbeat)
    if (this.searchDebounce) clearTimeout(this.searchDebounce)
    this.bordereauxRequest?.unsubscribe()
    this.sitesRequest?.unsubscribe()
    if (this.showPdfModal && this.selectedBordereau?.id) {
      this.bordereauService.libererAudit(String(this.selectedBordereau.id)).subscribe({
        error: err => console.error('Erreur libération bordereau à la fermeture de la file:', err)
      })
    }
    this.clearPdfPreview()
  }

  private libererBordereau(id: string): void {
    this.bordereauService.libererAudit(id).subscribe({
      next: () => this.getBordereauxEnAttente(),
      error: (err) => {
        if (err?.status !== 409) console.error('Erreur libération du bordereau:', err)
        this.getBordereauxEnAttente()
      }
    })
  }

  private clearPdfPreview(): void {
    this.previewSubscription?.unsubscribe()
    this.previewSubscription = undefined
    if (this.previewObjectUrl) {
      URL.revokeObjectURL(this.previewObjectUrl)
      this.previewObjectUrl = null
    }
    this.pdfPreviewUrl = null
    this.pdfPreviewLoading = false
    this.reinitialiserImagePreview()
  }
}
