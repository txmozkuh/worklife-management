#!/bin/sh
# Build + start the Docker app on port 5000, or the next free port if 5000 is taken.
# Usage: pnpm docker   (or: sh scripts/docker-up.sh)
set -e
cd "$(dirname "$0")/.."

# already running? keep the port it has
port=$(docker compose port app 3000 2>/dev/null | cut -d: -f2)

if [ -z "$port" ]; then
  port=${APP_PORT:-5000}
  while lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; do
    port=$((port + 1))
  done
fi

APP_PORT=$port docker compose up -d --build
echo
echo "▶ Running at http://localhost:$port"
