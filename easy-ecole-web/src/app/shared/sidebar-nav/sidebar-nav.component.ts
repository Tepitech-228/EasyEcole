import { Component, Input, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { MenuService, MenuPole, MenuGroup } from 'src/app/core/services/menu.service';
import { AuthService, SiteUtilisateur } from 'src/app/data/modules/auth/services/auth.service';
import { LocalStorageService } from 'src/app/core/services/local-storage.service';
import { JwtTokenService } from 'src/app/core/services/jwt-token.service';
import { RolesUtilisateur } from 'src/app/data/enums/RolesUtilisateur';

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function normalizeSiteList(sites: SiteUtilisateur[]): SiteUtilisateur[] {
  const sitesParId = new Map<number, SiteUtilisateur>();
  sites.forEach(site => {
    if (!sitesParId.has(site.id)) sitesParId.set(site.id, site);
  });

  return Array.from(sitesParId.values()).sort((a, b) =>
    a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' }) || a.id - b.id
  );
}

export function filterMenuPoles(poles: MenuPole[], query: string): MenuPole[] {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return [];

  return poles
    .map(pole => {
      const poleMatches = normalizeSearchText(pole.label).includes(normalizedQuery);
      const groups = pole.groups
        .map(group => {
          const groupMatches = normalizeSearchText(group.label).includes(normalizedQuery);
          const matchingItems = group.items.filter(item =>
            normalizeSearchText(item.label).includes(normalizedQuery)
          );
          if (poleMatches || groupMatches) return group;
          return matchingItems.length > 0 ? { ...group, items: matchingItems } : null;
        })
        .filter((group): group is MenuGroup => group !== null);

      return poleMatches || groups.length > 0 ? { ...pole, groups } : null;
    })
    .filter((pole): pole is MenuPole => pole !== null);
}

@Component({
  selector: 'app-sidebar-nav',
  templateUrl: './sidebar-nav.component.html',
  styleUrls: ['./sidebar-nav.component.scss']
})
export class SidebarNavComponent implements OnInit {
  @Input() searchQuery: string = '';
  @Input() closeMenu: () => void = () => {};

  poles: MenuPole[] = [];
  activePoleLabel: string | null = null;
  openGroupLabel: string | null = null;
  mosaicOpen = true;
  openItemLabel: string | null = null;

  loading: boolean = true;
  sites: SiteUtilisateur[] = [];
  sitesLoading = false;
  siteActifId: number | null = null;
  siteLoading = false;
  siteError = '';
  isStudent = false;


  private poleColors: Record<string, string> = {
    'Pedagogique': '#2563EB',
    'Financier': '#10B981',
    'Ressources Humaines': '#8B5CF6',
    'Communication & Collaboration': '#F59E0B',
    'Archivages Numeriques': '#92400E',
    'E-Learning': '#14B8A6',
    'Administration & Systeme': '#64748B',
    'Gestion documentaire': '#0891B2',
    'Espace Parents': '#EC4899',
    'Qualite': '#84CC16',
    'Santé': '#0F766E',
  };

  private hexToRgba(hex: string, alpha: number): string {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  getPoleColor(poleLabel: string): string {
    return this.poleColors[poleLabel] || '#2563EB';
  }

  getPoleBg(poleLabel: string): string {
    return this.hexToRgba(this.getPoleColor(poleLabel), 0.15);
  }

  getPoleBgActive(poleLabel: string): string {
    return this.hexToRgba(this.getPoleColor(poleLabel), 0.30);
  }

  get activePoleColor(): string {
    return this.getPoleColor(this.activePoleLabel || '');
  }

  get activePoleColorLight(): string {
    return this.hexToRgba(this.activePoleColor, 0.25);
  }

  constructor(
    private menuService: MenuService,
    private authService: AuthService,
    private localStorage: LocalStorageService,
    private jwtTokenService: JwtTokenService
  ) {}

  ngOnInit(): void {
    this.menuService.getMenu().subscribe(poles => {
      this.poles = poles;
      this.loading = false;
      if (poles.length > 0) {
        this.activePoleLabel = poles[0].label;
      }
    });
    const token = this.localStorage.get(LocalStorageService.AUTH_TOKEN);
    if (token) {
      this.jwtTokenService.setToken(token);
      const tokenData = this.jwtTokenService.getDecodeToken() as {
        role?: string;
        etablissementId?: string | number;
      };
      this.isStudent = tokenData?.role === RolesUtilisateur.APPRENANT;
      const tokenSiteId = Number(tokenData?.etablissementId);

      if (this.isStudent) {
        this.siteActifId = Number.isSafeInteger(tokenSiteId) && tokenSiteId > 0
          ? tokenSiteId
          : null;
        return;
      }

      this.siteActifId = Number.isSafeInteger(tokenSiteId) && tokenSiteId > 0
        ? tokenSiteId
        : null;
      this.chargerSites(this.siteActifId);
    } else {
      this.chargerSites(null);
    }
  }

  private chargerSites(sitePrefereId: number | null): void {
    this.sitesLoading = true;
    this.siteError = '';
    this.authService.getSitesMoi().subscribe({
      next: sites => {
        this.sites = normalizeSiteList(sites);
        const sitePrefere = this.sites.find(site => site.id === sitePrefereId) || this.sites[0];
        this.siteActifId = sitePrefere?.id ?? null;
        this.sitesLoading = false;
        if (sitePrefere && sitePrefere.id !== sitePrefereId) {
          this.activerSite(sitePrefere.id);
        }
      },
      error: () => {
        this.siteError = 'Les sites disponibles n’ont pas pu être chargés.';
        this.sitesLoading = false;
      }
    });
  }

  getSiteLabel(site: SiteUtilisateur): string {
    const nomNormalise = normalizeSearchText(site.nom);
    const homonymes = this.sites.filter(
      autreSite => normalizeSearchText(autreSite.nom) === nomNormalise
    );
    if (homonymes.length < 2) return site.nom;

    const details = [site.ville, site.code].filter((value): value is string => !!value).join(' · ');
    return `${site.nom}${details ? ` — ${details}` : ''} (#${site.id})`;
  }

  changerSite(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const etablissementId = Number(select.value);
    if (!Number.isSafeInteger(etablissementId) || etablissementId <= 0) {
      select.value = this.siteActifId ? String(this.siteActifId) : '';
      return;
    }
    if (etablissementId === this.siteActifId) return;
    this.activerSite(etablissementId);
  }

  private activerSite(etablissementId: number): void {
    const ancienSiteActifId = this.siteActifId;
    this.siteActifId = etablissementId;
    this.siteLoading = true;
    this.siteError = '';
    this.authService.definirSiteActif(etablissementId).subscribe({
      next: response => {
        if (!response.accessToken || Number(response.etablissementId) !== etablissementId) {
          this.siteActifId = ancienSiteActifId;
          this.siteError = 'Le serveur n’a pas confirmé le site choisi.';
          this.siteLoading = false;
          return;
        }
        this.localStorage.set(LocalStorageService.AUTH_TOKEN, response.accessToken);
        window.location.reload();
      },
      error: (error: HttpErrorResponse) => {
        this.siteActifId = ancienSiteActifId;
        this.siteError = typeof error.error?.message === 'string' && error.error.message.trim()
          ? error.error.message
          : 'Le site actif n’a pas pu être modifié.';
        this.siteLoading = false;
      }
    });
  }

  get activePole(): MenuPole | null {
    return this.poles.find(p => p.label === this.activePoleLabel) || null;
  }

  toggleMosaic(): void {
    this.mosaicOpen = !this.mosaicOpen;
  }





  selectPole(poleId: string): void {
    this.activePoleLabel = poleId;
    this.openGroupLabel = null;
    this.openItemLabel = null;
    this.mosaicOpen = false;
  }



  toggleGroup(label: string): void {
    this.openGroupLabel = this.openGroupLabel === label ? null : label;
  }

  isGroupOpen(label: string): boolean {
    return this.openGroupLabel === label;
  }

  get activeGroups(): MenuGroup[] {
    const pole = this.poles.find(p => p.label === this.activePoleLabel);
    return pole ? pole.groups : [];
  }

  get isSearching(): boolean {
    return normalizeSearchText(this.searchQuery).length > 0;
  }

  get searchResults(): MenuPole[] {
    return filterMenuPoles(this.poles, this.searchQuery);
  }

  onItemClick(): void {
    this.closeMenu();
  }
}
