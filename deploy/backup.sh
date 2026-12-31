#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
compose=(docker compose -f docker-compose.prod.yml --env-file .env.prod)
dest=/var/backups/mimo
install -d -m 700 "$dest"
exec 9>"$dest/.lock"
flock -n 9 || { echo "Ya hay una copia en curso" >&2; exit 1; }

stamp=$(date -u +%Y%m%dT%H%M%SZ)
tmp=$(mktemp -d "$dest/.partial.XXXXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
"${compose[@]}" exec -T db sh -ec 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -Z 6' > "$tmp/db.dump"
"${compose[@]}" exec -T db pg_restore -l < "$tmp/db.dump" >/dev/null
"${compose[@]}" exec -T app tar -czf - -C /app uploads private-chat > "$tmp/media.tar.gz"
tar -tzf "$tmp/media.tar.gz" >/dev/null
mv -T "$tmp" "$dest/$stamp"
trap - EXIT
find "$dest" -mindepth 1 -maxdepth 1 -type d -name '????????T??????Z' -mmin +20160 -exec rm -rf -- {} +
echo "Copia terminada en $dest/$stamp"
