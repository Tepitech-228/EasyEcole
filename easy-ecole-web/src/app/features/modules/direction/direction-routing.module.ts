import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { RolesUtilisateur } from 'src/app/data/enums/RolesUtilisateur';
import { RoleGuard } from 'src/app/core/guards/role.guard';
import { EspaceDirectionPageComponent } from './pages/espace-direction-page/espace-direction-page.component';

const autorisations = [RolesUtilisateur.INSTITUTION, RolesUtilisateur.ADMIN];

const routes: Routes = [
  { path: '', component: EspaceDirectionPageComponent, canActivate: [RoleGuard], data: { allowedRoles: autorisations, page: 'accueil' }, pathMatch: 'full' },
  { path: 'validations', component: EspaceDirectionPageComponent, canActivate: [RoleGuard], data: { allowedRoles: autorisations, page: 'validations' } },
  { path: 'emplois-du-temps', component: EspaceDirectionPageComponent, canActivate: [RoleGuard], data: { allowedRoles: [...autorisations, RolesUtilisateur.SUPERVISEUR_GENERAL], page: 'planning' } },
  { path: 'services', component: EspaceDirectionPageComponent, canActivate: [RoleGuard], data: { allowedRoles: autorisations, page: 'services' } },
  { path: 'rapports', component: EspaceDirectionPageComponent, canActivate: [RoleGuard], data: { allowedRoles: autorisations, page: 'rapports' } },
  { path: 'decisions', component: EspaceDirectionPageComponent, canActivate: [RoleGuard], data: { allowedRoles: autorisations, page: 'decisions' } },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class DirectionRoutingModule {}
