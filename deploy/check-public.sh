#!/usr/bin/env bash
set -Eeuo pipefail
PUBLIC_URL="${PUBLIC_URL:-https://kainan.site/portfolio/filmetriks}"
for locale in en-US pt-BR; do
  for suffix in '' /; do
    curl --fail --silent --show-error --location --max-redirs 5 --max-time 45 \
      --retry 2 --retry-all-errors --retry-delay 1 \
      --header "Accept-Language: $locale" --output /dev/null \
      "$PUBLIC_URL$suffix"
    printf '\nHome OK: %s%s (%s)\n' "$PUBLIC_URL" "$suffix" "$locale"
  done
done
