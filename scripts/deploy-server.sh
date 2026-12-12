#!/usr/bin/env bash
# Runs ON the production server (called over SSH by .github/workflows/deploy.yml, or by hand):
# pulls the images CI built for one commit from GHCR, applies DB migrations and restarts what changed.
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

# `up` re-runs the one-shot migrate container (prisma migrate deploy for all six DBs) before the services that
# depend on it, then recreates only the containers whose image or config changed.
echo "== starting"
$C up -d --no-build --remove-orphans

# A service that crash-loops on the new version shows up here as restarting / exited.
sleep 30
bad=$($C ps -a --format '{{.Service}} {{.State}}' | awk '$2 != "running" && $1 != "migrate" {print}')
if [ -n "$bad" ]; then
  echo "!! not running after deploy:"; echo "$bad"
  $C ps -a
  exit 1
fi
if [ "$($C ps -a migrate --format '{{.ExitCode}}')" != "0" ]; then
  echo "!! migrations failed:"; $C logs --tail 50 migrate; exit 1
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
