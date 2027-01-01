#!/usr/bin/env bash
# Every night (cron): the database and the photos. Keeps 14 days of database copies.
# With BACKUP_REMOTE in .env everything also goes to another place through rclone.
set -euo pipefail
cd "$(dirname "$0")"
umask 077
remote=$(sed -n 's/^BACKUP_REMOTE=//p' .env | tr -d '\r')

mkdir -p backups/uploads
file="backups/db-$(date -u +%F-%H%M).dump"
docker compose exec -T db pg_dump -U memories -d memories -Fc > "$file.part"
# A copy that can't be read back is no copy.
docker compose exec -T db pg_restore --list < "$file.part" > /dev/null
mv "$file.part" "$file"

# Photos never change, so only new ones are written. Deleted photos stay in the backup.
docker compose exec -T api tar -C /uploads -cf - . | tar -C backups/uploads --skip-old-files -xf -

find backups -maxdepth 1 -name 'db-*.dump' -mtime +14 -delete

if [ -n "$remote" ]; then
  rclone copy backups "$remote"
  rclone delete "$remote" --include '/db-*.dump' --min-age 60d
else
  echo 'BACKUP_REMOTE is empty: this copy is only on this server.' >&2
fi
echo "Backed up: $file ($(du -h "$file" | cut -f1)), $(find backups/uploads -type f | wc -l) photo files"
