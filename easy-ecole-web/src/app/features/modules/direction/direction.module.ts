import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DirectionRoutingModule } from './direction-routing.module';
import { EspaceDirectionPageComponent } from './pages/espace-direction-page/espace-direction-page.component';

@NgModule({
  declarations: [EspaceDirectionPageComponent],
  imports: [CommonModule, FormsModule, DirectionRoutingModule],
})
export class DirectionModule {}
