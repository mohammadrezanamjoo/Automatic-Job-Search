#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
backup_dir="${BACKUP_DIR:-./backups}"
mkdir -p "$backup_dir"
chmod 700 "$backup_dir"
backup_file="$backup_dir/jobradar-$(date -u +%Y%m%dT%H%M%SZ).sqlite"
# SQLite's online backup API includes committed WAL data without stopping the service.
docker compose exec -T app node --input-type=module -e "import Database from 'better-sqlite3'; const db=new Database(process.env.DB_PATH); await db.backup('/app/data/backup.sqlite'); db.close();"
docker compose cp app:/app/data/backup.sqlite "$backup_file"
docker compose exec -T app node -e "require('node:fs').unlinkSync('/app/data/backup.sqlite')"
chmod 600 "$backup_file"
echo "Backup saved: $backup_file"
# Retain the newest 14 days locally. Keep a separate off-server copy for disaster recovery.
find "$backup_dir" -maxdepth 1 -type f -name 'jobradar-*.sqlite' -mtime +14 -delete
