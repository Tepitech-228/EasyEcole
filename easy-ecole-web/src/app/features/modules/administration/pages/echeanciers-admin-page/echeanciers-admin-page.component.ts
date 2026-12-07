import { Component, OnInit } from '@angular/core';
import { forkJoin } from 'rxjs';
import { BaseComponentClass } from 'src/app/core/base-component-class';
import { NiveauEtude } from 'src/app/data/modules/inscription/models/NiveauEtude.model';
import { NiveauEtudeService } from 'src/app/data/modules/inscription/services/niveau-etude.service';
import {
  EcheanciersAdminService,
  MessageVocalAdmin,
  MontantRecouvrementNiveau,
} from './echeanciers-admin.service';

interface NiveauRecouvrementGroupe {
  key: string;
  libelle: string;
  niveauEtudeIds: number[];
  montantsDivergents: boolean;
}

@Component({
  selector: 'app-echeanciers-admin-page',
  templateUrl: './echeanciers-admin-page.component.html',
})
export class EcheanciersAdminPageComponent extends BaseComponentClass implements OnInit {
  messagesVocaux: MessageVocalAdmin[] = [];
  niveaux: NiveauEtude[] = [];
  niveauxRecouvrement: NiveauRecouvrementGroupe[] = [];
  montantsRecouvrement: Record<string, string | number> = {};
  dateRecouvrement = '';
  loading = false;
  recouvrementSaving = false;
  errorMessage = '';
  successMessage = '';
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
  readonly variablesVocales = '{nom_etudiant}, {prenom_etudiant}, {niveau}, {matricule}, {numero_passage}, {heure_passage}, {montant_total}, {montant_attendu}, {montant_paye}, {montant_restant}, {mois_concernes}, {date_limite}, {frais_inscription}';

  constructor(
    private readonly echeanciersService: EcheanciersAdminService,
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
      this.echeanciersService.getMessages(),
      this.niveauService.getAll(),
      this.echeanciersService.getRecouvrementConfiguration(),
    ]).subscribe({
      next: ([messages, niveaux, configuration]) => {
        this.messagesVocaux = messages || [];
        this.niveaux = niveaux || [];
        this.niveauxRecouvrement = this.regrouperNiveaux(this.niveaux);
        this.dateRecouvrement = configuration.dateRecouvrement || '';
        const montantsExistants = new Map(
          configuration.montants.map(item => [Number(item.niveauEtudeId), Number(item.montant)]),
        );
        this.montantsRecouvrement = {};
        this.niveauxRecouvrement.forEach(groupe => {
          const montants = groupe.niveauEtudeIds
            .map(id => montantsExistants.get(id))
            .filter((montant): montant is number => montant !== undefined);
          const montantsUniques = new Set(montants);
          groupe.montantsDivergents = montantsUniques.size > 1;
          this.montantsRecouvrement[groupe.key] = groupe.montantsDivergents || !montants.length
            ? ''
            : montants[0];
        });
        this.loading = false;
      },
      error: err => {
        this.loading = false;
        this.errorMessage = err.error?.message || 'Les modèles vocaux ne peuvent pas être chargés.';
      },
    });
  }

  changerMontantRecouvrement(key: string, value: string | number): void {
    const groupe = this.niveauxRecouvrement.find(item => item.key === key);
    if (groupe) groupe.montantsDivergents = false;
    this.montantsRecouvrement = {
      ...this.montantsRecouvrement,
      [key]: value,
    };
  }

  enregistrerConfigurationRecouvrement(): void {
    if (this.recouvrementSaving) return;
    this.errorMessage = '';
    const dateRecouvrement = /^\d{4}-\d{2}-\d{2}$/.test(this.dateRecouvrement)
      ? new Date(`${this.dateRecouvrement}T00:00:00.000Z`)
      : null;
    if (!dateRecouvrement || dateRecouvrement.toISOString().slice(0, 10) !== this.dateRecouvrement) {
      this.errorMessage = 'Sélectionnez une date de recouvrement valide.';
      return;
    }
    if (!this.niveaux.length) {
      this.errorMessage = 'Aucun niveau académique n’est disponible.';
      return;
    }

    const montants: MontantRecouvrementNiveau[] = [];
    for (const groupe of this.niveauxRecouvrement) {
      const valeur = this.montantsRecouvrement[groupe.key];
      const montant = typeof valeur === 'string' && valeur.trim() === '' ? NaN : Number(valeur);
      if (!Number.isSafeInteger(montant) || montant < 0) {
        this.errorMessage = `Saisissez un montant entier positif ou nul pour ${groupe.libelle}.`;
        return;
      }
      groupe.niveauEtudeIds.forEach(niveauEtudeId => {
        montants.push({ niveauEtudeId, montant });
      });
    }

    this.recouvrementSaving = true;
    this.echeanciersService.saveRecouvrementConfiguration({
      dateRecouvrement: this.dateRecouvrement,
      montants,
    }).subscribe({
      next: () => {
        this.recouvrementSaving = false;
        this.successMessage = 'Les montants et la date commune de recouvrement ont été enregistrés.';
      },
      error: err => {
        this.recouvrementSaving = false;
        this.errorMessage = err.error?.message || 'La configuration du recouvrement n’a pas pu être enregistrée.';
      },
    });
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
    this.messagePreviewStatus = '';
    this.errorMessage = '';
  }

  modifierMessageVocal(message: MessageVocalAdmin): void {
    this.messageId = message.id;
    this.messageCategorie = message.categorie;
    this.messageSituation = message.situation;
    this.messageNiveauId = message.niveauEtudeId;
    this.messageContenu = message.contenu;
    this.messageActif = message.actif;
    this.messagePreviewStatus = '';
    this.errorMessage = '';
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
      numero_passage: '1',
      heure_passage: '07 heures 45',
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

  private regrouperNiveaux(niveaux: NiveauEtude[]): NiveauRecouvrementGroupe[] {
    const groupes = new Map<string, NiveauRecouvrementGroupe>();
    niveaux.forEach(niveau => {
      const libelle = String(niveau.libelle || '').trim();
      const cleNormalisee = libelle
        ? libelle.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').toLowerCase()
        : `niveau-${niveau.id}`;
      let groupe = groupes.get(cleNormalisee);
      if (!groupe) {
        groupe = {
          key: String(niveau.id),
          libelle: libelle || `Niveau ${niveau.id}`,
          niveauEtudeIds: [],
          montantsDivergents: false,
        };
        groupes.set(cleNormalisee, groupe);
      }
      const id = Number(niveau.id);
      if (!groupe.niveauEtudeIds.includes(id)) groupe.niveauEtudeIds.push(id);
    });
    return Array.from(groupes.values());
  }
}
