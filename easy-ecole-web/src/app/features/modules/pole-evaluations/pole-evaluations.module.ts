import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SharedModule } from 'src/app/shared/shared.module';
import { PoleEvaluationsRoutingModule } from './pole-evaluations-routing.module';
import { PoleEvaluationsPageComponent } from './pages/pole-evaluations-page/pole-evaluations-page.component';

@NgModule({
  declarations: [PoleEvaluationsPageComponent],
  imports: [CommonModule, FormsModule, SharedModule, PoleEvaluationsRoutingModule]
})
export class PoleEvaluationsModule {}
