#!/usr/bin/env bash
# Runs ON the production server: restores one database (or all six) from a daily backup taken by the
# db-backup container (infra/backup/backup.sh). Overwrites the live data — see docs/backup.md first.
#
#   bash scripts/restore-db.sh                       # list the backups on this server
#   bash scripts/restore-db.sh <YYYY-MM-DD> <db|all> --yes
#     db = user_db | event_db | booking_db | payment_db | ticket_db | notification_db
#
# The service that owns the database is stopped during the restore (so nothing writes half-way) and started
# again afterwards. The dump's checksum is verified before anything is touched.
set -euo pipefail
cd "$(dirname "$0")/.."

C="docker compose -f infra/docker-compose.yml -f infra/docker-compose.apps.yml -f infra/docker-compose.prod.yml"
ALL="user_db event_db booking_db payment_db ticket_db notification_db"

if [ $# -eq 0 ]; then
  echo "backups on this server (volume db_backups):"
  $C exec -T db-backup sh -c 'cd /backups && for d in 20??-??-??; do [ -d "$d" ] && echo "  $d  $(du -sh "$d" | cut -f1)$([ -f "$d/.uploaded" ] && echo "  (also off-site)")"; done'
  exit 0
fi

DAY="${1:?usage: restore-db.sh <YYYY-MM-DD> <db|all> --yes}"
TARGET="${2:?usage: restore-db.sh <YYYY-MM-DD> <db|all> --yes}"
[[ "$DAY" =~ ^20[0-9]{2}-[0-9]{2}-[0-9]{2}$ ]] || { echo "!! date must be YYYY-MM-DD"; exit 1; }
if [ "$TARGET" = all ]; then DBS="$ALL"; else
  [[ " $ALL " == *" $TARGET "* ]] || { echo "!! unknown database '$TARGET' (one of: $ALL, all)"; exit 1; }
  DBS="$TARGET"
fi
if [ "${3:-}" != "--yes" ]; then
  echo "This REPLACES the live data of: $DBS with the backup of $DAY."
  echo "Run again with --yes as the third argument to go ahead."
  exit 1
fi

$C exec -T db-backup sh -c "cd /backups/$DAY && sha256sum -c SHA256SUMS" || { echo "!! backup $DAY is missing or damaged"; exit 1; }

for db in $DBS; do
  name="${db%_db}"
  host="postgres-$name"
  service="$name-service"
  echo "== restoring $db from $DAY (stopping $service meanwhile)"
  $C stop "$service"
  if ! $C exec -T db-backup pg_restore -h "$host" -d "$db" --clean --if-exists --no-owner --no-privileges --single-transaction "/backups/$DAY/$db.dump"; then
    echo "!! restore of $db failed — the transaction was rolled back, the data is as before"
    $C start "$service"
    exit 1
  fi
  $C start "$service"
done
echo "== restored $DBS from $DAY"
