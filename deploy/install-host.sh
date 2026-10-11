#!/usr/bin/env bash
set -Eeuo pipefail
umask 027
RELEASE_TAG="${1:?Release tag required}"
[[ "$RELEASE_TAG" =~ ^[a-z0-9][a-z0-9._-]{0,63}$ ]] || exit 2
APP_DIRECTORY=/srv/apps/filmetriks
RELEASE_DIRECTORY="$APP_DIRECTORY/releases/$RELEASE_TAG"
cd "$RELEASE_DIRECTORY"
test -s "$APP_DIRECTORY/.env.credentials"
HAD_PREVIOUS_RELEASE=false
if test -f "$APP_DIRECTORY/.env.host"; then
  cp "$APP_DIRECTORY/.env.host" "$APP_DIRECTORY/.env.previous"
  HAD_PREVIOUS_RELEASE=true
fi
printf 'FILMETRIKS_API_IMAGE=local/filmetriks-api:%s\nFILMETRIKS_WEB_IMAGE=local/filmetriks-web:%s\n' "$RELEASE_TAG" "$RELEASE_TAG" > "$APP_DIRECTORY/.env.host"
chmod 600 "$APP_DIRECTORY/.env.host"
compose() {
  docker compose --env-file "$APP_DIRECTORY/.env.credentials" --env-file "$APP_DIRECTORY/.env.host" -f compose.host.yml "$@"
}
restore_images() {
  if "$HAD_PREVIOUS_RELEASE"; then
    cp "$APP_DIRECTORY/.env.previous" "$APP_DIRECTORY/.env.host"
    compose up -d
  fi
}
compose config --quiet
if ! compose up -d --wait --wait-timeout 300; then
  restore_images
  echo 'Healthcheck failed; previous images restored when available.' >&2
  exit 1
fi
mkdir -p "$APP_DIRECTORY/config-backups"
BACKUP_DIRECTORY="$(mktemp -d "$APP_DIRECTORY/config-backups/$RELEASE_TAG.XXXXXX")"
NGINX_FILES=(
  /etc/nginx/snippets/portfolio-routes.conf
  /etc/nginx/conf.d/filmetriks-limit.conf
  /etc/nginx/snippets/filmetriks-web-proxy.conf
  /etc/nginx/snippets/portfolio-filmetriks-routes.conf
)
for file in "${NGINX_FILES[@]}"; do
  if sudo test -e "$file"; then
    sudo cp -p "$file" "$BACKUP_DIRECTORY/$(basename "$file")"
  fi
done
restore_nginx() {
  for file in "${NGINX_FILES[@]}"; do
    local saved="$BACKUP_DIRECTORY/$(basename "$file")"
    if test -f "$saved"; then
      sudo cp -p "$saved" "$file"
    else
      sudo rm -f "$file"
    fi
  done
  restore_images
  if ! sudo nginx -t || ! sudo systemctl reload nginx; then
    echo 'Previous files restored, but Nginx could not reload; check the service.' >&2
  fi
}
configure_nginx() {
  sudo install -m 644 filmetriks-limit.conf /etc/nginx/conf.d/filmetriks-limit.conf || return
  sudo install -m 644 filmetriks-web-proxy.conf /etc/nginx/snippets/filmetriks-web-proxy.conf || return
  sudo install -m 644 portfolio-filmetriks-routes.conf /etc/nginx/snippets/portfolio-filmetriks-routes.conf || return
  sudo python3 - <<'PY'
from pathlib import Path
p = Path('/etc/nginx/snippets/portfolio-routes.conf')
line = 'include /etc/nginx/snippets/portfolio-filmetriks-routes.conf;\n'
s = p.read_text()
if line not in s:
    p.write_text(line + s)
PY
}
if ! configure_nginx || ! sudo nginx -t || ! sudo systemctl reload nginx; then
  restore_nginx
  echo "Nginx update failed; previous configuration and images restored when available. Backup: $BACKUP_DIRECTORY" >&2
  exit 1
fi
ln -sfn "$RELEASE_DIRECTORY" "$APP_DIRECTORY/current"
