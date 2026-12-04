import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import {
  SanteAnneeAcademique,
  SanteConsultation,
  SanteDossier,
  SanteDossierDetail,
  SanteEtudiant,
  SanteRapportAnnuel,
  SanteResume,
  SanteVaccination
} from '../models/sante.model';

interface ApiResponse<T> {
  success: boolean;
  data: T;
  pagination?: { page: number; limit: number; total: number; pages: number };
}

export type NewSanteConsultation = Omit<SanteConsultation, 'id'> & { anneeAcademiqueId: number };
export type NewSanteVaccination = Omit<SanteVaccination, 'id'> & { anneeAcademiqueId: number };

@Injectable({ providedIn: 'root' })
export class SanteService {
  private readonly api = `${environment.API_URL}/sante`;

  constructor(private http: HttpClient) {}

  getAnnees(): Observable<ApiResponse<SanteAnneeAcademique[]>> {
    return this.http.get<ApiResponse<SanteAnneeAcademique[]>>(`${this.api}/annees-academiques`);
  }

  getEtudiants(anneeAcademiqueId: number, q: string, page: number): Observable<ApiResponse<SanteEtudiant[]>> {
    let params = new HttpParams()
      .set('anneeAcademiqueId', anneeAcademiqueId)
      .set('limit', 100)
      .set('page', page);
    if (q.trim()) params = params.set('q', q.trim());
    return this.http.get<ApiResponse<SanteEtudiant[]>>(`${this.api}/dossiers`, { params });
  }

  createDossier(utilisateurId: number): Observable<ApiResponse<SanteDossier>> {
    return this.http.post<ApiResponse<SanteDossier>>(`${this.api}/dossiers`, { utilisateurId });
  }

  getDossier(id: number, anneeAcademiqueId: number): Observable<ApiResponse<SanteDossierDetail>> {
    const params = new HttpParams().set('anneeAcademiqueId', anneeAcademiqueId);
    return this.http.get<ApiResponse<SanteDossierDetail>>(`${this.api}/dossiers/${id}`, { params });
  }

  updateDossier(id: number, payload: Partial<SanteDossier>): Observable<ApiResponse<SanteDossier>> {
    return this.http.put<ApiResponse<SanteDossier>>(`${this.api}/dossiers/${id}`, payload);
  }

  addConsultation(
    dossierId: number,
    payload: NewSanteConsultation
  ): Observable<ApiResponse<SanteConsultation>> {
    return this.http.post<ApiResponse<SanteConsultation>>(
      `${this.api}/dossiers/${dossierId}/consultations`,
      payload
    );
  }

  addVaccination(
    dossierId: number,
    payload: NewSanteVaccination
  ): Observable<ApiResponse<SanteVaccination>> {
    return this.http.post<ApiResponse<SanteVaccination>>(
      `${this.api}/dossiers/${dossierId}/vaccinations`,
      payload
    );
  }

  getRapport(anneeAcademiqueId: number): Observable<ApiResponse<SanteRapportAnnuel>> {
    const params = new HttpParams().set('anneeAcademiqueId', anneeAcademiqueId);
    return this.http.get<ApiResponse<SanteRapportAnnuel>>(`${this.api}/rapports/annuel`, { params });
  }

  getMesSuivis(): Observable<ApiResponse<SanteResume[]>> {
    return this.http.get<ApiResponse<SanteResume[]>>(`${this.api}/mes-suivis`);
  }
}
