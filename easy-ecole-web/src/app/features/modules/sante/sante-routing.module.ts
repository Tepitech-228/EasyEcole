import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SanteInfirmierPageComponent } from './pages/sante-infirmier-page/sante-infirmier-page.component';
import { SanteMonSuiviPageComponent } from './pages/sante-mon-suivi-page/sante-mon-suivi-page.component';

const routes: Routes = [
  { path: 'infirmier', component: SanteInfirmierPageComponent },
  { path: 'mon-suivi', component: SanteMonSuiviPageComponent },
  { path: '', redirectTo: 'infirmier', pathMatch: 'full' }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class SanteRoutingModule {}
