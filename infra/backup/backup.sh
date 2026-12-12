#!/bin/sh
# Daily backup of the six service databases — runs as the `db-backup` container of
# infra/docker-compose.prod.yml (image postgres:16-alpine, so pg_dump matches the servers).
# Restore with scripts/restore-db.sh; the whole procedure is in docs/backup.md.
#
#   /backup.sh        loop forever: one backup a day at BACKUP_HOUR_UTC (the container's command)
#   /backup.sh now    take one backup right away and exit:
#                     docker compose ... exec db-backup /bin/sh /backup.sh now
#
# Each run writes /backups/<YYYY-MM-DD>/<db>.dump (pg_dump custom format, compressed) plus
# SHA256SUMS, swapped in only once every database dumped cleanly. The newest BACKUP_KEEP_DAYS
# days are kept. When BACKUP_SUPABASE_URL, BACKUP_SUPABASE_SERVICE_ROLE_KEY and
# BACKUP_ENCRYPTION_KEY are all set, each day is also encrypted (AES-256, key never leaves the
# server) and uploaded to a private Supabase Storage bucket — the copy that survives the server.
set -u

BACKUP_ROOT=/backups
BACKUP_HOUR_UTC=${BACKUP_HOUR_UTC:-20}             # 20:00 UTC = 03:00 in Vietnam, the quietest hour
BACKUP_KEEP_DAYS=${BACKUP_KEEP_DAYS:-14}
BACKUP_OFFSITE_KEEP_DAYS=${BACKUP_OFFSITE_KEEP_DAYS:-30}
BACKUP_SUPABASE_BUCKET=${BACKUP_SUPABASE_BUCKET:-db-backups}
export PGUSER="${PGUSER:-user}" PGPASSWORD="${PGPASSWORD:-password}"
# <compose service>/<database>
DATABASES="postgres-user/user_db postgres-event/event_db postgres-booking/booking_db postgres-payment/payment_db postgres-ticket/ticket_db postgres-notification/notification_db"

log() { echo "$(date -u '+%Y-%m-%dT%H:%M:%SZ') $*"; }

OFFSITE=0
if [ -n "${BACKUP_SUPABASE_URL:-}" ] && [ -n "${BACKUP_SUPABASE_SERVICE_ROLE_KEY:-}" ] && [ -n "${BACKUP_ENCRYPTION_KEY:-}" ]; then
  if apk add --no-cache --quiet curl openssl jq >/dev/null 2>&1; then
    OFFSITE=1
    SUPABASE="${BACKUP_SUPABASE_URL%/}/storage/v1"
  else
    log "!! could not install curl/openssl/jq — off-site copies are OFF, local backups continue"
  fi
fi

prune_local() {
  rm -rf "$BACKUP_ROOT"/*.partial
  ls -1d "$BACKUP_ROOT"/20??-??-?? 2>/dev/null | sort -r | tail -n +"$((BACKUP_KEEP_DAYS + 1))" | while read -r old; do
    rm -rf "$old" && log "removed old backup $(basename "$old")"
  done
}

# One day's dumps → /backups/<day>. Returns non-zero (and keeps nothing) if any database fails.
run_backup() {
  day=$1
  dir="$BACKUP_ROOT/$day"
  tmp="$dir.partial"
  rm -rf "$tmp" && mkdir -p "$tmp" || return 1
  for entry in $DATABASES; do
    host=${entry%%/*}
    db=${entry#*/}
    if ! pg_dump -h "$host" -d "$db" --format=custom --compress=6 --no-owner --no-privileges -f "$tmp/$db.dump"; then
      log "!! pg_dump $db ($host) failed — today's backup is discarded, will retry"
      rm -rf "$tmp"
      return 1
    fi
  done
  (cd "$tmp" && sha256sum ./*.dump > SHA256SUMS) || { rm -rf "$tmp"; return 1; }
  rm -rf "$dir" && mv "$tmp" "$dir" || return 1
  date -u +%s > "$BACKUP_ROOT/last-success"
  log "backup $day done: $(du -sh "$dir" | cut -f1)"
  prune_local
}

prune_offsite() {
  names=$(curl -fsS -X POST "$SUPABASE/object/list/$BACKUP_SUPABASE_BUCKET" \
    -H "Authorization: Bearer $BACKUP_SUPABASE_SERVICE_ROLE_KEY" -H "Content-Type: application/json" \
    -d '{"prefix":"","limit":1000}' | jq -r '.[].name' | grep '^eventpass-db-' | sort -r | tail -n +"$((BACKUP_OFFSITE_KEEP_DAYS + 1))") || return 1
  [ -z "$names" ] && return 0
  printf '%s\n' "$names" | jq -R . | jq -sc '{prefixes: .}' | curl -fsS -X DELETE "$SUPABASE/object/$BACKUP_SUPABASE_BUCKET" \
    -H "Authorization: Bearer $BACKUP_SUPABASE_SERVICE_ROLE_KEY" -H "Content-Type: application/json" -d @- >/dev/null || return 1
  log "removed old off-site copies: $(printf '%s' "$names" | tr '\n' ' ')"
}

# Encrypt one day and upload it; marks the day .uploaded so a failed upload is retried later.
upload() {
  day=$1
  name="eventpass-db-$day.tar.enc"
  archive="/tmp/$name"
  tar -C "$BACKUP_ROOT" -cf - "$day" \
    | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_ENCRYPTION_KEY -out "$archive" || { rm -f "$archive"; return 1; }
  if ! curl -fsS -X POST "$SUPABASE/object/$BACKUP_SUPABASE_BUCKET/$name" \
    -H "Authorization: Bearer $BACKUP_SUPABASE_SERVICE_ROLE_KEY" -H "Content-Type: application/octet-stream" -H "x-upsert: true" \
    --data-binary "@$archive" >/dev/null; then
    rm -f "$archive"
    return 1
  fi
  rm -f "$archive"
  touch "$BACKUP_ROOT/$day/.uploaded"
  log "uploaded $name to bucket $BACKUP_SUPABASE_BUCKET"
  prune_offsite || log "!! could not prune old off-site copies"
}

if [ "${1:-}" = "now" ]; then
  day=$(date -u +%Y-%m-%d)
  run_backup "$day" || exit 1
  if [ "$OFFSITE" = 1 ]; then upload "$day" || { log "!! off-site upload failed"; exit 1; }; fi
  exit 0
fi

log "db-backup started: daily at ${BACKUP_HOUR_UTC}:00 UTC, keeping $BACKUP_KEEP_DAYS days locally$([ "$OFFSITE" = 1 ] && echo ", $BACKUP_OFFSITE_KEEP_DAYS days off-site in bucket $BACKUP_SUPABASE_BUCKET" || echo ", off-site copies OFF")"
while :; do
  pause=300
  day=$(date -u +%Y-%m-%d)
  hour=$(date -u +%H | sed 's/^0//')
  # Due once a day after the backup hour — and right away on the very first start, so a fresh server isn't unprotected until tonight.
  if [ ! -f "$BACKUP_ROOT/last-success" ] || { [ ! -d "$BACKUP_ROOT/$day" ] && [ "${hour:-0}" -ge "$BACKUP_HOUR_UTC" ]; }; then
    run_backup "$day" || pause=1800 # a database is down: try again in 30 min, not every 5
  fi
  if [ "$OFFSITE" = 1 ] && [ -d "$BACKUP_ROOT/$day" ] && [ ! -f "$BACKUP_ROOT/$day/.uploaded" ]; then
    upload "$day" || { log "!! off-site upload of $day failed — the local backup is fine, will retry"; pause=1800; }
  fi
  sleep "$pause"
done
