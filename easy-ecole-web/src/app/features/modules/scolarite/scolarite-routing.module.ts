import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { RoleGuard } from 'src/app/core/guards/role.guard';
import { RolesUtilisateur } from 'src/app/data/enums/RolesUtilisateur';

import { DemandesDocumentsPageComponent } from './pages/demandes-documents-page/demandes-documents-page.component';
import { TraiterDemandesPageComponent } from './pages/traiter-demandes-page/traiter-demandes-page.component';
import { MesReclamationsPageComponent } from './pages/mes-reclamations-page/mes-reclamations-page.component';
import { TraiterReclamationsPageComponent } from './pages/traiter-reclamations-page/traiter-reclamations-page.component';
import { RegistresPageComponent } from './pages/registres-page/registres-page.component';
import { CalendrierPageComponent } from './pages/calendrier-page/calendrier-page.component';
import { SanctionsDisciplinePageComponent } from './pages/sanctions-discipline-page/sanctions-discipline-page.component';
import { ConseilsPageComponent } from './pages/conseils-page/conseils-page.component';
import { BibliothequePageComponent } from './pages/bibliotheque-page/bibliotheque-page.component';
import { GestionBibliothequePageComponent } from './pages/gestion-bibliotheque-page/gestion-bibliotheque-page.component';
import { MonComptePageComponent } from './pages/mon-compte-page/mon-compte-page.component';
import { DecisionsPassagePageComponent } from './pages/decisions-passage-page/decisions-passage-page.component';
import { ReorientationPageComponent } from './pages/reorientation-page/reorientation-page.component';

import { DiplomesPageComponent } from './pages/diplomes-page/diplomes-page.component';
import { DemandesVAEPageComponent } from './pages/demandes-vae-page/demandes-vae-page.component';
import { DashboardSecretariatPageComponent } from './pages/dashboard-secretariat-page/dashboard-secretariat-page.component';
import { CaissePageComponent } from './pages/caisse-page/caisse-page.component';
import { ClotureCaissePageComponent } from './pages/cloture-caisse-page/cloture-caisse-page.component';
import { FicheDemandePageComponent } from './pages/fiche-demande-page/fiche-demande-page.component';
import { MesDocumentsPageComponent } from './pages/mes-documents-page/mes-documents-page.component';
import { TypesDocumentsPageComponent } from './pages/types-documents-page/types-documents-page.component';
import { DemandeDocumentWizardPageComponent } from './pages/demande-document-wizard-page/demande-document-wizard-page.component';
import { ComiteDemandesDocumentsPageComponent } from './pages/comite-demandes-documents-page/comite-demandes-documents-page.component';
import { PaiementDocumentsWizardPageComponent } from './pages/paiement-documents-wizard-page/paiement-documents-wizard-page.component';
import { FileImpressionDocumentsPageComponent } from './pages/file-impression-documents-page/file-impression-documents-page.component';
import { TarifsDocumentsPageComponent } from './pages/tarifs-documents-page/tarifs-documents-page.component';
import { ReaffectationFilierePageComponent } from './pages/reaffectation-filiere-page/reaffectation-filiere-page.component';
import { CreationPvPageComponent } from './pages/creation-pv-page/creation-pv-page.component';

const routes: Routes = [
  {
    path: 'comite-demandes-documents',
    component: ComiteDemandesDocumentsPageComponent,
    pathMatch: 'full'
  },
  {
    path: 'demandes-documents/:id',
    component: DemandeDocumentWizardPageComponent
  },
  {
    path: 'demandes-documents',
    component: DemandesDocumentsPageComponent,
    pathMatch: 'full'
  },
  {
    path: 'mes-documents',
    component: MesDocumentsPageComponent,
    pathMatch: 'full'
  },
  {
    path: 'traiter-demandes',
    component: TraiterDemandesPageComponent,
    pathMatch: 'full'
  },
  {
    path: 'mes-reclamations',
    component: MesReclamationsPageComponent,
    pathMatch: 'full'
  },
  {
    path: 'traiter-reclamations',
    component: TraiterReclamationsPageComponent,
    pathMatch: 'full'
  },
  {
    path: 'registres',
    component: RegistresPageComponent,
    pathMatch: 'full'
  },
  {
    path: 'calendrier',
    component: CalendrierPageComponent,
    pathMatch: 'full'
  },
  {
    path: 'sanctions-discipline',
    component: SanctionsDisciplinePageComponent,
    pathMatch: 'full'
  },
  {
    path: 'conseils',
    component: ConseilsPageComponent,
    pathMatch: 'full'
  },
  {
    path: 'bibliotheque',
    component: BibliothequePageComponent,
    pathMatch: 'full'
  },
  {
    path: 'gestion-bibliotheque',
    component: GestionBibliothequePageComponent,
    pathMatch: 'full'
  },
  {
    path: 'mon-compte',
    component: MonComptePageComponent,
    pathMatch: 'full'
  },
  {
    path: 'decisions-passage',
    component: DecisionsPassagePageComponent,
    pathMatch: 'full'
  },
  {
    path: 'reorientation',
    component: ReorientationPageComponent,
    pathMatch: 'full'
  },
  {
    path: 'reaffectation-filiere',
    component: ReaffectationFilierePageComponent,
    pathMatch: 'full'
  },

  {
    path: 'diplomes',
    component: DiplomesPageComponent,
    pathMatch: 'full'
  },
  {
    path: 'demandes-vae',
    component: DemandesVAEPageComponent,
    pathMatch: 'full'
  },
  {
    path: 'secretariat/encaissement-documents',
    component: PaiementDocumentsWizardPageComponent,
    canActivate: [RoleGuard],
    data: { allowedRoles: [RolesUtilisateur.ESA_COMPTA, RolesUtilisateur.INSTITUTION, RolesUtilisateur.ADMIN] },
    pathMatch: 'full'
  },
  {
    path: 'secretariat/file-impression',
    component: FileImpressionDocumentsPageComponent,
    canActivate: [RoleGuard],
    data: { allowedRoles: [RolesUtilisateur.SECRETAIRE, RolesUtilisateur.PERSONNEL_ADMINISTRATIF, RolesUtilisateur.ADMIN], secretariatView: 'queue' },
    pathMatch: 'full'
  },
  {
    path: 'secretariat/impressions-remises',
    component: FileImpressionDocumentsPageComponent,
    canActivate: [RoleGuard],
    data: { allowedRoles: [RolesUtilisateur.SECRETAIRE, RolesUtilisateur.PERSONNEL_ADMINISTRATIF, RolesUtilisateur.ADMIN], secretariatView: 'history' },
    pathMatch: 'full'
  },
  {
    path: 'secretariat/reimpressions',
    component: FileImpressionDocumentsPageComponent,
    canActivate: [RoleGuard],
    data: { allowedRoles: [RolesUtilisateur.SECRETAIRE, RolesUtilisateur.PERSONNEL_ADMINISTRATIF, RolesUtilisateur.ADMIN], secretariatView: 'reprints' },
    pathMatch: 'full'
  },
  {
    path: 'secretariat/recherche-eleve',
    component: FileImpressionDocumentsPageComponent,
    canActivate: [RoleGuard],
    data: { allowedRoles: [RolesUtilisateur.SECRETAIRE, RolesUtilisateur.PERSONNEL_ADMINISTRATIF, RolesUtilisateur.ADMIN], secretariatView: 'student-search' },
    pathMatch: 'full'
  },
  {
    path: 'secretariat/tarifs-documents',
    component: TarifsDocumentsPageComponent,
    canActivate: [RoleGuard],
    data: { allowedRoles: [RolesUtilisateur.ESA_COMPTA, RolesUtilisateur.INSTITUTION, RolesUtilisateur.ADMIN] },
    pathMatch: 'full'
  },
  {
    path: 'secretariat/creation-pv',
    component: CreationPvPageComponent,
    canActivate: [RoleGuard],
    data: { allowedRoles: [RolesUtilisateur.SECRETAIRE, RolesUtilisateur.SUPERVISEUR_GENERAL, RolesUtilisateur.ADMIN] },
    pathMatch: 'full'
  },
  {
    path: 'secretariat/dashboard',
    component: DashboardSecretariatPageComponent,
    canActivate: [RoleGuard],
    data: { allowedRoles: [RolesUtilisateur.SECRETAIRE, RolesUtilisateur.PERSONNEL_ADMINISTRATIF, RolesUtilisateur.INSTITUTION, RolesUtilisateur.ADMIN] },
    pathMatch: 'full'
  },
  {
    path: 'secretariat/caisse',
    component: CaissePageComponent,
    canActivate: [RoleGuard],
    data: { allowedRoles: [RolesUtilisateur.ESA_COMPTA, RolesUtilisateur.INSTITUTION, RolesUtilisateur.ADMIN] },
    pathMatch: 'full'
  },
  {
    path: 'secretariat/encaissement',
    redirectTo: 'secretariat/encaissement-documents',
    pathMatch: 'full'
  },
  {
    path: 'secretariat/cloture-caisse',
    component: ClotureCaissePageComponent,
    canActivate: [RoleGuard],
    data: { allowedRoles: [RolesUtilisateur.ESA_COMPTA, RolesUtilisateur.INSTITUTION, RolesUtilisateur.ADMIN] },
    pathMatch: 'full'
  },
  {
    path: 'secretariat/demandes',
    component: TraiterDemandesPageComponent,
    canActivate: [RoleGuard],
    data: { allowedRoles: [RolesUtilisateur.COMITE_ORIENTATION, RolesUtilisateur.PERSONNEL_ADMINISTRATIF, RolesUtilisateur.INSTITUTION, RolesUtilisateur.ADMIN] },
    pathMatch: 'full'
  },
  {
    path: 'secretariat/demandes/fiche/:id',
    component: FicheDemandePageComponent,
    canActivate: [RoleGuard],
    data: { allowedRoles: [RolesUtilisateur.COMITE_ORIENTATION, RolesUtilisateur.PERSONNEL_ADMINISTRATIF, RolesUtilisateur.INSTITUTION, RolesUtilisateur.ADMIN] },
    pathMatch: 'full'
  },
  {
    path: 'secretariat/types-documents',
    component: TypesDocumentsPageComponent,
    canActivate: [RoleGuard],
    data: { allowedRoles: [RolesUtilisateur.SECRETAIRE, RolesUtilisateur.PERSONNEL_ADMINISTRATIF, RolesUtilisateur.INSTITUTION, RolesUtilisateur.ADMIN] },
    pathMatch: 'full'
  },
  {
    path: 'secretariat/autorisations-provisoires',
    redirectTo: 'secretariat/file-impression',
    pathMatch: 'full'
  },
  {
    path: 'secretariat/journal-caisse',
    component: CaissePageComponent,
    canActivate: [RoleGuard],
    data: { allowedRoles: [RolesUtilisateur.ESA_COMPTA, RolesUtilisateur.INSTITUTION, RolesUtilisateur.ADMIN] },
    pathMatch: 'full'
  },
  {
    path: '',
    redirectTo: 'demandes-documents',
    pathMatch: 'full'
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class ScolariteRoutingModule { }
