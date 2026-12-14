import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { DemandeDocument, VerifierAccesDemandeDocument, MesDocumentItem } from '../models/DemandeDocument.model';

@Injectable({ providedIn: 'root' })
export class DemandeDocumentService {
  private readonly SERVICE_URL: string = `${environment.API_MODULES.SCOLARITE}/demandesDocument`

  constructor(private httpClient: HttpClient) { }

  getAll(params?: any): Observable<{ data: DemandeDocument[], pagination: any }> {
    let httpParams = new HttpParams();
    if (params) {
      Object.keys(params).forEach(key => {
        if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
          httpParams = httpParams.set(key, String(params[key]));
        }
      });
    }
    return this.httpClient.get<{ data: DemandeDocument[], pagination: any }>(`${this.SERVICE_URL}/`, { params: httpParams });
  }

  get(id: string): Observable<DemandeDocument> {
    return this.httpClient.get<DemandeDocument>(`${this.SERVICE_URL}/${id}`);
  }

  create(data: Partial<DemandeDocument>): Observable<DemandeDocument> {
    return this.httpClient.post<DemandeDocument>(`${this.SERVICE_URL}`, data);
  }

  getMesPaiementsDisponibles(typeDocumentId: number): Observable<any[]> {
    return this.httpClient.get<any[]>(`${this.SERVICE_URL}/paiements-disponibles`, {
      params: new HttpParams().set('typeDocumentId', String(typeDocumentId))
    });
  }

  sauvegarderProgression(id: string, etapeWizard: number): Observable<DemandeDocument> {
    return this.httpClient.patch<DemandeDocument>(`${this.SERVICE_URL}/${id}/progression`, { etapeWizard });
  }

  televerserPiece(id: string, cle: string, fichier: File): Observable<any> {
    const formData = new FormData();
    formData.append('cle', cle);
    formData.append('fichier', fichier);
    return this.httpClient.post(`${this.SERVICE_URL}/${id}/pieces`, formData);
  }

  soumettreWizard(id: string): Observable<DemandeDocument> {
    return this.httpClient.post<DemandeDocument>(`${this.SERVICE_URL}/${id}/soumettre`, {});
  }

  telechargerPiece(id: string, pieceId: number): Observable<Blob> {
    return this.httpClient.get(`${this.SERVICE_URL}/${id}/pieces/${pieceId}`, { responseType: 'blob' });
  }

  telechargerDocumentPret(id: string): Observable<Blob> {
    return this.httpClient.get(`${this.SERVICE_URL}/${id}/document-pdf`, { responseType: 'blob' });
  }

  auditerPiece(id: string, pieceId: number, statutAudit: 'validee' | 'rejetee', motif?: string): Observable<any> {
    return this.httpClient.put(`${this.SERVICE_URL}/${id}/pieces/${pieceId}/audit`, { statutAudit, motif });
  }

  getDemandesComite(): Observable<{ data: DemandeDocument[] }> {
    return this.httpClient.get<{ data: DemandeDocument[] }>(`${this.SERVICE_URL}/comite/demandes`);
  }

  voterComite(id: string, decision: 'valider' | 'corriger', motif?: string): Observable<any> {
    return this.httpClient.post(`${this.SERVICE_URL}/${id}/comite/voter`, { decision, motif });
  }

  updateStatus(id: string, statut: string): Observable<DemandeDocument> {
    return this.httpClient.put<DemandeDocument>(`${this.SERVICE_URL}/${id}`, { statut });
  }

  batchUpdateStatus(ids: number[], statut: string): Observable<{ success: boolean; count: number }> {
    return this.httpClient.put<{ success: boolean; count: number }>(`${this.SERVICE_URL}/batch/statut`, { ids, statut });
  }

  delete(id: string): Observable<any> {
    return this.httpClient.delete(`${this.SERVICE_URL}/${id}`);
  }

  /** État précis d'une demande : gratuit/payant, montant, frais payés, source */
  verifierAcces(id: string): Observable<VerifierAccesDemandeDocument> {
    return this.httpClient.get<VerifierAccesDemandeDocument>(`${this.SERVICE_URL}/${id}/verifier-acces`);
  }

  passerEnPreparation(id: string): Observable<DemandeDocument> {
    return this.httpClient.put<DemandeDocument>(`${this.SERVICE_URL}/${id}/preparer`, {});
  }

  genererDocument(id: string): Observable<DemandeDocument> {
    return this.httpClient.put<DemandeDocument>(`${this.SERVICE_URL}/${id}/generer`, {});
  }

  confirmerImpression(id: string): Observable<DemandeDocument> {
    return this.httpClient.post<DemandeDocument>(
      `${environment.API_MODULES.SCOLARITE}/secretariat/documents/${id}/imprimer`,
      {}
    );
  }

  confirmerRemise(id: string, retirantNom: string, signaturePath?: string): Observable<DemandeDocument> {
    return this.httpClient.put<DemandeDocument>(
      `${environment.API_MODULES.SCOLARITE}/secretariat/demandesDocument/${id}/remettre`,
      { retirantNom, signaturePath: signaturePath || null }
    );
  }

  reimprimer(id: string, motif: string): Observable<any> {
    return this.httpClient.post<any>(
      `${environment.API_MODULES.SCOLARITE}/secretariat/documents/${id}/reimprimer`,
      { motif }
    );
  }

  imprimerLot(documentIds: number[]): Observable<any> {
    return this.httpClient.post<any>(
      `${environment.API_MODULES.SCOLARITE}/secretariat/documents/impression-lot`,
      { documentIds }
    );
  }

  rejeter(id: string, motif: string): Observable<DemandeDocument> {
    return this.httpClient.put<DemandeDocument>(`${this.SERVICE_URL}/${id}/rejeter`, { motif });
  }

  /** Liste enrichie des documents de l'étudiant connecté */
  getMesDocuments(): Observable<MesDocumentItem[]> {
    return this.httpClient.get<MesDocumentItem[]>(`${this.SERVICE_URL}/mes-documents`);
  }

  getAutorisationsProvisoires(): Observable<{ data: DemandeDocument[], pagination: any }> {
    return this.httpClient.get<{ data: DemandeDocument[], pagination: any }>(`${this.SERVICE_URL}/autorisations-provisoires`);
  }

  downloadAutorisationProvisoire(id: string | number): Observable<Blob> {
    return this.httpClient.get(`${this.SERVICE_URL}/autorisations-provisoires/${id}/download`, { responseType: 'blob' });
  }
}
