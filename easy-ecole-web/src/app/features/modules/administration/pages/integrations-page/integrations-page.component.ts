import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ToastService } from 'src/app/core/services/toast.service';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import {
  ExternalApplication,
  ExternalIntegrationService,
} from 'src/app/data/modules/admin/services/external-integration.service';
import { EtablissementService } from 'src/app/data/modules/etablissement/services/etablissement.service';
import { Etablissement } from 'src/app/data/modules/etablissement/models/Etablissement.model';

@Component({
  selector: 'app-integrations-page',
  templateUrl: './integrations-page.component.html',
})
export class IntegrationsPageComponent extends BaseComponentClass implements OnInit {
  applications: ExternalApplication[] = [];
  routes: Array<{ method: string; path: string; scope: string; description: string }> = [];
  sites: Etablissement[] = [];
  loading = false;
  saving = false;
  showCreateModal = false;
  showSecretModal = false;
  generatedPartnerUsername = '';
  generatedPartnerPassword = '';
  generatedPartnerPortalUrl = '';
  partnerPhotoFile: File | null = null;
  partnerPhotoName = '';
  generatedRouteKeys: Array<{ route: string; routeKeyId: string; routeKey: string }> = [];
  auditRows: any[] = [];

  createForm: FormGroup;

  constructor(
    private integrationService: ExternalIntegrationService,
    private etablissementService: EtablissementService,
    private toast: ToastService,
    private fb: FormBuilder,
  ) {
    super();
    this.createForm = this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(150)]],
      code: ['', [Validators.required, Validators.maxLength(100), Validators.pattern(/^[a-z0-9_-]+$/)]],
      partnerUsername: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(100), Validators.pattern(/^[a-zA-Z0-9._-]+$/)]],
      environment: ['recette', Validators.required],
      active: [true],
      allowedRoutes: [[]],
      allowedSiteIds: [[]],
      allowedIpAddresses: [''],
      webhookUrl: [''],
      rateLimitPerMinute: [300, [Validators.required, Validators.min(1), Validators.max(10000)]],
      expiresAt: [''],
    });
  }

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.loading = true;
    this.integrationService.listRoutes().subscribe({
      next: response => this.routes = response.data || [],
      error: () => this.toast.error('Impossible de charger les routes API'),
    });
    this.etablissementService.getAll().subscribe({
      next: sites => this.sites = Array.isArray(sites) ? sites : [],
      error: () => this.toast.error('Impossible de charger les sites'),
    });
    this.integrationService.list().subscribe({
      next: response => {
        this.applications = response.data || [];
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.toast.error('Impossible de charger les applications partenaires');
      },
    });
  }

  ouvrirCreation(): void {
    this.partnerPhotoFile = null;
    this.partnerPhotoName = '';
    this.createForm.reset({
      name: '',
      code: '',
      partnerUsername: '',
      environment: 'recette',
      active: true,
      allowedRoutes: [],
      allowedSiteIds: [],
      allowedIpAddresses: '',
      webhookUrl: '',
      rateLimitPerMinute: 300,
      expiresAt: '',
    });
    this.showCreateModal = true;
  }

  fermerCreation(): void {
    this.showCreateModal = false;
  }

  toggleRoute(routePath: string): void {
    const value = this.createForm.get('allowedRoutes')?.value as string[] || [];
    const next = value.includes(routePath)
      ? value.filter(item => item !== routePath)
      : [...value, routePath];
    this.createForm.get('allowedRoutes')?.setValue(next);
  }

  routeSelectionnee(routePath: string): boolean {
    return (this.createForm.get('allowedRoutes')?.value as string[] || []).includes(routePath);
  }

  toggleSite(siteId: number): void {
    const value = this.createForm.get('allowedSiteIds')?.value as number[] || [];
    const next = value.includes(siteId)
      ? value.filter(item => item !== siteId)
      : [...value, siteId];
    this.createForm.get('allowedSiteIds')?.setValue(next);
  }

  siteSelectionne(siteId: number): boolean {
    return (this.createForm.get('allowedSiteIds')?.value as number[] || []).includes(siteId);
  }

  selectionnerPhoto(event: Event): void {
    const input = event.target as HTMLInputElement;
    const photo = input.files?.[0] || null;
    if (!photo) {
      this.partnerPhotoFile = null;
      this.partnerPhotoName = '';
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(photo.type) || photo.size > 2 * 1024 * 1024) {
      input.value = '';
      this.partnerPhotoFile = null;
      this.partnerPhotoName = '';
      this.toast.error('Choisis une photo JPEG, PNG ou WebP de 2 Mo maximum.');
      return;
    }
    this.partnerPhotoFile = photo;
    this.partnerPhotoName = photo.name;
  }

  creer(): void {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }

    const raw = this.createForm.getRawValue();
    const payload = {
      ...raw,
      allowedIpAddresses: String(raw.allowedIpAddresses || '')
        .split(/[\n,\s]+/)
        .map((value: string) => value.trim())
        .filter((value: string) => !!value),
    };

    this.saving = true;
    this.integrationService.create(payload, this.partnerPhotoFile).subscribe({
      next: response => {
        this.saving = false;
        this.fermerCreation();
        this.partnerPhotoFile = null;
        this.partnerPhotoName = '';
        this.generatedPartnerUsername = response.data.partner_username;
        this.generatedPartnerPassword = response.data.partner_temporary_password;
        this.generatedPartnerPortalUrl = response.data.portal_url;
        this.generatedRouteKeys = response.data.route_keys || [];
        this.showSecretModal = true;
        this.charger();
        this.toast.success('Application partenaire créée');
      },
      error: err => {
        this.saving = false;
        this.toast.error(err.error?.message || 'Création impossible');
      },
    });
  }

  basculer(application: ExternalApplication): void {
    this.integrationService.update(application.id, { active: !application.active }).subscribe({
      next: () => {
        application.active = !application.active;
        this.toast.success(application.active ? 'Application activée' : 'Application désactivée');
      },
      error: err => this.toast.error(err.error?.message || 'Modification impossible'),
    });
  }

  renouvelerMotDePasse(application: ExternalApplication): void {
    this.integrationService.rotatePassword(application.id).subscribe({
      next: response => {
        this.generatedPartnerUsername = response.data.username;
        this.generatedPartnerPassword = response.data.temporary_password;
        this.generatedPartnerPortalUrl = response.data.portal_url;
        this.generatedRouteKeys = [];
        this.showSecretModal = true;
        this.toast.success('Mot de passe partenaire renouvelé');
      },
      error: err => this.toast.error(err.error?.message || 'Renouvellement impossible'),
    });
  }

  renouvelerSecret(application: ExternalApplication): void {
    this.integrationService.rotateSecret(application.id).subscribe({
      next: response => {
        this.generatedPartnerUsername = '';
        this.generatedPartnerPassword = '';
        this.generatedPartnerPortalUrl = '';
        this.generatedRouteKeys = [{
          route: 'Secret applicatif',
          routeKeyId: 'client_secret',
          routeKey: response.data.client_secret,
        }];
        this.showSecretModal = true;
        this.toast.success('Secret applicatif renouvelé');
      },
      error: err => this.toast.error(err.error?.message || 'Renouvellement impossible'),
    });
  }

  fermerSecrets(): void {
    this.showSecretModal = false;
    this.generatedPartnerUsername = '';
    this.generatedPartnerPassword = '';
    this.generatedPartnerPortalUrl = '';
    this.generatedRouteKeys = [];
  }

  chargerAudit(application: ExternalApplication): void {
    this.integrationService.listAudit(application.id).subscribe({
      next: response => this.auditRows = response.data || [],
      error: () => this.toast.error('Impossible de charger le journal'),
    });
  }
}
