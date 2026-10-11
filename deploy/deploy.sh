#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RELEASE_TAG="${1:-release-$(date -u +%Y%m%d%H%M%S)}"
[[ "$RELEASE_TAG" =~ ^[a-z0-9][a-z0-9._-]{0,63}$ ]] || exit 2
SERVER_HOST="${SERVER_HOST:-your-server-host}"
SERVER_USER="${SERVER_USER:-ubuntu}"
PEM_SOURCE="${PEM_SOURCE:-$HOME/.ssh/your-ec2-key.pem}"
[[ "$SERVER_HOST" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*$ ]] || exit 2
[[ "$SERVER_USER" =~ ^[a-z_][a-z0-9_-]*$ ]] || exit 2
docker info >/dev/null
TASK_DIRECTORY="$(mktemp -d "${TMPDIR:-/tmp}/filmetriks-deploy.XXXXXX")"
trap 'rm -f "$TASK_DIRECTORY/ssh.key"; rmdir "$TASK_DIRECTORY"' EXIT
install -m 600 "$PEM_SOURCE" "$TASK_DIRECTORY/ssh.key"
SSH_OPTIONS=(-i "$TASK_DIRECTORY/ssh.key" -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes)
REMOTE_RELEASE="/srv/apps/filmetriks/releases/$RELEASE_TAG"
API_IMAGE="local/filmetriks-api:$RELEASE_TAG"
WEB_IMAGE="local/filmetriks-web:$RELEASE_TAG"
docker buildx build --platform linux/amd64 --load -f "$PROJECT_ROOT/apps/api/Dockerfile" -t "$API_IMAGE" "$PROJECT_ROOT"
docker buildx build --platform linux/amd64 --load -f "$PROJECT_ROOT/apps/web/Dockerfile" \
  --build-arg NEXT_PUBLIC_BASE_PATH=/portfolio/filmetriks \
  --build-arg NEXT_PUBLIC_API_URL=/portfolio/filmetriks/api \
  --build-arg SITE_URL=https://kainan.site/portfolio/filmetriks \
  -t "$WEB_IMAGE" "$PROJECT_ROOT"
ssh "${SSH_OPTIONS[@]}" "$SERVER_USER@$SERVER_HOST" "umask 027; test -s /srv/apps/filmetriks/.env.credentials; mkdir -p '$REMOTE_RELEASE'"
tar -C "$PROJECT_ROOT/deploy" -cf - . | ssh "${SSH_OPTIONS[@]}" "$SERVER_USER@$SERVER_HOST" "tar -xf - -C '$REMOTE_RELEASE'"
docker save "$API_IMAGE" "$WEB_IMAGE" | gzip -1 | ssh "${SSH_OPTIONS[@]}" "$SERVER_USER@$SERVER_HOST" 'gzip -dc | docker load >/dev/null'
ssh "${SSH_OPTIONS[@]}" "$SERVER_USER@$SERVER_HOST" "bash '$REMOTE_RELEASE/install-host.sh' '$RELEASE_TAG'"
curl --fail --silent --show-error --max-time 30 https://kainan.site/portfolio/filmetriks/api/health
bash "$PROJECT_ROOT/deploy/check-public.sh"
