import { Component, OnDestroy, OnInit } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Subscription } from 'rxjs';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { Bordereau } from 'src/app/data/modules/inscription/models/Bordereau.model';
import { BordereauService } from 'src/app/data/modules/inscription/services/bordereau.service';

@Component({
  selector: 'app-bordereaux-page',
  templateUrl: './bordereaux-page.component.html',
  styleUrls: ['./bordereaux-page.component.scss']
})
export class BordereauxPageComponent extends BaseComponentClass implements OnInit, OnDestroy {

  error: boolean = false
  isUploadingBordereau = false

  showUploadBordereauModal: boolean = false
  showDetailsBordereauModal: boolean = false
  showPdfModal: boolean = false

  bordereaux: Bordereau[] = []
  selectedBordereau?: Bordereau
  selectedFile?: File
  pdfBordereau?: Bordereau
  imageRotation = 0
  imageZoom = 1

  searchTerm = ''
  selectedStatus = ''

  readonly statusOptions = [
    { value: '', label: 'Tous' },
    { value: 'valide', label: 'Validé' },
    { value: 'rejete', label: 'Rejeté' },
    { value: 'en_attente', label: 'En attente' }
  ]

  constructor(
    private bordereauService: BordereauService,
    private sanitizer: DomSanitizer
  ) {
    super()
    this.getBordereaux()
  }

  ngOnInit(): void {
  }

  getBordereaux(): void {
    this.bordereauService.getAll().subscribe({
      next: (res: any) => {
        this.clearUrlCache()
        this.bordereaux = res.data || res
      },
      error: (err) => {
        console.log(err)
      }
    })
  }

  /** Cache de SafeResourceUrl par ID de bordereau — évite de créer un nouvel objet
   * à chaque évaluation du template (ce qui provoquerait une boucle de requêtes HTTP) */
  private urlCache = new Map<string, SafeResourceUrl>()
  private objectUrlCache = new Map<string, string>()
  private urlRequests = new Map<string, Subscription>()
  private urlErrors = new Set<string>()

  get filteredBordereaux(): Bordereau[] {
    return this.bordereaux.filter(bordereau => {
      const matchesSearch = this.searchTerm
        ? [
            bordereau.type,
            bordereau.referenceBancaire,
            bordereau.statut,
            bordereau.fichier
          ]
            .filter(Boolean)
            .some(value => value?.toLowerCase().includes(this.searchTerm.toLowerCase()))
        : true

      const matchesStatus = this.selectedStatus ? bordereau.statut === this.selectedStatus : true

      return matchesSearch && matchesStatus
    })
  }

  applyFilters(): void {
    // trigger Angular change detection via getters
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement
    const fichier = input?.files?.[0] ?? undefined
    if (!fichier) {
      this.selectedFile = undefined
      return
    }
    const extension = `.${fichier.name.split('.').pop() || ''}`.toLowerCase()
    if (!['.pdf', '.jpg', '.jpeg', '.png', '.heic', '.heif'].includes(extension)
      || fichier.size > 20 * 1024 * 1024) {
      this.selectedFile = undefined
      input.value = ''
      this.error = true
      setTimeout(() => { this.error = false }, 3000)
      return
    }
    this.selectedFile = fichier
  }

  uploadBordereau(): void {
    if (!this.selectedFile || this.isUploadingBordereau) {
      return
    }

    this.isUploadingBordereau = true
    const formData = new FormData()
    formData.append('fichier', this.selectedFile)

    this.bordereauService.upload(formData).subscribe({
      next: () => {
        this.isUploadingBordereau = false
        this.getBordereaux()
        this.closeUploadBordereauModal()
      },
      error: (err) => {
        this.isUploadingBordereau = false
        console.log(err)
        this.error = true
        setTimeout(() => { this.error = false }, 3000)
      }
    })
  }

  isImageFile(fichier: string): boolean {
    return /\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(fichier)
  }

  getBordereauUrl(bordereau: Bordereau): SafeResourceUrl | null {
    const id = bordereau.id
    if (!id) return null

    const cached = this.urlCache.get(id)
    if (cached) return cached

    if (!this.urlRequests.has(id) && !this.urlErrors.has(id)) {
      const request = this.bordereauService.downloadBordereau(id).subscribe({
        next: (file) => {
          if (!file.size) {
            this.urlErrors.add(id)
            return
          }
          const objectUrl = URL.createObjectURL(file)
          this.objectUrlCache.set(id, objectUrl)
          this.urlCache.set(id, this.sanitizer.bypassSecurityTrustResourceUrl(objectUrl))
        },
        error: () => this.urlErrors.add(id),
        complete: () => this.urlRequests.delete(id)
      })
      this.urlRequests.set(id, request)
    }

    return null
  }

  getBordereauUrlState(bordereau: Bordereau): 'loading' | 'error' | 'ready' {
    const id = bordereau.id
    if (!id || this.urlErrors.has(id)) return 'error'
    if (this.urlCache.has(id)) return 'ready'
    return 'loading'
  }

  retryBordereauDownload(bordereau: Bordereau): void {
    if (!bordereau.id) return
    this.urlRequests.get(bordereau.id)?.unsubscribe()
    this.urlRequests.delete(bordereau.id)
    this.urlErrors.delete(bordereau.id)
    this.getBordereauUrl(bordereau)
  }

  private clearUrlCache(): void {
    this.urlRequests.forEach(request => request.unsubscribe())
    this.urlRequests.clear()
    this.objectUrlCache.forEach(url => URL.revokeObjectURL(url))
    this.objectUrlCache.clear()
    this.urlCache.clear()
    this.urlErrors.clear()
  }

  ngOnDestroy(): void {
    this.clearUrlCache()
  }

  openPdfModal(bordereau: Bordereau): void {
    this.pdfBordereau = bordereau
    this.reinitialiserImagePreview()
    this.showPdfModal = true
  }

  closePdfModal(): void {
    this.showPdfModal = false
    this.pdfBordereau = undefined
    this.reinitialiserImagePreview()
  }

  tournerImagePreview(direction: -1 | 1): void {
    this.imageRotation = (this.imageRotation + direction * 90 + 360) % 360
  }

  zoomerImagePreview(direction: -1 | 1): void {
    this.imageZoom = Math.min(3, Math.max(0.5, this.imageZoom + direction * 0.25))
  }

  reinitialiserImagePreview(): void {
    this.imageRotation = 0
    this.imageZoom = 1
  }

  // Modals
  closeUploadBordereauModal(): void {
    this.showUploadBordereauModal = false
    this.selectedFile = undefined
    this.isUploadingBordereau = false
  }

  openDetailsBordereauModal(bordereau: Bordereau): void {
    this.selectedBordereau = bordereau
    this.showDetailsBordereauModal = true
  }

  closeDetailsBordereauModal(): void {
    this.showDetailsBordereauModal = false
    this.selectedBordereau = undefined
  }
}
