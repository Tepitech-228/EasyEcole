import { Component, OnInit } from '@angular/core';
import { FormGroup, FormControl, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { LocalStorageService } from 'src/app/core/services/local-storage.service';
import { Utilisateur } from 'src/app/data/modules/auth/models/Utilisateur.model';
import { AuthService } from 'src/app/data/modules/auth/services/auth.service';
import { startAuthentication } from '@simplewebauthn/browser';

@Component({
    selector: 'app-connexion-page',
    templateUrl: './connexion-page.component.html',
    styleUrls: ['./connexion-page.component.scss']
})
export class ConnexionPageComponent implements OnInit {

    emptyError: boolean = false
    error: boolean = false
    disableButton: boolean = false
    passwordVisible: boolean = false
    passkeyError = ''

    get passkeySupported(): boolean {
        return typeof window !== 'undefined'
            && 'PublicKeyCredential' in window
            && !!navigator.credentials
    }

    connexionForm: FormGroup = new FormGroup({
        usernameOrEmail: new FormControl(null, [Validators.required]),
        password: new FormControl(null, [Validators.required, Validators.minLength(8)]),
    })

    constructor(
        private authService: AuthService,
        private localStorageService: LocalStorageService,
        private router: Router
    ) { }

    ngOnInit(): void {
    }

    connexion(): void {
        this.disableButton = true

        let identifiant: string = this.connexionForm.get('usernameOrEmail')?.value
        let password: string = this.connexionForm.get('password')?.value

        if (identifiant == null || password == null || identifiant.length == 0 || password.length == 0) {
            this.emptyError = true

            setTimeout(() => {
                this.emptyError = false
            }, 3000)
            this.disableButton = false
        }
        else {
            let utilisateur = new Utilisateur()
            utilisateur.email = identifiant
            utilisateur.identifiant = identifiant
            utilisateur.motDePasse = password

            this.authService.login(utilisateur)
                .subscribe(
                    {
                        next: (res) => {
                            this.disableButton = false
                            if (res.token) {
                                this.localStorageService.set(LocalStorageService.AUTH_TOKEN, res.token)
                                location.reload()
                            } else {
                                this.error = true
                                setTimeout(() => {
                                    this.error = false
                                }, 3000)
                            }
                        },
                        error: (err) => {
                            this.disableButton = false
                            this.error = true

                            setTimeout(() => {
                                this.error = false
                            }, 3000)
                        },
                    }
                )
        }
    }

    connexionAvecPasskey(): void {
        if (!this.passkeySupported || this.disableButton) return

        this.disableButton = true
        this.passkeyError = ''
        this.authService.getPasskeyAuthenticationOptions().subscribe({
            next: async (challenge) => {
                try {
                    const response = await startAuthentication({ optionsJSON: challenge.options })
                    this.authService.verifyPasskeyAuthentication(challenge.challengeId, response).subscribe({
                        next: (result) => {
                            this.localStorageService.set(LocalStorageService.AUTH_TOKEN, result.token)
                            location.reload()
                        },
                        error: (err) => {
                            this.disableButton = false
                            this.passkeyError = err?.error?.message || 'Connexion par passkey impossible.'
                        },
                    })
                } catch (error) {
                    this.disableButton = false
                    this.passkeyError = error instanceof Error && error.name === 'NotAllowedError'
                        ? 'Connexion par passkey annulée.'
                        : 'Connexion par passkey impossible sur cet appareil.'
                }
            },
            error: (err) => {
                this.disableButton = false
                this.passkeyError = err?.error?.message || 'Connexion par passkey indisponible.'
            },
        })
    }
}
