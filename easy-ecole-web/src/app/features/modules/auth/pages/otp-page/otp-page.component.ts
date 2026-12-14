import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { LocalStorageService } from 'src/app/core/services/local-storage.service';

@Component({
  selector: 'app-otp-page',
  templateUrl: './otp-page.component.html',
  styleUrls: ['./otp-page.component.scss']
})
export class OtpPageComponent implements OnInit, OnDestroy {
  // --- OTP DÉSACTIVÉ TEMPORAIREMENT ---
  // Cette page est gardée pour ne pas casser le routing,
  // mais elle redirige directement vers la connexion.
  // Pour réactiver l'OTP, restaure l'ancien fichier.

  constructor(
    private router: Router,
    private localStorageService: LocalStorageService
  ) {}

  ngOnInit(): void {
    // Si déjà connecté -> dashboard
    if (this.localStorageService.get(LocalStorageService.AUTH_TOKEN)) {
      this.router.navigate(['/'])
      return
    }
    // Sinon -> page connexion, pas de page OTP
    this.router.navigate(['/auth/connexion'])
  }

  ngOnDestroy(): void {}
}