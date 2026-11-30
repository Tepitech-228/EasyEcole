import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

const EXCEL_BASE = environment.API_MODULES.INSCRIPTION + '/excel';

export interface ExcelImportResult {
  success: boolean;
  importedCount: number;
  migrationSummary?: {
    apprenants: { total: number; imported: number; errors: number };
    cursus: { total: number; imported: number; errors: number };
    finances: { total: number; imported: number; errors: number };
    notes: { total: number; imported: number; alreadyPresent: number; errors: number };
    affectations: { total: number; imported: number; errors: number };
  };
  importedNotesCount?: number;
  existingNotesCount?: number;
  importedTeacherAssignmentsCount?: number;
  publishedNotesAsDraftCount?: number;
  errorCount: number;
  message?: string;
  ignoredCount?: number;
  ignoredRows?: { ligne: number; raison: string; fichier?: string }[];
  details: {
    ligne?: number;
    code?: string;
    intitule?: string;
    fichier?: string;
    parcoursTitre?: string;
    ecueCode?: string;
    ecueLibelle?: string;
    type?: string | null;
    cmHoraire?: number;
    tdTpHoraire?: number;
    tpeHoraire?: number;
    vhHoraire?: number | null;
    creditEcts?: number;
    semestre?: string;
    categorie?: string | null;
    enseignant?: string | null;
    coursId?: number;
    email?: string;
    statut: string;
    message: string;
    motDePasse?: string;
  }[];
}

@Injectable({
  providedIn: 'root',
})
export class ExcelService {
  constructor(private http: HttpClient) {}

  // ========================================================================
  //  UE (COURS)
  // ========================================================================

  /** Télécharger le template d'import des UE */
  downloadUeTemplate(): Observable<Blob> {
    return this.http.get(`${EXCEL_BASE}/ue/template`, { responseType: 'blob' });
  }

  downloadUeWordTemplate(): Observable<Blob> {
    return this.http.get(`${EXCEL_BASE}/ue/template-word`, { responseType: 'blob' });
  }

  /** Importer des UE depuis un fichier Excel */
  importUe(
    file: File,
    options: { parcoursId?: number; parcoursTitre?: string; semestre?: string } = {},
  ): Observable<ExcelImportResult> {
    const formData = new FormData();
    formData.append('fichier', file);
    if (options.parcoursId) formData.append('parcoursId', String(options.parcoursId));
    if (options.parcoursTitre) formData.append('parcoursTitre', options.parcoursTitre);
    if (options.semestre) formData.append('semestre', options.semestre);
    return this.http.post<ExcelImportResult>(`${EXCEL_BASE}/ue/import`, formData);
  }

  /** Exporter les UE au format Excel */
  exportUe(): Observable<Blob> {
    return this.http.get(`${EXCEL_BASE}/ue/export`, { responseType: 'blob' });
  }

  exportUeWord(modele?: string, parcoursTitre?: string): Observable<Blob> {
    let params = modele ? new HttpParams().set('modele', modele) : undefined;
    if (parcoursTitre) {
      params = params ? params.set('parcoursTitre', parcoursTitre) : new HttpParams().set('parcoursTitre', parcoursTitre);
    }
    return this.http.get(`${EXCEL_BASE}/ue/export-word`, { params, responseType: 'blob' });
  }

  // ========================================================================
  //  ENSEIGNANTS
  // ========================================================================

  /** Télécharger le template d'import des enseignants */
  downloadEnseignantTemplate(): Observable<Blob> {
    return this.http.get(`${EXCEL_BASE}/enseignants/template`, { responseType: 'blob' });
  }

  /** Télécharger le template Word d'import des enseignants */
  downloadEnseignantWordTemplate(): Observable<Blob> {
    return this.http.get(`${EXCEL_BASE}/enseignants/template-word`, { responseType: 'blob' });
  }

  /** Importer des enseignants depuis un fichier Excel ou Word */
  importEnseignants(file: File): Observable<ExcelImportResult> {
    const formData = new FormData();
    formData.append('fichier', file);
    return this.http.post<ExcelImportResult>(`${EXCEL_BASE}/enseignants/import`, formData);
  }

  /** Exporter les enseignants au format Excel */
  exportEnseignants(): Observable<Blob> {
    return this.http.get(`${EXCEL_BASE}/enseignants/export`, { responseType: 'blob' });
  }

  // ========================================================================
  //  APPRENANTS (ÉTUDIANTS)
  // ========================================================================

  /** Télécharger le template d'import des apprenants */
  downloadApprenantTemplate(): Observable<Blob> {
    return this.http.get(`${EXCEL_BASE}/apprenants/template`, { responseType: 'blob' });
  }

  /** Télécharger le modèle de migration vierge (Identité, Cursus, Finance, Notes, Enseignants_Cours) */
  downloadApprenantsMigrationTemplate(): Observable<Blob> {
    return this.http.get(`${EXCEL_BASE}/apprenants/template/migration`, { responseType: 'blob' });
  }

  /** Télécharger le template Word d'import des apprenants */
  downloadApprenantWordTemplate(): Observable<Blob> {
    return this.http.get(`${EXCEL_BASE}/apprenants/template-word`, { responseType: 'blob' });
  }

  /** Importer des apprenants depuis un fichier Excel ou Word */
  importApprenants(file: File): Observable<ExcelImportResult> {
    const formData = new FormData();
    formData.append('fichier', file);
    return this.http.post<ExcelImportResult>(`${EXCEL_BASE}/apprenants/import`, formData);
  }

  /** Exporter les apprenants au format Excel */
  exportApprenants(): Observable<Blob> {
    return this.http.get(`${EXCEL_BASE}/apprenants/export`, { responseType: 'blob' });
  }

  /** Exporter les apprenants filtrés au format Excel */
  exportApprenantsFiltres(params?: any): Observable<Blob> {
    let httpParams = new HttpParams();
    if (params) {
      Object.keys(params).forEach(key => {
        if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
          httpParams = httpParams.set(key, String(params[key]));
        }
      });
    }
    return this.http.get(`${EXCEL_BASE}/apprenants/export/filtres`, { params: httpParams, responseType: 'blob' });
  }

  /** Exporter les données de migration complètes, y compris les notes et affectations de cours */
  exportApprenantsMigration(): Observable<Blob> {
    return this.http.get(`${EXCEL_BASE}/apprenants/export/migration`, { responseType: 'blob' });
  }

  /** Télécharger le template d'export des enseignants filtrés */
  exportEnseignantsFiltres(params?: any): Observable<Blob> {
    let httpParams = new HttpParams();
    if (params) {
      Object.keys(params).forEach(key => {
        if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
          httpParams = httpParams.set(key, String(params[key]));
        }
      });
    }
    return this.http.get(`${EXCEL_BASE}/enseignants/export/filtres`, { params: httpParams, responseType: 'blob' });
  }

  // ========================================================================
  //  UTILITAIRE
  // ========================================================================

  /** Déclenche le téléchargement d'un Blob dans le navigateur */
  static downloadBlob(blob: Blob, filename: string): void {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    window.URL.revokeObjectURL(url);
  }

  // ========================================================================
  //  UTILISATEURS PAR RÔLE
  // ========================================================================

  /** Télécharger le template d'import d'utilisateurs par rôle */
  downloadUtilisateurTemplate(role?: string): Observable<Blob> {
    let params: HttpParams | undefined;
    if (role) {
      params = new HttpParams().set('role', role);
    }
    return this.http.get(`${EXCEL_BASE}/utilisateurs/template`, { params, responseType: 'blob' });
  }

  /** Télécharger le template Word d'import d'utilisateurs par rôle */
  downloadUtilisateurWordTemplate(role?: string): Observable<Blob> {
    let params: HttpParams | undefined;
    if (role) {
      params = new HttpParams().set('role', role);
    }
    return this.http.get(`${EXCEL_BASE}/utilisateurs/template-word`, { params, responseType: 'blob' });
  }

  /** Importer des utilisateurs par rôle depuis un fichier Excel ou Word */
  importUtilisateursParRole(file: File, role?: string): Observable<ExcelImportResult> {
    const formData = new FormData();
    formData.append('fichier', file);
    if (role) {
      formData.append('role', role);
    }
    return this.http.post<ExcelImportResult>(`${EXCEL_BASE}/utilisateurs/import`, formData);
  }

  /** Exporter les utilisateurs par rôle (ou tous si rôle absent) */
  exportUtilisateursParRole(
    role?: string,
    etablissementId?: number,
    search?: string,
    format: 'xlsx' | 'docx' = 'xlsx'
  ): Observable<Blob> {
    let params = new HttpParams();
    if (role) params = params.set('role', role);
    if (etablissementId) params = params.set('etablissementId', String(etablissementId));
    if (search?.trim()) params = params.set('search', search.trim());
    params = params.set('format', format);
    return this.http.get(`${EXCEL_BASE}/utilisateurs/export`, { params, responseType: 'blob' });
  }

  /** Importer les données des cinq feuilles du classeur de migration */
  importApprenantsMigration(file: File): Observable<ExcelImportResult> {
    const formData = new FormData();
    formData.append('fichier', file);
    return this.http.post<ExcelImportResult>(`${EXCEL_BASE}/apprenants/import/migration`, formData);
  }
}
