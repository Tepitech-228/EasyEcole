import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { RolesUtilisateur } from 'src/app/data/enums/RolesUtilisateur';
import { LocalStorageService } from '../services/local-storage.service';
import { RoleGuard } from './role.guard';

describe('RoleGuard', () => {
  let guard: RoleGuard;
  let localStorage: jasmine.SpyObj<LocalStorageService>;
  let router: Router;

  const tokenForRole = (role: string): string => {
    const payload = btoa(JSON.stringify({ role }));
    return `header.${payload}.signature`;
  };

  beforeEach(() => {
    localStorage = jasmine.createSpyObj('LocalStorageService', ['get']);
    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      providers: [
        RoleGuard,
        { provide: LocalStorageService, useValue: localStorage }
      ]
    });
    guard = TestBed.inject(RoleGuard);
    router = TestBed.inject(Router);
  });

  it('allows roles listed on the route', () => {
    localStorage.get.and.returnValue(tokenForRole(RolesUtilisateur.SECRETAIRE));
    const route = new ActivatedRouteSnapshot();
    route.data = { allowedRoles: [RolesUtilisateur.SECRETAIRE, RolesUtilisateur.ADMIN] };

    expect(guard.canActivate(route)).toBeTrue();
  });

  it('redirects roles not listed on the route', () => {
    localStorage.get.and.returnValue(tokenForRole(RolesUtilisateur.SECRETAIRE));
    const route = new ActivatedRouteSnapshot();
    route.data = { allowedRoles: [RolesUtilisateur.ADMIN] };

    expect(guard.canActivate(route)).toEqual(router.parseUrl('/'));
  });

  it('redirects to login when there is no token', () => {
    localStorage.get.and.returnValue(null);

    expect(guard.canActivate(new ActivatedRouteSnapshot()))
      .toEqual(router.parseUrl('/auth/connexion'));
  });
});
