import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

export interface EcheancierLigne {
  id?: number;
  niveauEtudeId: number;
  moisConcerne: string;
  montant: number;
  dateLimite: string;
  dateRecouvrement: string | null;
  niveauEtude?: { id: number; libelle: string };
}

export interface EcheancierAdmin {
  id: number;
  nom: string;
  anneeAcademiqueId: number;
  anneeAcademique?: { id: number; libelle: string };
  montantInscription: number;
  dateDebut: string;
  seuilTresEnRetardJours: number;
  version: number;
  statut: 'actif' | 'inactif' | 'archive';
  lignes: EcheancierLigne[];
}

export interface EcheancierAdminInput {
  nom: string;
  anneeAcademiqueId: number;
  montantInscription: number;
  dateDebut: string;
  seuilTresEnRetardJours: number;
  statut: 'actif' | 'inactif';
  lignes: EcheancierLigne[];
}

export interface MessageVocalAdmin {
  id: number;
  categorie: 'normal' | 'recouvrement';
  situation: string;
  niveauEtudeId: number | null;
  contenu: string;
  actif: boolean;
}

export interface MontantRecouvrementNiveau {
  niveauEtudeId: number;
  montant: number;
}

export interface RecouvrementConfiguration {
  dateRecouvrement: string | null;
  montants: MontantRecouvrementNiveau[];
}

@Injectable({ providedIn: 'root' })
export class EcheanciersAdminService {
  private readonly url = `${environment.API_MODULES.INSCRIPTION}/echeanciers`;

  constructor(private readonly http: HttpClient) {}

  getAll(): Observable<EcheancierAdmin[]> {
    return this.http.get<EcheancierAdmin[]>(this.url);
  }

  create(input: EcheancierAdminInput): Observable<EcheancierAdmin> {
    return this.http.post<EcheancierAdmin>(this.url, input);
  }

  update(id: number, input: EcheancierAdminInput): Observable<EcheancierAdmin> {
    return this.http.put<EcheancierAdmin>(`${this.url}/${id}`, input);
  }

  duplicate(id: number): Observable<EcheancierAdmin> {
    return this.http.post<EcheancierAdmin>(`${this.url}/${id}/dupliquer`, {});
  }

  archive(id: number): Observable<EcheancierAdmin> {
    return this.http.post<EcheancierAdmin>(`${this.url}/${id}/archiver`, {});
  }

  assign(id: number): Observable<{
    affectationsCreees: number;
    echeancesActualisees: number;
    echeancesAjoutees: number;
    echeancesRetirees: number;
    dossiersSansConfiguration: number;
  }> {
    return this.http.post<{
      affectationsCreees: number;
      echeancesActualisees: number;
      echeancesAjoutees: number;
      echeancesRetirees: number;
      dossiersSansConfiguration: number;
    }>(`${this.url}/${id}/affecter`, {});
  }

  getMessages(): Observable<MessageVocalAdmin[]> {
    return this.http.get<MessageVocalAdmin[]>(`${this.url}/messages-vocaux`);
  }

  getRecouvrementConfiguration(): Observable<RecouvrementConfiguration> {
    return this.http.get<RecouvrementConfiguration>(`${this.url}/recouvrement-config`);
  }

  saveRecouvrementConfiguration(configuration: RecouvrementConfiguration): Observable<RecouvrementConfiguration> {
    return this.http.put<RecouvrementConfiguration>(`${this.url}/recouvrement-config`, configuration);
  }

  saveMessage(message: Omit<MessageVocalAdmin, 'id'>, id?: number): Observable<MessageVocalAdmin> {
    return id
      ? this.http.put<MessageVocalAdmin>(`${this.url}/messages-vocaux/${id}`, message)
      : this.http.post<MessageVocalAdmin>(`${this.url}/messages-vocaux`, message);
  }
}
