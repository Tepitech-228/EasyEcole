import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { ListeNoteEvaluation } from '../models/ListeNoteEvaluation.model';

@Injectable({
  providedIn: 'root'
})
export class ListeNoteEvaluationService {

  private readonly SERVICE_URL: string = `${environment.API_MODULES.INSCRIPTION}/listesNoteEvaluation`

  constructor(private httpClient: HttpClient) { }

  getAll(): Observable<ListeNoteEvaluation[]> {
    return this.httpClient.get<ListeNoteEvaluation[]>(`${this.SERVICE_URL}`)
  }

  getPvSummary(): Observable<any[]> {
    return this.httpClient.get<any[]>(`${this.SERVICE_URL}/pv-summary`)
  }

  get(id: string): Observable<ListeNoteEvaluation> {
    return this.httpClient.get<ListeNoteEvaluation>(`${this.SERVICE_URL}/${id}`)
  }

  publier(id: string): Observable<ListeNoteEvaluation> {
    return this.httpClient.post<ListeNoteEvaluation>(`${this.SERVICE_URL}/${id}/publier`, {})
  }

  envoyer(id: number): Observable<any> {
    return this.httpClient.post(`${this.SERVICE_URL}/${id}/envoyer`, {})
  }

  valider(id: number): Observable<any> {
    return this.httpClient.post(`${this.SERVICE_URL}/${id}/valider`, {})
  }

  retourner(id: number, motif: string): Observable<any> {
    return this.httpClient.post(`${this.SERVICE_URL}/${id}/retourner`, { motif })
  }

  getCorrections(): Observable<any[]> {
    return this.httpClient.get<any[]>(`${this.SERVICE_URL}/corrections`)
  }

  validerCorrection(id: number): Observable<any> {
    return this.httpClient.post(`${this.SERVICE_URL}/corrections/${id}/valider`, {})
  }

  executerCorrection(id: number): Observable<any> {
    return this.httpClient.post(`${this.SERVICE_URL}/corrections/${id}/executer`, {})
  }

  getSuivi(): Observable<any[]> {
    return this.httpClient.get<any[]>(`${this.SERVICE_URL}/suivi`)
  }

  bloquerSaisie(id: number, motif: string, saisieBloqueeJusqua?: string): Observable<any> {
    return this.httpClient.post(`${this.SERVICE_URL}/${id}/bloquer`, { motif, saisieBloqueeJusqua })
  }

  debloquerSaisie(id: number, motif: string): Observable<any> {
    return this.httpClient.post(`${this.SERVICE_URL}/${id}/debloquer`, { motif })
  }

  cloturerSaisie(id: number, motif: string): Observable<any> {
    return this.httpClient.post(`${this.SERVICE_URL}/${id}/cloturer`, { motif })
  }

  ouvrirFenetreCorrection(id: number, motif: string, dateLimiteSaisie: string): Observable<any> {
    return this.httpClient.post(`${this.SERVICE_URL}/${id}/ouvrir-correction`, { motif, dateLimiteSaisie })
  }

  create(liste: ListeNoteEvaluation): Observable<ListeNoteEvaluation> {
    return this.httpClient.post<ListeNoteEvaluation>(`${this.SERVICE_URL}`, liste)
  }

  verifierDoublon(params: {
    anneeAcademiqueId: number;
    semestre?: string;
    classeId: number;
    coursId: number;
    ecueId: number;
    typeNoteEvaluationId: number;
  }): Observable<any> {
    return this.httpClient.get(`${this.SERVICE_URL}/verifier-doublon`, { params: params as any })
  }

  creerEnLot(body: any): Observable<any> {
    return this.httpClient.post(`${this.SERVICE_URL}/creation-lot`, body)
  }

  update(liste: ListeNoteEvaluation): Observable<ListeNoteEvaluation> {
    return this.httpClient.put<ListeNoteEvaluation>(`${this.SERVICE_URL}/${liste.id!}`, liste)
  }

  delete(id: string): Observable<any> {
    return this.httpClient.delete(`${this.SERVICE_URL}/${id}`)
  }

  exportPv(id: string, format: 'pdf' | 'excel'): Observable<Blob> {
    return this.httpClient.get(`${this.SERVICE_URL}/${id}/export-pv`, {
      params: { format },
      responseType: 'blob'
    })
  }
}
