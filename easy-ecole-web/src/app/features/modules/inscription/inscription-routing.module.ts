import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { DetailsParcoursPageComponent } from './pages/details-parcours-page/details-parcours-page.component';
import { DetailsSessionPageComponent } from './pages/details-session-page/details-session-page.component';
import { ListeCoursPageComponent } from './pages/liste-cours-page/liste-cours-page.component';
import { ListeDemandesPageComponent } from './pages/liste-demandes-page/liste-demandes-page.component';
import {ListeParcoursPageComponent} from './pages/liste-parcours-page/liste-parcours-page.component';
import { ListeSessionsPageComponent } from './pages/liste-sessions-page/liste-sessions-page.component';
import { MonCursusPageComponent } from './pages/mon-cursus-page/mon-cursus-page.component';
import { NouveauParcoursPageComponent } from './pages/nouveau-parcours-page/nouveau-parcours-page.component';
import { PaiementsPageComponent } from './pages/paiements-page/paiements-page.component';
import { BordereauxPageComponent } from './pages/bordereaux-page/bordereaux-page.component';
import { ValidationBordereauxPageComponent } from './pages/validation-bordereaux-page/validation-bordereaux-page.component';
import { BordereauxAuditesPageComponent } from './pages/bordereaux-audites-page/bordereaux-audites-page.component';
import { MonDossierPageComponent } from './pages/mon-dossier-page/mon-dossier-page.component';
import { GestionEcheancesPageComponent } from './pages/gestion-echeances-page/gestion-echeances-page.component';
import { ComiteDetailsPageComponent } from './pages/comite-details-page/comite-details-page.component';
import { ListeDossiersPageComponent } from './pages/liste-dossiers-page/liste-dossiers-page.component';
import {ListeFraisParcoursPageComponent} from './pages/liste-frais-parcours-page/liste-frais-parcours-page.component';
import { HierarchyPageComponent } from './pages/hierarchy/hierarchy-page.component';
import { HierarchyDossiersPageComponent } from './pages/hierarchy-dossiers-page/hierarchy-dossiers-page.component';
import {ListeEffectifsPageComponent} from './pages/liste-effectifs-page/liste-effectifs-page.component';
import { SuiviUePageComponent } from './pages/suivi-ue-page/suivi-ue-page.component';
import { ListeSallesDeClassePageComponent } from './pages/liste-salles-de-classe-page/liste-salles-de-classe-page.component';
import {ListeClassesPageComponent} from './pages/liste-classes-page/liste-classes-page.component';
import { CartesPageComponent } from './pages/cartes-page/cartes-page.component';
import { GestionSemestresPageComponent } from './pages/gestion-semestres-page/gestion-semestres-page.component';
import { ImportExportExcelPageComponent } from './pages/import-export-excel-page/import-export-excel-page.component';
import { DesignationMemoirePageComponent } from './pages/designation-memoire-page/designation-memoire-page.component';
import { ApprenantGuard } from 'src/app/core/guards/apprenant.guard';
import { RattrapageSessionsPageComponent } from './pages/rattrapage-sessions-page/rattrapage-sessions-page.component';
import { RattrapageComitePageComponent } from './pages/rattrapage-comite-page/rattrapage-comite-page.component';
import { RattrapageMesDemandesPageComponent } from './pages/rattrapage-mes-demandes-page/rattrapage-mes-demandes-page.component';
import { RattrapagePaiementsPageComponent } from './pages/rattrapage-paiements-page/rattrapage-paiements-page.component';
import { TypesBordereauxPageComponent } from './pages/types-bordereaux-page/types-bordereaux-page.component';
import { EsacomptaBordereauxPageComponent } from './pages/esacompta-bordereaux-page/esacompta-bordereaux-page.component';
import { ComiteValidationPageComponent } from './pages/comite-validation-page/comite-validation-page.component';
import { ChoisirSessionPageComponent } from './pages/choisir-session-page/choisir-session-page.component';
import { ReinscriptionWizardPageComponent } from './pages/reinscription-wizard-page/reinscription-wizard-page.component';
import { InscriptionWizardPageComponent } from './pages/inscription-wizard-page/inscription-wizard-page.component';
import { ImpayesPageComponent } from './pages/impayes-page/impayes-page.component';
import { SituationFinancierePageComponent } from './pages/situation-financiere-page/situation-financiere-page.component';
import { InscriptionCorrectionDocumentsPageComponent } from './pages/inscription-correction-documents-page/inscription-correction-documents-page.component';
import { SuiviRecouvrementPageComponent } from './pages/suivi-recouvrement-page/suivi-recouvrement-page.component';
import { SuiviRecouvrementGuard } from 'src/app/core/guards/suivi-recouvrement.guard';
import { QuitusGuard } from 'src/app/core/guards/quitus.guard';
import { QuitusPageComponent } from './pages/quitus-page/quitus-page.component';

const routes: Routes = [
  {
    path: 'onboarding',
    redirectTo: '/inscription/demandes', pathMatch: 'full'
  },
  {
    // Écran de choix de session d'inscription (réservé aux apprenants).
    path: 'choisir-session',
    component: ChoisirSessionPageComponent,
    pathMatch: 'full',
    canActivate: [ApprenantGuard]
  },
  {
    path: 'sessions',
    children: [
      {
        path: '',
        component: ListeSessionsPageComponent,
        pathMatch: 'full'
      },

      {
        path: ':id',
        component: DetailsSessionPageComponent,
        pathMatch: 'full'
      },
    ]
  },

  {
    path: 'parcours',
    children: [
      {
        path: '',
        component: ListeParcoursPageComponent,
        pathMatch: 'full'
      },

      {
        path: 'nouveau',
        component: NouveauParcoursPageComponent,
        pathMatch: 'full'
      },

      {
        path: ':id',
        component: DetailsParcoursPageComponent,
        pathMatch: 'full'
      },
    ]
  },

  {
    path: 'frais-parcours',
    component: ListeFraisParcoursPageComponent,
    pathMatch: 'full'
  },

  {
    path: 'cours',
    component: ListeCoursPageComponent,
    pathMatch: 'full'
  },

  {
    path: 'demandes',
    children: [
      {
        path: '',
        component: ListeDemandesPageComponent,
        pathMatch: 'full'
      },

      {
        path: ':id/correction',
        component: InscriptionCorrectionDocumentsPageComponent,
        pathMatch: 'full',
        canActivate: [ApprenantGuard]
      },

      {
        path: ':id',
        children: [
          {
            // Wizard de 1ère inscription (refonte) : parcours → grade → filière →
            // documents → informations (saisie manuelle) → récapitulatif → statut.
            path: '',
            component: InscriptionWizardPageComponent,
            pathMatch: 'full',
            canActivate: [ApprenantGuard]
          },
        ]
      },
    ]
  },

  {
    path: 'paiements',
    component: PaiementsPageComponent,
    pathMatch: 'full'
  },

  {
    path: 'cursus',
    component: MonCursusPageComponent,
    pathMatch: 'full'
  },

  {
    path: 'suivi-ue',
    component: SuiviUePageComponent,
    pathMatch: 'full'
  },

  {
    path: 'bordereaux',
    component: BordereauxPageComponent,
    pathMatch: 'full'
  },

  {
    path: 'validation-bordereaux',
    component: ValidationBordereauxPageComponent,
    pathMatch: 'full'
  },
  {
    path: 'finance/bordereaux-audites',
    component: BordereauxAuditesPageComponent,
    pathMatch: 'full'
  },

  {
    path: 'mon-dossier',
    component: MonDossierPageComponent,
    pathMatch: 'full'
  },

  {
    path: 'dossiers',
    component: ListeDossiersPageComponent,
    pathMatch: 'full'
  },

  {
    path: 'cartes',
    component: CartesPageComponent,
    pathMatch: 'full'
  },

  {
    path: 'semestres',
    component: GestionSemestresPageComponent,
    pathMatch: 'full'
  },

  {
    path: 'effectifs',
    component: ListeEffectifsPageComponent,
    pathMatch: 'full'
  },

  {
    path: 'hierarchy',
    component: HierarchyPageComponent,
    pathMatch: 'full'
  },

  {
    path: 'hierarchy-dossiers',
    component: HierarchyDossiersPageComponent,
    pathMatch: 'full'
  },

  {
    path: 'echeances',
    component: GestionEcheancesPageComponent,
    pathMatch: 'full'
  },

  {
    path: 'salles-de-classe',
    component: ListeSallesDeClassePageComponent,
    pathMatch: 'full'
  },

  {
    path: 'classes',
    component: ListeClassesPageComponent,
    pathMatch: 'full'
  },

  {
    // Ancienne URL conservée par compatibilité : affiche désormais la page de
    // validation du pipeline (dossiers transmis_comite).
    path: 'comite-orientation',
    children: [
      {
        path: '',
        component: ComiteValidationPageComponent,
        pathMatch: 'full'
      },
      {
        path: ':id',
        component: ComiteDetailsPageComponent,
        pathMatch: 'full'
      }
    ]
  },

  {
    path: 'import-export-excel',
    component: ImportExportExcelPageComponent,
    pathMatch: 'full'
  },

  {
    path: 'designation-memoire',
    component: DesignationMemoirePageComponent,
    pathMatch: 'full'
  },

  {
    path: 'rattrapage/sessions',
    component: RattrapageSessionsPageComponent,
    pathMatch: 'full'
  },

  {
    path: 'rattrapage/comite',
    component: RattrapageComitePageComponent,
    pathMatch: 'full'
  },

  {
    path: 'rattrapage/mes-demandes',
    component: RattrapageMesDemandesPageComponent,
    pathMatch: 'full',
    canActivate: [ApprenantGuard]
  },

  {
    path: 'rattrapage/paiements',
    component: RattrapagePaiementsPageComponent,
    pathMatch: 'full'
  },
  {
    path: 'finance/types-bordereaux',
    component: TypesBordereauxPageComponent,
    pathMatch: 'full'
  },
  {
    path: 'finance/bordereaux/en-attente',
    component: EsacomptaBordereauxPageComponent,
    data: { statut: 'en_attente' }
  },
  {
    path: 'finance/bordereaux/traites',
    component: EsacomptaBordereauxPageComponent,
    data: { statut: 'traite' }
  },
  {
    path: 'finance/bordereaux/rejetes',
    component: EsacomptaBordereauxPageComponent,
    data: { statut: 'rejete' }
  },
  {
    path: 'finance/bordereaux',
    component: EsacomptaBordereauxPageComponent,
    pathMatch: 'full',
    data: { statut: 'valide,en_saisie_comptable' }
  },
  {
    path: 'finance/quitus',
    component: QuitusPageComponent,
    pathMatch: 'full',
    canActivate: [QuitusGuard],
    data: { mode: 'en-attente' }
  },
  {
    path: 'finance/quitus/delivres',
    component: QuitusPageComponent,
    pathMatch: 'full',
    canActivate: [QuitusGuard],
    data: { mode: 'delivres' }
  },
  {
    path: 'finance/suivi-recouvrements',
    component: SuiviRecouvrementPageComponent,
    canActivate: [SuiviRecouvrementGuard],
    pathMatch: 'full'
  },
  {
    path: 'finance/situation-financiere',
    component: SituationFinancierePageComponent,
    pathMatch: 'full'
  },
  {
    path: 'finance/irreguliers',
    component: ImpayesPageComponent,
    pathMatch: 'full'
  },
  {
    // Route principale et détail par id (comité validation)
    path: 'comite-validation',
    children: [
      {
        path: '',
        component: ComiteValidationPageComponent,
        pathMatch: 'full'
      },
      {
        path: ':id',
        component: ComiteDetailsPageComponent,
        pathMatch: 'full'
      }
    ]
  },
  {
    // Wizard de réinscription (distinct du wizard de 1ère inscription).
    path: 'reinscription/wizard',
    component: ReinscriptionWizardPageComponent,
    pathMatch: 'full',
    canActivate: [ApprenantGuard]
  },
  {
    // Alias lisible pour l'accès direct depuis le menu ou un favori.
    path: 'reinscription/planifier',
    redirectTo: 'reinscription/wizard',
    pathMatch: 'full'
  },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class InscriptionRoutingModule { }
