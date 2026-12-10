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

    get secureContext(): boolean {
        return typeof window !== 'undefined' && window.isSecureContext
    }

    get passkeySupported(): boolean {
        return this.secureContext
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
        if (this.disableButton) return

        this.disableButton = true
        this.passkeyError = ''
        this.authService.getPasskeyAuthenticationOptions().subscribe({
            next: async (challenge) => {
                const rpId = challenge.options.rpId?.toLowerCase()
                const hostname = window.location.hostname.toLowerCase()

                if (!this.secureContext) {
                    this.disableButton = false
                    this.passkeyError = 'Cette adresse n’est pas reconnue comme sécurisée. Utilise le domaine HTTPS officiel.'
                    return
                }

                if (rpId && hostname !== rpId && !hostname.endsWith(`.${rpId}`)) {
                    this.disableButton = false
                    this.passkeyError = `Cette passkey est liée au domaine ${rpId}. Ouvre le site avec ce nom de domaine, pas avec une adresse IP.`
                    return
                }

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
                    if (!this.passkeySupported) {
                        this.passkeyError = 'Ce navigateur ne prend pas en charge les passkeys.'
                    } else if (error instanceof Error && error.name === 'NotAllowedError') {
                        this.passkeyError = 'Aucune passkey utilisable trouvée pour ce site, ou demande annulée/expirée. Vérifie que la passkey est enregistrée sur ce compte et disponible sur cet appareil.'
                    } else if (error instanceof Error && error.name === 'SecurityError') {
                        this.passkeyError = 'Le domaine du site ne correspond pas au domaine enregistré pour cette passkey.'
                    } else {
                        this.passkeyError = 'Connexion par passkey impossible sur cet appareil.'
                    }
                }
            },
            error: (err) => {
                this.disableButton = false
                this.passkeyError = err?.error?.message || 'Connexion par passkey indisponible.'
            },
        })
    }
}
