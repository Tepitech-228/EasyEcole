# Rapport d'audit de sécurité EasyEcole

**Date :** 22 décembre 2026

**Périmètre :** revue statique en lecture seule du dépôt local, ciblée sur les 20 protections demandées.
**Limites :** aucun test n'a été exécuté, aucun test d'intrusion ni scan externe n'a été lancé, et la configuration réellement déployée n'a pas été vérifiée. Aucune valeur de secret n'est reproduite dans ce rapport.

## Synthèse

L'audit a relevé un risque élevé dans la génération des liens de réinitialisation de mot de passe et une clé JWT de développement présente dans des fichiers suivis par Git. La revue n'a pas établi que cette clé soit utilisée en production.

Plusieurs contrôles existent, mais leur couverture complète n'est pas démontrée. En particulier, la sécurité multi-école, les protections CSRF/cookies, les téléversements, la validation des montants et la configuration de production nécessitent des tests et/ou des informations de déploiement.

**Aucun correctif n'a été appliqué ni testé dans le cadre de cet audit. Il n'est donc pas possible de confirmer « 20 corrections testées ».**

## Vulnérabilités relevées

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🟠 HIGH | `easy-ecole-backend/src/modules/auth/controllers/AuthController.ts` | 726-743 | La route publique de réinitialisation accepte `redirectTo` fourni par le demandeur et le transmet au générateur du lien contenant le jeton. Un domaine contrôlé par un tiers pourrait recevoir le jeton valide pendant 15 minutes. Le lien est construit dans `easy-ecole-backend/src/core/helpers/EmailSender.ts` (613-623). | 9/10 |
| 2 | 🟡 MEDIUM | `easy-ecole-backend/scripts/gen-token.cjs`, `tmp_diag400.js`, `tmp_rejouer.js`, `tmp_repro.js` | Non relevées | Une clé JWT de développement est présente dans des fichiers suivis par Git. Aucune preuve qu'il s'agisse d'une clé de production n'a été trouvée; la configuration JWT refuse cette valeur en production. Une réutilisation de cette clé dans un environnement exposé reste à exclure. | 8/10 |

### Correction recommandée en priorité

Pour le lien de réinitialisation, ignorer toute destination fournie par le client et construire le lien uniquement à partir d'une origine frontend canonique, configurée et autorisée côté serveur. Ajouter un test qui confirme qu'une destination contrôlée par le client ne peut pas être incluse dans le courriel.

Pour la clé de développement, retirer les secrets des scripts suivis, vérifier l'historique Git et déterminer si la clé a été réutilisée. Si elle a été utilisée dans un environnement exposé, la remplacer et invalider les jetons/sessions concernés.

## État des 20 protections demandées

| # | Protection | État observé | Notes et vérifications restantes |
|---|------------|--------------|-----------------------------------|
| 1 | Connexion sécurisée | Partiel | La connexion vérifie le mot de passe et les jetons sont contrôlés, notamment via `tokenVersion`. La réponse distingue compte inexistant et mauvais mot de passe, ce qui peut faciliter l'énumération de comptes. |
| 2 | Hachage des mots de passe | Confirmé dans les chemins examinés | bcrypt avec coût 12 est utilisé pour l'inscription et la réinitialisation. |
| 3 | Clés API conservées côté serveur | Partiel | `JWT_SECRET` est configuré côté serveur; une clé de développement est également présente dans des scripts suivis. L'inventaire de toutes les clés et leur usage en production n'est pas vérifié. |
| 4 | Isolation des données par école et rôle | Partiel | Des contrôles de portée par site existent. Les admins peuvent avoir une portée globale; la couverture de toutes les routes enseignants, élèves et parents n'a pas été vérifiée. Aucun test de cloisonnement des nouvelles routes de réaffectation n'a été identifié. |
| 5 | HTTPS partout | Non vérifié en production | `src/app.ts` peut démarrer en HTTP si les variables TLS ne sont pas définies. Une terminaison TLS par proxy est possible, mais la configuration déployée est inconnue. La connexion à la base peut également utiliser SSL désactivé par défaut dans `docker-compose.prod.yml`. |
| 6 | Validation des formulaires côté serveur | Partiel | La nouvelle route de réaffectation valide les identifiants et la pagination. Une vérification exhaustive de tous les formulaires et endpoints n'a pas été effectuée. |
| 7 | Protection XSS | Partiel | Les interpolations Angular échappent le contenu par défaut. Le dépôt contient aussi des usages de `[innerHTML]` et `bypassSecurityTrustHtml`; toutes les sources de ces contenus n'ont pas été auditées. |
| 8 | Protection contre l'injection SQL | Partiel | Les requêtes examinées, dont les nouvelles requêtes de réaffectation, utilisent Sequelize et ses paramètres/opérateurs. L'ensemble du dépôt n'a pas été audité. |
| 9 | Limitation des tentatives de connexion | Partiel | Le login est limité à 10 tentatives par compte sur 15 minutes et la connexion passkey à 15. Le compteur est local au processus; l'efficacité en environnement multi-instance reste à vérifier. |
| 10 | Protection CSRF | Partiel | En mode cookie, l'origine est contrôlée pour les méthodes non sûres. L'utilisation du stockage navigateur pour les jetons augmente l'importance de la protection XSS. La couverture de tous les formulaires n'est pas établie. |
| 11 | Cookies HttpOnly, Secure, SameSite | Partiel | `AuthCookie.ts` configure ces attributs (Secure en production, SameSite Lax), mais aucun appel à `setAuthCookie` n'a été repéré. Le frontend semble plutôt utiliser le stockage local pour le jeton. |
| 12 | Expiration des liens de réinitialisation | Partiel | Le jeton expire après 15 minutes, mais le risque de fuite via `redirectTo` doit être corrigé. |
| 13 | Contrôle des fichiers téléversés | Partiel | Certains routeurs authentifient et autorisent avant l'upload. Les contrôles de type, extension, taille et stockage diffèrent selon les parcours; le MIME déclaré par le client n'est pas une preuve suffisante du type réel. |
| 14 | Pages admin réservées aux rôles autorisés | Partiel | Les routes de réaffectation et certaines routes financières vérifient rôle et permission. La couverture de toutes les routes d'administration n'a pas été vérifiée. |
| 15 | Prix et frais vérifiés côté serveur | Partiel | Les écritures de paramètres de frais observées sont protégées par rôle et permission. La recalculabilité et la validation serveur de tous les montants de scolarité soumis n'ont pas été établies. |
| 16 | Mode debug désactivé en production | Partiel | Swagger est désactivé par défaut en production, mais peut être réactivé par configuration. La configuration de production et l'exposition d'autres diagnostics ne sont pas vérifiées. |
| 17 | Mise à jour des paquets à risque | Non vérifié | Des versions anciennes sont présentes, notamment Angular 12.2 et Quill 1.3.7. Aucun audit des avis de sécurité n'a été exécuté. |
| 18 | Suppression des paquets inutilisés | Non vérifié | L'usage réel des dépendances n'a pas été établi; aucune suppression n'a été effectuée. |
| 19 | Recherche de clés dans l'historique Git | Partiel | Des fichiers suivis contiennent une clé de développement. Une analyse complète des commits et de l'historique n'a pas été exécutée. |
| 20 | Remplacement des clés exposées | Non effectué / à confirmer | La clé repérée est décrite comme clé de développement; aucune clé de production exposée n'a été confirmée. Sa rotation en production nécessite d'identifier les environnements où elle est utilisée. |

## Tests

- Tests de sécurité exécutés pendant cet audit : **aucun**.
- Tests existants pertinents repérés, mais non exécutés :
  - `easy-ecole-backend/src/__tests__/modules/auth/AuthController.test.ts` : login, hachage et réinitialisation; pas de test du rejet d'une destination de redirection arbitraire.
  - `easy-ecole-backend/src/__tests__/modules/inscription/EtudiantUploadStorageService.test.ts` : stockage de fichiers.
  - Les tests frontend de réaffectation ne valident pas l'autorisation backend ni l'isolation inter-écoles.

## Informations requises avant les corrections de déploiement

1. Confirmer si la clé de développement a déjà été réutilisée dans un environnement exposé. Si oui, préciser les environnements à invalider/faire tourner; ne pas transmettre la valeur de la clé dans ce rapport.
2. Indiquer où TLS est terminé en production, si l'API est joignable directement en HTTP, et si la base traverse un réseau non fiable.
3. Préciser si l'application fonctionne sur plusieurs instances pour choisir un stockage partagé des limites de connexion.
4. Fournir les domaines frontend autorisés pour les liens de réinitialisation.
5. Définir les versions/runtime supportés avant toute mise à niveau majeure des dépendances.
