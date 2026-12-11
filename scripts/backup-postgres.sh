#!/usr/bin/env bash
set -euo pipefail

# Backup diário comprimido do PostgreSQL para bucket S3 isolado (retenção 30 dias)
TIMESTAMP=$(date +"%Y-%m-%d_%H-%M-%S")
BACKUP_FILE="holding_backup_${TIMESTAMP}.sql.gz"

: "${DATABASE_URL:?Defina DATABASE_URL}"
: "${S3_BACKUP_BUCKET:?Defina S3_BACKUP_BUCKET}"

pg_dump "$DATABASE_URL" | gzip > "/tmp/${BACKUP_FILE}"
aws s3 cp "/tmp/${BACKUP_FILE}" "s3://${S3_BACKUP_BUCKET}/postgres/${BACKUP_FILE}"
rm -f "/tmp/${BACKUP_FILE}"

echo "Backup concluído: ${BACKUP_FILE}"
