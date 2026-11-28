# Communication EasyEcole avec une application externe

**Objectif** : définir la procédure complète permettant à une application externe d’échanger avec EasyEcole de manière sécurisée, fiable et maintenable.

> Le portail partenaire est séparé du frontend EasyEcole. L’administration crée un compte partenaire, choisit les routes et les sites autorisés, puis transmet le lien, l’identifiant, le mot de passe temporaire et les clés de routes correspondantes. L’accès aux API exige à la fois une connexion partenaire valide et la clé individuelle de la route.

---

## 1. Cas d’utilisation

Exemples d’intégration :

- importer des étudiants ou des dossiers ;
- transmettre les paiements depuis une caisse ou une banque ;
- récupérer les effectifs, bulletins ou résultats ;
- envoyer les présences ou les pointages ;
- synchroniser les programmes, salles, cours ou classes ;
- recevoir immédiatement une notification lorsqu’un dossier, paiement ou résultat est confirmé ;
- connecter EasyEcole à un portail, une fintech, une autre université ou un ERP.

Chaque intégration doit commencer par une fiche fonctionnelle indiquant :

| Élément | Description |
|---|---|
| Application partenaire | Nom et responsable |
| Sens du flux | EasyEcole vers partenaire, partenaire vers EasyEcole ou bidirectionnel |
| Données échangées | Champs exacts |
| Sites concernés | Aucun, un ou plusieurs sites |
| Fréquence | Temps réel, horaire ou quotidienne |
| Volume | Nombre de requêtes par jour |
| Criticité | Faible, normale ou élevée |
| Rétention | Durée de conservation des données |
| Responsable technique | Personne joignable |

---

## 2. Éléments déjà disponibles

EasyEcole dispose actuellement des fonctions suivantes :

| Élément | Etat actuel |
|---|---|
| API REST | Disponible sous `https://easyecole.esaecole.com/api/v1` |
| Authentification utilisateur | JWT dans le header `Authorization: Bearer <token>` |
| Validation OTP | Disponible pour les connexions humaines |
| CORS | Configuré avec une origine exacte dans `CORS_ORIGIN` |
| Swagger | Activé hors production ou si `ENABLE_SWAGGER=true` |
| HTTPS | Peut être terminé par Nginx/Cloudflare ou directement par Node.js |
| Validation des rôles | Middleware d’authentification JWT |
| Séparation des sites | Jeton contenant le site actif et affectations utilisateur/site |
| Santé du système | `GET /api/v1/health` |
| Limiteur global | 10 000 requêtes par 15 minutes dans l’application |
| Journalisation | Requêtes HTTP et erreurs backend |
| Portail partenaire isolé | `/partner-portal`, hors navigation du frontend principal |
| Connexion partenaire | `POST /api/v1/partner/login`, compte dédié et mot de passe haché |
| Routes externes actuellement disponibles | `GET /api/v1/external/v1/health`, `GET /api/v1/external/v1/etudiants` |
| Clés par route | Obligatoires dans `X-Route-Key-ID` et `X-Route-Key` |

Les limites actuelles de l’API externe sont :

- seules les routes affichées dans le registre sont actuellement accessibles ;
- les routes d’écriture (paiements, dossiers, notes, présences) ne sont pas encore implémentées ;
- les livraisons webhook doivent encore être reliées aux événements métier ;
- la limite de débit partenaire est actuellement en mémoire et doit être partagée (Redis) avant un déploiement multi-instance ;
- les contrats OpenAPI doivent encore couvrir les endpoints métier qui seront ajoutés.

---

## 3. Architecture cible

```text
Application externe
        |
        | HTTPS / JSON
        v
+-----------------------------+
| Reverse proxy / Nginx       |
| TLS, IP, taille requête     |
+-----------------------------+
        |
        v
+-----------------------------+
| API EasyEcole               |
| /api/v1                     |
| Authentification partenaire |
| Scopes / rôles / sites      |
| Validation / audit          |
+-----------------------------+
        |
        +--> MySQL
        +--> Redis
        +--> Fichiers/documents
        +--> Queue de webhooks
        +--> Application externe
```

Deux modes d’échange doivent être prévus :

### 3.1 Application externe appelle EasyEcole

Exemple : la comptabilité externe demande les étudiants ou transmet un paiement.

```text
Application externe
  -> Lien dédié + identifiant/mot de passe partenaire
  -> Jeton temporaire + clé propre à la route choisie
  -> EasyEcole
  -> Réponse JSON ou erreur normalisée
```

### 3.2 EasyEcole appelle l’application externe

Exemple : EasyEcole avertit l’application lorsqu’un paiement ou un dossier est validé.

```text
EasyEcole
  -> Détecte l’événement
  -> Place un message dans une file
  -> POST HTTPS vers le partenaire
  -> Vérifie le statut HTTP
  -> Retente en cas d’échec
```

---

## 4. Connexion du partenaire et autorisation des routes

### Parcours de connexion

L’administration crée le compte partenaire et lui transmet :

- le lien indépendant du frontend EasyEcole : `https://<hôte-api>/partner-portal` ;
- un identifiant partenaire et un mot de passe temporaire ;
- uniquement les clés des routes sélectionnées ;
- les sites autorisés et, si nécessaire, les adresses IP autorisées.

Le formulaire vérifie l’identifiant et le mot de passe via :

```http
POST /api/v1/partner/login
Content-Type: application/json
```

```json
{
  "username": "partenaire_erp",
  "password": "MOT_DE_PASSE_TEMPORAIRE"
}
```

Après vérification, EasyEcole renvoie un jeton de session valable une heure, le nom du partenaire, sa photo si elle a été chargée, et uniquement les routes autorisées disposant d’une clé active :

```json
{
  "success": true,
  "access_token": "JETON_TEMPORAIRE",
  "token_type": "Bearer",
  "expires_in": 3600,
  "application": { "name": "Partenaire ERP", "code": "erp" },
  "photo_data_uri": "data:image/png;base64,...",
  "routes": [
    {
      "method": "GET",
      "path": "/api/v1/external/v1/etudiants",
      "scope": "etudiants:read",
      "routeKeyId": "key_...",
      "description": "Lister les étudiants accessibles"
    }
  ]
}
```

Chaque appel d’API doit ensuite fournir le jeton et la clé secrète propre à cette route :

```http
GET /api/v1/external/v1/etudiants?page=1&limit=50
Authorization: Bearer <JETON_TEMPORAIRE>
X-Route-Key-ID: key_...
X-Route-Key: <CLE_SECRETE_DE_CETTE_ROUTE>
```

### Garanties d’accès

- les comptes partenaires sont distincts des comptes humains EasyEcole ;
- la clé de la route n’est jamais enregistrée en clair et n’est affichée qu’à la création/rotation ;
- une route doit figurer dans la liste autorisée de l’application, son scope doit être autorisé dans le jeton, et sa clé active doit être fournie ;
- connaître l’URL ou se connecter au portail ne suffit pas à accéder à une route non accordée ;
- un compte sans route active ne reçoit aucun jeton d’accès API ;
- le jeton partenaire n’authentifie pas les routes normales du frontend EasyEcole ;
- la réinitialisation du mot de passe révoque immédiatement les sessions précédentes ;
- la photo facultative est servie uniquement dans la réponse de connexion valide ;
- la liste des étudiants est filtrée par les sites associés au partenaire ; aucun site autorisé signifie aucun étudiant retourné.

---

## 5. Scopes recommandés

| Scope | Autorisation |
|---|---|
| `etudiants:read` | Lire les étudiants |
| `etudiants:write` | Créer ou modifier les étudiants |
| `dossiers:read` | Lire les dossiers |
| `dossiers:write` | Modifier les dossiers |
| `paiements:read` | Lire les paiements |
| `paiements:write` | Créer ou confirmer les paiements |
| `notes:read` | Lire les notes |
| `notes:write` | Importer les notes |
| `presence:read` | Lire les présences |
| `presence:write` | Envoyer les présences |
| `effectifs:read` | Lire les effectifs |
| `factures:read` | Lire les factures |

Les scopes doivent être complétés par :

- le site autorisé ;
- les ressources autorisées ;
- les opérations autorisées ;
- la plage horaire éventuelle ;
- les adresses IP autorisées.

---

## 6. CORS et appels navigateur

La variable actuelle est :

```env
CORS_ORIGIN=https://easyecole.esaecole.com
```

L’application actuelle n’autorise qu’une seule origine via cette configuration.

Pour une application externe navigateur :

```env
CORS_ORIGINS=https://erp.example.com,https://portail.example.com
```

Pour une communication serveur-à-serveur :

- le CORS n’est normalement pas nécessaire ;
- HTTPS entre les serveurs est obligatoire ;
- demander un jeton temporaire au portail partenaire et joindre la clé propre à chaque route.

Ne jamais accepter `*` avec `credentials: true` en production.

---

## 7. Convention des endpoints

Base :

```text
https://easyecole.esaecole.com/api/v1
```

Noms REST proposés :

```text
GET    /api/v1/external/v1/health
GET    /api/v1/external/v1/etudiants
GET    /api/v1/external/v1/etudiants/{matricule}
POST   /api/v1/external/v1/etudiants
PUT    /api/v1/external/v1/etudiants/{matricule}

GET    /api/v1/external/v1/paiements
GET    /api/v1/external/v1/paiements/{reference}
POST   /api/v1/external/v1/paiements

GET    /api/v1/external/v1/notes
POST   /api/v1/external/v1/notes/import
```

### Convention REST

- `GET` : lecture ;
- `POST` : création ;
- `PUT` : remplacement ;
- `PATCH` : modification partielle ;
- `DELETE` : suppression logique ou annulation selon la règle métier ;
- JSON en entrée et sortie ;
- UTF-8 ;
- dates ISO 8601 : `2026-11-28T18:00:00Z` ;
- identifiants transmis sous forme de chaînes pour éviter les ambiguïtés.

---

## 8. Réponses API

## 8.1 Succès

```json
{
  "success": true,
  "data": {
    "matricule": "2026-001",
    "nom": "DUPONT",
    "prenoms": "JEAN"
  },
  "request_id": "req_01KXYZ"
}
```

## 8.2 Liste paginée

```json
{
  "success": true,
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 50,
    "total": 250,
    "total_pages": 5
  },
  "request_id": "req_01KXYZ"
}
```

## 8.3 Erreur

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Les champs obligatoires sont absents",
    "details": [
      {
        "field": "matricule",
        "message": "Champ obligatoire"
      }
    ]
  },
  "request_id": "req_01KXYZ"
}
```

Codes HTTP recommandés :

| Code | Utilisation |
|---|---|
| `200` | Succès |
| `201` | Ressource créée |
| `202` | Traitement asynchrone accepté |
| `400` | Requête invalide |
| `401` | Jeton absent, expiré ou invalide |
| `403` | Scope ou autorisation insuffisant |
| `404` | Ressource inexistante |
| `409` | Conflit ou doublon |
| `422` | Données valides mais rejetées par la règle métier |
| `429` | Limite de débit dépassée |
| `500` | Erreur interne |
| `502/503/504` | Problème d’infrastructure ou dépendance indisponible |

---

## 9. Pagination, filtres et délais

Paramètres standard :

```text
GET /api/v1/external/v1/etudiants?page=1&limit=50&site_id=4&updated_since=2026-11-28T00:00:00Z
```

Règles :

- `page` commence à 1 ;
- `limit` limité à 100 ;
- `updated_since` permet les synchronisations incrémentales ;
- toujours renvoyer `total` et `total_pages` ;
- retourner les résultats déterministes en utilisant `createdAt` ou `id` comme ordre ;
- ne jamais renvoyer les secrets, mots de passe ou codes OTP ;
- ne jamais charger tout un jeu de données sans pagination.

---

## 10. Idempotence

Toute opération d’écriture doit accepter un `Idempotency-Key`.

Exemple :

```http
POST /api/v1/external/v1/paiements
Authorization: Bearer <token>
Idempotency-Key: 3bd020ec-2bb7-4d1d-a12f-9871fd8f6b44
Content-Type: application/json
```

L’idempotence doit garantir :

- une deuxième requête identique ne crée pas deux paiements ;
- la même clé avec un contenu différent est rejetée ;
- la réponse initiale est conservée ;
- la clé expire après une période définie, par exemple 24 heures.

Une clé peut être :

- le UUID généré par l’application externe ;
- une référence unique de la transaction ;
- une combinaison déterministe du partenaire, du site et de la transaction.

---

## 11. Webhooks sortants

## 11.1 Format

EasyEcole envoie une requête vers l’application partenaire :

```http
POST https://partenaire.example.com/easyecole/events
Content-Type: application/json
X-EasyEcole-Event: paiement.valide
X-EasyEcole-Delivery: evt_01KXYZ
X-EasyEcole-Timestamp: 1764352032
X-EasyEcole-Signature: sha256=...
```

Corps :

```json
{
  "id": "evt_01KXYZ",
  "type": "paiement.valide",
  "occurred_at": "2026-11-28T18:00:00Z",
  "site_id": 4,
  "data": {
    "paiement_reference": "PAY-2026-0001",
    "matricule": "2026-001",
    "montant": 125000,
    "devise": "XOF"
  }
}
```

## 11.2 Evénements proposés

| Evénement | Description |
|---|---|
| `etudiant.cree` | Un étudiant a été créé |
| `etudiant.modifie` | Un étudiant a été modifié |
| `dossier.soumis` | Un dossier a été soumis |
| `dossier.valide` | Un dossier a été validé |
| `dossier.rejete` | Un dossier a été rejeté |
| `paiement.recu` | Un paiement a été reçu |
| `paiement.valide` | Un paiement a été validé |
| `inscription.validee` | Une inscription a été validée |
| `note.importee` | Une note ou un lot de notes a été importé |
| `presence.envoyee` | Une présence a été reçue |

## 11.3 Signature HMAC

Le partenaire calcule :

```text
HMAC-SHA256(secret_webhook, timestamp + "." + raw_body)
```

Puis compare le résultat à `X-EasyEcole-Signature`.

Règles :

- utiliser `raw_body`, pas un JSON re-sérialisé ;
- toujours utiliser une comparaison constante ;
- rejeter les signatures trop anciennes ;
- conserver une fenêtre maximale, par exemple 5 minutes ;
- ne pas publier le secret webhook ;
- permettre une rotation indépendante du secret OAuth.

## 11.4 Réponse du partenaire

Le partenaire doit répondre rapidement :

```http
200 OK
```

Le partenaire ne doit pas traiter le métier avant d’avoir confirmé la réception si son traitement est long. Il peut :

1. vérifier la signature ;
2. enregistrer l’événement ;
3. répondre `200` ;
4. exécuter le traitement métier en tâche de fond.

## 11.5 Retentatives

Plan conseillé :

| Tentative | Retard |
|---|---|
| 1 | immédiate |
| 2 | 1 minute |
| 3 | 5 minutes |
| 4 | 30 minutes |
| 5 | 2 heures |
| 6 | 12 heures |

Après plusieurs échecs :

- mettre l’événement en statut `failed` ;
- alerter le responsable ;
- permettre un rejouement manuel ;
- conserver les cinq derniers résultats HTTP.

---

## 12. Configuration requise

Le portail statique est servi par le backend sous `/partner-portal`, hors du frontend principal. La configuration API et les clés réelles restent dans les variables du backend/Dokploy.

```env
CORS_ORIGINS=https://easyecole.esaecole.com,https://application.example.com
```

Ne jamais placer un mot de passe partenaire, un jeton de session ou une clé de route dans le dépôt, une URL ou les journaux.

---

## 13. Modèle de données

Les tables d’intégration sont créées par les migrations `089_external_integrations.sql` et `090_external_partner_accounts.sql`.

### `ext_applications`

Cette table contient le nom/code du partenaire, son état, ses dates de validité, ses scopes/routes, ses sites, son allowlist IP et son quota.

### `ext_partner_accounts`

| Champ | Description |
|---|---|
| `applicationId` | Application partenaire liée |
| `username`, `passwordHash` | Identifiant distinct et empreinte bcrypt du mot de passe |
| `photoMimeType`, `photoData` | Photo facultative, conservée en base et fournie après authentification |
| `tokenVersion` | Invalidation des sessions après réinitialisation du mot de passe |

### `ext_route_keys`

| Champ | Description |
|---|---|
| `applicationId`, `routePath` | Application et route précise |
| `routeKeyId`, `keyHash` | Identifiant de clé et empreinte du secret |
| `active`, `expiresAt` | Révocation et expiration |

Les tables `ext_webhook_deliveries`, `ext_audit_logs` et `ext_idempotency_keys` assurent le suivi des webhooks, l’audit des appels et l’idempotence. Ne jamais journaliser les mots de passe, les jetons ou les clés de route.

---

## 14. Procédure d’onboarding d’une application externe

### Étape 1 : demande

Le partenaire fournit :

- le responsable métier ;
- le responsable technique ;
- les données échangées ;
- les endpoints nécessaires ;
- les scopes demandés ;
- les sites concernés ;
- les adresses IP publiques ;
- les horaires et volumes ;
- les URL des webhooks ;
- la procédure de test et de production.

### Étape 2 : validation

EasyEcole vérifie :

- la finalité de l’échange ;
- la base légale éventuelle ;
- les permissions minimales ;
- les sites autorisés ;
- les données réellement nécessaires ;
- les contraintes du partenaire ;
- les capacités de sécurité.

### Étape 3 : création technique

Dans l’administration des intégrations, créer :

- l’application partenaire ;
- un identifiant partenaire unique ;
- les routes exactes, leurs scopes et les sites autorisés ;
- une photo facultative (JPEG, PNG ou WebP, 2 Mo maximum) ;
- les limites de débit et l’allowlist IP si nécessaire.

Transmettre au partenaire le lien `/partner-portal`, l’identifiant, le mot de passe temporaire et uniquement les clés des routes sélectionnées, par un canal sécurisé. La page affiche ces secrets une seule fois.

### Étape 4 : test

Dans l’environnement de recette :

1. ouvrir le lien du portail et vérifier les identifiants ;
2. confirmer que seule la liste de routes accordées est visible ;
3. appeler une route avec sa clé dédiée ;
4. vérifier qu’une clé absente ou incorrecte est refusée ;
5. essayer une route non accordée : elle doit être refusée même si son URL est connue ;
6. vérifier que les résultats sont limités aux sites sélectionnés ;
7. vérifier que le jeton partenaire ne donne pas accès aux routes normales d’EasyEcole ;
8. réinitialiser le mot de passe et confirmer l’invalidation des sessions précédentes.

### Étape 5 : mise en production

- créer les credentials de production ;
- transférer les secrets hors dépôt ;
- tester la connexion HTTPS ;
- activer les webhooks ;
- activer les journaux ;
- configurer les alertes ;
- commencer avec un faible volume ;
- augmenter progressivement ;
- documenter la date de mise en production.

---

## 15. Exemple serveur-à-serveur en Node.js

```js
async function getAccessToken() {
  const response = await fetch("https://easyecole.esaecole.com/api/v1/partner/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: process.env.EASYECOLE_PARTNER_USERNAME,
      password: process.env.EASYECOLE_PARTNER_PASSWORD
    })
  });

  if (!response.ok) {
    throw new Error(`Impossible d’obtenir le jeton: ${response.status}`);
  }

  return response.json();
}

async function getStudents() {
  const session = await getAccessToken();
  const route = session.routes.find((item) => item.path === "/api/v1/external/v1/etudiants");
  if (!route) throw new Error("Cette route n’est pas autorisée pour ce partenaire.");

  const response = await fetch(
    `https://easyecole.esaecole.com${route.path}?page=1&limit=50`,
    {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "X-Route-Key-ID": route.routeKeyId,
        "X-Route-Key": process.env.EASYECOLE_STUDENTS_ROUTE_KEY
      }
    }
  );

  if (!response.ok) {
    throw new Error(`EasyEcole a répondu ${response.status}`);
  }

  return response.json();
}
```

---

## 16. Exemple de webhook en Node.js

```js
const crypto = require("crypto");

function verifyEasyEcoleSignature(rawBody, timestamp, signature, secret) {
  const ageSeconds = Math.abs(
    Math.floor(Date.now() / 1000) - Number(timestamp)
  );

  if (ageSeconds > 300) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");

  const received = Buffer.from(signature.replace(/^sha256=/, ""), "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");

  return (
    received.length === expectedBuffer.length &&
    crypto.timingSafeEqual(received, expectedBuffer)
  );
}
```

Endpoint Express :

```js
app.post(
  "/easyecole/events",
  express.raw({ type: "application/json" }),
  (req, res) => {
    const valid = verifyEasyEcoleSignature(
      req.body.toString("utf8"),
      req.header("X-EasyEcole-Timestamp"),
      req.header("X-EasyEcole-Signature"),
      process.env.EASYECOLE_WEBHOOK_SECRET
    );

    if (!valid) {
      return res.status(401).send("Signature invalide");
    }

    const event = JSON.parse(req.body.toString("utf8"));
    // Enregistrer event.id immédiatement puis traiter en tâche de fond.
    return res.status(200).json({ received: true });
  }
);
```

---

## 17. Sécurité

### Obligatoire

- HTTPS valide sur EasyEcole et le partenaire ;
- secrets séparés par environnement ;
- aucun secret dans Git ;
- chiffrement TLS ;
- authentification système séparée des comptes utilisateurs ;
- scopes minimaux ;
- filtrage par site ;
- journal d’audit ;
- rotation périodique des clés ;
- révocation immédiate ;
- contrôle des adresses IP si possible ;
- limite de débit par client ;
- validation stricte des données ;
- protection contre les injections SQL ;
- protection contre les fichiers malveillants ;
- gestion centralisée des erreurs ;
- sauvegarde des échanges critiques ;
- test de restauration.

### Données sensibles

- les données personnelles doivent être minimisées ;
- les transferts doivent respecter les politiques internes de conservation ;
- les fichiers doivent être stockés hors des journaux ;
- les identifiants nationaux, mots de passe et informations bancaires ne doivent jamais être renvoyés si le partenaire n’en a pas besoin ;
- les anciens comptes ou fichiers doivent être supprimés selon la procédure de rétention.

---

## 18. Observabilité

Chaque requête doit avoir :

- un `request_id` ;
- un identifiant partenaire ;
- une route ;
- un code HTTP ;
- la durée ;
- le site ;
- l’IP ;
- l’heure ;
- un identifiant de corrélation ;
- un statut d’autorisation.

Chaque webhook doit avoir :

- un `delivery_id` ;
- le type d’événement ;
- le partenaire ;
- le nombre de tentatives ;
- le dernier statut HTTP ;
- la prochaine date de tentative ;
- la date de succès.

Alertes conseillées :

- échec OAuth ;
- augmentation des erreurs 401/403 ;
- augmentation des erreurs 429 ;
- échec webhook pendant plus de 30 minutes ;
- secret proche de l’expiration ;
- volume anormal ;
- accès depuis une IP inconnue ;
- temps de réponse anormal ;
- base ou Redis indisponible.

---

## 19. Recette et validation

Plan de test minimum :

| Cas | Résultat attendu |
|---|---|
| Obtention du jeton | `200` |
| Jeton absent | `401` |
| Jeton expiré | `401` |
| Scope absent | `403` |
| Site non autorisé | `403` |
| IP non autorisée | `403` |
| Données invalides | `400` ou `422` |
| Ressource inexistante | `404` |
| Même requête avec même clé | Aucune duplication |
| Même clé avec autre contenu | `409` |
| Webhook valide | `200` |
| Signature invalide | `401` |
| Timestamp ancien | `401` |
| Webhook indisponible | Retentatives |
| Secret révoqué | Aucun accès |
| Secret expiré | `401` |

Exemple de test manuel avec curl :

```bash
curl -i \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "X-Application-Id: $CLIENT_ID" \
  "https://easyecole.esaecole.com/api/v1/external/v1/health"
```

Test d’écriture :

```bash
curl -i \
  -X POST \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "X-Application-Id: $CLIENT_ID" \
  -H "Idempotency-Key: test-$(date +%s)" \
  -H "Content-Type: application/json" \
  -d '{"reference":"TEST-001"}' \
  "https://easyecole.esaecole.com/api/v1/external/v1/paiements"
```

---

## 20. Déploiement

Avant le déploiement :

1. sauvegarder la base ;
2. vérifier les migrations ;
3. vérifier `CORS_ORIGINS` ;
4. vérifier `JWT_SECRET` ;
5. activer les variables externes ;
6. déployer les migrations des intégrations ;
7. créer l’application partenaire ;
8. charger les scopes ;
9. vérifier les webhooks ;
10. exécuter les tests automatisés ;
11. vérifier les logs ;
12. tester le démarrage du backend ;
13. tester `/api/v1/health`.

Déploiement Docker/Dokploy :

```bash
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs -f backend worker
```

Ne pas utiliser `docker compose down -v` en production.

---

## 21. Gestion des incidents

## Secret exposé

1. révoquer immédiatement le secret ;
2. demander la rotation au partenaire ;
3. identifier les appels suspects ;
4. bloquer l’application si nécessaire ;
5. enregistrer l’incident ;
6. notifier les responsables.

## Endpoint partenaire indisponible

1. conserver les événements ;
2. appliquer les retentatives ;
3. alerter après plusieurs échecs ;
4. permettre un rejet manuel ;
5. permettre un rejouement.

## Débit anormal

1. limiter l’application ;
2. identifier la route concernée ;
3. vérifier le besoin métier ;
4. augmenter la limite uniquement après validation.

## Réponse incorrecte

1. conserver `request_id` et `delivery_id` ;
2. rechercher les logs ;
3. vérifier le payload ;
4. vérifier la signature ;
5. rejouer uniquement si l’opération est idempotente.

---

## 22. Checklist de mise en production

- [ ] cas d’usage et responsabilités validés ;
- [ ] compte partenaire créé, mot de passe transmis par canal sécurisé ;
- [ ] routes exactes, scopes et sites minimum nécessaires sélectionnés ;
- [ ] clés de routes transmises uniquement pour les routes autorisées ;
- [ ] HTTPS et adresses IP vérifiés ;
- [ ] photo partenaire vérifiée, si elle est utilisée ;
- [ ] tests d’accès refusé (mauvais mot de passe, clé absente, route interdite) réussis ;
- [ ] réinitialisation du mot de passe et révocation des sessions vérifiées ;
- [ ] journal d’audit, alertes et procédure d’incident configurés ;
- [ ] recette terminée et sauvegarde effectuée.

---

## 23. Conclusion

Le parcours partenaire est : compte dédié créé par l’administration → connexion sur `/partner-portal` → affichage de la photo facultative et des seules routes autorisées → saisie de la clé propre à la route pour chaque appel. L’API externe refuse l’accès en l’absence du jeton de session, d’une route autorisée, du scope correspondant ou de la clé dédiée valide. Les nouveaux endpoints métier et les webhooks devront être ajoutés au registre avant d’être proposés aux partenaires.
