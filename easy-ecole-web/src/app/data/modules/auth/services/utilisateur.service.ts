import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { Utilisateur } from '../models/Utilisateur.model';

@Injectable({
  providedIn: 'root'
})
export class UtilisateurService {

  private readonly SERVICE_URL: string = `${environment.API_MODULES.AUTH}/utilisateurs`

  constructor(private httpClient: HttpClient) { }

  getAll(etablissementId?: number): Observable<Utilisateur[]> {
    const params = etablissementId ? new HttpParams().set('etablissementId', String(etablissementId)) : undefined
    return this.httpClient.get<Utilisateur[]>(`${this.SERVICE_URL}`, { params })
  }

  get(id?: string): Observable<Utilisateur> {
    const url = id ? `${this.SERVICE_URL}/${encodeURIComponent(id)}` : `${this.SERVICE_URL}/moi`
    return this.httpClient.get<Utilisateur>(url)
  }

  update(utilisateur: Utilisateur): Observable<Utilisateur> {
    return this.httpClient.put<Utilisateur>(`${this.SERVICE_URL}/`, utilisateur)
  }

  adminCreate(data: any, photo: File): Observable<any> {
    const formData = new FormData()
    formData.append('data', JSON.stringify(data))
    formData.append('photo', photo, photo.name)
    return this.httpClient.post(`${this.SERVICE_URL}`, formData)
  }

  adminUpdate(id: string, data: any, photo?: File | null): Observable<any> {
    if (!photo) {
      return this.httpClient.put(`${this.SERVICE_URL}/${id}`, data)
    }
    const formData = new FormData()
    formData.append('data', JSON.stringify(data))
    formData.append('photo', photo, photo.name)
    return this.httpClient.put(`${this.SERVICE_URL}/${id}`, formData)
  }

  updateAccountActivation(id: string, compteActif: boolean): Observable<{ success: boolean, data: { compteActif: boolean } }> {
    return this.httpClient.patch<{ success: boolean, data: { compteActif: boolean } }>(
      `${this.SERVICE_URL}/${encodeURIComponent(id)}/activation`,
      { compteActif },
    )
  }

  delete(id: string): Observable<any> {
    return this.httpClient.delete(`${this.SERVICE_URL}/${id}`)
  }

  getCount(): Observable<{ success: boolean, count: number }> {
    return this.httpClient.get<{ success: boolean, count: number }>(`${this.SERVICE_URL}/statistics/count`)
  }
}
