# =============================================================================
# EasyEcole - Backend API (Express / Sequelize / TypeScript)
# Build multi-stage.
#
# NOTE SUR L'IMAGE : on utilise node:22-bookworm-slim (Debian) et NON alpine
# car le runtime a besoin de :
#   - Chromium (via puppeteer, utilisé pour la génération des cartes étudiantes
#     et des PDF docgen) — les libs système nécessaires sont fournies en Debian
#   - ffmpeg (via fluent-ffmpeg, traitement vidéo module eLearning)
# Une image alpine nécessiterait d'installer des paquets musl supplémentaires
# et n'est pas la voie la plus robuste ici.
#
# Le build (Babel) est indépendant du runtime : lib/ + node_modules de
# production suffisent. Les sources TS ne sont pas copiées dans l'image finale.
# =============================================================================

# -----------------------------------------------------------------------------
# ÉTAPE 1 — BUILD : compilation TypeScript via Babel -> lib/
# -----------------------------------------------------------------------------
FROM node:22-bookworm-slim AS build

WORKDIR /app

# Manifestes pour profiter du cache Docker
COPY easy-ecole-backend/package.json easy-ecole-backend/package-lock.json ./
COPY easy-ecole-backend/.babelrc ./

# Le script postinstall de puppeteer tente de télécharger Chrome pendant
# `npm ci`. Inutile pour la compilation Babel : on le saute ici (le stage
# runtime, lui, installe réellement Chromium).
ENV PUPPETEER_SKIP_DOWNLOAD=true

# Installation des dépendances (y compris dev : @babel/cli, ts, etc.)
#
# OPTIONS DE ROBUSTESSE ET DE RAPIDITÉ (build Dokploy) :
#  - --mount=type=cache : le cache npm survit aux rebuilds. Sans lui, chaque
#    déploiement retélécharge TOUS les tarballs (mesuré : ~30 min sur le
#    serveur). Avec lui, un rebuild ne récupère que ce qui manque.
#  - --fetch-retries* / --fetch-timeout : une coupure réseau côté registre
#    (npm error code ECONNRESET) est retentée au lieu de faire échouer tout
#    le déploiement.
#  - --no-audit --no-fund : l'audit parcourt l'arbre complet sur le réseau,
#    sans aucun effet sur le contenu de node_modules.
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund \
      --fetch-retries=3 --fetch-retry-mintimeout=2000 --fetch-retry-maxtimeout=15000 \
      --fetch-timeout=120000

# Sources TypeScript (les tests et scripts dev sont exclus via .dockerignore)
COPY easy-ecole-backend/tsconfig.json ./
COPY easy-ecole-backend/src ./src

# Script npm réel du package.json : "build": "babel src --out-dir lib --copy-files --extensions .ts,.js"
RUN npm run build

# -----------------------------------------------------------------------------
# ÉTAPE 2 — RUNTIME
# -----------------------------------------------------------------------------
FROM node:22-bookworm-slim AS runtime

# Variable d'environnement par défaut : charge lib/app (compilé) via index.js
# et active le mode production côté Sequelize (sync désactivé, pas d'alter).
ENV NODE_ENV=production

# Chromium/Crashpad a besoin d'un HOME et de repertoires XDG inscriptibles.
# En conteneur HOME peut valoir /root alors que le process tourne en `node` :
# Crashpad echoue alors avec "--database is required". /tmp est toujours
# inscriptible, quel que soit l'utilisateur effectif.
ENV XDG_CONFIG_HOME=/tmp/.chromium \
    XDG_CACHE_HOME=/tmp/.chromium

WORKDIR /app

# ---------------------------------------------------------------------------
# Dépendances système requises par :
#  - puppeteer/Chromium (cartes étudiantes, docgen PDF)   -> libs Chrome
#  - fluent-ffmpeg (vidéos eLearning)                     -> ffmpeg
#  - util-linux                                          -> setpriv / runuser
#    (utilisés par docker-entrypoint.sh pour ABANDONNER les privilèges root
#     après la réparation des droits des bind mounts — voir bloc 0a)
# ---------------------------------------------------------------------------
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    unzip \
    poppler-utils \
    tesseract-ocr \
    tesseract-ocr-eng \
    tesseract-ocr-fra \
    fonts-liberation \
    util-linux \
    libasound2 \
    libatk-bridge2.0-0 \
    libatk1.0-0 \
    libcups2 \
    libdbus-1-3 \
    libdrm2 \
    libgbm1 \
    libgtk-3-0 \
    libnspr4 \
    libnss3 \
    libpango-1.0-0 \
    libpangocairo-1.0-0 \
    libx11-xcb1 \
    libxcb1 \
    libxcomposite1 \
    libxcursor1 \
    libxdamage1 \
    libxext6 \
    libxfixes3 \
    libxi6 \
    libxrandr2 \
    libxrender1 \
    libxss1 \
    libxtst6 \
    libxkbcommon0 \
    libx11-6 \
    libgcc-s1 \
    libstdc++6 \
    ffmpeg \
    && rm -rf /var/lib/apt/lists/*

# ---------------------------------------------------------------------------
# Dépendances npm de PRODUCTION uniquement (pas de devDependencies).
# PUPPETEER_CACHE_DIR : force le téléchargement de Chromium dans un dossier
# prévisible, re-créé au runtime par l'utilisateur non-root `node`.
#
# Mêmes options que le stage build (cache npm persistant, retries réseau) :
# c'est CETTE étape qui télécharge Chromium (~150 Mo), donc c'est elle qui
# était la plus longue et la plus exposée aux ECONNRESET.
# ---------------------------------------------------------------------------
COPY easy-ecole-backend/package.json easy-ecole-backend/package-lock.json ./
ENV PUPPETEER_CACHE_DIR=/opt/puppeteer_cache
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --no-audit --no-fund \
      --fetch-retries=3 --fetch-retry-mintimeout=2000 --fetch-retry-maxtimeout=15000 \
      --fetch-timeout=120000

# ---------------------------------------------------------------------------
# Artefact compilé + point d'entrée
# ---------------------------------------------------------------------------
COPY --from=build /app/lib ./lib
COPY easy-ecole-backend/index.js ./
COPY easy-ecole-backend/docker-entrypoint.sh ./
COPY easy-ecole-backend/partner-portal ./partner-portal
COPY easy-ecole-web/src/assets/images/logo-esa.png ./assets/logo-esa.png

# ---------------------------------------------------------------------------
# Migrations SQL + runner
# ---------------------------------------------------------------------------
# Ces fichiers étaient jusqu'ici montés EN VOLUME manuellement dans Dokploy à
# chaque déploiement (source de la « gymnastique » et des schémas partiels). Ils
# sont désormais versionnés dans le dépôt et copiés dans l'image : le
# déploiement est reproductible, sans configuration manuelle.
#
# - migrations/                 : un fichier .sql = une migration
# - scripts/apply-migrations.cjs: runner (CommonJS, sans dépendance de dev)
# ---------------------------------------------------------------------------
COPY migrations ./migrations
COPY easy-ecole-backend/scripts/apply-migrations.cjs ./scripts/apply-migrations.cjs
RUN chmod +x docker-entrypoint.sh

# ---------------------------------------------------------------------------
# Répertoires d'écriture (montés dans docker-compose.yml) — tous des BIND
# MOUNTS hôte en production :
#   public  -> /app/public   ${PUBLIC_HOST_PATH}   (uploads, GED, dossiers…)
#   uploads -> /app/uploads  ${UPLOADS_HOST_PATH}  (PV de délibération)
#   storage -> /app/storage  ${STORAGE_HOST_PATH}  (PDF persistants, cartes…)
#   config  -> /app/config   ${CONFIG_HOST_PATH}
#   .keys   -> /app/.keys    ${KEYS_HOST_PATH}     (clé maîtresse AES)
#   backups -> /app/backups  ${BACKUPS_HOST_PATH}  (sauvegardes intégrité GED)
# Ils sont créés DANS l'image pour le fonctionnement LOCAL (sans bind mount) et
# comme référence exhaustive des chemins d'écriture (multer ne crée pas ses
# dossiers lui-même). ⚠️ EN PRODUCTION, chaque bind mount RECOUVRE le dossier
# correspondant de l'image : ces mkdir sont alors MASQUÉS — c'est pourquoi
# docker-entrypoint.sh recrée les sous-dossiers au démarrage (fail-fast si le
# montage hôte n'est pas inscriptible).
#
# ⚠️ NE PAS faire `chown -R node:node /app` ici.
# Un chown récursif sur /app traverse les ~340 Mo de node_modules ET chaque
# fichier doit être RÉÉCRIT dans une nouvelle couche OverlayFS (copy-on-write) :
# cela dupliquait ~360 Mo dans l'image finale sans rien apporter.
# Docker applique déjà les bons droits sur les fichiers copiés par COPY, et le
# WORKDIR /app appartient à root:root — l'utilisateur node n'a pas besoin d'y
# écrire, SAUF dans les répertoires énumérés ci-dessous.
#
# Liste EXHAUSTIVE des chemins écrits au runtime par l'application, relevés dans
# les sources (tous en `process.cwd()` = /app) :
#   - public/...        uploads, GED, docgen, cachets, photos, dossiers, reçus
#   - storage/pdfs      PDF enregistrés (PdfStorageService) — bind mount prod
#   - storage/...       cartes étudiantes, docgen, qr-codes
#   - .keys/            clé maîtresse AES (EncryptionService) — absent sinon
#   - config/           config de stockage modifiable (StorageConfigController)
#   - uploads/pv/       PV de délibération (GenerateurPVService) — chemin
#                       distinct de public/uploads, piège facile
#   - backups/          sauvegardes GED / nettoyageÉtudiants
# ⚠️ Tout nouveau chemin d'écriture ajouté dans le code DOIT être listé ici,
# sinon le conteneur démarre et échoue sur EACCES au premier upload.
# ---------------------------------------------------------------------------
RUN mkdir -p \
    /app/public/uploads/images \
    /app/public/uploads/documents \
    /app/public/uploads/videos \
    /app/public/ged \
    /app/public/docgen/cachets \
    /app/public/auth/profiles \
    /app/public/auth/apprenants/photos \
    /app/public/auth/enseignants/photos \
    /app/public/elearning/videos \
    /app/public/inscription/bordereaux \
    /app/public/inscription/dossiers \
    /app/storage/pdfs \
    /app/storage/cartes \
    /app/storage/docgen \
    /app/storage/qr-codes \
    /app/.keys \
    /app/config \
    /app/uploads/pv \
    /app/backups \
    /app/documents/uploads \
    /app/documents/created \
    && chown -R node:node \
        /app/public \
        /app/storage \
        /app/.keys \
        /app/config \
        /app/uploads \
        /app/backups \
        /app/documents

# Utilisateur non-root. PuppeteerBrowserPool centralise les options Chromium,
# dont --no-sandbox et la désactivation du rapporteur de crash Crashpad.
USER node

EXPOSE 3000

# ---------------------------------------------------------------------------
# CMD = entrypoint lance le seed comptes système puis démarre l'application.
# Le seed est idempotent : les comptes sont créés s'ils manquent, mis à jour
# si le rôle a changé, ignorés si déjà correct.
# IMPORTANT : app.ts utilise `process.argv[2]` comme adresse d'écoute.
# ---------------------------------------------------------------------------
CMD ["./docker-entrypoint.sh", "0.0.0.0"]
