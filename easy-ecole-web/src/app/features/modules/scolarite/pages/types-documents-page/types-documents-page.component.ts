import { Component, OnInit } from '@angular/core';
import { DocGenTemplate } from 'src/app/data/modules/docgen/models/DocGenTemplate.model';
import { DocGenTemplateService } from 'src/app/data/modules/docgen/services/docgen-template.service';
import { TypeDocument } from 'src/app/data/modules/scolarite/models/TypeDocument.model';
import { TypeDocumentService } from 'src/app/data/modules/scolarite/services/type-document.service';

@Component({
  selector: 'app-types-documents-page',
  templateUrl: './types-documents-page.component.html',
  styleUrls: ['./types-documents-page.component.scss']
})
export class TypesDocumentsPageComponent implements OnInit {
  types: TypeDocument[] = [];
  officialTemplates: DocGenTemplate[] = [];
  loading = false;
  loadingTemplates = false;
  saving = false;
  errorMessage = '';
  templatesErrorMessage = '';
  successMessage = '';
  savingActivationId: string | null = null;
  formOpen = false;
  editingId: string | null = null;
  selectedTemplateId = '';
  form: TypeDocument = { libelle: '', frais: 0, piecesRequises: [] };

  constructor(
    private typeDocumentService: TypeDocumentService,
    private templateService: DocGenTemplateService
  ) {}

  ngOnInit(): void {
    this.loadTypes();
    this.loadOfficialTemplates();
  }

  get availableOfficialTemplates(): DocGenTemplate[] {
    return this.officialTemplates.filter(template => {
      const code = template.type?.code;
      const label = template.libelle?.trim().toLocaleLowerCase();
      return !this.types.some(type =>
        (code && type.docGenTypeCode === code)
        || (label && (type.libelle || '').trim().toLocaleLowerCase() === label)
      );
    });
  }

  get selectedTemplate(): DocGenTemplate | undefined {
    return this.officialTemplates.find(template => String(template.id) === this.selectedTemplateId);
  }

  loadOfficialTemplates(): void {
    this.loadingTemplates = true;
    this.templatesErrorMessage = '';
    this.templateService.getOfficial().subscribe({
      next: templates => {
        this.officialTemplates = templates || [];
        this.loadingTemplates = false;
      },
      error: () => {
        this.loadingTemplates = false;
        this.templatesErrorMessage = 'Impossible de charger les formulaires officiels.';
      }
    });
  }

  loadTypes(): void {
    this.loading = true;
    this.errorMessage = '';
    this.typeDocumentService.getAll().subscribe({
      next: (types) => {
        this.types = types || [];
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.errorMessage = 'Impossible de charger les types de documents.';
      }
    });
  }

  openCreate(): void {
    this.editingId = null;
    this.selectedTemplateId = '';
    this.form = { libelle: '', frais: 0, piecesRequises: [] };
    this.formOpen = true;
    this.errorMessage = '';
  }

  openEdit(type: TypeDocument): void {
    this.editingId = type.id || null;
    this.form = {
      ...type,
      frais: 0,
      piecesRequises: (type.piecesRequises || []).map(piece => ({ ...piece }))
    };
    this.formOpen = true;
    this.errorMessage = '';
  }

  closeForm(): void {
    if (!this.saving) this.formOpen = false;
  }

  save(): void {
    const selectedTemplate = this.editingId ? undefined : this.selectedTemplate;
    const templateCode = selectedTemplate?.type?.code;
    const libelle = (selectedTemplate?.libelle || this.form.libelle)?.trim();
    if (!libelle || (!this.editingId && !templateCode)) {
      this.errorMessage = this.editingId
        ? 'Le libellé du document est obligatoire.'
        : 'Sélectionnez un formulaire officiel valide.';
      return;
    }

    this.errorMessage = '';
    this.successMessage = '';
    const pieces = (this.form.piecesRequises || []).map((piece, index) => {
      const libellePiece = piece.libelle.trim();
      return {
        cle: this.clePiece(libellePiece, index),
        libelle: libellePiece,
        obligatoire: piece.obligatoire !== false
      };
    });
    if (pieces.some(piece => !piece.libelle)) {
      this.errorMessage = 'Chaque pièce requise doit avoir un libellé.';
      return;
    }
    if (new Set(pieces.map(piece => piece.cle)).size !== pieces.length) {
      this.errorMessage = 'Les libellés des pièces doivent être uniques.';
      return;
    }
    this.saving = true;
    const request$ = this.editingId
      ? this.typeDocumentService.update({
        id: this.editingId,
        libelle,
        piecesRequises: pieces
      })
      : this.typeDocumentService.create({
        libelle,
        docGenTypeCode: templateCode,
        format: 'PDF',
        frais: 0,
        piecesRequises: pieces
      });

    request$.subscribe({
      next: () => {
        this.saving = false;
        this.formOpen = false;
        this.successMessage = this.editingId
          ? 'Type de document modifié.'
          : `Type de document créé depuis le formulaire ${templateCode}.`;
        this.loadTypes();
      },
      error: (err) => {
        this.saving = false;
        this.errorMessage = err?.error?.message || 'Enregistrement impossible.';
      }
    });
  }

  toggleActivation(type: TypeDocument): void {
    if (!type.id || this.savingActivationId) return;
    const actif = type.actif === false;
    this.savingActivationId = type.id;
    this.errorMessage = '';
    this.successMessage = '';
    this.typeDocumentService.update({
      id: type.id,
      libelle: type.libelle,
      format: type.format,
      piecesRequises: type.piecesRequises || [],
      actif
    }).subscribe({
      next: () => {
        this.savingActivationId = null;
        this.successMessage = actif
          ? `« ${type.libelle} » est maintenant proposé aux étudiants.`
          : `« ${type.libelle} » n'est plus proposé aux étudiants.`;
        this.loadTypes();
      },
      error: err => {
        this.savingActivationId = null;
        this.errorMessage = err?.error?.message || 'Impossible de modifier la disponibilité du document.';
      }
    });
  }

  remove(type: TypeDocument): void {
    if (!type.id || !window.confirm(`Supprimer « ${type.libelle} » ?`)) return;
    this.typeDocumentService.delete(type.id).subscribe({
      next: () => {
        this.successMessage = 'Type de document supprimé.';
        this.loadTypes();
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'Suppression impossible.';
      }
    });
  }

  ajouterPieceRequise(): void {
    this.form.piecesRequises = [...(this.form.piecesRequises || []), { cle: '', libelle: '', obligatoire: true }];
  }

  retirerPieceRequise(index: number): void {
    this.form.piecesRequises = (this.form.piecesRequises || []).filter((_piece, i) => i !== index);
  }

  private clePiece(libelle: string, index: number): string {
    const base = libelle.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
    return base || `piece-${index + 1}`;
  }
}
