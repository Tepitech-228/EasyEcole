import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { DashboardAdminPageComponent } from './pages/dashboard-admin-page/dashboard-admin-page.component';
import { QrCodesPageComponent } from './pages/qr-codes-page/qr-codes-page.component';
import { EnseignantQrCodesPageComponent } from './pages/enseignant-qr-codes-page/enseignant-qr-codes-page.component';
import { PersonnelQrCodesPageComponent } from './pages/personnel-qr-codes-page/personnel-qr-codes-page.component';
import { UtilisateursPageComponent } from './pages/utilisateurs-page/utilisateurs-page.component';
import { RolesPageComponent } from './pages/roles-page/roles-page.component';
import { PolesMenusPageComponent } from './pages/poles-menus-page/poles-menus-page.component';
import { AuditLogsPageComponent } from './pages/audit-logs-page/audit-logs-page.component';
import { ConfigurationPageComponent } from './pages/configuration-page/configuration-page.component';
import { ComiteMembresPageComponent } from './pages/comite-membres-page/comite-membres-page.component';
import { SitesPageComponent } from './pages/sites-page/sites-page.component';
import { IntegrationsPageComponent } from './pages/integrations-page/integrations-page.component';
import { EcheanciersAdminPageComponent } from './pages/echeanciers-admin-page/echeanciers-admin-page.component';

const routes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  { path: 'dashboard', component: DashboardAdminPageComponent },
  { path: 'qr-codes', component: QrCodesPageComponent },
  { path: 'qr-codes-enseignants', component: EnseignantQrCodesPageComponent },
  { path: 'qr-codes-personnel', component: PersonnelQrCodesPageComponent },
  { path: 'cartes', redirectTo: '/inscription/cartes', pathMatch: 'full' },
  { path: 'utilisateurs', component: UtilisateursPageComponent },
  { path: 'roles', component: RolesPageComponent },
  { path: 'poles-menus', component: PolesMenusPageComponent },
  { path: 'audit-logs', component: AuditLogsPageComponent },
  { path: 'configuration', component: ConfigurationPageComponent },
  { path: 'comite-membres', component: ComiteMembresPageComponent },
  { path: 'sites', component: SitesPageComponent },
  { path: 'integrations', component: IntegrationsPageComponent },
  { path: 'echeanciers', component: EcheanciersAdminPageComponent },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class AdministrationRoutingModule { }
