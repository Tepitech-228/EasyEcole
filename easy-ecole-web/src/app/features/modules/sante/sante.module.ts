import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SharedModule } from 'src/app/shared/shared.module';
import { SanteRoutingModule } from './sante-routing.module';
import { SanteInfirmierPageComponent } from './pages/sante-infirmier-page/sante-infirmier-page.component';
import { SanteMonSuiviPageComponent } from './pages/sante-mon-suivi-page/sante-mon-suivi-page.component';

@NgModule({
  declarations: [SanteInfirmierPageComponent, SanteMonSuiviPageComponent],
  imports: [CommonModule, FormsModule, SanteRoutingModule, SharedModule]
})
export class SanteModule {}
