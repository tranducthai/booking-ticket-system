#!/usr/bin/env bash
# Runs ON the production server (called over SSH by .github/workflows/deploy.yml, or by hand):
# pulls the images CI built for one commit from GHCR, applies DB migrations, then swaps each app container for its
# new version only once the new one is healthy (start-first), so the site stays up during a deploy.
#
#   echo "$GHCR_TOKEN" | bash scripts/deploy-server.sh <commit-sha> <ghcr-user>
#
# The repo checkout must already be at <commit-sha> (the workflow does that first) — the compose files and the
# Prisma migrations the `migrate` container applies come from it. A token on stdin logs in to ghcr.io; without one
# the existing login (or public packages) is used.
set -euo pipefail

SHA="${1:?usage: deploy-server.sh <commit-sha> [ghcr-user]}"
GHCR_USER="${2:-}"
cd "$(dirname "$0")/.."

if [ -n "$GHCR_USER" ] && [ ! -t 0 ]; then
  docker login ghcr.io -u "$GHCR_USER" --password-stdin >/dev/null
  echo "logged in to ghcr.io as $GHCR_USER"
fi

export IMAGE_TAG="$SHA"
C="docker compose -f infra/docker-compose.yml -f infra/docker-compose.apps.yml -f infra/docker-compose.prod.yml"
APPS="api-gateway user-service event-service booking-service payment-service ticket-service notification-service web web-organization web-admin web-checker"

echo "== pulling images for ${SHA:0:7}"
$C pull --quiet $APPS

# 1. Migrations first, while the old containers keep serving. A failure stops here with nothing replaced.
#    So migrations must be backward-compatible with the version still running (add columns/tables first;
#    drop or rename only in a later deploy, once no running code reads them).
echo "== migrating"
if ! $C run --rm -T migrate </dev/null; then
  echo "!! migrations failed — nothing was replaced, the previous version is still serving"; exit 1
fi

# Infra (databases, Redis, RabbitMQ, backups, tunnel): applies config changes, never touches the apps (--no-deps).
INFRA=$($C config --services | grep -vxE "migrate|${APPS// /|}" | tr '\n' ' ')
$C up -d --no-deps --remove-orphans $INFRA

# 2. Replace each app one at a time, start-first (like the Swarm stack's `order: start-first`):
#    start the new version NEXT TO the old container, wait for its healthcheck (docker-compose.prod.yml),
#    then stop the old one. Docker's DNS sends traffic to both while they overlap, so the service never
#    goes away; if the new one never gets healthy it is removed and the old one keeps serving.
image_id() { docker image inspect -f '{{.Id}}' "$1" 2>/dev/null || true; }

wait_healthy() { # <container-id> <seconds>
  local id=$1 deadline=$((SECONDS + $2)) state
  while [ $SECONDS -lt $deadline ]; do
    state=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$id" 2>/dev/null || echo gone)
    case "$state" in
      healthy) return 0 ;;
      unhealthy | exited | dead | gone) return 1 ;;
    esac
    sleep 2
  done
  return 1
}

rollout() { # <service>
  local svc=$1 old new target
  old=$($C ps -q "$svc")
  target=$(image_id "$($C config --images "$svc")")

  if [ -z "$old" ]; then # not running yet (first deploy, or it was down): just start it
    $C up -d --no-deps "$svc"
    return 0
  fi
  if [ "$(docker inspect -f '{{.Image}}' $old | sort -u)" = "$target" ]; then
    echo "   $svc: unchanged"; return 0
  fi

  echo "   $svc: starting the new version next to the old one"
  $C up -d --no-deps --no-recreate --scale "$svc=$(( $(echo "$old" | wc -l) + 1 ))" "$svc"
  new=$(comm -13 <(echo "$old" | sort) <($C ps -q "$svc" | sort))
  if [ -z "$new" ] || ! wait_healthy "$new" 180; then
    echo "!! $svc: new version not healthy — keeping the old one"
    [ -n "$new" ] && { docker logs --tail 50 $new || true; docker rm -f $new >/dev/null; }
    return 1
  fi
  docker stop -t 20 $old >/dev/null && docker rm $old >/dev/null
  echo "   $svc: switched"
}

echo "== rolling out"
# Backends first (the old web still works against them), then the gateway, then the four sites.
for svc in user-service event-service booking-service payment-service ticket-service notification-service api-gateway web web-organization web-admin web-checker; do
  rollout "$svc" || { echo "!! deploy stopped at $svc — services before it run ${SHA:0:7}, the rest the previous version"; exit 1; }
done

# A service that crash-loops on the new version shows up here as restarting / exited.
sleep 10
bad=$($C ps -a --format '{{.Service}} {{.State}}' | awk '$2 != "running" {print}')
if [ -n "$bad" ]; then
  echo "!! not running after deploy:"; echo "$bad"
  $C ps -a
  exit 1
fi

# Every deploy pulls 11 images tagged with the commit SHA (~3 GB); `prune -f`
# alone only drops untagged layers, so old SHAs piled up until the disk was
# full and Postgres crashed. First the stopped containers (last run's
# `migrate`, anything left behind) so they no longer pin old images, then
# every image no container uses: the running ones are kept, and an older SHA
# can be pulled again from GHCR. Volumes (the databases) are never touched.
docker container prune -f >/dev/null
docker image prune -af >/dev/null
docker builder prune -af >/dev/null 2>&1 || true
df -h / | awk 'NR==2 {print "== disk: " $3 " used, " $4 " free (" $5 ")"}'
echo "== deployed ${SHA:0:7}"
