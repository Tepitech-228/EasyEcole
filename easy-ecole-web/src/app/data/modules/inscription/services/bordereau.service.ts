import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { Bordereau } from '../models/Bordereau.model';
import { Utilisateur } from '../../auth/models/Utilisateur.model';

@Injectable({
  providedIn: 'root'
})
export class BordereauService {

  private readonly SERVICE_URL: string = `${environment.API_MODULES.INSCRIPTION}/bordereaux`

  constructor(private httpClient: HttpClient) { }

  getAll(params?: any): Observable<{ data: Bordereau[], pagination: any }> {
    let httpParams = new HttpParams();
    if (params) {
      Object.keys(params).forEach(key => {
        if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
          httpParams = httpParams.set(key, String(params[key]));
        }
      });
    }
    return this.httpClient.get<{ data: Bordereau[], pagination: any }>(`${this.SERVICE_URL}`, { params: httpParams });
  }

  getAImputer(params?: any): Observable<{
    data: Bordereau[],
    pagination: any,
    recouvreurs?: Pick<Utilisateur, 'id' | 'nom' | 'prenoms'>[],
    auditeurs?: Pick<Utilisateur, 'id' | 'nom' | 'prenoms'>[]
  }> {
    let httpParams = new HttpParams();
    if (params) {
      Object.keys(params).forEach(key => {
        if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
          httpParams = httpParams.set(key, String(params[key]));
        }
      });
    }
    return this.httpClient.get<{
      data: Bordereau[],
      pagination: any,
      recouvreurs?: Pick<Utilisateur, 'id' | 'nom' | 'prenoms'>[],
      auditeurs?: Pick<Utilisateur, 'id' | 'nom' | 'prenoms'>[]
    }>(`${environment.API_MODULES.INSCRIPTION}/finance/bordereaux-a-traiter`, { params: httpParams });
  }

  imputationPreview(id: string, montantPaiement: number, type?: string): Observable<any> {
    return this.httpClient.post<any>(`${environment.API_MODULES.INSCRIPTION}/finance/bordereaux/${id}/imputation-preview`, { montantPaiement, type })
  }

  verifierUnicite(params: any): Observable<any> {
    let httpParams = new HttpParams();
    Object.keys(params).forEach(key => {
      if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
        httpParams = httpParams.set(key, String(params[key]));
      }
    });
    return this.httpClient.get<any>(`${environment.API_MODULES.INSCRIPTION}/finance/bordereaux/verifier-unicite`, { params: httpParams });
  }

  verifierUniciteCabinet(params: any): Observable<any> {
    let httpParams = new HttpParams();
    Object.keys(params).forEach(key => {
      if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
        httpParams = httpParams.set(key, String(params[key]));
      }
    });
    return this.httpClient.get<any>(`${this.SERVICE_URL}/verifier-unicite`, { params: httpParams });
  }

  compositionPreview(id: string, montantPaiement: number): Observable<any> {
    return this.httpClient.post<any>(`${environment.API_MODULES.INSCRIPTION}/finance/bordereaux/${id}/composition-preview`, { montantPaiement })
  }

  saisir(id: string, payload: any): Observable<any> {
    return this.httpClient.put<any>(`${environment.API_MODULES.INSCRIPTION}/finance/bordereaux/${id}/saisir`, payload)
  }

  modifierBordereauTraite(id: string, payload: any): Observable<any> {
    return this.httpClient.put<any>(
      `${environment.API_MODULES.INSCRIPTION}/finance/bordereaux/${id}/modifier-traite`,
      payload
    )
  }

  supprimerBordereauTraite(id: string): Observable<{ success: boolean; message: string }> {
    return this.httpClient.delete<{ success: boolean; message: string }>(
      `${environment.API_MODULES.INSCRIPTION}/finance/bordereaux/${id}/traites`
    )
  }

  prendreEnChargeAudit(id: string): Observable<{ success: boolean }> {
    return this.httpClient.post<{ success: boolean }>(`${this.SERVICE_URL}/${id}/prise-en-charge`, {})
  }

  libererAudit(id: string): Observable<{ success: boolean; assigneAId: number | null }> {
    return this.httpClient.post<{ success: boolean; assigneAId: number | null }>(`${this.SERVICE_URL}/${id}/liberer`, {})
  }

  prendreEnChargeRecouvrement(id: string): Observable<{ success: boolean }> {
    return this.httpClient.post<{ success: boolean }>(`${environment.API_MODULES.INSCRIPTION}/finance/bordereaux/${id}/prise-en-charge`, {})
  }

  libererRecouvrement(id: string): Observable<{ success: boolean; assigneAId: number | null }> {
    return this.httpClient.post<{ success: boolean; assigneAId: number | null }>(`${environment.API_MODULES.INSCRIPTION}/finance/bordereaux/${id}/liberer`, {})
  }

  get(id: string): Observable<Bordereau> {
    return this.httpClient.get<Bordereau>(`${this.SERVICE_URL}/${id}`)
  }

  downloadBordereau(id: string): Observable<Blob> {
    return this.httpClient.get(
      `${environment.API_MODULES.INSCRIPTION}/bordereaux/${encodeURIComponent(id)}/download`,
      { responseType: 'blob' }
    )
  }

  upload(formData: FormData): Observable<Bordereau> {
    return this.httpClient.post<Bordereau>(`${this.SERVICE_URL}`, formData)
  }

  verifierAvantDepot(fichier: File): Observable<{
    success: boolean;
    extraction: {
      numeroBordereau: string | null;
      datePaiement: string | null;
      montant: number | null;
    } | null;
  }> {
    const formData = new FormData()
    formData.append('fichier', fichier, fichier.name)
    return this.httpClient.post<{
      success: boolean;
      extraction: {
        numeroBordereau: string | null;
        datePaiement: string | null;
        montant: number | null;
      } | null;
    }>(`${this.SERVICE_URL}/verifier`, formData)
  }

  valider(id: string, payload: { referenceBancaire: string; numeroBordereau: string; datePaiement: string; commentaire?: string }): Observable<Bordereau> {
    return this.httpClient.put<Bordereau>(`${this.SERVICE_URL}/${id}/valider`, payload)
  }

  corrigerBordereauAudite(id: string, payload: { numeroBordereau: string; datePaiement: string; referenceBancaire: string }): Observable<{ success: boolean; data: Bordereau }> {
    return this.httpClient.put<{ success: boolean; data: Bordereau }>(
      `${this.SERVICE_URL}/${id}/corriger-apres-audit`,
      payload
    )
  }

  rejeter(id: string, commentaire: string): Observable<Bordereau> {
    return this.httpClient.put<Bordereau>(`${this.SERVICE_URL}/${id}/rejeter`, { commentaire })
  }

  rejeterAImputer(id: string, commentaire: string): Observable<{ success: boolean; data: Bordereau }> {
    return this.httpClient.put<{ success: boolean; data: Bordereau }>(
      `${environment.API_MODULES.INSCRIPTION}/finance/bordereaux/${id}/rejeter`,
      { commentaire }
    )
  }

  traiter(id: string, payload: { type: string; montantConstate: number; referenceBancaire?: string; commentaire?: string }): Observable<{ success: boolean; data: Bordereau; lettrage: any }> {
    return this.httpClient.put<{ success: boolean; data: Bordereau; lettrage: any }>(`${this.SERVICE_URL}/${id}/traiter`, payload)
  }

  batchValider(ids: number[], commentaire?: string): Observable<{ success: boolean; count: number }> {
    return this.httpClient.put<{ success: boolean; count: number }>(`${this.SERVICE_URL}/batch/statut`, { ids, statut: 'valide', commentaire });
  }

  batchRejeter(ids: number[], commentaire: string): Observable<{ success: boolean; count: number }> {
    return this.httpClient.put<{ success: boolean; count: number }>(`${this.SERVICE_URL}/batch/statut`, { ids, statut: 'rejete', commentaire });
  }

  /**
   * GET /inscription/finance/situation-financiere
   * Liste paginée des étudiants avec leur situation financière complète.
   */
  getSituationFinanciere(params?: any): Observable<{ data: any[], pagination: any }> {
    let httpParams = new HttpParams();
    if (params) {
      Object.keys(params).forEach(key => {
        if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
          httpParams = httpParams.set(key, String(params[key]));
        }
      });
    }
    return this.httpClient.get<{ data: any[], pagination: any }>(
      `${environment.API_MODULES.INSCRIPTION}/finance/situation-financiere`,
      { params: httpParams }
    );
  }

  /**
   * GET /inscription/finance/situation-financiere/:utilisateurId
   * Détail complet de la situation financière d'un étudiant.
   */
  getSituationDetail(utilisateurId: string, params?: any): Observable<any> {
    let httpParams = new HttpParams();
    if (params) {
      Object.keys(params).forEach(key => {
        if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
          httpParams = httpParams.set(key, String(params[key]));
        }
      });
    }
    return this.httpClient.get<any>(
      `${environment.API_MODULES.INSCRIPTION}/finance/situation-financiere/${utilisateurId}`,
      { params: httpParams }
    );
  }
}
