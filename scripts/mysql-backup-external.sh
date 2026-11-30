#!/bin/sh
# =============================================================================
# EasyEcole - Sauvegarde MySQL EXTERNE + archive des documents
#
# Cible : base MySQL 8.0 hebergee sur la VM DB (DB_HOST), hors Docker.
# Ecrit dans /app/backups (monte depuis /mnt/easyecole-storage) :
#   mysql/<base>_<timestamp>.sql.gz (+ .sha256)
#   files/documents_<timestamp>.tar.gz (+ .sha256)
#
# Variables :
#   DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASS   connexion MySQL
#   BACKUP_RETENTION_DAYS                          defaut 14
#   BACKUP_INTERVAL_SECONDS                        defaut 86400
#   BACKUP_RETRY_SECONDS                           defaut 900
#   DB_CONNECT_ATTEMPTS                            defaut 30
#   DB_SSL                                         off/on/preferred/required
#   BACKUP_OFFSITE_DIR                             optionnel
#   BACKUP_SET_GTID_PURGED                         ON/OFF (defaut ON)
#   BACKUP_RUN_ONCE                                true = un seul passage
#   BACKUP_DIR                                     defaut /app/backups
#   DOCUMENTS_DIR                                  defaut /app/documents
#
# Droits MySQL recommandes pour l'utilisateur de backup (base easyecole) :
#   GRANT SELECT, LOCK TABLES, SHOW VIEW, TRIGGER, EVENT
#     ON easyecole.* TO 'easyecole_backup'@'<IP_VM_APP>';
#   -- si BACKUP_SET_GTID_PURGED=ON :
#   GRANT PROCESS, RELOAD, REPLICATION CLIENT ON *.* TO 'easyecole_backup'@'<IP_VM_APP>';
#   FLUSH PRIVILEGES;
#
# Test ponctuel :
#   BACKUP_RUN_ONCE=true docker compose -f docker-compose.prod.yml up mysql-backup
# =============================================================================

set -eu

DB_HOST="${DB_HOST:?DB_HOST must be set}"
DB_PORT="${DB_PORT:-3306}"
DB_NAME="${DB_NAME:?DB_NAME must be set}"
DB_USER="${DB_USER:?DB_USER must be set}"
DB_PASS="${DB_PASS:?DB_PASS must be set}"

BACKUP_DIR="${BACKUP_DIR:-/app/backups}"
DOCUMENTS_DIR="${DOCUMENTS_DIR:-/app/documents}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
INTERVAL_SECONDS="${BACKUP_INTERVAL_SECONDS:-86400}"
SET_GTID_PURGED="${BACKUP_SET_GTID_PURGED:-ON}"
RUN_ONCE="${BACKUP_RUN_ONCE:-false}"
RETRY_SECONDS="${BACKUP_RETRY_SECONDS:-900}"
CONNECT_ATTEMPTS="${DB_CONNECT_ATTEMPTS:-30}"
DB_SSL="${DB_SSL:-off}"
OFFSITE_DIR="${BACKUP_OFFSITE_DIR:-}"

MYSQL_DIR="$BACKUP_DIR/mysql"
FILES_DIR="$BACKUP_DIR/files"

# Evite le mot de passe dans la ligne de commande (visible via ps).
export MYSQL_PWD="$DB_PASS"

log() {
  echo "[backup] $(date -u +%Y-%m-%dT%H:%M:%SZ) $*"
}

checksum() {
  file="$1"
  if command -v sha256sum >/dev/null 2>&1; then
    (cd "$(dirname "$file")" && sha256sum "$(basename "$file")") > "$file.sha256.tmp"
  else
    hash="$(openssl dgst -sha256 "$file" | awk '{print $NF}')"
    printf '%s  %s\n' "$hash" "$(basename "$file")" > "$file.sha256.tmp"
  fi
  mv -f "$file.sha256.tmp" "$file.sha256"
}

cleanup() {
  find "$MYSQL_DIR" -type f \( -name '*.sql.gz' -o -name '*.sql.gz.sha256' \) \
    -mtime +"$RETENTION_DAYS" -delete 2>/dev/null || true
  find "$FILES_DIR" -type f \( -name '*.tar.gz' -o -name '*.tar.gz.sha256' \) \
    -mtime +"$RETENTION_DAYS" -delete 2>/dev/null || true
  find "$MYSQL_DIR" -type f -name '.dump_*' -mtime +1 -delete 2>/dev/null || true
  find "$MYSQL_DIR" -type f -name '*.tmp' -mtime +1 -delete 2>/dev/null || true
  find "$FILES_DIR" -type f -name '*.tmp' -mtime +1 -delete 2>/dev/null || true
}

wait_for_database() {
  attempt=1
  ssl_args=""
  case "$(printf '%s' "$DB_SSL" | tr '[:upper:]' '[:lower:]')" in
    on|1|true|required) ssl_args="--ssl-mode=REQUIRED" ;;
    preferred) ssl_args="--ssl-mode=PREFERRED" ;;
  esac

  until mysqladmin ping \
    -h "$DB_HOST" \
    -P "$DB_PORT" \
    -u "$DB_USER" \
    --connect-timeout=5 \
    --silent \
    $ssl_args >/dev/null 2>&1
  do
    if [ "$attempt" -ge "$CONNECT_ATTEMPTS" ]; then
      log "ECHEC : MySQL inaccessible apres ${CONNECT_ATTEMPTS} tentatives"
      return 1
    fi
    log "MySQL indisponible ; tentative ${attempt}/${CONNECT_ATTEMPTS}"
    attempt=$((attempt + 1))
    sleep 10
  done
}

mysql_ssl_args() {
  case "$(printf '%s' "$DB_SSL" | tr '[:upper:]' '[:lower:]')" in
    on|1|true|required) printf '%s' '--ssl-mode=REQUIRED' ;;
    preferred) printf '%s' '--ssl-mode=PREFERRED' ;;
  esac
}

dump_database() {
  ts="$(date -u +%Y%m%dT%H%M%SZ)"
  tmp="$MYSQL_DIR/.dump_${DB_NAME}_${ts}.sql"
  file="$MYSQL_DIR/${DB_NAME}_${ts}.sql.gz"
  dump_tmp="$file.tmp"
  ssl_args="$(mysql_ssl_args)"

  log "dump de $DB_NAME vers $file"

  if ! mysqldump \
    -h "$DB_HOST" \
    -P "$DB_PORT" \
    -u "$DB_USER" \
    --single-transaction \
    --quick \
    --routines \
    --triggers \
    --events \
    --hex-blob \
    --default-character-set=utf8mb4 \
    --no-tablespaces \
    --set-gtid-purged="$SET_GTID_PURGED" \
    $ssl_args \
    --databases "$DB_NAME" > "$tmp"; then
    log "ECHEC du dump MySQL"
    rm -f "$tmp"
    return 1
  fi

  if [ ! -s "$tmp" ]; then
    log "ECHEC : dump MySQL vide"
    rm -f "$tmp"
    return 1
  fi

  if ! gzip -9 -c "$tmp" > "$dump_tmp"; then
    log "ECHEC de la compression"
    rm -f "$tmp" "$dump_tmp"
    return 1
  fi
  rm -f "$tmp"

  if ! gzip -t "$dump_tmp"; then
    log "ECHEC : archive gzip invalide"
    rm -f "$dump_tmp"
    return 1
  fi

  mv -f "$dump_tmp" "$file"
  checksum "$file"
  log "dump OK ($(du -h "$file" | cut -f1))"
}

archive_documents() {
  if [ ! -d "$DOCUMENTS_DIR" ]; then
    log "ECHEC : $DOCUMENTS_DIR introuvable, archive ignoree"
    return 1
  fi

  ts="$(date -u +%Y%m%dT%H%M%SZ)"
  file="$FILES_DIR/documents_${ts}.tar.gz"
  archive_tmp="$file.tmp"

  log "archive des documents vers $file"
  if ! tar -czf "$archive_tmp" -C "$DOCUMENTS_DIR" .; then
    log "ECHEC de l'archive des documents"
    rm -f "$archive_tmp"
    return 1
  fi

  if ! gzip -t "$archive_tmp"; then
    log "ECHEC : archive tar.gz invalide"
    rm -f "$archive_tmp"
    return 1
  fi

  mv -f "$archive_tmp" "$file"
  checksum "$file"
  log "archive OK ($(du -h "$file" | cut -f1))"
}

copy_offsite() {
  [ -n "$OFFSITE_DIR" ] || return 0
  if [ ! -d "$OFFSITE_DIR" ]; then
    log "ECHEC : repertoire offsite introuvable : $OFFSITE_DIR"
    return 1
  fi

  latest_sql="$(find "$MYSQL_DIR" -type f -name '*.sql.gz' -print | sort | tail -n 1)"
  [ -n "$latest_sql" ] || return 1
  offsite_file="$OFFSITE_DIR/$(basename "$latest_sql")"
  offsite_tmp="$offsite_file.tmp"
  if ! cp -f "$latest_sql" "$offsite_tmp"; then
    log "ECHEC : copie offsite du dump"
    rm -f "$offsite_tmp"
    return 1
  fi
  if ! gzip -t "$offsite_tmp"; then
    log "ECHEC : dump offsite invalide"
    rm -f "$offsite_tmp"
    return 1
  fi
  mv -f "$offsite_tmp" "$offsite_file"
  cp -f "$latest_sql.sha256" "$offsite_file.sha256.tmp"
  mv -f "$offsite_file.sha256.tmp" "$offsite_file.sha256"
  log "copie offsite OK ($offsite_file)"
}

run_once() {
  status=0
  wait_for_database || return 1
  dump_database || status=1
  archive_documents || status=1
  copy_offsite || status=1
  cleanup
  return "$status"
}

mkdir -p "$MYSQL_DIR" "$FILES_DIR"

if [ "$RUN_ONCE" = "true" ]; then
  log "mode RUN_ONCE active"
  run_once
  exit $?
fi

log "demarrage : intervalle ${INTERVAL_SECONDS}s, retention ${RETENTION_DAYS}j"
while true; do
  if run_once; then
    sleep "$INTERVAL_SECONDS"
  else
    log "un ou plusieurs backups ont echoue (nouvel essai dans ${RETRY_SECONDS}s)"
    sleep "$RETRY_SECONDS"
  fi
done
