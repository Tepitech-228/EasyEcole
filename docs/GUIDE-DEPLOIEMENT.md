# Déployer EasyEcole avec Dokploy : guide complet

Ce guide décrit le déploiement de **cette application** en production sur une
VM pilotée par Dokploy. Il couvre la préparation des serveurs, la base de
données, le stockage, la configuration Dokploy, le premier déploiement, les
vérifications, les mises à jour et les incidents courants.

> Les valeurs d'exemple ne sont pas des secrets ni nécessairement celles de
> votre infrastructure. Adaptez les adresses, les domaines et les identifiants.
> Ne copiez jamais les mots de passe `change-me` de `.env.prod.example`.

## 1. Comprendre l'architecture avant de déployer

EasyEcole est déployé à partir du dépôt Git et du fichier Compose de production
à la racine du dépôt (`docker-compose.prod.yml`). La stack comprend :

| Service | Rôle |
|---|---|
| `init-storage` | Prépare les répertoires et marqueurs du stockage avant le backend. S'exécute une fois par déploiement. |
| `backend` | API Node.js, migrations applicatives et point d'entrée de l'application. |
| `worker` | Traitements asynchrones (imports, génération et OCR). |
| `redis` | Files de tâches et cache. |
| `frontend` | Build Angular servi par Nginx ; transmet les appels API au backend. |
| `mysql-backup` | Sauvegarde périodique de la base MySQL externe et des documents. |

**MySQL n'est pas dans cette stack.** Il doit déjà fonctionner sur un serveur
accessible depuis la VM de l'application. Les données persistantes sont stockées
sur l'hôte de cette VM, pas dans le système de fichiers éphémère des conteneurs.

Schéma simplifié :

```text
Navigateur ── HTTPS ──> Dokploy / proxy ──> frontend:80 ──> backend:3000
Terminaux Hikvision ── HTTP:8000 ─────────────────────────> backend:3000
                                                    ├─────> MySQL externe:3306
                                                    ├─────> Redis interne
                                                    └─────> volumes de documents
```

Le proxy Dokploy reçoit le trafic du site. Le port `8000` est un accès distinct
pour les callbacks Hikvision ; il ne remplace ni le port interne `3000` du
backend ni le domaine du frontend.

## 2. Préparer l'infrastructure

Il faut au minimum :

- Une VM Linux pour Dokploy et les conteneurs, avec espace disque suffisant
  pour les images, les documents et les sauvegardes.
- Un serveur MySQL 8 externe, une base EasyEcole et un compte applicatif.
- Un nom de domaine contrôlé par votre organisation.
- Un dépôt Git accessible par Dokploy et une branche destinée à la production.
- Des sauvegardes indépendantes des seules données présentes sur la VM.

### Réseau et DNS

1. Faites pointer le DNS `A` du domaine choisi vers l'adresse publique de la VM
   Dokploy. Configurez aussi `AAAA` si le serveur est réellement joignable en
   IPv6.
2. Autorisez `22/tcp` uniquement pour l'administration SSH, et `80/tcp` et
   `443/tcp` pour le proxy web de Dokploy.
3. Le port MySQL `3306/tcp` doit être joignable depuis la VM applicative ; dans
   le pare-feu MySQL, autorisez seulement l'adresse privée de cette VM.
4. Si les terminaux Hikvision envoient directement leurs événements, autorisez
   `8000/tcp` uniquement depuis leurs adresses IP. Ne rendez pas ce port
   accessible à tout Internet. Le port par défaut peut être adapté avec
   `HIKVISION_PORT`.
5. N'exposez pas Redis. Dokploy utilise les réseaux internes déclarés par
   Compose pour joindre Redis et les services de la stack.

Installez Dokploy en suivant sa documentation officielle pour votre version et
créez un compte administrateur. Restreignez l'accès au tableau de bord Dokploy
au réseau d'administration si possible. Les menus peuvent varier légèrement
selon la version.

### Préparer MySQL externe

Créez une base et un utilisateur applicatif ; n'utilisez pas le compte `root`
de MySQL pour l'application. Exemple à adapter sur le serveur MySQL :

```sql
CREATE DATABASE easyecole
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER 'easyecole_app'@'<IP_PRIVEE_VM_APP>'
  IDENTIFIED BY '<MOT_DE_PASSE_LONG_ET_UNIQUE>';

GRANT ALL PRIVILEGES ON easyecole.*
  TO 'easyecole_app'@'<IP_PRIVEE_VM_APP>';
```

Adaptez les permissions aux règles de votre organisation et vérifiez que le
pare-feu MySQL n'autorise pas de connexions inutiles. Si la base existe déjà,
faites et vérifiez une sauvegarde **avant** le premier déploiement : le backend
peut exécuter des migrations au démarrage.

### Préparer les répertoires de l'hôte

Sur la VM qui héberge les conteneurs, vérifiez que les chemins configurés dans
Dokploy correspondent à de vrais répertoires et, si nécessaire, à des montages
de stockage déjà actifs :

```bash
sudo ls -ld /mnt/easyecole-documents /mnt/easyecole-storage
sudo findmnt -T /mnt/easyecole-documents
sudo findmnt -T /mnt/easyecole-storage
sudo ls -ld /opt/mon-app/config /opt/mon-app/keys
```

Pour une première installation, créez les répertoires manquants **uniquement
après avoir vérifié que les chemins ne sont pas déjà des fichiers ou des points
de montage incorrects** :

```bash
sudo install -d /mnt/easyecole-documents /mnt/easyecole-storage
sudo install -d /opt/mon-app/config /opt/mon-app/keys
```

Les chemins par défaut du Compose sont :

- `/mnt/easyecole-documents` : documents importés et générés.
- `/mnt/easyecole-storage` : sauvegardes MySQL et archives.
- `/opt/mon-app/config` : configuration persistante de stockage.
- `/opt/mon-app/keys` : clés applicatives persistantes. **Ne pas supprimer ni
  remplacer ce répertoire** ; des données chiffrées peuvent en dépendre.

Si les documents résident sur un disque ou un partage réseau, montez-le sur la
VM et vérifiez le résultat avec `findmnt` avant de lancer le déploiement.
`init-storage` prépare l'arborescence applicative ; il ne configure pas le
montage système du disque ou du partage.

## 3. Créer le service dans Dokploy

1. Dans Dokploy, créez un **Project** destiné à EasyEcole.
2. Ajoutez un service de type **Docker Compose** et connectez le dépôt Git
   `Tepitech-228/EasyEcole` (ou le miroir utilisé par votre organisation).
3. Sélectionnez la branche à déployer. Utilisez une branche de test pour la
   préproduction et une branche validée pour la production ; ne reliez pas une
   branche de développement à la production par défaut.
4. Définissez le répertoire du projet sur la racine du dépôt.
5. Pour une nouvelle stack de production, sélectionnez
   `docker-compose.prod.yml` comme fichier Compose. Si la stack existante utilise
   déjà `docker-compose.yml`, vérifiez son chemin dans Dokploy avant de le
   changer : ne modifiez pas le fichier Compose en même temps que vous traitez
   un incident de déploiement.
6. Vérifiez que le contexte de build du backend reste la racine du dépôt et que
   le frontend est construit depuis `easy-ecole-web`. Les deux images sont
   construites par Compose ; il n'est pas nécessaire de publier ces images à
   part.

## 4. Configurer les variables d'environnement

Dans les réglages **Environment** du service Compose Dokploy, utilisez
`.env.prod.example` comme liste de référence. Saisissez les variables dans
Dokploy ; ne commitez pas un fichier `.env` contenant des valeurs réelles.
Remplacez obligatoirement tous les exemples `change-me`.

### Variables indispensables

| Variable | Valeur à configurer |
|---|---|
| `DB_HOST` | Adresse privée ou nom DNS du serveur MySQL, joignable depuis la VM de l'application. La valeur de l'exemple `192.168.100.20` n'est pas universelle. |
| `DB_PORT` | Port MySQL, normalement `3306`. |
| `DB_NAME` | Nom de la base créée pour EasyEcole. |
| `DB_USER` | Utilisateur MySQL applicatif. |
| `DB_PASS` | Mot de passe fort, unique et conservé dans le gestionnaire de secrets de Dokploy. |
| `JWT_SECRET` | Secret aléatoire long pour les sessions et jetons. |
| `DOCGEN_SECRET` | Secret aléatoire distinct de `JWT_SECRET`. |
| `CORS_ORIGIN` | Origine publique exacte du frontend, par exemple `https://ecole.example.com`. |
| `CORS_ORIGINS` | Liste facultative d'origines autorisées séparées par des virgules; renseignez-la pour autoriser à la fois le domaine public et le serveur de test. |
| `WEBAUTHN_ORIGIN` | Origine(s) exacte(s) utilisée(s) par les passkeys, séparées par des virgules, par exemple `https://easyecole.esaecole.com,https://142.44.185.210` (sans chemin). À défaut, l'application utilise `CORS_ORIGINS` ou `CORS_ORIGIN`. |
| `WEBAUTHN_RP_ID` | RP ID du domaine principal, par exemple `easyecole.esaecole.com` (sans protocole ni port). L'application l'utilise pour cette origine et ses sous-domaines; pour une autre origine, elle utilise son propre nom d'hôte comme RP ID. |

Les utilisateurs existants gardent leur mot de passe et peuvent créer une
passkey après connexion, depuis **Paramètres > Mon compte**. Une passkey ne
remplace pas le mot de passe et n'est pas créée automatiquement.

Pour autoriser le site public et un serveur de test, ajoutez les deux origines
HTTPS à `WEBAUTHN_ORIGIN` et `CORS_ORIGINS`. Chaque origine a son propre RP ID
si elle n'est pas un sous-domaine du domaine principal. Une passkey créée sur
l'une des origines ne fonctionne pas automatiquement sur l'autre : il faut
l'enregistrer séparément depuis chaque adresse.

Exemple pour le domaine public et le serveur de test :

```dotenv
CORS_ORIGINS=https://easyecole.esaecole.com,https://142.44.185.210
WEBAUTHN_ORIGIN=https://easyecole.esaecole.com,https://142.44.185.210
WEBAUTHN_RP_ID=easyecole.esaecole.com
```

Le RP ID configuré est appliqué au domaine correspondant; l'adresse IP de test
utilise son propre RP ID. Gardez le domaine public en première position si des
passkeys plus anciennes ont été créées sans `WEBAUTHN_RP_ID`.

Vous pouvez générer des secrets compatibles avec les fichiers d'environnement
avec :

```bash
openssl rand -hex 64
```

Exécutez la commande séparément pour `JWT_SECRET` et `DOCGEN_SECRET`. Ne
réutilisez pas le même secret et ne les publiez pas dans un ticket ou dans Git.

### Variables importantes et options

- `DB_SSL=off` correspond au réseau privé de l'exemple. Si MySQL est joint à
  travers un réseau non fiable, configurez TLS selon votre infrastructure et le
  support de votre serveur MySQL.
- `REDIS_URL=redis://redis:6379` doit rester l'adresse du service Redis Compose,
  sauf si vous utilisez volontairement un Redis externe.
- `MIGRATIONS_ON_BOOT=true`,
  `STUDENT_UPLOAD_LAYOUT_MIGRATION_ON_BOOT=true`,
  `STUDENT_PHOTO_MIGRATION_ON_BOOT=true` et `DB_BOOTSTRAP_SCHEMA=true` sont les
  valeurs de déploiement prévues par le modèle. Ne les désactivez pas sans avoir
  compris l'impact sur la base.
- `DOCUMENTS_HOST_PATH` et `BACKUP_STORAGE_HOST_PATH` doivent désigner les
  répertoires existant sur la VM Dokploy. Gardez les chemins par défaut sauf
  décision explicite de déplacer le stockage.
- `CONFIG_HOST_PATH` et `KEYS_HOST_PATH` sont aussi des chemins de l'hôte. Le
  contenu de `KEYS_HOST_PATH` doit survivre aux redéploiements.
- `ENCRYPTION_MASTER_KEY` est facultative. Si elle reste vide, l'application
  crée une clé persistante sous `KEYS_HOST_PATH`. Si vous la définissez,
  conservez-la identique : la changer peut rendre illisibles des données déjà
  chiffrées.
- `REQUIRE_DOCUMENTS_MOUNT=true` active le garde-fou de stockage attendu en
  production. Ne le désactivez pas pour masquer une erreur de montage.
- `ALLOW_ROOT_FALLBACK` contrôle le comportement si le stockage refuse l'accès
  à l'utilisateur applicatif. Corrigez les droits ou options du montage sur
  l'hôte plutôt que de dépendre durablement d'un processus backend privilégié.
- `FRONTEND_PORT=8080` est le port hôte publié par Compose ; le domaine Dokploy
  doit cibler le port **80 du conteneur `frontend`**, et non le port de l'API.
- `HIKVISION_PORT=8000` publie sur l'hôte le port `3000` du backend. Le port
  interne `3000` ne doit pas être modifié. Ne définissez pas `PORT` ni
  `HIKVISION_CALLBACK_HOST` dans l'environnement de production sans valider le
  comportement du listener ; une mauvaise valeur peut empêcher le backend de
  démarrer. Restreignez l'accès réseau au port Hikvision.
- Configurez `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` et `SMTP_PASS` si l'application
  doit envoyer des courriels.
- Si vous utilisez un tunnel Cloudflare pour les terminaux Hikvision,
  configurez les variables `HIKVISION_TUNNEL_ACCESS_CLIENT_ID`,
  `HIKVISION_TUNNEL_ACCESS_CLIENT_SECRET` et `HIKVISION_TUNNEL_HOSTS` selon
  votre configuration. Ne placez pas ces secrets dans Git.
- `TZ` règle le fuseau horaire. `ACADEMIC_YEAR` et `ACADEMIC_YEARS` sont
  facultatifs si la détection automatique des années académiques convient.
- Les options de sauvegarde ont des valeurs par défaut dans
  `.env.prod.example` : rétention de 14 jours, intervalle quotidien. Définissez
  aussi `BACKUP_SET_GTID_PURGED` selon la configuration de la base MySQL.

Vérifiez une dernière fois les valeurs sans les imprimer dans un terminal
partagé ou un journal. Dokploy doit rendre les variables disponibles à
l'interpolation Compose avant de lancer les services.

## 5. Configurer le domaine et HTTPS

1. Une fois le service créé, ajoutez un domaine au service `frontend` dans
   Dokploy.
2. Configurez la cible vers le port `80` du conteneur `frontend`.
3. Activez le certificat TLS géré par Dokploy après vérification du DNS et de
   l'accessibilité des ports `80` et `443`.
4. Utilisez la même origine HTTPS dans `CORS_ORIGIN`, par exemple
   `https://ecole.example.com`.
5. Pour les passkeys, définissez `WEBAUTHN_ORIGIN` sur cette même origine HTTPS
   et `WEBAUTHN_RP_ID` sur son nom d'hôte. Pour
   `https://easyecole.esaecole.com`, utilisez respectivement
   `https://easyecole.esaecole.com` et `easyecole.esaecole.com`.
6. Ne configurez pas le domaine public sur le port Hikvision `8000` ou sur le
   port interne API `3000`.

Pour une première validation, utilisez une préproduction avec son propre domaine,
sa base de test et ses propres chemins de stockage. Ne partagez pas les secrets
ou les volumes de production avec cette stack.

## 6. Lancer le premier déploiement

1. Vérifiez que la base externe est accessible depuis la VM Dokploy et que les
   quatre répertoires d'hôte existent.
2. Vérifiez le chemin Compose, la branche et les variables dans Dokploy.
3. Lancez **Deploy** depuis Dokploy.
4. Suivez les logs du build et des services. Le premier build peut durer plus
   longtemps car Docker télécharge les dépendances et construit Angular et Node.
5. Attendez la fin réussie de `init-storage`, puis l'état healthy du backend.
   Le worker et le frontend dépendent de la disponibilité du backend ; leur
   démarrage peut donc suivre celui-ci.
6. Si le backend échoue, lisez ses logs et ceux de `init-storage` avant de
   relancer. Ne supprimez pas les volumes pour « repartir de zéro ».

Le backend peut appliquer les migrations configurées au démarrage. Sur une base
existante, faites une sauvegarde vérifiable et convenez d'une fenêtre de
maintenance avant le premier déploiement. La migration des passkeys est
appliquée automatiquement au démarrage lorsque les migrations sont activées.

## 7. Vérifier la mise en ligne

Dans Dokploy, vérifiez l'état, les healthchecks et les journaux de :

1. `init-storage` : terminé avec succès.
2. `redis` : healthy.
3. `backend` : healthy, sans erreur de connexion MySQL ou de migration.
4. `worker` : démarré.
5. `frontend` : healthy et accessible par le domaine en HTTPS.
6. `mysql-backup` : démarré ; vérifiez ses logs pour confirmer la première
   sauvegarde et l'emplacement de sortie.

Puis vérifiez :

- La page de connexion et une connexion avec un compte de test.
- Le healthcheck `https://<votre-domaine>/api/v1/health` (ou les outils
  Dokploy). Un `200` confirme le healthcheck mais ne prouve pas à lui seul que
  chaque fonctionnalité métier fonctionne.
- Les appels API dans le navigateur, les téléversements et la lecture d'un
  document de test.
- L'envoi de courriel, si SMTP est configuré.
- Le callback Hikvision depuis un terminal autorisé, si cette intégration est
  utilisée. Un `403` « terminal non autorisé » indique un problème de jeton ou
  de configuration du terminal, pas nécessairement une panne générale du
  backend.

## 8. Déployer une mise à jour

1. Validez les changements sur une branche de test.
2. Vérifiez les migrations, les variables requises et les changements éventuels
   de stockage.
3. Faites une sauvegarde de la base et des documents avant toute migration à
   risque.
4. Fusionnez ou poussez les changements vers la branche de production.
5. Si l'auto-déploiement est activé, vérifiez que le webhook déclenche le bon
   projet et la bonne branche. Sinon, lancez le déploiement manuellement.
6. Surveillez le build, `init-storage`, le backend, le worker et le frontend.
7. Testez les parcours principaux après le déploiement.

Un retour à une ancienne image ne restaure pas automatiquement une base modifiée
par une migration. En cas de retour arrière, suivez le plan de restauration de la
base et des fichiers avec l'administrateur de données.

## 9. Sauvegardes et restauration

Le service `mysql-backup` écrit dans le stockage persistant configuré par
`BACKUP_STORAGE_HOST_PATH`. La rétention et l'intervalle sont pilotés par
`BACKUP_RETENTION_DAYS` et `BACKUP_INTERVAL_SECONDS`.

- Contrôlez régulièrement les logs et la présence de nouveaux fichiers de
  sauvegarde sur l'hôte.
- Une sauvegarde qui n'a jamais été restaurée n'est pas encore une procédure de
  reprise validée. Testez une restauration sur un environnement séparé.
- Le stockage local de la VM ne protège pas contre la perte de cette VM.
  Copiez les sauvegardes vers un stockage indépendant, avec accès et rétention
  adaptés.
- Sauvegardez aussi les documents et le répertoire de clés `KEYS_HOST_PATH`.
  Protégez ces copies comme des données sensibles.
- Ne supprimez pas le volume Docker `redis_data` ou les répertoires montés pour
  résoudre un incident sans identifier les données concernées.

## 10. Dépannage

### `mkdir /mnt/easyecole-storage: file exists`

Docker ne peut pas monter le chemin parce qu'un objet portant ce nom existe sur
**la VM hôte** et n'est pas un répertoire utilisable. Ce n'est pas une erreur
que `init-storage` peut réparer : Docker échoue avant même de lancer ce service.
Comme le backend dépend du succès de `init-storage`, le déploiement peut ensuite
laisser le backend arrêté ou non redémarré.

Sur la VM Dokploy, commencez par examiner l'objet sans le modifier :

```bash
sudo stat /mnt/easyecole-storage
sudo file /mnt/easyecole-storage
sudo findmnt -T /mnt/easyecole-storage
```

Vérifiez aussi la valeur effective de `BACKUP_STORAGE_HOST_PATH` dans
l'environnement du service Dokploy : `.env.prod.example` est un modèle, pas la
preuve que Dokploy utilise cette valeur. Le chemin doit être un répertoire et,
si nécessaire, le point de montage prévu.

**Ne supprimez pas le fichier, ne le remplacez pas par un répertoire et ne
commentez pas le volume Compose avant d'avoir identifié son contenu et sa
provenance.** Préservez-le et faites intervenir la personne responsable de la
VM pour corriger le chemin en conservant les données. Après réparation,
redéployez et vérifiez les logs de `init-storage`, puis ceux du backend.

### Autres symptômes fréquents

| Symptôme | Vérifications initiales |
|---|---|
| Erreur de connexion MySQL | `DB_HOST`, port, base, compte et mot de passe ; résolution DNS et pare-feu entre les deux serveurs. |
| `CORS_ORIGIN must be set` | La variable est absente ou vide dans Dokploy ; renseignez l'origine publique du frontend. |
| Backend unhealthy / page 502 | Logs `backend` et `init-storage`, healthcheck, connexion MySQL, migrations et montages. Le frontend dépend du backend healthy. |
| Documents introuvables ou non persistants | Chemins d'hôte, `findmnt`, état de `init-storage`, variables `DOCUMENTS_HOST_PATH` et `BACKUP_STORAGE_HOST_PATH`. |
| Permission denied sur le stockage | Vérifiez le propriétaire et les options du montage sur l'hôte. Si c'est un partage réseau, corrigez ses options côté hôte plutôt que de masquer l'erreur. |
| Hikvision `403 terminal_non_autorise` | Vérifiez le jeton et l'état actif du terminal dans EasyEcole. Ce code signifie que le callback n'a pas correspondu à un terminal autorisé. |

## 11. Règles à retenir

- Gardez les vrais secrets dans Dokploy, jamais dans Git ou une capture d'écran.
- Ne supprimez pas les bind mounts ni les volumes persistants pour forcer un
  déploiement.
- N'exposez pas MySQL ou Redis à Internet.
- N'utilisez pas `docker compose down -v` sur une stack de production.
- Faites une sauvegarde avant les migrations et testez périodiquement la
  restauration.
- Après chaque déploiement, vérifiez le backend, le frontend, les traitements
  asynchrones et les sauvegardes.

## 12. Fichiers de référence dans le dépôt

- `docker-compose.prod.yml` : services, ports, dépendances et volumes de
  production.
- `.env.prod.example` : liste des variables à renseigner, avec valeurs
  d'exemple uniquement.
- `scripts/init-document-storage.sh` : préparation idempotente des dossiers
  documentaires.
- `easy-ecole-backend/Dockerfile` et `easy-ecole-web/Dockerfile` : builds des
  images backend et frontend.
- `easy-ecole-backend/docker-entrypoint.sh` : contrôles de montage et droits au
  démarrage du backend.
