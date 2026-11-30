import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { Quitus } from '../models/Quitus.model';

export interface QuitusEnAttente {
  dossierEtudiantId: number;
  utilisateurId: number;
  matricule: string;
  nomComplet: string;
  niveau: string;
  filiere: string;
  niveauFiliere: string;
  anneeAcademique: string;
  montantInscriptionPaye: number;
  montantScolaritePaye: number;
}

export interface QuitusDelivre extends Quitus {
  dossierEtudiantId: number;
  emisParUtilisateurId: number;
  niveauFiliere: string;
  anneeAcademique: string;
  dossierEtudiant?: {
    matricule: string;
    utilisateur?: { nom: string; prenoms: string };
  };
  emisPar?: { nom: string; prenoms: string };
}

export interface QuitusApercu {
  id: number;
  code: string;
  contenuDocument: string;
}

@Injectable({
  providedIn: 'root'
})
export class QuitusService {

  private readonly SERVICE_URL: string = `${environment.API_MODULES.INSCRIPTION}/quitus`
  private readonly QUITUS_DEFINITIFS_URL: string = `${this.SERVICE_URL}/definitifs`

  constructor(private httpClient: HttpClient) { }

  getAll(params?: any): Observable<Quitus[]> {
    return this.httpClient.get<Quitus[]>(`${this.SERVICE_URL}`, { params })
  }

  get(id: string): Observable<Quitus> {
    return this.httpClient.get<Quitus>(`${this.SERVICE_URL}/${id}`)
  }

  generer(paiementInscriptionId: string): Observable<Quitus> {
    return this.httpClient.post<Quitus>(`${this.SERVICE_URL}/generer`, { paiementInscriptionId })
  }

  getEnAttente(): Observable<QuitusEnAttente[]> {
    return this.httpClient.get<QuitusEnAttente[]>(`${this.QUITUS_DEFINITIFS_URL}/en-attente`)
  }

  getDelivres(): Observable<QuitusDelivre[]> {
    return this.httpClient.get<QuitusDelivre[]>(`${this.QUITUS_DEFINITIFS_URL}/delivres`)
  }

  visualiser(dossierEtudiantId: number): Observable<QuitusApercu> {
    return this.httpClient.get<QuitusApercu>(`${this.QUITUS_DEFINITIFS_URL}/${dossierEtudiantId}/visualiser`)
  }

  delivrer(dossierEtudiantId: number): Observable<Quitus> {
    return this.httpClient.post<Quitus>(`${this.QUITUS_DEFINITIFS_URL}/${dossierEtudiantId}/delivrer`, {})
  }
}
