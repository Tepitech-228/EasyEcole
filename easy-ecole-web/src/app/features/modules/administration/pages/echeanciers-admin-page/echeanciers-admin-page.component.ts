import { Component, OnInit } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { AnneeAcademique } from 'src/app/data/modules/inscription/models/AnneeAcademique.model';
import { NiveauEtude } from 'src/app/data/modules/inscription/models/NiveauEtude.model';
import { AnneeAcademiqueService } from 'src/app/data/modules/inscription/services/annee-academique.service';
import { NiveauEtudeService } from 'src/app/data/modules/inscription/services/niveau-etude.service';
import {
  EcheancierAdmin,
  EcheancierAdminInput,
  EcheancierLigne,
  EcheanciersAdminService,
  MessageVocalAdmin,
} from './echeanciers-admin.service';

@Component({
  selector: 'app-echeanciers-admin-page',
  templateUrl: './echeanciers-admin-page.component.html',
})
export class EcheanciersAdminPageComponent extends BaseComponentClass implements OnInit {
  echeanciers: EcheancierAdmin[] = [];
  messagesVocaux: MessageVocalAdmin[] = [];
  annees: AnneeAcademique[] = [];
  niveaux: NiveauEtude[] = [];
  months: string[] = [];
  montants: Record<string, Record<string, string>> = {};
  datesLimites: Record<string, string> = {};
  datesRecouvrement: Record<string, string> = {};
  selectedId: number | null = null;
  loading = false;
  saving = false;
  errorMessage = '';
  successMessage = '';
  monthControl = new FormControl('');
  messageId: number | null = null;
  messageCategorie: 'normal' | 'recouvrement' = 'normal';
  messageSituation = 'a_jour';
  messageNiveauId: number | null = null;
  messageContenu = '';
  messageActif = true;
  messageSaving = false;
  messagePreviewStatus = '';
  readonly situationsNormales = [
    { value: 'a_jour', label: 'À jour' },
    { value: 'aucun_paiement', label: 'Aucun paiement' },
    { value: 'paiement_partiel', label: 'Paiement partiel' },
    { value: 'en_retard', label: 'En retard' },
    { value: 'tres_en_retard', label: 'Très en retard' },
    { value: 'frais_inscription_impayes', label: 'Frais d’inscription impayés' },
  ];
  readonly situationsRecouvrement = [
    { value: 'paye_jour_meme', label: 'A payé le jour même' },
    { value: 'non_paye', label: 'N’a pas payé' },
    { value: 'paye_partiellement', label: 'A payé partiellement' },
    { value: 'deja_paye_avant', label: 'Avait déjà payé avant' },
  ];
  readonly variablesVocales = '{nom_etudiant}, {prenom_etudiant}, {niveau}, {matricule}, {montant_total}, {montant_attendu}, {montant_paye}, {montant_restant}, {mois_concernes}, {date_limite}, {frais_inscription}';

  readonly form = new FormGroup({
    nom: new FormControl('', [Validators.required, Validators.maxLength(160)]),
    anneeAcademiqueId: new FormControl('', [Validators.required]),
    montantInscription: new FormControl(0, [Validators.required, Validators.min(0)]),
    dateDebut: new FormControl('', [Validators.required]),
    seuilTresEnRetardJours: new FormControl(30, [Validators.required, Validators.min(1), Validators.max(365)]),
    statut: new FormControl('inactif', [Validators.required]),
  });

  constructor(
    private readonly echeanciersService: EcheanciersAdminService,
    private readonly anneeService: AnneeAcademiqueService,
    private readonly niveauService: NiveauEtudeService,
  ) {
    super();
  }

  ngOnInit(): void {
    if (this.estAutorise) this.charger();
  }

  get estAutorise(): boolean {
    return this.rolesValue.isAdmin || this.rolesValue.isInstitution;
  }

  charger(): void {
    this.loading = true;
    this.errorMessage = '';
    forkJoin([
      this.echeanciersService.getAll(),
      this.echeanciersService.getMessages(),
      this.anneeService.getAll(),
      this.niveauService.getAll(),
    ]).subscribe({
      next: ([echeanciers, messages, annees, niveaux]) => {
        this.echeanciers = echeanciers || [];
        this.messagesVocaux = messages || [];
        this.annees = annees || [];
        this.niveaux = niveaux || [];
        this.loading = false;
      },
      error: err => {
        this.loading = false;
        this.errorMessage = err.error?.message || 'Les données des échéanciers ne peuvent pas être chargées.';
      },
    });
  }

  ajouterMois(): void {
    const mois = String(this.monthControl.value || '');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mois)) {
      this.errorMessage = 'Sélectionnez un mois valide.';
      return;
    }
    if (this.months.includes(mois)) {
      this.errorMessage = 'Ce mois est déjà configuré.';
      return;
    }
    this.months = [...this.months, mois].sort();
    this.datesLimites[mois] = `${mois}-05`;
    this.datesRecouvrement[mois] = '';
    this.niveaux.forEach(niveau => {
      this.montants[String(niveau.id)] = {
        ...(this.montants[String(niveau.id)] || {}),
        [mois]: '0',
      };
    });
    this.monthControl.setValue('');
    this.errorMessage = '';
  }

  retirerMois(mois: string): void {
    this.months = this.months.filter(item => item !== mois);
    delete this.datesLimites[mois];
    delete this.datesRecouvrement[mois];
    Object.keys(this.montants).forEach(niveauId => delete this.montants[niveauId][mois]);
  }

  montantChange(niveauId: string, mois: string, value: string): void {
    this.montants[niveauId] = { ...(this.montants[niveauId] || {}), [mois]: value };
  }

  totalNiveau(niveauId: string): number {
    return this.months.reduce((sum, month) => sum + (Number(this.montants[niveauId]?.[month]) || 0), 0);
  }

  creer(): void {
    this.selectedId = null;
    this.form.reset({
      nom: '',
      anneeAcademiqueId: '',
      montantInscription: 0,
      dateDebut: '',
      seuilTresEnRetardJours: 30,
      statut: 'inactif',
    });
    this.months = [];
    this.montants = {};
    this.datesLimites = {};
    this.datesRecouvrement = {};
    this.errorMessage = '';
    this.successMessage = '';
  }

  modifier(echeancier: EcheancierAdmin): void {
    this.selectedId = echeancier.id;
    this.form.setValue({
      nom: echeancier.nom,
      anneeAcademiqueId: String(echeancier.anneeAcademiqueId),
      montantInscription: Number(echeancier.montantInscription),
      dateDebut: String(echeancier.dateDebut).slice(0, 10),
      seuilTresEnRetardJours: Number(echeancier.seuilTresEnRetardJours),
      statut: echeancier.statut === 'actif' ? 'actif' : 'inactif',
    });
    this.months = Array.from(new Set(echeancier.lignes.map(line => line.moisConcerne))).sort();
    this.montants = {};
    this.datesLimites = {};
    this.datesRecouvrement = {};
    echeancier.lignes.forEach(line => {
      const niveauId = String(line.niveauEtudeId);
      this.montants[niveauId] = { ...(this.montants[niveauId] || {}), [line.moisConcerne]: String(line.montant) };
      this.datesLimites[line.moisConcerne] = String(line.dateLimite).slice(0, 10);
      this.datesRecouvrement[line.moisConcerne] = line.dateRecouvrement
        ? String(line.dateRecouvrement).slice(0, 10)
        : '';
    });
    this.errorMessage = '';
    this.successMessage = '';
  }

  enregistrer(): void {
    this.form.markAllAsTouched();
    if (this.saving) return;
    if (this.form.invalid) {
      this.errorMessage = 'Renseignez le nom, l’année académique et les autres champs obligatoires avec des valeurs valides.';
      return;
    }
    if (!this.months.length) {
      this.errorMessage = 'Ajoutez au moins un mois au programme.';
      return;
    }
    if (!this.niveaux.length) {
      this.errorMessage = 'Aucun niveau académique n’est disponible pour configurer les montants.';
      return;
    }

    const lines: EcheancierLigne[] = [];
    for (const niveau of this.niveaux) {
      for (const month of this.months) {
        const montant = Number(this.montants[String(niveau.id)]?.[month]);
        if (!Number.isSafeInteger(montant) || montant < 0) {
          this.errorMessage = `Le montant de ${niveau.libelle} pour ${month} doit être un nombre entier positif ou nul.`;
          return;
        }
        lines.push({
          niveauEtudeId: Number(niveau.id),
          moisConcerne: month,
          montant,
          dateLimite: this.datesLimites[month] || '',
          dateRecouvrement: this.datesRecouvrement[month] || null,
        });
      }
    }

    const value = this.form.getRawValue();
    const input: EcheancierAdminInput = {
      nom: String(value.nom || '').trim(),
      anneeAcademiqueId: Number(value.anneeAcademiqueId),
      montantInscription: Number(value.montantInscription),
      dateDebut: String(value.dateDebut || ''),
      seuilTresEnRetardJours: Number(value.seuilTresEnRetardJours),
      statut: value.statut === 'actif' ? 'actif' : 'inactif',
      lignes: lines,
    };

    this.saving = true;
    this.errorMessage = '';
    const request = this.selectedId
      ? this.echeanciersService.update(this.selectedId, input)
      : this.echeanciersService.create(input);
    request.subscribe({
      next: () => {
        this.saving = false;
        this.successMessage = this.selectedId ? 'Échéancier mis à jour.' : 'Échéancier créé.';
        this.selectedId = null;
        this.charger();
      },
      error: err => {
        this.saving = false;
        this.errorMessage = err.error?.message || 'L’échéancier n’a pas pu être enregistré.';
      },
    });
  }

  dupliquer(echeancier: EcheancierAdmin): void {
    this.errorMessage = '';
    this.echeanciersService.duplicate(echeancier.id).subscribe({
      next: copie => {
        this.successMessage = `Échéancier « ${copie.nom} » dupliqué.`;
        this.charger();
      },
      error: err => this.errorMessage = err.error?.message || 'La duplication a échoué.',
    });
  }

  archiver(echeancier: EcheancierAdmin): void {
    if (!confirm(`Archiver l’échéancier « ${echeancier.nom} » ?`)) return;
    this.echeanciersService.archive(echeancier.id).subscribe({
      next: () => {
        this.successMessage = 'Échéancier archivé; son historique financier est conservé.';
        this.charger();
      },
      error: err => this.errorMessage = err.error?.message || 'L’archivage a échoué.',
    });
  }

  affecter(echeancier: EcheancierAdmin): void {
    if (echeancier.statut !== 'actif') {
      this.errorMessage = 'Activez l’échéancier avant de l’affecter.';
      return;
    }
    this.echeanciersService.assign(echeancier.id).subscribe({
      next: result => {
        this.successMessage = `${result.affectationsCreees} affectation(s) créée(s), ${result.echeancesActualisees} échéance(s) actualisée(s), ${result.echeancesAjoutees} ajoutée(s), ${result.echeancesRetirees} retirée(s); ${result.dossiersSansConfiguration} dossier(s) sans montant de niveau correspondant.`;
      },
      error: err => this.errorMessage = err.error?.message || 'L’affectation des étudiants a échoué.',
    });
  }

  formatMontant(value: number | string): string {
    return `${new Intl.NumberFormat('fr-FR').format(Number(value) || 0)} FCFA`;
  }

  niveauKey(niveau: NiveauEtude): string {
    return String(niveau.id);
  }

  get situationsMessage(): Array<{ value: string; label: string }> {
    return this.messageCategorie === 'normal' ? this.situationsNormales : this.situationsRecouvrement;
  }

  nouvelleMessageVocal(): void {
    this.messageId = null;
    this.messageCategorie = 'normal';
    this.messageSituation = 'a_jour';
    this.messageNiveauId = null;
    this.messageContenu = '';
    this.messageActif = true;
  }

  modifierMessageVocal(message: MessageVocalAdmin): void {
    this.messageId = message.id;
    this.messageCategorie = message.categorie;
    this.messageSituation = message.situation;
    this.messageNiveauId = message.niveauEtudeId;
    this.messageContenu = message.contenu;
    this.messageActif = message.actif;
  }

  changerCategorieMessage(categorie: 'normal' | 'recouvrement'): void {
    this.messageCategorie = categorie;
    if (!this.situationsMessage.some(item => item.value === this.messageSituation)) {
      this.messageSituation = this.situationsMessage[0].value;
    }
  }

  enregistrerMessageVocal(): void {
    if (this.messageSaving) return;
    const contenu = this.messageContenu.trim();
    if (!contenu) {
      this.errorMessage = 'Le contenu du message vocal est obligatoire.';
      return;
    }
    this.messageSaving = true;
    this.errorMessage = '';
    this.echeanciersService.saveMessage({
      categorie: this.messageCategorie,
      situation: this.messageSituation,
      niveauEtudeId: this.messageNiveauId,
      contenu,
      actif: this.messageActif,
    }, this.messageId || undefined).subscribe({
      next: () => {
        this.messageSaving = false;
        this.successMessage = this.messageId ? 'Modèle vocal mis à jour.' : 'Modèle vocal créé.';
        this.nouvelleMessageVocal();
        this.charger();
      },
      error: err => {
        this.messageSaving = false;
        this.errorMessage = err.error?.message || 'Le modèle vocal n’a pas pu être enregistré.';
      },
    });
  }

  testerMessageVocal(): void {
    const template = this.messageContenu.trim();
    if (!template) {
      this.messagePreviewStatus = 'Saisissez un message avant de le tester.';
      return;
    }
    if (typeof window === 'undefined'
      || !('speechSynthesis' in window)
      || typeof SpeechSynthesisUtterance === 'undefined') {
      this.messagePreviewStatus = 'La synthèse vocale n’est pas disponible dans ce navigateur.';
      return;
    }

    const niveau = this.niveaux.find(item => Number(item.id) === Number(this.messageNiveauId));
    const variables: Record<string, string> = {
      nom_etudiant: 'Étudiant',
      prenom_etudiant: 'Test',
      niveau: niveau?.libelle || 'Licence 1',
      matricule: 'TEST-001',
      montant_total: '300 000 FCFA',
      montant_attendu: '130 000 FCFA',
      montant_paye: '70 000 FCFA',
      montant_restant: '60 000 FCFA',
      mois_concernes: 'septembre',
      date_limite: '30 septembre',
      frais_inscription: '25 000 FCFA',
    };

    let text: string;
    try {
      text = template.replace(/\{([^{}]+)\}/g, (_match, key: string) => {
        const value = variables[key];
        if (!value) throw new Error(`Variable inconnue : {${key}}.`);
        return value;
      }).trim();
      if (!text || /[{}]/.test(text)) {
        throw new Error('Le message contient une variable dynamique non résolue.');
      }
    } catch (error) {
      this.messagePreviewStatus = error instanceof Error
        ? error.message
        : 'Le message ne peut pas être prévisualisé.';
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'fr-FR';
    utterance.rate = 0.95;
    utterance.onend = () => {
      this.messagePreviewStatus = 'Aperçu terminé. Aucune diffusion réelle ni donnée financière n’a été enregistrée.';
    };
    utterance.onerror = event => {
      if (event.error !== 'canceled') {
        this.messagePreviewStatus = 'La lecture vocale a échoué. Vérifiez le volume et les voix disponibles.';
      }
    };
    this.messagePreviewStatus = 'Lecture de l’aperçu…';
    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    } catch (error) {
      this.messagePreviewStatus = error instanceof Error
        ? `Impossible de lancer la lecture : ${error.message}`
        : 'Impossible de lancer la lecture vocale dans ce navigateur.';
    }
  }

  nomNiveau(niveauEtudeId: number | null): string {
    return niveauEtudeId === null
      ? 'Général'
      : this.niveaux.find(niveau => Number(niveau.id) === Number(niveauEtudeId))?.libelle || 'Niveau supprimé';
  }
}
