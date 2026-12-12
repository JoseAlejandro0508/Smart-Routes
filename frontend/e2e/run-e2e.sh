#!/usr/bin/env bash
# Runs the Playwright E2E suite against a disposable stack:
#   - a temporary SQL Server container (reused between runs while it is up)
#   - a fresh database, migrated and seeded by the API on startup
#   - the API on E2E_API_PORT and Vite on E2E_WEB_PORT
# Extra arguments are forwarded to `playwright test`.
set -euo pipefail

# The suite schedules routes "today", so run the whole stack in UTC like CI: with a
# browser west of UTC (e.g. Havana) the local date can be a day behind the server's
# UTC date and the route INSERT trips CK_Routes_ScheduledDate after 19:00 local.
export TZ=UTC

FRONTEND_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ROOT_DIR="$(cd "$FRONTEND_DIR/.." && pwd)"

DB_CONTAINER="${E2E_DB_CONTAINER:-smart-routes-e2e-db}"
DB_PORT="${E2E_DB_PORT:-14333}"
DB_PASSWORD="${E2E_DB_PASSWORD:-E2ePassword123!}"
API_PORT="${E2E_API_PORT:-5084}"
WEB_PORT="${E2E_WEB_PORT:-5173}"
DB_NAME="smart-routes-e2e-$(date +%s)"
CONNECTION_STRING="Server=127.0.0.1,$DB_PORT;Database=$DB_NAME;User Id=sa;Password=$DB_PASSWORD;TrustServerCertificate=True;Encrypt=False"

API_PID=""
VITE_PID=""

cleanup() {
  for pid in "$API_PID" "$VITE_PID"; do
    [ -z "$pid" ] && continue
    pkill -TERM -P "$pid" 2>/dev/null || true
    kill "$pid" 2>/dev/null || true
  done
}
trap cleanup EXIT

if [ "${E2E_SKIP_DOCKER:-0}" != "1" ]; then
  if ! docker ps --format '{{.Names}}' | grep -qx "$DB_CONTAINER"; then
    echo "==> Starting SQL Server container $DB_CONTAINER on port $DB_PORT"
    docker run -d --rm --name "$DB_CONTAINER" \
      -e ACCEPT_EULA=Y -e MSSQL_SA_PASSWORD="$DB_PASSWORD" \
      -p "$DB_PORT:1433" mcr.microsoft.com/mssql/server:2022-latest >/dev/null
  fi

  echo "==> Waiting for SQL Server"
  for _ in $(seq 1 120); do
    docker logs "$DB_CONTAINER" 2>&1 | grep -q 'SQL Server is now ready for client connections' && break
    sleep 1
  done
  sleep 3
fi

echo "==> Starting API on http://localhost:$API_PORT (database $DB_NAME)"

# Refuse to reuse a port that is already taken: Vite would silently move to another
# port while Playwright kept talking to the foreign server (wrong database, wrong
# environment). Fail fast instead.
port_in_use() {
  local port="$1"
  if command -v ss >/dev/null 2>&1; then
    ss -ltn 2>/dev/null | awk '{print $4}' | grep -qE "[:.]$port$"
  elif command -v lsof >/dev/null 2>&1; then
    lsof -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1
  else
    curl -sf -o /dev/null --max-time 1 "http://localhost:$port" 2>/dev/null
  fi
}

for port in "$API_PORT" "$WEB_PORT"; do
  if port_in_use "$port"; then
    echo "==> Port $port is already in use. Free it or set E2E_API_PORT/E2E_WEB_PORT." >&2
    exit 1
  fi
done
(
  cd "$ROOT_DIR"
  # OpenApiGenerateDocumentsOnBuild=false: the OpenAPI generator runs the app
  # during the build, and that would need the database before it is ready
  # (the E2E stack does not use the static OpenAPI document anyway).
  env ASPNETCORE_ENVIRONMENT=Development \
    "ConnectionStrings__smart-routes-db=$CONNECTION_STRING" \
    OpenApiGenerateDocumentsOnBuild=false \
    Email__Provider=Log Sms__Provider=Log \
    "Cors__AllowedOrigins__0=http://localhost:$WEB_PORT" \
    "Cors__AllowedOrigins__1=http://127.0.0.1:$WEB_PORT" \
    dotnet run --project src/Web --no-launch-profile --urls "http://localhost:$API_PORT"
) &
API_PID=$!

echo "==> Starting Vite on http://localhost:$WEB_PORT"
(
  cd "$FRONTEND_DIR"
  PORT="$WEB_PORT" VITE_API_URL="http://localhost:$API_PORT/api" npm run dev -- --strictPort
) &
VITE_PID=$!

echo "==> Waiting for the API (migrations and seed run on startup)"
for _ in $(seq 1 240); do
  curl -sf -o /dev/null "http://localhost:$API_PORT/scalar" && break
  sleep 1
done
curl -sf -o /dev/null "http://localhost:$API_PORT/scalar" || { echo 'API did not start'; exit 1; }

echo "==> Waiting for Vite"
for _ in $(seq 1 60); do
  curl -sf -o /dev/null "http://localhost:$WEB_PORT" && break
  sleep 1
done

echo "==> Running Playwright"
cd "$FRONTEND_DIR"
# Always target the Vite started above, even if someone overrode the port.
export E2E_BASE_URL="http://localhost:$WEB_PORT"
npx playwright test "$@"
