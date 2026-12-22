#!/usr/bin/env bash
# Run the site for real players.
#   ./start.sh                              this computer only
#   NOEL_HOSTS=192.168.1.20 ./start.sh      also phones on the same network
set -euo pipefail
cd "$(dirname "$0")"
export NOEL_PUBLIC=1
BIND=127.0.0.1
[[ -n "${NOEL_HOSTS:-}" ]] && BIND=0.0.0.0
uv run python manage.py migrate --noinput
uv run python manage.py collectstatic --noinput
# One worker on purpose: the queue for the model lives in its memory. Threads serve the players.
exec uv run gunicorn config.wsgi --bind "$BIND:${PORT:-8020}" --workers 1 --threads 64 --timeout 0
