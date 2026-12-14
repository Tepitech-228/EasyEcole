import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivate, Router, UrlTree } from '@angular/router';
import * as JwtDecode from 'jwt-decode';
import { LocalStorageService } from '../services/local-storage.service';

@Injectable({ providedIn: 'root' })
export class RoleGuard implements CanActivate {
  constructor(
    private localStorageService: LocalStorageService,
    private router: Router
  ) {}

  canActivate(route: ActivatedRouteSnapshot): boolean | UrlTree {
    const token = this.localStorageService.get(LocalStorageService.AUTH_TOKEN);
    if (!token) return this.router.parseUrl('/auth/connexion');

    try {
      const decoded = JwtDecode.default(token) as { role?: string };
      const allowedRoles = route.data['allowedRoles'] as string[] | undefined;
      if (!allowedRoles || allowedRoles.includes(decoded.role || '')) return true;
      return this.router.parseUrl(route.data['deniedRedirect'] || '/');
    } catch {
      return this.router.parseUrl('/');
    }
  }
}
