import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

export interface ExternalApplication {
  id: number;
  name: string;
  code: string;
  partnerUsername: string | null;
  environment: 'local' | 'recette' | 'production';
  active: boolean;
  allowedScopes: string[];
  allowedSiteIds: number[];
  allowedIpAddresses: string[];
  webhookUrl?: string | null;
  rateLimitPerMinute: number;
  expiresAt?: string | null;
  lastUsedAt?: string | null;
}

@Injectable({ providedIn: 'root' })
export class ExternalIntegrationService {
  private readonly baseUrl = `${environment.API_MODULES.AUTH}/integrations`;

  constructor(private http: HttpClient) {}

  listScopes(): Observable<{ success: boolean; data: string[] }> {
    return this.http.get<{ success: boolean; data: string[] }>(`${this.baseUrl}/scopes`);
  }

  listRoutes(): Observable<{ success: boolean; data: Array<{ method: string; path: string; scope: string; description: string }> }> {
    return this.http.get<{ success: boolean; data: Array<{ method: string; path: string; scope: string; description: string }> }>(`${this.baseUrl}/routes`);
  }

  list(): Observable<{ success: boolean; data: ExternalApplication[] }> {
    return this.http.get<{ success: boolean; data: ExternalApplication[] }>(`${this.baseUrl}/applications`);
  }

  create(payload: any, partnerPhoto?: File | null): Observable<any> {
    const formData = new FormData();
    Object.entries(payload).forEach(([key, value]) => {
      if (value === undefined || value === null) return;
      formData.append(key, Array.isArray(value) ? JSON.stringify(value) : String(value));
    });
    if (partnerPhoto) formData.append('partnerPhoto', partnerPhoto);
    return this.http.post(`${this.baseUrl}/applications`, formData);
  }

  update(id: number, payload: any): Observable<any> {
    return this.http.put(`${this.baseUrl}/applications/${id}`, payload);
  }

  rotatePassword(id: number): Observable<any> {
    return this.http.post(`${this.baseUrl}/applications/${id}/rotate-password`, {});
  }

  rotateSecret(id: number): Observable<any> {
    return this.http.post(`${this.baseUrl}/applications/${id}/rotate-secret`, {});
  }

  listRouteKeys(id: number): Observable<any> {
    return this.http.get(`${this.baseUrl}/applications/${id}/route-keys`);
  }

  rotateRouteKey(applicationId: number, routeKeyId: string): Observable<any> {
    return this.http.post(
      `${this.baseUrl}/applications/${applicationId}/route-keys/${routeKeyId}/rotate`,
      {},
    );
  }

  listAudit(applicationId?: number): Observable<any> {
    const params = applicationId ? `?applicationId=${applicationId}` : '';
    return this.http.get(`${this.baseUrl}/audit${params}`);
  }

  listDeliveries(applicationId?: number): Observable<any> {
    const params = applicationId ? `/${applicationId}` : '';
    return this.http.get(`${this.baseUrl}/deliveries${params}`);
  }
}
