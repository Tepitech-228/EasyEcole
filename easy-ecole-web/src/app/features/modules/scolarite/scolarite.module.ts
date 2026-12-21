import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';

import { ScolariteRoutingModule } from './scolarite-routing.module';
import { SharedModule } from 'src/app/shared/shared.module';
import { ModernUiModule } from 'src/app/shared/modern-ui/modern-ui.module';
import { FullCalendarModule } from '@fullcalendar/angular';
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
import { AutorisationsProvisoiresPageComponent } from './pages/autorisations-provisoires-page/autorisations-provisoires-page.component';
import { DemandeDocumentWizardPageComponent } from './pages/demande-document-wizard-page/demande-document-wizard-page.component';
import { ComiteDemandesDocumentsPageComponent } from './pages/comite-demandes-documents-page/comite-demandes-documents-page.component';
import { PaiementDocumentsWizardPageComponent } from './pages/paiement-documents-wizard-page/paiement-documents-wizard-page.component';
import { FileImpressionDocumentsPageComponent } from './pages/file-impression-documents-page/file-impression-documents-page.component';
import { TarifsDocumentsPageComponent } from './pages/tarifs-documents-page/tarifs-documents-page.component';
import { ReaffectationFilierePageComponent } from './pages/reaffectation-filiere-page/reaffectation-filiere-page.component';
import { CreationPvPageComponent } from './pages/creation-pv-page/creation-pv-page.component';

@NgModule({
  declarations: [
    DemandesDocumentsPageComponent,
    TraiterDemandesPageComponent,
    MesReclamationsPageComponent,
    TraiterReclamationsPageComponent,
    RegistresPageComponent,
    CalendrierPageComponent,
    SanctionsDisciplinePageComponent,
    ConseilsPageComponent,
    BibliothequePageComponent,
    GestionBibliothequePageComponent,
    MonComptePageComponent,
    DecisionsPassagePageComponent,
    ReorientationPageComponent,
    DiplomesPageComponent,
    DemandesVAEPageComponent,
    DashboardSecretariatPageComponent,
    CaissePageComponent,
    ClotureCaissePageComponent,
    FicheDemandePageComponent,
    MesDocumentsPageComponent,
    TypesDocumentsPageComponent,
    AutorisationsProvisoiresPageComponent,
    DemandeDocumentWizardPageComponent,
    ComiteDemandesDocumentsPageComponent,
    PaiementDocumentsWizardPageComponent,
    FileImpressionDocumentsPageComponent,
    TarifsDocumentsPageComponent,
    ReaffectationFilierePageComponent,
    CreationPvPageComponent
  ],
  imports: [
    CommonModule,
    ScolariteRoutingModule,
    SharedModule,
    ModernUiModule,
    FormsModule,
    ReactiveFormsModule,
    FullCalendarModule
  ]
})
export class ScolariteModule { }
