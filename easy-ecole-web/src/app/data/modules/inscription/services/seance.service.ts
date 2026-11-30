import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { ConflitSeance, PlanningEvent, Seance } from '../models/Seance.model';

@Injectable({
  providedIn: 'root'
})
export class SeanceService {

  private readonly SERVICE_URL: string = `${environment.API_MODULES.INSCRIPTION}/seances`

  constructor(private httpClient: HttpClient) { }

  getAll(): Observable<Seance[]> {
    return this.httpClient.get<Seance[]>(`${this.SERVICE_URL}`)
  }

  getPlanning(semaineDebut: string, semaineFin: string, enseignantId?: string, classeId?: string, etablissementId?: string): Observable<PlanningEvent[]> {
    let url = `${this.SERVICE_URL}/planning?semaineDebut=${semaineDebut}&semaineFin=${semaineFin}`
    if (enseignantId) url += `&enseignantId=${enseignantId}`
    if (classeId) url += `&classeId=${classeId}`
    if (etablissementId) url += `&etablissementId=${encodeURIComponent(etablissementId)}`
    return this.httpClient.get<PlanningEvent[]>(url)
  }

  get(id: string, etablissementId?: number): Observable<Seance> {
    const params = etablissementId ? new HttpParams().set('etablissementId', String(etablissementId)) : undefined
    return this.httpClient.get<Seance>(`${this.SERVICE_URL}/${id}`, { params })
  }

  create(seance: Seance): Observable<Seance> {
    return this.httpClient.post<Seance>(`${this.SERVICE_URL}`, seance)
  }

  update(seance: Seance): Observable<Seance> {
    return this.httpClient.put<Seance>(`${this.SERVICE_URL}/${seance.id!}`, seance)
  }

  delete(id: string, etablissementId?: number): Observable<any> {
    const params = etablissementId ? new HttpParams().set('etablissementId', String(etablissementId)) : undefined
    return this.httpClient.delete(`${this.SERVICE_URL}/${id}`, { params })
  }

  checkConflits(data: any): Observable<ConflitSeance[]> {
    return this.httpClient.post<ConflitSeance[]>(`${this.SERVICE_URL}/check-conflits`, data)
  }

  getTeacherDashboard(): Observable<any> {
    return this.httpClient.get(`${this.SERVICE_URL}/tableau-de-bord`)
  }

  pointerDebut(seanceId: string, date: string): Observable<any> {
    return this.httpClient.post(`${this.SERVICE_URL}/${seanceId}/pointage/debut`, { date })
  }

  pointerFin(seanceId: string, date: string, motifDepart?: string): Observable<any> {
    return this.httpClient.post(`${this.SERVICE_URL}/${seanceId}/pointage/fin`, { date, motifDepart })
  }

  getVolumesEnseignants(mois: string): Observable<any> {
    return this.httpClient.get(`${this.SERVICE_URL}/volumes-enseignants`, { params: { mois } })
  }

  getVolumesHoraires(): Observable<any[]> {
    return this.httpClient.get<any[]>(`${this.SERVICE_URL}/volumes-horaires`)
  }

  getRetardsEnseignants(): Observable<any[]> {
    return this.httpClient.get<any[]>(`${this.SERVICE_URL}/retards-enseignants`)
  }
}