#!/usr/bin/env bash
# ==============================================================================
# DjoKhouse — Script de sauvegarde quotidienne (règle 3-2-1, CDC section 7)
# RPO <= 24h | RTO <= 4h | Rétention : 30 jours / 12 mois / 5 ans
# ==============================================================================
set -euo pipefail

BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/djokhouse}"
DB_CONTAINER="${DB_CONTAINER:-djokhouse_postgres}"
DB_NAME="${DB_DATABASE:-djokhouse}"
DB_USER="${DB_USERNAME:-djokhouse}"
REMOTE_BUCKET="${REMOTE_BUCKET:-}" # ex. s3://djokhouse-backups-offsite
AGE_RECIPIENT="${AGE_RECIPIENT:-}" # clé publique age pour chiffrement

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DAY_OF_MONTH="$(date -u +%d)"
DAY_OF_YEAR="$(date -u +%j)"
WORKDIR="${BACKUP_ROOT}/daily"

mkdir -p "${BACKUP_ROOT}/daily" "${BACKUP_ROOT}/monthly" "${BACKUP_ROOT}/yearly"

DUMP_FILE="${WORKDIR}/${DB_NAME}_${TIMESTAMP}.sql.gz"

echo "[$(date -u)] Export PostgreSQL -> ${DUMP_FILE}"
docker exec "${DB_CONTAINER}" pg_dump -U "${DB_USER}" -d "${DB_NAME}" --clean --if-exists | gzip -9 > "${DUMP_FILE}"

# Chiffrement optionnel via age (fortement recommandé en production)
FINAL_FILE="${DUMP_FILE}"
if [[ -n "${AGE_RECIPIENT}" ]] && command -v age >/dev/null 2>&1; then
  age -r "${AGE_RECIPIENT}" -o "${DUMP_FILE}.age" "${DUMP_FILE}"
  rm -f "${DUMP_FILE}"
  FINAL_FILE="${DUMP_FILE}.age"
fi

# Copie mensuelle (1er du mois) et annuelle (1er janvier)
if [[ "${DAY_OF_MONTH}" == "01" ]]; then
  cp "${FINAL_FILE}" "${BACKUP_ROOT}/monthly/"
fi
if [[ "${DAY_OF_YEAR}" == "001" ]]; then
  cp "${FINAL_FILE}" "${BACKUP_ROOT}/yearly/"
fi

# Rotation locale : 30j / 12m (365j) / 5a (1825j)
find "${BACKUP_ROOT}/daily" -type f -mtime +30 -delete
find "${BACKUP_ROOT}/monthly" -type f -mtime +365 -delete
find "${BACKUP_ROOT}/yearly" -type f -mtime +1825 -delete

# Réplication distante chiffrée si configurée
if [[ -n "${REMOTE_BUCKET}" ]] && command -v aws >/dev/null 2>&1; then
  echo "[$(date -u)] Synchronisation distante -> ${REMOTE_BUCKET}"
  aws s3 sync "${BACKUP_ROOT}" "${REMOTE_BUCKET}" --only-show-errors
fi

echo "[$(date -u)] Sauvegarde terminée avec succès : ${FINAL_FILE}"
