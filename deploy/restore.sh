#!/usr/bin/env bash
# Puts a backup back:  ./restore.sh backups/db-2027-01-31-1900.dump
# REPLACES the current database. Photos are only added, never deleted.
set -euo pipefail
cd "$(dirname "$0")"
file=${1:?Usage: ./restore.sh backups/db-….dump}
[ -s "$file" ] || { echo "No such backup: $file" >&2; exit 1; }
read -r -p "This replaces the current database with $file. Type yes: " answer
[ "$answer" = yes ] || exit 1

docker compose stop api
docker compose exec -T db pg_restore -U memories -d memories --clean --if-exists --single-transaction --no-owner < "$file"
docker compose start api
[ ! -d backups/uploads ] || tar -C backups/uploads -cf - . | docker compose exec -T api tar -C /uploads --skip-old-files -xf -
echo 'Restored.'
