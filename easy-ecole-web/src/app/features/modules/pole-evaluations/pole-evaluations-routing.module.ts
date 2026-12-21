import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { RoleGuard } from 'src/app/core/guards/role.guard';
import { RolesUtilisateur } from 'src/app/data/enums/RolesUtilisateur';
import { PoleEvaluationsPageComponent } from './pages/pole-evaluations-page/pole-evaluations-page.component';

const autorisations = [
  RolesUtilisateur.SERVICE_EVALUATIONS,
  RolesUtilisateur.INSTITUTION,
  RolesUtilisateur.ENSEIGNANT,
  RolesUtilisateur.SECRETAIRE,
  RolesUtilisateur.ADMIN,
  RolesUtilisateur.SUPERVISEUR_GENERAL
];

const routes: Routes = [
  { path: '', component: PoleEvaluationsPageComponent, canActivate: [RoleGuard], data: { allowedRoles: autorisations, page: 'dashboard' }, pathMatch: 'full' },
  { path: 'pv', component: PoleEvaluationsPageComponent, canActivate: [RoleGuard], data: { allowedRoles: autorisations, page: 'pv' } },
  { path: 'releves', component: PoleEvaluationsPageComponent, canActivate: [RoleGuard], data: { allowedRoles: autorisations, page: 'releves' } },
  { path: 'corrections', component: PoleEvaluationsPageComponent, canActivate: [RoleGuard], data: { allowedRoles: [RolesUtilisateur.SERVICE_EVALUATIONS, RolesUtilisateur.INSTITUTION, RolesUtilisateur.ADMIN, RolesUtilisateur.SUPERVISEUR_GENERAL], page: 'corrections' } }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class PoleEvaluationsRoutingModule {}
