import { Component, OnDestroy, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { AuthService } from 'src/app/data/modules/auth/services/auth.service';
import { PanierParcoursChoisiService } from 'src/app/data/modules/orientation/services/panier-parcours-choisi.service';
import { SidebarStateService } from 'src/app/features/layout/services/sidebar-state.service';
import { PermissionStateService } from 'src/app/core/services/permission-state.service';
import { environment } from 'src/environments/environment';
import { NotificationService } from 'src/app/data/modules/elearning/services/notification.service';
import { SseNotification, SseService } from 'src/app/data/services/sse.service';
import { NotificationSoundService } from 'src/app/data/services/notification-sound.service';
import { StatutPaiementService } from 'src/app/data/modules/inscription/services/statut-paiement.service';

@Component({
  selector: 'app-base-layout',
  templateUrl: './base-layout.component.html',
  styleUrls: ['./base-layout.component.scss']
})
export class BaseLayoutComponent extends BaseComponentClass implements OnInit, OnDestroy {

  showMenu: boolean = false
  searchQuery: string = ''
  sidebarCollapsed: boolean = false
  hoverExpanded: boolean = false
  panierCount: number = 0
  showPanierModal: boolean = false
  showProfileDropdown: boolean = false
  showNotifDropdown: boolean = false
  nonLuesCount: number = 0
  notifications: any[] = []
  private notifSub: Subscription | null = null
  /** Ids déjà connus : évite doublons, incréments et sons en rafale sur les réémissions. */
  private readonly knownNotificationIds = new Set<number>()
  /** Borne la liste affichée pour éviter une croissance infinie. */
  private readonly MAX_NOTIFICATIONS = 100

  // Blocage paiement (apprenant / parent)
  paiementBloque: boolean = false
  statutPaiementMessage: string = ''
  echeancesEnRetard: number = 0
  montantRestant?: number
  private statutPaiementNavigationSub: Subscription | null = null

  /** Routes de régularisation sur lesquelles le bandeau de blocage est masqué. */
  private readonly REGULARISATION_ROUTES: string[] = ['/inscription/paiements', '/inscription/bordereaux']

  readonly PROFILES_PATH: string = environment.MEDIAS_PATH.AUTH.PROFILES

  soundEnabled: boolean = true

  get isPointageTerminalRoute(): boolean {
    return this.router.url.split('?')[0].replace(/\/+$/, '') === '/pointage'
  }

  constructor(
    private panierParcoursChoisiService: PanierParcoursChoisiService,
    private authService: AuthService,
    private sidebarState: SidebarStateService,
    private permissionState: PermissionStateService,
    private notificationService: NotificationService,
    private sseService: SseService,
    private soundService: NotificationSoundService,
    private statutPaiementService: StatutPaiementService,
    private router: Router,
    private http: HttpClient) {
    super()
    this.soundEnabled = this.soundService.isEnabled
    if(this.rolesValue.isApprenant) {
      this.getPanierCount()
    }
    this.sidebarCollapsed = localStorage.getItem('sidebarCollapsed') === 'true'
    this.sidebarState.setCollapsed(this.sidebarCollapsed)
  }

  ngOnInit(): void {
    this.permissionState.loadPermissions()
    this.initialiserNotifications()
    this.subscribeToSse()
    if (this.rolesValue.isApprenant || this.rolesValue.isParent) {
      this.refreshStatutPaiement()
      this.statutPaiementNavigationSub = this.router.events.pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd)
      ).subscribe(() => this.refreshStatutPaiement())
    }
  }

  ngOnDestroy(): void {
    this.notifSub?.unsubscribe()
    this.statutPaiementNavigationSub?.unsubscribe()
  }

  /**
   * Interroge GET /inscription/paiement/statut (apprenant / parent).
   * Échoue gracieusement : tout statut absent ou erreur ⇒ pas de bandeau.
   */
  refreshStatutPaiement(): void {
    this.statutPaiementService.getStatut().subscribe({
      next: (statut) => {
        if (statut && statut.statut === 'rouge') {
          this.paiementBloque = true
          this.statutPaiementMessage = statut.message || ''
          this.echeancesEnRetard = statut.echeancesEnRetard ?? 0
          this.montantRestant = statut.montantRestant
        } else {
          this.paiementBloque = false
        }
      },
      error: () => {
        this.paiementBloque = false
      }
    })
  }

  /**
   * Le bandeau est affiché uniquement si le paiement est bloqué ET que l'utilisateur
   * n'est pas déjà sur une page de régularisation (paiements / bordereaux).
   * Aucun redirect forcé : la restriction d'accès est gérée côté serveur (menu filtré).
   */
  get showPaiementBandeau(): boolean {
    if (!this.paiementBloque) return false
    const url = this.router.url
    return !this.REGULARISATION_ROUTES.some(route => url.startsWith(route))
  }

  get bandeauMessage(): string {
    if (this.statutPaiementMessage) return this.statutPaiementMessage
    if (this.echeancesEnRetard > 0) {
      return `Paiement en retard — ${this.echeancesEnRetard} échéance(s). Vos accès sont limités jusqu'à régularisation.`
    }
    return 'Paiement en retard. Vos accès sont limités jusqu\'à régularisation.'
  }

  private subscribeToSse(): void {
    this.notifSub = this.sseService.notifications$.subscribe((notif: SseNotification) => {
      if (!notif || typeof notif.id !== 'number') return

      if (this.knownNotificationIds.has(notif.id)) {
        // Déjà connue : simple mise à jour, sans unshift / incrément / son.
        const existante = this.notifications.find(n => n.id === notif.id)
        if (existante) {
          if (notif.message !== undefined) existante.message = notif.message
          if (notif.date !== undefined) existante.date = notif.date
          if (notif.lien !== undefined) existante.lien = notif.lien
          if (notif.titre !== undefined) existante.titre = notif.titre
          if (notif.type) existante.type = notif.type
          // Le statut "lu" ne doit jamais régresser suite à une réémission tardive.
          existante.lu = existante.lu === true || notif.lu === true
        }
        this.recalculerNonLues()
        return
      }

      this.knownNotificationIds.add(notif.id)
      this.notifications.unshift(notif)
      this.bornerNotifications()
      this.recalculerNonLues()
      if (!notif.lu) {
        this.soundService.play(notif.type)
      }
    })
  }

  private initialiserNotifications(): void {
    if (!this.rolesValue.isApprenant) {
      this.startPolling()
      return
    }

    this.http.get<any>(`${environment.API_MODULES.AUTH}/utilisateurs/moi`).subscribe({
      next: utilisateur => {
        if (utilisateur?.apprenant?.periode === 'en_ligne') {
          this.startPolling()
        }
      },
      error: () => {
        // Un profil indisponible ne doit pas produire une erreur E-learning visible.
      }
    })
  }

  private startPolling(): void {
    if (!this.rolesValue.isEnseignant && !this.rolesValue.isApprenant && !this.rolesValue.isInstitution && !this.rolesValue.isAdmin) return;

    this.notificationService.getAll().subscribe({
      next: (data) => {
        const liste = data || []
        this.notifications = liste.slice()
        this.knownNotificationIds.clear()
        liste.forEach(n => this.knownNotificationIds.add(n.id))
        this.bornerNotifications()
        this.recalculerNonLues()
      }
    });
  }

  marquerLu(id: number): void {
    this.notificationService.marquerLu(id).subscribe();
    const notif = this.notifications.find(n => n.id === id);
    if (notif && !notif.lu) {
      notif.lu = true;
      this.recalculerNonLues()
    }
  }

  /** Recalcule le badge depuis la liste courante (borné entre 0 et le total affiché). */
  private recalculerNonLues(): void {
    const total = this.notifications.length
    const nonLues = this.notifications.reduce((acc, n) => acc + (n && !n.lu ? 1 : 0), 0)
    this.nonLuesCount = Math.min(total, Math.max(0, nonLues))
  }

  /** Conserve les notifications les plus récentes (liste bornée en tête). */
  private bornerNotifications(): void {
    if (this.notifications.length > this.MAX_NOTIFICATIONS) {
      this.notifications.splice(this.MAX_NOTIFICATIONS)
    }
  }

  toggleSound(): void {
    this.soundEnabled = this.soundService.toggle()
  }

  hasPermission(key: string): boolean {
    return this.permissionState.hasPermission(key)
  }

  private getPanierCount(): void {
    this.panierParcoursChoisiService.getCount()
      .subscribe({
        next: (res) => {
          this.panierCount = res.count
        },
        error: (err) => {
          console.log(err)
        }
      })
  }

  logout(): void {
    this.authService.logout()
  }

  openMenu() {
    this.showMenu = true
    this.showProfileDropdown = false
    this.showNotifDropdown = false
    this.showPanierModal = false
  }

  closeMenu(): void {
    this.showMenu = false
  }

  toggleSidebar(): void {
    this.sidebarCollapsed = !this.sidebarCollapsed
    localStorage.setItem('sidebarCollapsed', String(this.sidebarCollapsed))
    this.sidebarState.setCollapsed(this.sidebarCollapsed)
  }

  onSidebarEnter(): void {
    if (this.sidebarCollapsed) {
      this.hoverExpanded = true
      this.sidebarState.setCollapsed(false)
    }
  }

  onSidebarLeave(): void {
    if (this.sidebarCollapsed) {
      this.hoverExpanded = false
      this.sidebarState.setCollapsed(true)
    }
  }

  openModal() {
    this.showMenu = false
    this.showProfileDropdown = false
    this.showNotifDropdown = false
    this.showPanierModal = true
  }

  closeModal(): void {
    this.showPanierModal = false
  }

  get sidebarExpanded(): boolean {
    return this.hoverExpanded || !this.sidebarCollapsed
  }

}
